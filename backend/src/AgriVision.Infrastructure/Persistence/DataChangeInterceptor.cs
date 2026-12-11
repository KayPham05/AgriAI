using AgriVision.Application.Services.Interfaces;
using AgriVision.Domain.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Diagnostics;

namespace AgriVision.Infrastructure.Persistence;

/// <summary>
/// Captures committed EF Core entity mutations and emits lightweight SignalR invalidation scopes
/// after SaveChanges completes so connected mobile/web clients refresh immediately.
/// </summary>
public sealed class DataChangeInterceptor(IDataChangePublisher? publisher = null) : SaveChangesInterceptor
{
    private Dictionary<Guid, HashSet<string>>? _pendingUserScopes;
    private bool _pendingCatalogChange;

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
        ClearPending();
        base.SaveChangesFailed(eventData);
    }

    public override Task SaveChangesFailedAsync(
        DbContextErrorEventData eventData,
        CancellationToken cancellationToken = default)
    {
        ClearPending();
        return base.SaveChangesFailedAsync(eventData, cancellationToken);
    }

    public override int SavedChanges(SaveChangesCompletedEventData eventData, int result)
    {
        if (result > 0)
            PublishPendingAsync().GetAwaiter().GetResult();
        else
            ClearPending();
        return base.SavedChanges(eventData, result);
    }

    public override async ValueTask<int> SavedChangesAsync(
        SaveChangesCompletedEventData eventData,
        int result,
        CancellationToken cancellationToken = default)
    {
        if (result > 0)
            await PublishPendingAsync();
        else
            ClearPending();
        return await base.SavedChangesAsync(eventData, result, cancellationToken);
    }

    private void CaptureChanges(DbContext? context)
    {
        ClearPending();
        if (publisher is null || context is null) return;

        foreach (var entry in context.ChangeTracker.Entries())
        {
            if (entry.State is not (EntityState.Added or EntityState.Modified or EntityState.Deleted))
                continue;

            switch (entry.Entity)
            {
                case Prediction prediction when prediction.UserId is { } userId && userId != Guid.Empty:
                    AddUserScope(userId, DataChangeScopes.Predictions);
                    break;
                case UserNotification notification when notification.UserId != Guid.Empty:
                    AddUserScope(notification.UserId, DataChangeScopes.Notifications);
                    break;
                case AgriculturalProfile profile when profile.UserId != Guid.Empty:
                    AddUserScope(profile.UserId, DataChangeScopes.Profiles);
                    break;
                case User user when user.Id != Guid.Empty:
                    AddUserScope(user.Id, DataChangeScopes.Account);
                    break;
                case Plant or Disease or PlantDisease or Medicine or MedicineUse or KnowledgeDocument or KnowledgeDocumentPlantDisease:
                    _pendingCatalogChange = true;
                    break;
            }
        }
    }

    private void AddUserScope(Guid userId, string scope)
    {
        _pendingUserScopes ??= [];
        if (!_pendingUserScopes.TryGetValue(userId, out var scopes))
        {
            scopes = [];
            _pendingUserScopes[userId] = scopes;
        }
        scopes.Add(scope);
    }

    private async Task PublishPendingAsync()
    {
        var userScopes = _pendingUserScopes;
        var catalogChanged = _pendingCatalogChange;
        ClearPending();

        if (publisher is null) return;

        if (userScopes is not null)
        {
            foreach (var (userId, scopes) in userScopes)
                await publisher.PublishUserChangesAsync(userId, scopes);
        }

        if (catalogChanged)
            await publisher.PublishCatalogChangeAsync();
    }

    private void ClearPending()
    {
        _pendingUserScopes = null;
        _pendingCatalogChange = false;
    }
}
