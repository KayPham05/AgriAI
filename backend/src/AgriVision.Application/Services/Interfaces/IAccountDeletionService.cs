namespace AgriVision.Application.Services.Interfaces;

public sealed record DeletionChallenge(Guid RequestId, Guid ChallengeId, string StatusToken, string RetentionPolicy);
public sealed record DeletionStatus(string State, string RetentionPolicy);
public sealed record ConfirmAccountDeletion(Guid RequestId, Guid ChallengeId, string Code, bool AcknowledgedImpact);
public sealed record ResendAccountDeletion(Guid RequestId, Guid ChallengeId);

public interface IAccountDeletionService
{
    bool Enabled { get; }
    Task<DeletionChallenge> IssueAsync(Guid userId, CancellationToken ct);
    Task<Guid?> ResendAsync(Guid userId, ResendAccountDeletion request, CancellationToken ct);
    Task<string> ConfirmAsync(Guid userId, ConfirmAccountDeletion request, CancellationToken ct);
    Task<DeletionStatus?> ReadStatusAsync(Guid requestId, string? statusToken, CancellationToken ct);
}
