using System.Collections.Concurrent;
using System.Net.WebSockets;
using AgriVision.ApiTests.Helpers;
using AgriVision.TestSupport;
using Microsoft.AspNetCore.Hosting;
using Microsoft.Extensions.Logging;

namespace AgriVision.ApiTests.Controllers;

public class SessionEventsLoggingTests(AgriVisionFactory fixture) : IClassFixture<AgriVisionFactory>
{
    [Fact]
    public async Task AuthenticatedWebSocket_DoesNotLogAccessToken()
    {
        var logs = new LogCapture();
        using var app = fixture.WithWebHostBuilder(builder =>
        {
            builder.UseSetting("Logging:LogLevel:Microsoft.AspNetCore", "Information");
            builder.ConfigureLogging(logging => logging.ClearProviders().AddProvider(logs));
        });
        using var client = app.CreateClient();
        var auth = await ApiTestClient.Register(client);
        var websocket = app.Server.CreateWebSocketClient();
        var address = new Uri($"ws://localhost/api/session-events?access_token={Uri.EscapeDataString(auth.Token)}");

        using var timeout = new CancellationTokenSource(TimeSpan.FromSeconds(15));
        using var connection = await websocket.ConnectAsync(address, timeout.Token);
        Assert.Equal(WebSocketState.Open, connection.State);
        await connection.CloseAsync(WebSocketCloseStatus.NormalClosure, "", timeout.Token);

        Assert.False(logs.Messages.Any(message =>
            message.Contains("access_token=", StringComparison.OrdinalIgnoreCase) ||
            message.Contains(auth.Token, StringComparison.Ordinal)),
            "The backend logged the SignalR access token or its query parameter.");
    }

    private sealed class LogCapture : ILoggerProvider
    {
        public ConcurrentQueue<string> Messages { get; } = new();

        public ILogger CreateLogger(string categoryName) => new CaptureLogger(Messages);

        public void Dispose() { }

        private sealed class CaptureLogger(ConcurrentQueue<string> messages) : ILogger
        {
            public IDisposable? BeginScope<TState>(TState state) where TState : notnull => null;

            public bool IsEnabled(LogLevel logLevel) => true;

            public void Log<TState>(LogLevel logLevel, EventId eventId, TState state,
                Exception? exception, Func<TState, Exception?, string> formatter)
            {
                messages.Enqueue(formatter(state, exception));
            }
        }
    }
}
