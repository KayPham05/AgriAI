using System.IdentityModel.Tokens.Jwt;
using System.Net;
using System.Security.Claims;
using System.Text;
using System.Threading.RateLimiting;
using AgriVision.API.Middleware;
using AgriVision.API.Hubs;
using AgriVision.Application.Services.Interfaces;
using Microsoft.AspNetCore.Http.Connections;
using Microsoft.AspNetCore.HttpOverrides;
using AgriVision.Application;
using AgriVision.Infrastructure;
using AgriVision.Infrastructure.Persistence;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.EntityFrameworkCore;
using Microsoft.IdentityModel.Tokens;
using Microsoft.OpenApi.Models;

var migrateOnly = args.SequenceEqual(new[] { "--migrate" });
var processDeletionsOnly = args.SequenceEqual(new[] { "--process-image-deletions" });
var expireImagesOnly = args.SequenceEqual(new[] { "--expire-images" });
var migrateCatalogImagesOnly = args.SequenceEqual(new[] { "--migrate-catalog-images" });
var importCatalogContent = args.Length > 0 && args[0] == CatalogContentImport.Command;
CatalogContentImportOptions? importOptions = null;
if (importCatalogContent && !CatalogContentImport.TryParseArguments(args, out importOptions, out var importSyntaxError))
{
    Console.Error.WriteLine(importSyntaxError);
    Environment.ExitCode = 2;
    return;
}
var builder = WebApplication.CreateBuilder(migrateOnly || processDeletionsOnly || expireImagesOnly || migrateCatalogImagesOnly || importCatalogContent ? Array.Empty<string>() : args);

// The Windows Event Log provider can require elevated permissions and must not
// turn ordinary application warnings into request failures during local runs.
builder.Logging.ClearProviders();
builder.Logging.AddConsole();
builder.Logging.AddDebug();
// Hosting request diagnostics can include SignalR access tokens from the query string.
builder.Logging.AddFilter("Microsoft.AspNetCore.Hosting", LogLevel.Warning);

// A blank entry drops that proxy (e.g. ForwardLimit 1 on staging) instead of failing startup.
var trustedForwarders = (builder.Configuration.GetSection("TrustedForwarders:KnownProxies").Get<string[]>() ?? [])
    .Where(proxy => !string.IsNullOrWhiteSpace(proxy))
    .ToArray();
if (trustedForwarders.Length > 0)
{
    builder.Services.Configure<ForwardedHeadersOptions>(options =>
    {
        options.ForwardedHeaders = ForwardedHeaders.XForwardedFor | ForwardedHeaders.XForwardedProto;
        options.KnownIPNetworks.Clear();
        options.KnownProxies.Clear();
        options.ForwardLimit = trustedForwarders.Length;
        foreach (var proxy in trustedForwarders)
        {
            options.KnownProxies.Add(IPAddress.Parse(proxy));
        }
    });
}

// 1. Add Application & Infrastructure Services
builder.Services.AddApplicationServices();
builder.Services.AddInfrastructureServices(builder.Configuration);

// 2. Configure Controllers & CORS
builder.Services.AddControllers(options => options.Filters.Add<RequestValidationFilter>());
builder.Services.AddSignalR();
builder.Services.AddSingleton<ISessionNoticePublisher, SessionNoticePublisher>();
builder.Services.AddSingleton<IDataChangePublisher, DataChangePublisher>();
builder.Services.AddRateLimiter(options =>
{
    options.RejectionStatusCode = StatusCodes.Status429TooManyRequests;
    var accountChallengeLimit = builder.Configuration.GetValue("TrafficLimits:AccountChallengesPerMinute", 20);
    if (builder.Environment.IsEnvironment("Testing"))
        accountChallengeLimit = Math.Max(accountChallengeLimit, 10_000);
    options.AddPolicy("account-challenges", context => RateLimitPartition.GetFixedWindowLimiter(
        context.Connection.RemoteIpAddress?.ToString() ?? "unknown",
        _ => new FixedWindowRateLimiterOptions
        {
            PermitLimit = accountChallengeLimit,
            Window = TimeSpan.FromMinutes(1)
        }));
});
builder.Services.AddCors(options =>
{
    var configuredOrigins = builder.Configuration.GetValue<string>("Cors:AllowedOrigins")?
        .Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries)
        .Where(origin => Uri.TryCreate(origin, UriKind.Absolute, out var uri) &&
            (uri.Scheme == Uri.UriSchemeHttp || uri.Scheme == Uri.UriSchemeHttps))
        .Distinct(StringComparer.OrdinalIgnoreCase)
        .ToArray() ?? [];
    if (configuredOrigins.Length == 0)
        configuredOrigins = ["http://localhost:3000"];
    options.AddPolicy("Frontend", policy =>
    {
        policy.WithOrigins(configuredOrigins)
              .AllowAnyMethod()
              .AllowAnyHeader()
              .WithExposedHeaders("Retry-After");
    });
});

// 3. Configure JWT Authentication
var jwtSecret = builder.Configuration["JwtSettings:Secret"];
if (string.IsNullOrWhiteSpace(jwtSecret) || Encoding.UTF8.GetByteCount(jwtSecret) < 32)
{
    throw new InvalidOperationException("JwtSettings:Secret must be at least 32 UTF-8 bytes.");
}
var jwtIssuer = builder.Configuration["JwtSettings:Issuer"] ?? "AgriVisionAPI";
var jwtAudience = builder.Configuration["JwtSettings:Audience"] ?? "AgriVisionApp";

builder.Services.AddAuthentication(options =>
{
    options.DefaultAuthenticateScheme = JwtBearerDefaults.AuthenticationScheme;
    options.DefaultChallengeScheme = JwtBearerDefaults.AuthenticationScheme;
})
.AddJwtBearer(options =>
{
    options.TokenValidationParameters = new TokenValidationParameters
    {
        ValidateIssuer = true,
        ValidateAudience = true,
        ValidateLifetime = true,
        ValidateIssuerSigningKey = true,
        ValidIssuer = jwtIssuer,
        ValidAudience = jwtAudience,
        IssuerSigningKey = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(jwtSecret))
    };
    options.Events = new JwtBearerEvents
    {
        OnMessageReceived = context =>
        {
            if (context.HttpContext.WebSockets.IsWebSocketRequest &&
                context.Request.Path == "/api/session-events")
            {
                var token = context.Request.Query["access_token"];
                if (!string.IsNullOrEmpty(token)) context.Token = token;
            }
            return Task.CompletedTask;
        },
        OnTokenValidated = async context =>
        {
            var db = context.HttpContext.RequestServices.GetRequiredService<AppDbContext>();
            var userIdClaim = context.Principal?.FindFirst(ClaimTypes.NameIdentifier)?.Value
                           ?? context.Principal?.FindFirst(JwtRegisteredClaimNames.Sub)?.Value;

            if (!Guid.TryParse(userIdClaim, out var userId))
            {
                context.Fail("Invalid user identifier in token.");
                return;
            }

            var user = await db.Users.AsNoTracking().FirstOrDefaultAsync(u => u.Id == userId);
            if (user == null || !user.IsActive)
            {
                if (user != null)
                    context.HttpContext.Items["SessionIssue"] = SessionNotice.Locked(user.LockReason);
                context.Fail("User account does not exist or has been deactivated.");
                return;
            }

            var tokenRole = context.Principal?.FindFirst(ClaimTypes.Role)?.Value;
            if (!string.IsNullOrEmpty(tokenRole) && tokenRole != user.Role)
            {
                context.Fail("User role has been changed.");
                return;
            }

            var sidClaim = context.Principal?.FindFirst("sid")?.Value;
            if (!Guid.TryParse(sidClaim, out var sessionId))
            {
                context.Fail("Token is missing a valid session identifier (sid). Please log in again.");
                return;
            }

            var session = await db.UserSessions.AsNoTracking()
                .FirstOrDefaultAsync(s => s.Id == sessionId && s.UserId == userId);
            if (session == null || session.RevokedAt != null || session.ExpiresAt <= DateTime.UtcNow)
            {
                if (session?.RevokedAt != null && session.RevocationReason != null)
                    context.HttpContext.Items["SessionIssue"] = SessionNotice.Revoked(session.RevocationReason);
                context.Fail("User session has been revoked or expired. Please log in again.");
                return;
            }
        },
        OnChallenge = async context =>
        {
            if (context.HttpContext.Items.TryGetValue("SessionIssue", out var issue))
            {
                context.HandleResponse();
                context.Response.StatusCode = StatusCodes.Status401Unauthorized;
                context.Response.Headers.CacheControl = "no-store";
                context.Response.Headers.WWWAuthenticate = "Bearer";
                await context.Response.WriteAsJsonAsync(issue);
            }
        }
    };
});

builder.Services.AddAuthorization();
builder.Services.AddStorageTrafficLimits(builder.Configuration);

// 4. Configure Swagger / OpenAPI with JWT Support
builder.Services.AddEndpointsApiExplorer();
builder.Services.AddSwaggerGen(c =>
{
    c.SwaggerDoc("v1", new OpenApiInfo
    {
        Title = "AgriVision AI API",
        Version = "v1",
        Description = "ASP.NET Core Web API for AgriVision AI Plant Leaf Disease Classification."
    });

    c.AddSecurityDefinition("Bearer", new OpenApiSecurityScheme
    {
        Name = "Authorization",
        Type = SecuritySchemeType.ApiKey,
        Scheme = "Bearer",
        BearerFormat = "JWT",
        In = ParameterLocation.Header,
        Description = "Enter 'Bearer' [space] and then your valid JWT token.\r\n\r\nExample: \"Bearer eyJhbGciOiJIUzI1Ni...\""
    });

    c.AddSecurityRequirement(new OpenApiSecurityRequirement
    {
        {
            new OpenApiSecurityScheme
            {
                Reference = new OpenApiReference
            {
                Type = ReferenceType.SecurityScheme,
                Id = "Bearer"
            }
        },
        Array.Empty<string>()
        }
    });
});

var app = builder.Build();

// The same published image applies migrations only when explicitly requested.
if (migrateOnly)
{
    await using var migrationScope = app.Services.CreateAsyncScope();
    var database = migrationScope.ServiceProvider.GetRequiredService<AppDbContext>();
    await database.Database.MigrateAsync();
    await DbInitializer.SeedAsync(migrationScope.ServiceProvider);
    app.Logger.LogInformation("Database migrations completed. No HTTP server was started.");
    await app.DisposeAsync();
    return;
}

if (migrateCatalogImagesOnly)
{
    Environment.ExitCode = await CatalogImageMigration.RunAsync(app.Services);
    await app.DisposeAsync();
    return;
}

if (importCatalogContent)
{
    Environment.ExitCode = await CatalogContentImport.RunAsync(app.Services, importOptions!, Console.Out, Console.Error);
    await app.DisposeAsync();
    return;
}

if (expireImagesOnly || processDeletionsOnly)
{
    Environment.ExitCode = processDeletionsOnly
        ? await ImageDeletionWorker.RunAsync(app.Services)
        : await ImageExpiryCleanup.RunAsync(app.Services);
    await app.DisposeAsync();
    return;
}

if (trustedForwarders.Length > 0)
{
    app.UseForwardedHeaders();
}

// 5. Global Exception Middleware
app.UseMiddleware<GlobalExceptionMiddleware>();

// 6. HTTP Pipeline
if (app.Environment.IsDevelopment() || app.Configuration.GetValue<bool>("Swagger:Enabled"))
{
    app.UseSwagger();
    app.UseSwaggerUI(c => c.SwaggerEndpoint("/swagger/v1/swagger.json", "AgriVision AI API v1"));
}

app.UseHttpsRedirection();

app.UseRouting();
app.UseCors("Frontend");
// Kestrel exposes the WebSocket feature only after this middleware; JWT OnMessageReceived reads IsWebSocketRequest.
app.UseWebSockets();
app.UseAuthentication();
app.UseAuthorization();
app.UseRateLimiter();
app.UseRequestTimeouts();

app.MapGet("/", () => Results.Redirect("/swagger"));

app.MapControllers();
// Keep long polling for proxies that cannot upgrade to WebSockets.
app.MapHub<SessionEventsHub>("/api/session-events", options =>
{
    options.Transports = HttpTransportType.WebSockets | HttpTransportType.LongPolling;
    options.LongPolling.PollTimeout = TimeSpan.FromSeconds(20);
    options.CloseOnAuthenticationExpiration = true;
});

// Normal startup checks schema readiness without changing schema or seeding data.
using (var scope = app.Services.CreateScope())
{
    var database = scope.ServiceProvider.GetRequiredService<AppDbContext>();
    if ((await database.Database.GetPendingMigrationsAsync()).Any())
    {
        throw new InvalidOperationException(
            "Database migrations are pending. Run 'docker compose run --rm --no-deps backend --migrate' before starting the backend.");
    }
}

app.Run();

// Partial class for WebApplicationFactory in Integration Tests
public partial class Program { }
