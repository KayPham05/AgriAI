using AgriVision.Application.Services.Implementations;
using AgriVision.Application.Services.Interfaces;
using FluentValidation;
using Microsoft.Extensions.DependencyInjection;

namespace AgriVision.Application;

public static class DependencyInjection
{
    public static IServiceCollection AddApplicationServices(this IServiceCollection services)
    {
        // Register Application Services
        services.AddSingleton<UnknownEmailLockoutStore>();
        services.AddScoped<IAuthService, AuthService>();
        services.AddScoped<IUserService, UserService>();
        services.AddScoped<IUserAvatarService, UserAvatarService>();
        services.AddScoped<IPlantService, PlantService>();
        services.AddScoped<IDiseaseService, DiseaseService>();
        services.AddScoped<IPredictionService, PredictionService>();
        services.AddScoped<IAdminUserService, AdminUserService>();
        services.AddScoped<IAgriculturalProfileService, AgriculturalProfileService>();
        services.AddScoped<IMedicineService, MedicineService>();
        services.AddScoped<IKnowledgeDocumentService, KnowledgeDocumentService>();
        services.AddScoped<IPlantDiseaseCatalogService, PlantDiseaseCatalogService>();

        // Register FluentValidation Validators
        services.AddValidatorsFromAssembly(typeof(DependencyInjection).Assembly);

        return services;
    }
}
