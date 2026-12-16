namespace AgriVision.Application.Common.Interfaces.Authentication;

public sealed class LoginThrottledException(long retryAfterSeconds)
    : Exception("Too many login attempts. Please try again later.")
{
    public long RetryAfterSeconds { get; } = retryAfterSeconds;
}
