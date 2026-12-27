using System.Net;
using System.Net.Mail;
using System.Net.Sockets;
using System.Text;
using AgriVision.Infrastructure.Authentication;
using Microsoft.Extensions.Configuration;

namespace AgriVision.UnitTests.Services;

public class SmtpAccountEmailSenderTests
{
    [Theory]
    [InlineData("resend", "resend")]
    [InlineData(" resend ", "resend")]
    [InlineData(null, "sender@example.com")]
    [InlineData("", "sender@example.com")]
    [InlineData("   ", "sender@example.com")]
    public async Task SendAsync_UsesSmtpLoginWithoutChangingSender(string? username, string expectedLogin)
    {
        using var listener = new TcpListener(IPAddress.Loopback, 0);
        listener.Start();
        using var deadline = new CancellationTokenSource(TimeSpan.FromSeconds(10));
        var token = deadline.Token;
        var configuration = new ConfigurationBuilder().AddInMemoryCollection(new Dictionary<string, string?>
        {
            ["Smtp:Host"] = "127.0.0.1",
            ["Smtp:Port"] = ((IPEndPoint)listener.LocalEndpoint).Port.ToString(),
            ["Smtp:EnableSsl"] = "false",
            ["Smtp:Sender"] = "sender@example.com",
            ["Smtp:Username"] = username,
            ["Smtp:Password"] = "synthetic-password"
        }).Build();
        var send = new SmtpAccountEmailSender(configuration).SendAsync(
            "recipient@example.com", "Synthetic test", "No external email", token);

        using var connection = await listener.AcceptTcpClientAsync(token);
        await using var stream = connection.GetStream();
        using var reader = new StreamReader(stream, Encoding.ASCII, leaveOpen: true);
        await using var writer = new StreamWriter(stream, Encoding.ASCII, leaveOpen: true)
        {
            NewLine = "\r\n",
            AutoFlush = true
        };
        await writer.WriteLineAsync("220 localhost SMTP test");
        Assert.StartsWith("EHLO ", await reader.ReadLineAsync(token));
        await writer.WriteLineAsync("250-localhost\r\n250 AUTH LOGIN");
        var login = await reader.ReadLineAsync(token);
        await writer.WriteLineAsync("334 UGFzc3dvcmQ6");
        await reader.ReadLineAsync(token);
        await writer.WriteLineAsync("235 Authenticated");
        var envelope = await reader.ReadLineAsync(token);
        // Stop at MAIL FROM so no message leaves the test.
        await writer.WriteLineAsync("550 Test complete");
        await Assert.ThrowsAsync<SmtpException>(() => send);

        const string prefix = "AUTH LOGIN ";
        Assert.NotNull(login);
        Assert.StartsWith(prefix, login, StringComparison.OrdinalIgnoreCase);
        Assert.Equal(expectedLogin, Encoding.ASCII.GetString(Convert.FromBase64String(login[prefix.Length..])));
        Assert.Equal("MAIL FROM:<sender@example.com>", envelope);
    }

    [Fact]
    public async Task SendAsync_ShouldWaitForSlowServerAndStillRequireStartTls()
    {
        using var listener = new TcpListener(IPAddress.Loopback, 0);
        listener.Start();
        var port = ((IPEndPoint)listener.LocalEndpoint).Port;
        using var deadline = new CancellationTokenSource(TimeSpan.FromSeconds(15));
        var server = RespondWithoutTlsAsync(listener, deadline.Token);
        var configuration = new ConfigurationBuilder().AddInMemoryCollection(new Dictionary<string, string?>
        {
            ["Smtp:Host"] = "127.0.0.1",
            ["Smtp:Port"] = port.ToString(),
            ["Smtp:Sender"] = "sender@example.com",
            ["Smtp:Password"] = "synthetic-password"
        }).Build();
        var sender = new SmtpAccountEmailSender(configuration);

        // A slow EHLO must reach the TLS requirement instead of the old five-second cancellation.
        await Assert.ThrowsAsync<SmtpException>(() => sender.SendAsync(
            "recipient@example.com", "Synthetic test", "No external email", deadline.Token));
        await server;
    }

    private static async Task RespondWithoutTlsAsync(TcpListener listener, CancellationToken cancellationToken)
    {
        using var connection = await listener.AcceptTcpClientAsync(cancellationToken);
        await using var stream = connection.GetStream();
        using var reader = new StreamReader(stream, Encoding.ASCII, leaveOpen: true);
        await using var writer = new StreamWriter(stream, Encoding.ASCII, leaveOpen: true)
        {
            NewLine = "\r\n",
            AutoFlush = true
        };
        await writer.WriteLineAsync("220 localhost SMTP test");
        Assert.StartsWith("EHLO ", await reader.ReadLineAsync(cancellationToken));
        await Task.Delay(TimeSpan.FromSeconds(6), cancellationToken);
        await writer.WriteLineAsync("250 localhost");
    }
}
