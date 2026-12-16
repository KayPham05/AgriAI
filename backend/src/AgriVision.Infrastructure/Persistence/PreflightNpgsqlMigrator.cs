using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Diagnostics;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Metadata;
using Microsoft.EntityFrameworkCore.Migrations;
using Microsoft.EntityFrameworkCore.Migrations.Internal;
using Microsoft.EntityFrameworkCore.Storage;
using Npgsql.EntityFrameworkCore.PostgreSQL.Migrations.Internal;

namespace AgriVision.Infrastructure.Persistence;

// EF Core 10 commits each migration. Preflight the whole Down plan so a forward-only
// migration can reject the request before an earlier Down step changes data or history.
#pragma warning disable EF1001
internal sealed class PreflightNpgsqlMigrator(
    IMigrationsAssembly migrationsAssembly,
    IHistoryRepository historyRepository,
    IDatabaseCreator databaseCreator,
    IMigrationsSqlGenerator migrationsSqlGenerator,
    IRawSqlCommandBuilder rawSqlCommandBuilder,
    IMigrationCommandExecutor migrationCommandExecutor,
    IRelationalConnection connection,
    ISqlGenerationHelper sqlGenerationHelper,
    ICurrentDbContext currentContext,
    IModelRuntimeInitializer modelRuntimeInitializer,
    IDiagnosticsLogger<DbLoggerCategory.Migrations> logger,
    IRelationalCommandDiagnosticsLogger commandLogger,
    IDatabaseProvider databaseProvider,
    IMigrationsModelDiffer migrationsModelDiffer,
    IDesignTimeModel designTimeModel,
    IDbContextOptions contextOptions,
    IExecutionStrategy executionStrategy)
    : NpgsqlMigrator(migrationsAssembly, historyRepository, databaseCreator, migrationsSqlGenerator,
        rawSqlCommandBuilder, migrationCommandExecutor, connection, sqlGenerationHelper, currentContext,
        modelRuntimeInitializer, logger, commandLogger, databaseProvider, migrationsModelDiffer,
        designTimeModel, contextOptions, executionStrategy)
{
    protected override void PopulateMigrations(IEnumerable<string> appliedMigrationEntries, string? targetMigration,
        out MigratorData parameters)
    {
        base.PopulateMigrations(appliedMigrationEntries, targetMigration, out parameters);
        foreach (var migration in parameters.RevertedMigrations)
        {
            _ = migration.DownOperations;
        }
    }
}
#pragma warning restore EF1001
