using System.Net;
using AgriVision.TestSupport;
using Microsoft.AspNetCore.Hosting;

namespace AgriVision.ApiTests.Controllers;

public class TrustedForwardersTests(AgriVisionFactory fixture) : IClassFixture<AgriVisionFactory>
{
    [Theory]
    [InlineData("172.30.61.10", "192.0.2.99, 198.51.100.17, 172.30.60.10", "198.51.100.17")]
    [InlineData("172.30.61.10", "192.0.2.99, 198.51.100.17", "198.51.100.17")]
    [InlineData("172.30.61.42", "192.0.2.99, 198.51.100.17, 172.30.60.10", "172.30.61.42")]
    public async Task Request_UsesClientIpOnlyThroughTheConfiguredProxyChain(string peer, string forwardedFor, string expected)
    {
        using var app = fixture.WithWebHostBuilder(builder =>
        {
            builder.UseSetting("TrustedForwarders:KnownProxies:0", "172.30.61.10");
            builder.UseSetting("TrustedForwarders:KnownProxies:1", "172.30.60.10");
        });

        var response = await app.Server.SendAsync(context =>
        {
            context.Connection.RemoteIpAddress = IPAddress.Parse(peer);
            context.Request.Path = "/";
            context.Request.Headers["X-Forwarded-For"] = forwardedFor;
            context.Response.OnStarting(() =>
            {
                context.Response.Headers["X-Test-Client-Ip"] = context.Connection.RemoteIpAddress!.ToString();
                return Task.CompletedTask;
            });
        });

        Assert.Equal(expected, response.Response.Headers["X-Test-Client-Ip"].ToString());
    }

    [Fact]
    public async Task Request_IgnoresBlankProxyAndTrustsOnlyOneHop()
    {
        using var app = fixture.WithWebHostBuilder(builder =>
        {
            builder.UseSetting("TrustedForwarders:KnownProxies:0", "172.30.61.10");
            builder.UseSetting("TrustedForwarders:KnownProxies:1", " ");
        });

        var response = await app.Server.SendAsync(context =>
        {
            context.Connection.RemoteIpAddress = IPAddress.Parse("172.30.61.10");
            context.Request.Path = "/";
            context.Request.Headers["X-Forwarded-For"] = "192.0.2.99, 198.51.100.17";
            context.Response.OnStarting(() =>
            {
                context.Response.Headers["X-Test-Client-Ip"] = context.Connection.RemoteIpAddress!.ToString();
                return Task.CompletedTask;
            });
        });

        Assert.Equal("198.51.100.17", response.Response.Headers["X-Test-Client-Ip"].ToString());
    }
}
