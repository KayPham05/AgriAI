using AgriVision.Application.Common.Interfaces.Authentication;
using AgriVision.Domain.Entities;
using AgriVision.Infrastructure.Persistence;
using Google.Apis.Auth;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Npgsql;

namespace AgriVision.Infrastructure.Authentication;

public sealed class GoogleAccountLogin : IGoogleAccountLogin
{
    private readonly AppDbContext _database;
    private readonly IConfiguration _configuration;
    private readonly Func<string, GoogleJsonWebSignature.ValidationSettings, Task<GoogleJsonWebSignature.Payload>> _validateToken;

    public GoogleAccountLogin(AppDbContext database, IConfiguration configuration)
        : this(database, configuration, GoogleJsonWebSignature.ValidateAsync)
    {
    }

    internal GoogleAccountLogin(
        AppDbContext database,
        IConfiguration configuration,
        Func<string, GoogleJsonWebSignature.ValidationSettings, Task<GoogleJsonWebSignature.Payload>> validateToken)
    {
        _database = database;
        _configuration = configuration;
        _validateToken = validateToken;
    }

    public async Task<User> AuthenticateAsync(string credential, CancellationToken cancellationToken)
    {
        var clientId = _configuration["Google:ClientId"];
        if (string.IsNullOrWhiteSpace(clientId))
            throw new UnauthorizedAccessException("Đăng nhập Google chưa được cấu hình.");

        GoogleJsonWebSignature.Payload identity;
        try
        {
            identity = await _validateToken(credential,
                new GoogleJsonWebSignature.ValidationSettings { Audience = [clientId] }).WaitAsync(cancellationToken);
        }
        catch (InvalidJwtException)
        {
            throw new UnauthorizedAccessException("Thông tin đăng nhập Google không hợp lệ.");
        }

        if (string.IsNullOrWhiteSpace(identity.Subject))
            throw new UnauthorizedAccessException("Thông tin đăng nhập Google không hợp lệ.");

        var existing = await FindUserAsync(identity.Subject, cancellationToken);
        if (existing is not null)
            return existing;

        var email = identity.Email?.Trim().ToLowerInvariant();
        if (!identity.EmailVerified || string.IsNullOrEmpty(email) || email.Length > 255
            || (!email.EndsWith("@gmail.com", StringComparison.Ordinal) && string.IsNullOrWhiteSpace(identity.HostedDomain)))
            throw new UnauthorizedAccessException("Hãy sử dụng tài khoản Gmail hoặc Google Workspace đã xác minh.");

        var existingAccount = await FindUserByEmailAsync(email, cancellationToken);
        if (existingAccount is not null)
            return await LinkExistingAccountAsync(existingAccount, identity.Subject, cancellationToken);

        var name = string.IsNullOrWhiteSpace(identity.Name) ? email.Split('@')[0] : identity.Name;
        var account = new User
        {
            Email = email,
            FullName = name[..Math.Min(name.Length, 100)],
            EmailVerifiedAt = DateTime.UtcNow
        };
        _database.UserIdentities.Add(new UserIdentity { ProviderSubject = identity.Subject, User = account });
        try
        {
            await _database.SaveChangesAsync(cancellationToken);
            return account;
        }
        catch (DbUpdateException exception) when (exception.InnerException is PostgresException
            { SqlState: PostgresErrorCodes.UniqueViolation })
        {
            _database.ChangeTracker.Clear();
            var linked = await FindUserAsync(identity.Subject, cancellationToken);
            if (linked is not null)
                return linked;

            var concurrentAccount = await FindUserByEmailAsync(email, cancellationToken);
            if (concurrentAccount is not null)
                return await LinkExistingAccountAsync(concurrentAccount, identity.Subject, cancellationToken);

            throw new InvalidOperationException("Không thể hoàn tất đăng nhập Google. Vui lòng thử lại.");
        }
    }

    private async Task<User> LinkExistingAccountAsync(User account, string subject, CancellationToken cancellationToken)
    {
        if (!account.IsActive)
            return account;

        if (account.EmailVerifiedAt is null)
            account.EmailVerifiedAt = DateTime.UtcNow;

        _database.UserIdentities.Add(new UserIdentity { ProviderSubject = subject, UserId = account.Id });
        try
        {
            await _database.SaveChangesAsync(cancellationToken);
            return account;
        }
        catch (DbUpdateException exception) when (exception.InnerException is PostgresException
            { SqlState: PostgresErrorCodes.UniqueViolation })
        {
            _database.ChangeTracker.Clear();
            return await FindUserAsync(subject, cancellationToken)
                ?? throw new InvalidOperationException("Không thể liên kết tài khoản Google với tài khoản hiện có.");
        }
    }

    private Task<User?> FindUserByEmailAsync(string email, CancellationToken cancellationToken) =>
        _database.Users.SingleOrDefaultAsync(user => user.Email.ToLower() == email, cancellationToken);

    private Task<User?> FindUserAsync(string subject, CancellationToken cancellationToken) =>
        _database.UserIdentities.Where(item => item.Provider == "Google" && item.ProviderSubject == subject)
            .Select(item => item.User).SingleOrDefaultAsync(cancellationToken);
}
