using System.Collections.Concurrent;
using System.DirectoryServices.AccountManagement;
using System.Net;
using System.Runtime.InteropServices;
using FileAccess.Application.Interfaces.Engine;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging;
using Microsoft.Win32.SafeHandles;
using Shared.Core.Exceptions;

namespace FileAccess.Infrastructure.Ad;

public sealed record DomainSession(string Account, SafeAccessTokenHandle Token, NetworkCredential Credential) : IDomainSession
{
    public void Dispose() => Token.Dispose();
}

public class DomainCredentials : IDomainCredentials
{
    // Below the domain lockout threshold, so mistyping here never locks the user's Windows account.
    const int MaxFailures = 3;
    static readonly TimeSpan LockFor = TimeSpan.FromMinutes(15);

    readonly ConcurrentDictionary<string, (int Fails, DateTime Until)> _failures = new(StringComparer.OrdinalIgnoreCase);
    readonly ILogger<DomainCredentials> _log;

    public string Domain { get; }

    public DomainCredentials(IConfiguration cfg, ILogger<DomainCredentials> log)
    {
        _log = log;
        Domain = cfg["FileAccess:Domain"] is { Length: > 0 } d ? d : cfg["ActiveDirectory:Domain"] ?? "YEV";
    }

    public async Task<IDomainSession> OpenSessionAsync(string userName, string password)
    {
        var sam = userName[(userName.LastIndexOf('\\') + 1)..];
        var prefix = userName.Contains('\\') ? userName[..userName.IndexOf('\\')] : Domain;
        if (!prefix.Equals(Domain, StringComparison.OrdinalIgnoreCase))
            throw new DomainException($"Only {Domain} domain accounts can do this.");
        if (string.IsNullOrEmpty(password)) throw new DomainException("Enter your password.");
        if (_failures.TryGetValue(sam, out var f) && f.Fails >= MaxFailures && f.Until > DateTime.UtcNow)
            throw new DomainException($"Too many incorrect passwords. Try again in {Math.Ceiling((f.Until - DateTime.UtcNow).TotalMinutes)} min.");

        bool valid;
        try
        {
            // SimpleBind: Negotiate accepts any password while the process already holds a Kerberos ticket.
            valid = await Task.Run(() =>
            {
                using var ctx = new PrincipalContext(ContextType.Domain, Domain);
                return ctx.ValidateCredentials($@"{Domain}\{sam}", password, ContextOptions.SimpleBind);
            });
        }
        catch (Exception ex)
        {
            _log.LogError(ex, "Could not reach Active Directory to verify {User}", sam);
            throw new DomainException("Active Directory is unreachable. Contact IT.");
        }

        if (!valid)
        {
            var now = _failures.AddOrUpdate(sam, _ => (1, DateTime.UtcNow + LockFor), (_, o) => (o.Until > DateTime.UtcNow ? o.Fails + 1 : 1, DateTime.UtcNow + LockFor));
            _log.LogWarning("Wrong password re-entered by {User} ({Fails}/{Max})", sam, now.Fails, MaxFailures);
            throw new DomainException(now.Fails >= MaxFailures
                ? $"Incorrect password. {MaxFailures} failed attempts, try again in {LockFor.TotalMinutes:0} min."
                : $"Incorrect password ({MaxFailures - now.Fails} attempts left).");
        }
        _failures.TryRemove(sam, out _);

        // NEW_CREDENTIALS does not verify the password itself; that happened above.
        if (!LogonUser(sam, Domain, password, 9 /* NEW_CREDENTIALS */, 3 /* WINNT50 */, out var token))
        {
            var error = Marshal.GetLastWin32Error();
            _log.LogError("LogonUser failed for {User}: {Error}", sam, error);
            throw new DomainException("Could not sign in to the domain with your account.");
        }
        return new DomainSession($@"{Domain}\{sam}", token, new NetworkCredential(sam, password, Domain));
    }

    [DllImport("advapi32.dll", SetLastError = true, CharSet = CharSet.Unicode)]
    static extern bool LogonUser(string user, string? domain, string password, int logonType, int provider, out SafeAccessTokenHandle token);
}
