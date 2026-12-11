using System.Data.Common;
using AgriVision.Application.Services.Interfaces;
using AgriVision.Domain.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.ChangeTracking;
using Microsoft.EntityFrameworkCore.Diagnostics;

namespace AgriVision.Infrastructure.Persistence;

/// <summary>
/// Captures committed EF Core entity mutations and emits lightweight SignalR invalidation scopes
/// only after the enclosing transaction commits (or after SaveChanges when no transaction is active)
/// so connected mobile/web clients never read stale or rolled-back data.
/// </summary>
public sealed class DataChangeInterceptor(IDataChangePublisher? publisher = null)
    : SaveChangesInterceptor, IDbTransactionInterceptor
{
    private static readonly HashSet<string> LockoutOnlyProperties =
    [
        nameof(User.FailedLoginAttempts),
        nameof(User.LoginLockoutLevel),
        nameof(User.LoginLockedUntil),
    ];

    private Dictionary<Guid, HashSet<string>>? _savePendingUserScopes;
    private bool _savePendingCatalogChange;

    private Dictionary<Guid, HashSet<string>>? _txPendingUserScopes;
    private bool _txPendingCatalogChange;

    public override InterceptionResult<int> SavingChanges(DbContextEventData eventData, InterceptionResult<int> result)
    {
        CaptureChanges(eventData.Context);
        return base.SavingChanges(eventData, result);
    }

    public override ValueTask<InterceptionResult<int>> SavingChangesAsync(
        DbContextEventData eventData,
        InterceptionResult<int> result,
        CancellationToken cancellationToken = default)
    {
        CaptureChanges(eventData.Context);
        return base.SavingChangesAsync(eventData, result, cancellationToken);
    }

    public override void SaveChangesFailed(DbContextErrorEventData eventData)
    {
        ClearSavePending();
        base.SaveChangesFailed(eventData);
    }

    public override Task SaveChangesFailedAsync(
        DbContextErrorEventData eventData,
        CancellationToken cancellationToken = default)
    {
        ClearSavePending();
        return base.SaveChangesFailedAsync(eventData, cancellationToken);
    }

    public override int SavedChanges(SaveChangesCompletedEventData eventData, int result)
    {
        if (result <= 0)
        {
            ClearSavePending();
            return base.SavedChanges(eventData, result);
        }

        if (eventData.Context?.Database.CurrentTransaction is not null)
        {
            PromoteSavePendingToTransaction();
        }
        else
        {
            var (userScopes, catalogChanged) = TakeSavePending();
            PublishSnapshotAsync(userScopes, catalogChanged).GetAwaiter().GetResult();
        }

        return base.SavedChanges(eventData, result);
    }

    public override async ValueTask<int> SavedChangesAsync(
        SaveChangesCompletedEventData eventData,
        int result,
        CancellationToken cancellationToken = default)
    {
        if (result <= 0)
        {
            ClearSavePending();
            return await base.SavedChangesAsync(eventData, result, cancellationToken);
        }

        if (eventData.Context?.Database.CurrentTransaction is not null)
        {
            PromoteSavePendingToTransaction();
        }
        else
        {
            var (userScopes, catalogChanged) = TakeSavePending();
            await PublishSnapshotAsync(userScopes, catalogChanged);
        }

        return await base.SavedChangesAsync(eventData, result, cancellationToken);
    }

    public void TransactionCommitted(DbTransaction transaction, TransactionEndEventData eventData)
    {
        var (userScopes, catalogChanged) = TakeTransactionPending();
        if (userScopes is not null || catalogChanged)
            PublishSnapshotAsync(userScopes, catalogChanged).GetAwaiter().GetResult();
    }

    public async Task TransactionCommittedAsync(
        DbTransaction transaction,
        TransactionEndEventData eventData,
        CancellationToken cancellationToken = default)
    {
        var (userScopes, catalogChanged) = TakeTransactionPending();
        if (userScopes is not null || catalogChanged)
            await PublishSnapshotAsync(userScopes, catalogChanged);
    }

    public void TransactionRolledBack(DbTransaction transaction, TransactionEndEventData eventData)
    {
        ClearAllPending();
    }

    public Task TransactionRolledBackAsync(
        DbTransaction transaction,
        TransactionEndEventData eventData,
        CancellationToken cancellationToken = default)
    {
        ClearAllPending();
        return Task.CompletedTask;
    }

    public void TransactionFailed(DbTransaction transaction, TransactionErrorEventData eventData)
    {
        ClearAllPending();
    }

    public Task TransactionFailedAsync(
        DbTransaction transaction,
        TransactionErrorEventData eventData,
        CancellationToken cancellationToken = default)
    {
        ClearAllPending();
        return Task.CompletedTask;
    }

    private void CaptureChanges(DbContext? context)
    {
        ClearSavePending();
        if (publisher is null || context is null) return;

        foreach (var entry in context.ChangeTracker.Entries())
        {
            if (entry.State is not (EntityState.Added or EntityState.Modified or EntityState.Deleted))
                continue;

            switch (entry.Entity)
            {
                case Prediction prediction when prediction.UserId is { } userId && userId != Guid.Empty:
                    AddScope(ref _savePendingUserScopes, userId, DataChangeScopes.Predictions);
                    break;
                case UserNotification notification when notification.UserId != Guid.Empty:
                    AddScope(ref _savePendingUserScopes, notification.UserId, DataChangeScopes.Notifications);
                    break;
                case AgriculturalProfile profile when profile.UserId != Guid.Empty:
                    AddScope(ref _savePendingUserScopes, profile.UserId, DataChangeScopes.Profiles);
                    break;
                case User user when user.Id != Guid.Empty:
                    if (entry.State == EntityState.Modified && IsLockoutOnlyUserChange(entry))
                        break;
                    AddScope(ref _savePendingUserScopes, user.Id, DataChangeScopes.Account);
                    break;
                case Plant or Disease or PlantDisease or Medicine or MedicineUse or KnowledgeDocument or KnowledgeDocumentPlantDisease:
                    _savePendingCatalogChange = true;
                    break;
            }
        }
    }

    private static bool IsLockoutOnlyUserChange(EntityEntry entry)
    {
        var hasModified = false;
        foreach (var property in entry.Properties)
        {
            if (!property.IsModified) continue;
            hasModified = true;
            if (!LockoutOnlyProperties.Contains(property.Metadata.Name))
                return false;
        }
        return hasModified;
    }

    private static void AddScope(ref Dictionary<Guid, HashSet<string>>? target, Guid userId, string scope)
    {
        target ??= [];
        if (!target.TryGetValue(userId, out var scopes))
        {
            scopes = [];
            target[userId] = scopes;
        }
        scopes.Add(scope);
    }

    private void PromoteSavePendingToTransaction()
    {
        if (_savePendingUserScopes is not null)
        {
            foreach (var (userId, scopes) in _savePendingUserScopes)
            {
                foreach (var scope in scopes)
                    AddScope(ref _txPendingUserScopes, userId, scope);
            }
        }
        if (_savePendingCatalogChange)
            _txPendingCatalogChange = true;
        ClearSavePending();
    }

    private (Dictionary<Guid, HashSet<string>>? UserScopes, bool CatalogChanged) TakeSavePending()
    {
        var result = (_savePendingUserScopes, _savePendingCatalogChange);
        ClearSavePending();
        return result;
    }

    private (Dictionary<Guid, HashSet<string>>? UserScopes, bool CatalogChanged) TakeTransactionPending()
    {
        var result = (_txPendingUserScopes, _txPendingCatalogChange);
        _txPendingUserScopes = null;
        _txPendingCatalogChange = false;
        return result;
    }

    private async Task PublishSnapshotAsync(Dictionary<Guid, HashSet<string>>? userScopes, bool catalogChanged)
    {
        if (publisher is null) return;

        if (userScopes is not null)
        {
            foreach (var (userId, scopes) in userScopes)
                await publisher.PublishUserChangesAsync(userId, scopes);
        }

        if (catalogChanged)
            await publisher.PublishCatalogChangeAsync();
    }

    private void ClearSavePending()
    {
        _savePendingUserScopes = null;
        _savePendingCatalogChange = false;
    }

    private void ClearAllPending()
    {
        ClearSavePending();
        _txPendingUserScopes = null;
        _txPendingCatalogChange = false;
    }
}
