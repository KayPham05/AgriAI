using AgriVision.Application.Common.Interfaces.Persistence;
using AgriVision.Application.Common.Interfaces.Authentication;
using AgriVision.Application.DTOs.User;
using AgriVision.Application.Services.Interfaces;
using Microsoft.Extensions.Logging;
using AgriVision.Domain.Enums;

namespace AgriVision.Application.Services.Implementations;

public class UserService : IUserService
{
    private readonly IUserRepository _userRepository;
    private readonly IUserSessionRepository _userSessionRepository;
    private readonly IUnitOfWork _unitOfWork;
    private readonly IAccountEmailSender? _emailSender;
    private readonly ILogger<UserService>? _logger;

    public UserService(
        IUserRepository userRepository,
        IUserSessionRepository userSessionRepository,
        IUnitOfWork unitOfWork,
        IAccountEmailSender? emailSender = null,
        ILogger<UserService>? logger = null)
    {
        _userRepository = userRepository;
        _userSessionRepository = userSessionRepository;
        _unitOfWork = unitOfWork;
        _emailSender = emailSender;
        _logger = logger;
    }

    public async Task<UserProfileDto> GetProfileAsync(Guid userId, CancellationToken cancellationToken = default)
    {
        var user = await _userRepository.GetByIdAsync(userId, cancellationToken);
        if (user == null)
        {
            throw new KeyNotFoundException($"User with ID '{userId}' not found.");
        }

        return new UserProfileDto(
            user.Id,
            user.FullName,
            user.Email,
            user.Role,
            user.IsActive,
            user.CreatedAt,
            user.UpdatedAt,
            user.EmailVerifiedAt,
            user.AvatarUrl
        );
    }

    public async Task<UserProfileDto> UpdateProfileAsync(Guid userId, UpdateProfileRequest request, CancellationToken cancellationToken = default)
    {
        var trimmedName = request.FullName?.Trim() ?? string.Empty;
        if (string.IsNullOrWhiteSpace(trimmedName))
        {
            throw new ArgumentException("Họ và tên không được để trống.");
        }

        if (trimmedName.Length > 60)
        {
            throw new ArgumentException("Họ và tên không được vượt quá 60 ký tự.");
        }

        var now = DateTime.UtcNow;

        await _userRepository.UpdateProfileAsync(userId, trimmedName, now, cancellationToken);

        var user = await _userRepository.GetByIdAsync(userId, cancellationToken);
        if (user == null)
        {
            throw new KeyNotFoundException($"User with ID '{userId}' not found.");
        }

        return new UserProfileDto(
            user.Id,
            user.FullName,
            user.Email,
            user.Role,
            user.IsActive,
            user.CreatedAt,
            user.UpdatedAt,
            user.EmailVerifiedAt,
            user.AvatarUrl
        );
    }

    public async Task SetInitialPasswordAsync(Guid userId, SetInitialPasswordRequest request, CancellationToken cancellationToken = default)
    {
        if (string.IsNullOrWhiteSpace(request.NewPassword) || request.NewPassword.Length < 6
            || System.Text.Encoding.UTF8.GetByteCount(request.NewPassword) > 72)
            throw new ArgumentException("Mật khẩu phải có ít nhất 6 ký tự và tối đa 72 byte.");

        if (!string.Equals(request.NewPassword, request.ConfirmPassword, StringComparison.Ordinal))
            throw new ArgumentException("Mật khẩu xác nhận không khớp.");

        await _unitOfWork.ExecuteInTransactionAsync(async () =>
        {
            var user = await _userRepository.GetByIdForUpdateAsync(userId, cancellationToken);
            if (user is not { IsActive: true, Role: UserRole.User, EmailVerifiedAt: not null })
                throw new UnauthorizedAccessException("Tài khoản không thể đặt mật khẩu.");

            // A retry after a successful save leaves the existing password intact.
            if (user.PasswordHash is not null)
                return;

            user.PasswordHash = BCrypt.Net.BCrypt.HashPassword(request.NewPassword);
            user.UpdatedAt = DateTime.UtcNow;
            await _userRepository.UpdateAsync(user, cancellationToken);
        }, cancellationToken);
    }

    public async Task ChangePasswordAsync(Guid userId, ChangePasswordRequest request, CancellationToken cancellationToken = default)
    {
        if (string.IsNullOrWhiteSpace(request.CurrentPassword))
        {
            throw new ArgumentException("Mật khẩu hiện tại không được để trống.");
        }

        if (string.IsNullOrWhiteSpace(request.NewPassword))
        {
            throw new ArgumentException("Mật khẩu mới không được để trống.");
        }

        if (request.NewPassword.Length < 6)
        {
            throw new ArgumentException("Mật khẩu mới phải có ít nhất 6 ký tự.");
        }

        if (request.NewPassword != request.ConfirmPassword)
        {
            throw new ArgumentException("Mật khẩu xác nhận không khớp.");
        }

        if (request.NewPassword == request.CurrentPassword)
        {
            throw new ArgumentException("Mật khẩu mới không được trùng với mật khẩu hiện tại.");
        }

        await _unitOfWork.ExecuteInTransactionAsync(async () =>
        {
            var user = await _userRepository.GetByIdForUpdateAsync(userId, cancellationToken);
            if (user == null)
            {
                throw new KeyNotFoundException($"User with ID '{userId}' not found.");
            }

            if (user.PasswordHash == null || !BCrypt.Net.BCrypt.Verify(request.CurrentPassword, user.PasswordHash))
            {
                throw new ArgumentException("Mật khẩu hiện tại không chính xác.");
            }

            user.PasswordHash = BCrypt.Net.BCrypt.HashPassword(request.NewPassword);
            user.UpdatedAt = DateTime.UtcNow;

            await _userRepository.UpdateAsync(user, cancellationToken);

            // Invalidate active sessions to enforce fresh login or updated security state
            await _userSessionRepository.RevokeAllSessionsByUserIdAsync(userId, cancellationToken);
        }, cancellationToken);
        if (_emailSender is not null)
        {
            try
            {
                var user = await _userRepository.GetByIdAsync(userId, cancellationToken);
                if (user is not null)
                    await _emailSender.SendAsync(user.Email, "Mật khẩu AgriAI đã được đổi",
                        "Mật khẩu tài khoản của bạn đã được cập nhật thành công.", cancellationToken);
            }
            catch (Exception exception) when (!cancellationToken.IsCancellationRequested)
            {
                _logger?.LogWarning("Password change notification failed for user {UserId} ({ErrorType}).",
                    userId, exception.GetType().Name);
            }
        }
    }
}
