using System.Net;
using System.Globalization;
using AgriVision.Application.Common.Interfaces.Authentication;
using System.Text.Json;
using AgriVision.Application.Common;
using AgriVision.Infrastructure.Services;
using Microsoft.EntityFrameworkCore;
using Npgsql;

namespace AgriVision.API.Middleware;

public class GlobalExceptionMiddleware
{
    private readonly RequestDelegate _next;
    private readonly ILogger<GlobalExceptionMiddleware> _logger;

    public GlobalExceptionMiddleware(RequestDelegate next, ILogger<GlobalExceptionMiddleware> logger)
    {
        _next = next;
        _logger = logger;
    }

    public async Task InvokeAsync(HttpContext context)
    {
        try
        {
            await _next(context);
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "An unhandled exception occurred during request processing.");
            await HandleExceptionAsync(context, ex);
        }
    }

    private static Task HandleExceptionAsync(HttpContext context, Exception exception)
    {
        context.Response.ContentType = "application/json";

        // EF may wrap a connection failure, including a lost COMMIT acknowledgement.
        var databaseUnavailable = exception is NpgsqlException { IsTransient: true }
            or InvalidOperationException { InnerException: NpgsqlException { IsTransient: true } }
            or DbUpdateException { InnerException: NpgsqlException { IsTransient: true } };
        var statusCode = exception switch
        {
            _ when databaseUnavailable => HttpStatusCode.ServiceUnavailable,
            UnsupportedSpeciesException => HttpStatusCode.UnprocessableEntity,
            InvalidAiResponseException => HttpStatusCode.BadGateway,
            DbUpdateException { InnerException: PostgresException { SqlState: "23505", ConstraintName: "ix_plants_name" or "ix_diseases_name" } } => HttpStatusCode.BadRequest,
            AiServiceException aiServiceException => aiServiceException.StatusCode,
            ImageStorageException => HttpStatusCode.ServiceUnavailable,
            KeyNotFoundException => HttpStatusCode.NotFound,
            LoginLockedException or LoginThrottledException => HttpStatusCode.TooManyRequests,
            UnauthorizedAccessException => HttpStatusCode.Unauthorized,
            ArgumentException or InvalidOperationException => HttpStatusCode.BadRequest,
            FluentValidation.ValidationException => HttpStatusCode.BadRequest,
            _ => HttpStatusCode.InternalServerError
        };

        context.Response.StatusCode = (int)statusCode;

        object response;
        if (exception is LoginLockedException locked)
        {
            context.Response.Headers.RetryAfter = locked.RetryAfterSeconds.ToString(CultureInfo.InvariantCulture);
            response = new { StatusCode = (int)statusCode, Message = locked.Message,
                Code = "LOGIN_LOCKED", RetryAfterSeconds = locked.RetryAfterSeconds };
        }
        else if (exception is LoginThrottledException throttled)
        {
            context.Response.Headers.RetryAfter = throttled.RetryAfterSeconds.ToString(CultureInfo.InvariantCulture);
            response = new { StatusCode = (int)statusCode, Message = throttled.Message, Code = "LOGIN_RATE_LIMITED" };
        }
        else if (exception is UnsupportedSpeciesException)
        {
            response = new { StatusCode = (int)statusCode, Message = exception.Message, Code = UnsupportedSpeciesException.Code };
        }
        else if (exception is FluentValidation.ValidationException valEx)
        {
            var errors = valEx.Errors.Select(e => new { Field = e.PropertyName, Error = e.ErrorMessage });
            response = new { StatusCode = (int)statusCode, Message = "Validation failed", Errors = errors };
        }
        else
        {
            var message = databaseUnavailable
                ? "Database temporarily unavailable. Check the current state before retrying."
                : exception is DbUpdateException && statusCode == HttpStatusCode.BadRequest
                ? "A record with that name already exists."
                : statusCode == HttpStatusCode.InternalServerError
                    ? "An unexpected error occurred. Please try again later."
                    : exception.Message;
            response = new { StatusCode = (int)statusCode, Message = message };
        }

        var jsonOptions = new JsonSerializerOptions { PropertyNamingPolicy = JsonNamingPolicy.CamelCase };
        return context.Response.WriteAsync(JsonSerializer.Serialize(response, jsonOptions));
    }
}
