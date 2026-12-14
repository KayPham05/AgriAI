namespace AgriVision.Infrastructure.Services;

public sealed class ImageStorageException(string message, bool permanent = false, TimeSpan? retryAfter = null)
    : Exception(message)
{
    public bool Permanent { get; } = permanent;
    public TimeSpan? RetryAfter { get; } = retryAfter;
}
