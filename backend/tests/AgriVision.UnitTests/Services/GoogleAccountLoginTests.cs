using AgriVision.Infrastructure.Authentication;
using AgriVision.Infrastructure.Persistence;
using FluentAssertions;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;

namespace AgriVision.UnitTests.Services;

public class GoogleAccountLoginTests
{
    private static AppDbContext CreateUnusedContext() =>
        new(new DbContextOptionsBuilder<AppDbContext>().Options);

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData("   ")]
    public async Task AuthenticateAsync_WithoutConfiguredClientId_ThrowsUnauthorized(string? clientId)
    {
        var values = new Dictionary<string, string?>();
        if (clientId is not null)
            values["Google:ClientId"] = clientId;
        var config = new ConfigurationBuilder().AddInMemoryCollection(values).Build();
        var sut = new GoogleAccountLogin(CreateUnusedContext(), config);

        var act = () => sut.AuthenticateAsync("any-token", CancellationToken.None);

        (await act.Should().ThrowAsync<UnauthorizedAccessException>())
            .WithMessage("Đăng nhập Google chưa được cấu hình.");
    }

    [Theory]
    [InlineData("not-a-valid-jwt")]
    [InlineData("only.two")]
    public async Task AuthenticateAsync_WithMalformedJwt_ThrowsInvalidGoogleCredential(string credential)
    {
        var config = new ConfigurationBuilder()
            .AddInMemoryCollection(new Dictionary<string, string?> { ["Google:ClientId"] = "test-client-id.apps.googleusercontent.com" })
            .Build();
        var sut = new GoogleAccountLogin(CreateUnusedContext(), config);

        var act = () => sut.AuthenticateAsync(credential, CancellationToken.None);

        (await act.Should().ThrowAsync<UnauthorizedAccessException>())
            .WithMessage("Thông tin đăng nhập Google không hợp lệ.");
    }

    [Fact]
    public async Task AuthenticateAsync_WithEmptyCredential_ThrowsArgumentException()
    {
        var config = new ConfigurationBuilder()
            .AddInMemoryCollection(new Dictionary<string, string?> { ["Google:ClientId"] = "test-client-id.apps.googleusercontent.com" })
            .Build();
        var sut = new GoogleAccountLogin(CreateUnusedContext(), config);

        var act = () => sut.AuthenticateAsync(string.Empty, CancellationToken.None);

        await act.Should().ThrowAsync<ArgumentException>();
    }
}
