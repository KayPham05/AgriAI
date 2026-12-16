using AgriVision.Domain.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Migrations;

namespace AgriVision.Infrastructure.Persistence;

public class AppDbContext : DbContext
{
    public AppDbContext(DbContextOptions<AppDbContext> options) : base(options)
    {
    }

    public DbSet<PendingImageUpload> PendingImageUploads => Set<PendingImageUpload>();
    public DbSet<User> Users => Set<User>();
    public DbSet<UserNotification> UserNotifications => Set<UserNotification>();
    public DbSet<Plant> Plants => Set<Plant>();
    public DbSet<Disease> Diseases => Set<Disease>();
    public DbSet<PlantDisease> PlantDiseases => Set<PlantDisease>();
    public DbSet<Prediction> Predictions => Set<Prediction>();
    public DbSet<PredictionDetail> PredictionDetails => Set<PredictionDetail>();
    public DbSet<PredictionImage> PredictionImages => Set<PredictionImage>();
    public DbSet<UserIdentity> UserIdentities => Set<UserIdentity>();
    public DbSet<UserActionToken> UserActionTokens => Set<UserActionToken>();
    public DbSet<AccountDeletionReceipt> AccountDeletionReceipts => Set<AccountDeletionReceipt>();
    public DbSet<UserSession> UserSessions => Set<UserSession>();
    public DbSet<AdminAuditLog> AdminAuditLogs => Set<AdminAuditLog>();
    public DbSet<KnowledgeDocument> KnowledgeDocuments => Set<KnowledgeDocument>();
    public DbSet<KnowledgeDocumentPlantDisease> KnowledgeDocumentPlantDiseases => Set<KnowledgeDocumentPlantDisease>();
    public DbSet<Medicine> Medicines => Set<Medicine>();
    public DbSet<MedicineUse> MedicineUses => Set<MedicineUse>();
    public DbSet<AgriculturalProfile> AgriculturalProfiles => Set<AgriculturalProfile>();

    protected override void OnConfiguring(DbContextOptionsBuilder optionsBuilder)
    {
        optionsBuilder.ReplaceService<IMigrator, PreflightNpgsqlMigrator>();
    }

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        base.OnModelCreating(modelBuilder);
        modelBuilder.ApplyConfigurationsFromAssembly(typeof(AppDbContext).Assembly);
    }
}
