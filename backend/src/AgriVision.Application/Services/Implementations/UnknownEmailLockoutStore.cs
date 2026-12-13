using System.Security.Cryptography;
using System.Text;

namespace AgriVision.Application.Services.Implementations;

public sealed class UnknownEmailLockoutStore
{
    private static readonly TimeSpan IdleExpiry = TimeSpan.FromHours(24);
    private static readonly TimeSpan PruneInterval = TimeSpan.FromMinutes(5);
    private readonly object _gate = new();
    private readonly Dictionary<string, Entry> _entries = new(StringComparer.Ordinal);
    private readonly int _capacity;
    private DateTime _nextPruneUtc;

    public UnknownEmailLockoutStore(int capacity = 4096)
    {
        ArgumentOutOfRangeException.ThrowIfNegativeOrZero(capacity);
        _capacity = capacity;
    }

    internal sealed class Entry
    {
        public int FailedAttempts;
        public int LockoutLevel;
        public DateTime? LockedUntil;
        public DateTime LastSeenUtc;
    }

    internal bool IsAtCapacity(DateTime now)
    {
        lock (_gate)
        {
            PruneIfDue(now);
            return _entries.Count >= _capacity;
        }
    }

    internal Entry? GetOrAdd(string email, DateTime now)
    {
        var normalized = (email ?? string.Empty).Trim().ToLowerInvariant();
        var key = Convert.ToHexStringLower(SHA256.HashData(Encoding.UTF8.GetBytes(normalized)));

        lock (_gate)
        {
            PruneIfDue(now);
            if (!_entries.TryGetValue(key, out var entry))
            {
                if (_entries.Count >= _capacity)
                    return null;

                entry = new Entry();
                _entries.Add(key, entry);
            }

            entry.LastSeenUtc = now;
            return entry;
        }
    }

    private void PruneIfDue(DateTime now)
    {
        if (now < _nextPruneUtc) return;
        _nextPruneUtc = now.Add(PruneInterval);

        foreach (var (key, entry) in _entries)
        {
            lock (entry)
            {
                if ((entry.LockedUntil is null || entry.LockedUntil <= now) &&
                    now - entry.LastSeenUtc >= IdleExpiry)
                {
                    _entries.Remove(key);
                }
            }
        }
    }
}
