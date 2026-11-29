using System.Security.Cryptography;
using System.Text;

namespace AgriVision.Infrastructure.Authentication;

internal static class EmailChallengeHash
{
    internal static string Create(string secret, Guid challengeId, string code) =>
        Convert.ToHexStringLower(HMACSHA256.HashData(Encoding.UTF8.GetBytes(secret),
            Encoding.UTF8.GetBytes($"{challengeId:N}:{code}")));
}
