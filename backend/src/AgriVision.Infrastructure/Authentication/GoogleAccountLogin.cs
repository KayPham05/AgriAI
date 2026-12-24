using AgriVision.Application.Common.Interfaces.Authentication;
using AgriVision.Domain.Entities;
using AgriVision.Domain.Enums;
using AgriVision.Infrastructure.Persistence;
using Google.Apis.Auth;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging;
using Npgsql;

namespace AgriVision.Infrastructure.Authentication;

public sealed class GoogleAccountLogin : IGoogleAccountLogin
{
    private readonly AppDbContext _database;
    private readonly IConfiguration _configuration;
    private readonly Func<string, GoogleJsonWebSignature.ValidationSettings, Task<GoogleJsonWebSignature.Payload>> _validateToken;
    private readonly IAccountEmailSender? _emailSender;
    private readonly ILogger<GoogleAccountLogin>? _logger;

    public GoogleAccountLogin(
        AppDbContext database,
        IConfiguration configuration,
        IAccountEmailSender? emailSender = null,
        ILogger<GoogleAccountLogin>? logger = null)
        : this(database, configuration, GoogleJsonWebSignature.ValidateAsync, emailSender, logger)
    {
    }

    internal GoogleAccountLogin(
        AppDbContext database,
        IConfiguration configuration,
        Func<string, GoogleJsonWebSignature.ValidationSettings, Task<GoogleJsonWebSignature.Payload>> validateToken,
        IAccountEmailSender? emailSender = null,
        ILogger<GoogleAccountLogin>? logger = null)
    {
        _database = database;
        _configuration = configuration;
        _validateToken = validateToken;
        _emailSender = emailSender;
        _logger = logger;
    }

    public Task<User> AuthenticateAsync(string credential, CancellationToken cancellationToken) =>
        AuthenticateCoreAsync(credential, null, cancellationToken);

    public Task<User> AuthenticateAsync(string credential, string currentPassword, CancellationToken cancellationToken) =>
        AuthenticateCoreAsync(credential, currentPassword, cancellationToken);

    private async Task<User> AuthenticateCoreAsync(string credential, string? currentPassword, CancellationToken cancellationToken)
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
            return await LinkExistingAccountAsync(existingAccount, identity.Subject, currentPassword, cancellationToken);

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
                return await LinkExistingAccountAsync(concurrentAccount, identity.Subject, currentPassword, cancellationToken);

            throw new InvalidOperationException("Không thể hoàn tất đăng nhập Google. Vui lòng thử lại.");
        }
    }

    private async Task<User> LinkExistingAccountAsync(User account, string subject, string? currentPassword, CancellationToken cancellationToken)
    {
        var now = DateTime.UtcNow;
        try
        {
            await using var transaction = await _database.Database.BeginTransactionAsync(cancellationToken);
            _database.Entry(account).State = EntityState.Detached;
            var lockedAccount = await _database.Users
                .FromSqlInterpolated($"SELECT * FROM users WHERE id = {account.Id} FOR UPDATE")
                .SingleOrDefaultAsync(cancellationToken)
                ?? throw new InvalidOperationException("Không tìm thấy tài khoản hiện có.");
            account = lockedAccount;

            if (!account.IsActive)
                return account;
            if (!string.Equals(account.Role, UserRole.User, StringComparison.Ordinal))
                throw new UnauthorizedAccessException("Tài khoản quản trị không hỗ trợ liên kết đăng nhập Google.");

            var alreadyLinked = await FindUserAsync(subject, cancellationToken);
            if (alreadyLinked is not null)
                return alreadyLinked;

            if (account.LoginLockedUntil is { } until && until > now)
                throw new LoginLockedException((long)Math.Ceiling((until - now).TotalSeconds));

            var verifyEmail = account.EmailVerifiedAt is null;
            if (verifyEmail && account.PasswordHash is { } hash &&
                (string.IsNullOrEmpty(currentPassword) || System.Text.Encoding.UTF8.GetByteCount(currentPassword) > 72 ||
                 !BCrypt.Net.BCrypt.Verify(currentPassword, hash)))
                throw new GoogleLinkPasswordRequiredException();

            await ApplyLinkChangesAsync(account, subject, now, verifyEmail, cancellationToken);
            await transaction.CommitAsync(cancellationToken);
        }
        catch (DbUpdateException exception) when (exception.InnerException is PostgresException
            { SqlState: PostgresErrorCodes.UniqueViolation })
        {
            _database.ChangeTracker.Clear();
            return await FindUserAsync(subject, cancellationToken)
                ?? throw new InvalidOperationException("Không thể liên kết tài khoản Google với tài khoản hiện có.");
        }

        await SendGoogleLinkedNoticeAsync(account, cancellationToken);
        return account;
    }

    private async Task ApplyLinkChangesAsync(
        User account,
        string subject,
        DateTime now,
        bool verifyEmail,
        CancellationToken cancellationToken)
    {
        if (verifyEmail)
        {
            // Invalidate sessions and pending tokens issued before proof of email ownership.
            account.EmailVerifiedAt = now;
            account.UpdatedAt = now;

            await _database.UserSessions
                .Where(session => session.UserId == account.Id && session.RevokedAt == null)
                .ExecuteUpdateAsync(update => update
                    .SetProperty(session => session.RevokedAt, now)
                    .SetProperty(session => session.RevocationReason, "google_account_linked"), cancellationToken);

            await _database.UserActionTokens
                .Where(token => token.UserId == account.Id && token.ConsumedAt == null)
                .ExecuteUpdateAsync(update => update
                    .SetProperty(token => token.ConsumedAt, now), cancellationToken);
        }

        _database.UserIdentities.Add(new UserIdentity { ProviderSubject = subject, UserId = account.Id });
        await _database.SaveChangesAsync(cancellationToken);
    }

    private async Task SendGoogleLinkedNoticeAsync(
        User account,
        CancellationToken cancellationToken)
    {
        if (_emailSender is null)
            return;

        try
        {
            const string intro = "Tài khoản Google của bạn vừa được liên kết với tài khoản AgriAI này.";
            await _emailSender.SendAsync(
                account.Email,
                "Đã liên kết tài khoản Google với AgriAI",
                EmailTemplate.Create(
                    "Đã liên kết tài khoản Google",
                    intro,
                    null,
                    "Nếu bạn không thực hiện thao tác này, hãy đổi mật khẩu hoặc liên hệ hỗ trợ ngay."),
                cancellationToken);
        }
        catch (Exception exception) when (!cancellationToken.IsCancellationRequested)
        {
            _logger?.LogWarning(
                "Google link notification failed for user {UserId} ({ErrorType}).",
                account.Id,
                exception.GetType().Name);
        }
    }

    private Task<User?> FindUserByEmailAsync(string email, CancellationToken cancellationToken) =>
        _database.Users.SingleOrDefaultAsync(user => user.Email.ToLower() == email, cancellationToken);

    private Task<User?> FindUserAsync(string subject, CancellationToken cancellationToken) =>
        _database.UserIdentities.Where(item => item.Provider == "Google" && item.ProviderSubject == subject)
            .Select(item => item.User).SingleOrDefaultAsync(cancellationToken);
}
