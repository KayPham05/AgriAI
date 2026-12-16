namespace AgriVision.Domain.Entities;

public sealed class AccountDeletionReceipt
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid? UserId { get; set; }
    public Guid ChallengeId { get; set; }
    public string SecretHash { get; set; } = string.Empty;
    public string State { get; set; } = "pending";
    public DateTime CreatedAt { get; set; }
    public DateTime ExpiresAt { get; set; }
    public DateTime? CompletedAt { get; set; }
    public User? User { get; set; }
}
