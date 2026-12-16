using AgriVision.Application.Common.Interfaces.Persistence;
using AgriVision.Application.DTOs.Prediction;
using AgriVision.Application.Services.Interfaces;
using AgriVision.Domain.Entities;
using Microsoft.EntityFrameworkCore;

namespace AgriVision.Infrastructure.Persistence.Repositories;

public class PredictionRepository : IPredictionRepository
{
    private readonly AppDbContext _context;
    private readonly ImageDeletionTarget _target;
    private readonly IDataChangePublisher? _dataChanges;

    public PredictionRepository(AppDbContext context, ImageDeletionTarget target, IDataChangePublisher? dataChanges = null)
    {
        _context = context;
        _target = target;
        _dataChanges = dataChanges;
    }

    public async Task<Prediction?> GetByIdAsync(Guid id, CancellationToken cancellationToken = default)
    {
        return await _context.Predictions
            .Include(p => p.Images)
            .Include(p => p.User)
            .Include(p => p.PredictedPlantDisease)
                .ThenInclude(pd => pd.Plant)
            .Include(p => p.PredictedPlantDisease)
                .ThenInclude(pd => pd.Disease)
            .Include(p => p.PredictionDetails)
                .ThenInclude(pd => pd.PlantDisease)
                    .ThenInclude(pd => pd.Plant)
            .Include(p => p.PredictionDetails)
                .ThenInclude(pd => pd.PlantDisease)
                    .ThenInclude(pd => pd.Disease)
            .FirstOrDefaultAsync(p => p.Id == id, cancellationToken);
    }

    public async Task<IEnumerable<Prediction>> GetByUserIdAsync(Guid userId, int pageNumber = 1, int pageSize = 10, CancellationToken cancellationToken = default)
    {
        return await _context.Predictions
            .Include(p => p.Images)
            .Include(p => p.PredictedPlantDisease)
                .ThenInclude(pd => pd.Plant)
            .Include(p => p.PredictedPlantDisease)
                .ThenInclude(pd => pd.Disease)
            .Include(p => p.PredictionDetails)
                .ThenInclude(pd => pd.PlantDisease)
            .Where(p => p.UserId == userId)
            .OrderByDescending(p => p.CreatedAt)
            .Skip((pageNumber - 1) * pageSize)
            .Take(pageSize)
            .ToListAsync(cancellationToken);
    }

    public async Task<int> GetCountByUserIdAsync(Guid userId, CancellationToken cancellationToken = default)
    {
        return await _context.Predictions.CountAsync(p => p.UserId == userId, cancellationToken);
    }

    public async Task<(IEnumerable<Prediction> Items, int TotalCount)> GetFilteredByUserIdAsync(
        Guid userId,
        PredictionFilterParams filterParams,
        CancellationToken cancellationToken = default)
    {
        var query = _context.Predictions
            .AsNoTracking()
            .Where(p => p.UserId == userId);

        if (filterParams.AgriculturalProfileId.HasValue)
        {
            query = query.Where(p => p.AgriculturalProfileId == filterParams.AgriculturalProfileId.Value);
        }

        if (filterParams.PlantId.HasValue)
        {
            query = query.Where(p => p.PredictedPlantDisease.PlantId == filterParams.PlantId.Value);
        }

        if (filterParams.DiseaseId.HasValue)
        {
            query = query.Where(p => p.PredictedPlantDisease.DiseaseId == filterParams.DiseaseId.Value);
        }

        if (filterParams.FromDate.HasValue)
        {
            var fromDate = ToUtc(filterParams.FromDate.Value);
            query = query.Where(p => p.CreatedAt >= fromDate);
        }

        if (filterParams.ToDate.HasValue)
        {
            var toDate = ToUtc(filterParams.ToDate.Value);
            query = query.Where(p => p.CreatedAt <= toDate);
        }

        var totalCount = await query.CountAsync(cancellationToken);

        var pageNumber = filterParams.PageNumber < 1 ? 1 : filterParams.PageNumber;
        var pageSize = filterParams.PageSize < 1 ? 10 : filterParams.PageSize;

        var items = await query
            .Include(p => p.Images)
            .Include(p => p.PredictedPlantDisease)
                .ThenInclude(pd => pd.Plant)
            .Include(p => p.PredictedPlantDisease)
                .ThenInclude(pd => pd.Disease)
            .Include(p => p.PredictionDetails)
                .ThenInclude(pd => pd.PlantDisease)
            .OrderByDescending(p => p.CreatedAt)
            .ThenByDescending(p => p.Id)
            .Skip((pageNumber - 1) * pageSize)
            .Take(pageSize)
            .ToListAsync(cancellationToken);

        return (items, totalCount);
    }

    private static DateTime ToUtc(DateTime dt) => dt.Kind switch
    {
        DateTimeKind.Utc => dt,
        DateTimeKind.Local => dt.ToUniversalTime(),
        _ => DateTime.SpecifyKind(dt, DateTimeKind.Utc)
    };

    public async Task<bool> RemoveProfileAsync(Guid id, Guid userId, Guid profileId, CancellationToken cancellationToken = default)
    {
        var affected = await _context.Predictions
            .Where(p => p.Id == id && p.UserId == userId && p.AgriculturalProfileId == profileId &&
                _context.AgriculturalProfiles.Any(profile => profile.Id == profileId && profile.UserId == userId))
            .ExecuteUpdateAsync(setters => setters.SetProperty(p => p.AgriculturalProfileId, (Guid?)null), cancellationToken);
        if (affected == 1 && _dataChanges is not null)
            await _dataChanges.PublishUserChangesAsync(userId, [DataChangeScopes.Predictions, DataChangeScopes.Profiles]);
        return affected == 1;
    }

    public async Task<bool> AssignProfileAsync(Guid id, Guid userId, Guid profileId, CancellationToken cancellationToken = default)
    {
        // Check both owners in the update, including when a profile is deleted during selection.
        var affected = await _context.Predictions
            .Where(p => p.Id == id && p.UserId == userId &&
                (p.AgriculturalProfileId == null || p.AgriculturalProfileId == profileId) &&
                _context.AgriculturalProfiles.Any(profile => profile.Id == profileId && profile.UserId == userId))
            .ExecuteUpdateAsync(setters => setters.SetProperty(p => p.AgriculturalProfileId, (Guid?)profileId), cancellationToken);
        if (affected == 1 && _dataChanges is not null)
            await _dataChanges.PublishUserChangesAsync(userId, [DataChangeScopes.Predictions, DataChangeScopes.Profiles]);
        return affected == 1;
    }

    public async Task AddAsync(Prediction prediction, CancellationToken cancellationToken = default)
    {
        await _context.Predictions.AddAsync(prediction, cancellationToken);
        await _context.SaveChangesAsync(cancellationToken);
    }

    public Task DeleteAsync(Prediction prediction, CancellationToken cancellationToken = default) =>
        PredictionImageDeletion.DeleteHistoryAsync(_context, _target, prediction, cancellationToken);
}
