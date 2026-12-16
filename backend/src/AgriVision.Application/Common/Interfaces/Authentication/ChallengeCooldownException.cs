namespace AgriVision.Application.Common.Interfaces.Authentication;

public sealed class ChallengeCooldownException(string message) : InvalidOperationException(message);
