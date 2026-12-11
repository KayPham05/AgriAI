using AgriVision.Application.Services.Interfaces;
using Microsoft.AspNetCore.SignalR;

namespace AgriVision.API.Hubs;

public sealed class DataChangePublisher(
    IHubContext<SessionEventsHub> hub,
    ILogger<DataChangePublisher> logger) : IDataChangePublisher
{
    public async Task PublishUserChangesAsync(Guid userId, IReadOnlyCollection<string> scopes)
    {
        if (userId == Guid.Empty || scopes.Count == 0) return;
        using var timeout = new CancellationTokenSource(TimeSpan.FromSeconds(5));
        var group = SessionEventsHub.UserGroup(userId);
        var now = DateTime.UtcNow;
        try
        {
            foreach (var scope in scopes)
            {
                await hub.Clients.Group(group)
                    .SendAsync(SessionEventsHub.DataChangedEvent, new DataChangeNotice(scope, now), timeout.Token);
            }
        }
        catch (Exception exception)
        {
            logger.LogWarning(exception, "Data change committed for user {UserId}, but live SignalR delivery failed.", userId);
        }
    }

    public async Task PublishCatalogChangeAsync()
    {
        using var timeout = new CancellationTokenSource(TimeSpan.FromSeconds(5));
        try
        {
            await hub.Clients.Group(SessionEventsHub.CatalogGroup)
                .SendAsync(SessionEventsHub.DataChangedEvent, new DataChangeNotice(DataChangeScopes.Catalog, DateTime.UtcNow), timeout.Token);
        }
        catch (Exception exception)
        {
            logger.LogWarning(exception, "Catalog change committed, but live SignalR delivery failed.");
        }
    }
}
