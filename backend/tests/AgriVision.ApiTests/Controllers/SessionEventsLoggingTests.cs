using System.Collections.Concurrent;
using System.Net;
using System.Net.WebSockets;
using AgriVision.ApiTests.Helpers;
using AgriVision.TestSupport;
using FluentAssertions;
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

    // TestServer supplies its own WebSocket feature, so only real Kestrel exposes the 401 on the query token.
    [Fact]
    public async Task Kestrel_WebSocketQueryToken_ConnectsOnlyForActiveSessionAndNeverLogsToken()
    {
        await using var kestrel = new KestrelFactory();
        await kestrel.InitializeAsync();
        var logs = new LogCapture();
        using var app = kestrel.WithWebHostBuilder(builder =>
        {
            builder.UseSetting("Logging:LogLevel:Microsoft.AspNetCore", "Information");
            builder.ConfigureLogging(logging => logging.ClearProviders().AddProvider(logs));
        });
        using var bootstrap = app.CreateClient();
        using var client = new HttpClient { BaseAddress = kestrel.Address, Timeout = TimeSpan.FromSeconds(30) };
        var auth = await ApiTestClient.Register(client);
        var token = Uri.EscapeDataString(auth.Token);
        var socketUrl = new UriBuilder(kestrel.Address) { Scheme = "ws", Path = "/api/session-events" }.Uri;
        using var timeout = new CancellationTokenSource(TimeSpan.FromSeconds(30));

        async Task<int?> Connect(string query)
        {
            using var socket = new ClientWebSocket();
            socket.Options.CollectHttpResponseDetails = true;
            try
            {
                await socket.ConnectAsync(new Uri(socketUrl + query), timeout.Token);
                await socket.CloseAsync(WebSocketCloseStatus.NormalClosure, "", timeout.Token);
                return 101;
            }
            catch (WebSocketException) { return (int?)socket.HttpStatusCode; }
        }

        (await Connect("")).Should().Be(401);
        (await Connect("?access_token=not-a-jwt")).Should().Be(401);
        (await Connect($"?access_token={token}")).Should().Be(101);
        // Reconnecting with the same token keeps working while the session is active.
        (await Connect($"?access_token={token}")).Should().Be(101);

        // The query token is accepted only for the WebSocket upgrade, not for ordinary requests.
        using var anonymous = new HttpClient { BaseAddress = kestrel.Address };
        (await anonymous.GetAsync($"/api/auth/me?access_token={token}")).StatusCode.Should().Be(HttpStatusCode.Unauthorized);
        (await anonymous.GetAsync($"/api/session-events?access_token={token}")).StatusCode.Should().Be(HttpStatusCode.Unauthorized);

        (await client.PostAsync("/api/auth/logout", null)).StatusCode.Should().Be(HttpStatusCode.NoContent);
        (await Connect($"?access_token={token}")).Should().Be(401);

        logs.Messages.Should().NotContain(message =>
            message.Contains("access_token=", StringComparison.OrdinalIgnoreCase) ||
            message.Contains(auth.Token, StringComparison.Ordinal));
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
