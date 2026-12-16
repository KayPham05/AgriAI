namespace AgriVision.Application.Services.Interfaces;

public static class DataChangeScopes
{
    public const string Predictions = "predictions";
    public const string Notifications = "notifications";
    public const string Profiles = "profiles";
    public const string Account = "account";
    public const string Catalog = "catalog";
}

public sealed record DataChangeNotice(string Scope, DateTime OccurredAtUtc);

public interface IDataChangePublisher
{
    Task PublishUserChangesAsync(Guid userId, IReadOnlyCollection<string> scopes);
    Task PublishCatalogChangeAsync();
}
