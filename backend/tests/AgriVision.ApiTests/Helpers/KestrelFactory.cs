using AgriVision.TestSupport;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Hosting.Server;
using Microsoft.AspNetCore.Hosting.Server.Features;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;

namespace AgriVision.ApiTests.Helpers;

// .NET 9 WebApplicationFactory requires TestServer for its own client. Keep that
// host for compatibility and expose a separately owned real Kestrel host.
internal sealed class KestrelFactory : AgriVisionFactory
{
    private static readonly TimeSpan StartupTimeout = TimeSpan.FromSeconds(60);
    private IHost? _realHost;
    public Uri Address { get; private set; } = null!;
    protected override IHost CreateHost(IHostBuilder builder)
    {
        var testHost = builder.Build();
        try
        {
            builder.ConfigureWebHost(web => web.UseKestrel().UseUrls("http://127.0.0.1:0"));
            _realHost = builder.Build();
            _realHost.Start();
            WaitUntilStarted(_realHost, "Kestrel");
            Address = new Uri(_realHost.Services.GetRequiredService<IServer>().Features.Get<IServerAddressesFeature>()!.Addresses.Single());
            testHost.Start();
            WaitUntilStarted(testHost, "TestServer");
        }
        catch
        {
            // The factory never receives testHost, so stop it here before reporting the failure.
            // _realHost is released by DisposeAsync.
            StopAndDispose(testHost);
            throw;
        }
        return testHost;
    }

    // Both hosts come from one deferred builder that shares a single start signal, so
    // testHost.Start() can return as soon as the Kestrel host has started, before the
    // TestServer host is ready. Wait for each host's own lifetime event before using it.
    private static void WaitUntilStarted(IHost host, string name)
    {
        var started = host.Services.GetRequiredService<IHostApplicationLifetime>().ApplicationStarted;
        if (!started.WaitHandle.WaitOne(StartupTimeout))
            throw new TimeoutException($"{name} host did not start within {StartupTimeout.TotalSeconds:0} s.");
    }

    private static void StopAndDispose(IHost host)
    {
        using var timeout = new CancellationTokenSource(TimeSpan.FromSeconds(10));
        // Swallow cleanup errors so the startup failure stays the reported error.
        try { host.StopAsync(timeout.Token).GetAwaiter().GetResult(); }
        catch (Exception) { }
        try { host.Dispose(); }
        catch (Exception) { }
    }
    public override async Task DisposeAsync()
    {
        try
        {
            if (_realHost != null)
            {
                using var timeout = new CancellationTokenSource(TimeSpan.FromSeconds(10));
                try { await _realHost.StopAsync(timeout.Token); }
                finally { _realHost.Dispose(); _realHost = null; }
            }
        }
        finally { await base.DisposeAsync(); }
    }
    protected override void Dispose(bool disposing)
    {
        if (disposing) _realHost?.Dispose();
        base.Dispose(disposing);
    }
}
