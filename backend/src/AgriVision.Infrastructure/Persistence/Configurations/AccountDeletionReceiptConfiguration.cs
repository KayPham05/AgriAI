using AgriVision.Domain.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace AgriVision.Infrastructure.Persistence.Configurations;

public sealed class AccountDeletionReceiptConfiguration : IEntityTypeConfiguration<AccountDeletionReceipt>
{
    public void Configure(EntityTypeBuilder<AccountDeletionReceipt> builder)
    {
        builder.ToTable("account_deletion_receipts", table => {
            table.HasCheckConstraint("ck_deletion_receipt_state", "state IN ('pending','failed','completed')");
            table.HasCheckConstraint("ck_deletion_receipt_hash", "secret_hash ~ '^[0-9a-f]{64}$'");
            table.HasCheckConstraint("ck_deletion_receipt_expiry", "expires_at > created_at");
            table.HasCheckConstraint("ck_deletion_receipt_completed", "state <> 'completed' OR (user_id IS NULL AND completed_at IS NOT NULL)");
        });
        builder.HasKey(r => r.Id);
        builder.Property(r => r.Id).HasColumnName("id");
        builder.Property(r => r.UserId).HasColumnName("user_id");
        builder.Property(r => r.ChallengeId).HasColumnName("challenge_id");
        builder.Property(r => r.SecretHash).HasColumnName("secret_hash").HasMaxLength(64).IsRequired();
        builder.Property(r => r.State).HasColumnName("state").HasMaxLength(20).IsRequired();
        builder.Property(r => r.CreatedAt).HasColumnName("created_at");
        builder.Property(r => r.ExpiresAt).HasColumnName("expires_at");
        builder.Property(r => r.CompletedAt).HasColumnName("completed_at");
        builder.HasOne(r => r.User).WithMany().HasForeignKey(r => r.UserId).OnDelete(DeleteBehavior.SetNull);
        builder.HasIndex(r => r.UserId);
        builder.HasIndex(r => r.ExpiresAt);
    }
}
