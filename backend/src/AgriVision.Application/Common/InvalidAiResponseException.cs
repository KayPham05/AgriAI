namespace AgriVision.Application.Common;

public sealed class InvalidAiResponseException : InvalidOperationException
{
    public InvalidAiResponseException(string message = "AI service returned an invalid response.", Exception? innerException = null)
        : base(message, innerException) { }
}
