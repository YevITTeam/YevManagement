using System.Net;
using System.Net.Http.Json;
using System.Runtime.CompilerServices;
using System.Security.Cryptography;
using System.Text;
using FileAccess.Application.Dtos.Agents;
using FileAccess.Application.Interfaces.Engine;
using FileAccess.Application.Services;
using FileAccess.Domain.Entities;
using FileAccess.Domain.Enums;
using FileAccess.Infrastructure.Context;
using Microsoft.AspNetCore.DataProtection;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;

namespace FileAccess.Infrastructure.Agents;

// Talks to PermissionMatrix.Agent on file servers registered with an agent URL and key.
public class AgentClient : IAgentGateway
{
    public const string HttpClientName = "FileAccessAgent";

    public sealed record Target(string Host, string Url, string Key, bool Hmac);

    readonly IDbContextFactory<FileAccessDbContext> _dbFactory;
    readonly IHttpClientFactory _http;
    readonly IDataProtector _protector;
    readonly ILogger<AgentClient> _log;
    volatile Dictionary<string, Target>? _targets;

    public AgentClient(IDbContextFactory<FileAccessDbContext> dbFactory, IHttpClientFactory http, IDataProtectionProvider dataProtection, ILogger<AgentClient> log)
    {
        _dbFactory = dbFactory;
        _http = http;
        _protector = dataProtection.CreateProtector(FileServerService.AgentKeyPurpose);
        _log = log;
    }

    public bool Has(string host) => Targets().ContainsKey(host);

    public IReadOnlyCollection<Target> All => Targets().Values;

    public void Invalidate() => _targets = null;

    Dictionary<string, Target> Targets()
    {
        if (_targets is { } cached) return cached;
        using var db = _dbFactory.CreateDbContext();
        var servers = db.FileServers.AsNoTracking().Where(s => s.AgentUrl != null && s.AgentKeyProtected != null).ToList();
        var map = new Dictionary<string, Target>(StringComparer.OrdinalIgnoreCase);
        foreach (var s in servers)
            if (Unprotect(s) is { } key) map[s.Host] = new(s.Host, s.AgentUrl!, key, s.AgentSupportsHmac);
        return _targets = map;
    }

    string? Unprotect(FileServer s)
    {
        try { return s.AgentKeyProtected == null ? null : _protector.Unprotect(s.AgentKeyProtected); }
        catch (CryptographicException ex)
        {
            // The Data Protection key ring was lost (App_Data wiped or a different machine): the key must be entered again.
            _log.LogError(ex, "Agent key of {Host} cannot be decrypted", s.Host);
            return null;
        }
    }

    Target Get(string host) => Targets().TryGetValue(host, out var t) ? t : throw new InvalidOperationException($"Server {host} has no agent.");

    public async Task<AgentCheckResult> CheckAsync(FileServer server, CancellationToken ct = default)
    {
        if (server.AgentUrl == null || Unprotect(server) is not { } key) return new(AgentStatus.WrongKey, null, false);
        var target = new Target(server.Host, server.AgentUrl, key, server.AgentSupportsHmac);
        using var timeout = CancellationTokenSource.CreateLinkedTokenSource(ct);
        timeout.CancelAfter(TimeSpan.FromSeconds(10));
        try
        {
            using var msg = Message(target, HttpMethod.Get, "/version", []);
            using var res = await _http.CreateClient(HttpClientName).SendAsync(msg, timeout.Token);
            if (res.StatusCode == HttpStatusCode.Unauthorized) return new(AgentStatus.WrongKey, null, false);
            // Agents built before self-update have no /version.
            if (res.StatusCode == HttpStatusCode.NotFound) return new(AgentStatus.Outdated, null, false);
            if (!res.IsSuccessStatusCode) return new(AgentStatus.Unreachable, null, server.AgentSupportsHmac);
            var reply = await res.Content.ReadFromJsonAsync<AgentVersion>(AgentJson.Options, timeout.Token);
            return new(AgentStatus.Online, reply?.Version, reply?.Hmac ?? false);
        }
        catch (Exception ex) when (ex is HttpRequestException or TaskCanceledException or System.Text.Json.JsonException && !ct.IsCancellationRequested)
        {
            _log.LogInformation("Agent on {Host} did not answer: {Reason}", server.Host, ex.Message);
            return new(AgentStatus.Unreachable, null, server.AgentSupportsHmac);
        }
    }

    public async Task<AgentReply> SendAclAsync(string host, AgentRequest req)
    {
        var target = Get(host);
        var body = JsonSerializer(req);
        using var msg = Message(target, HttpMethod.Post, "/acl", body);
        try
        {
            // No cancellation: once sent, the change runs to the end on the server, so the caller waits for its result.
            using var res = await _http.CreateClient(HttpClientName).SendAsync(msg);
            if (res.StatusCode == HttpStatusCode.Unauthorized) return new(false, $"The agent on {host} rejected the API key. Check the key on the File servers page.");
            if (!res.IsSuccessStatusCode) return new(false, await ErrorAsync(host, res, default));
            return await res.Content.ReadFromJsonAsync<AgentReply>(AgentJson.Options) ?? new(false, $"The agent on {host} sent an empty reply.");
        }
        catch (Exception ex) when (ex is HttpRequestException or TaskCanceledException or System.Text.Json.JsonException)
        {
            return new(false, $"The agent on {host} did not answer ({ex.Message}).");
        }
    }

    // Folders arrive parents before children; throws when the agent cannot be reached or refuses.
    public async IAsyncEnumerable<AgentFolder> ScanAsync(string host, AgentScanRequest req, [EnumeratorCancellation] CancellationToken ct)
    {
        var target = Get(host);
        using var msg = Message(target, HttpMethod.Post, "/scan", JsonSerializer(req));
        using var res = await _http.CreateClient(HttpClientName).SendAsync(msg, HttpCompletionOption.ResponseHeadersRead, ct);
        if (res.StatusCode == HttpStatusCode.Unauthorized) throw new InvalidOperationException($"The agent on {host} rejected the API key.");
        if (!res.IsSuccessStatusCode) throw new InvalidOperationException(await ErrorAsync(host, res, ct));
        await foreach (var folder in res.Content.ReadFromJsonAsAsyncEnumerable<AgentFolder>(AgentJson.Options, ct))
            if (folder != null) yield return folder;
    }

    // The agent checks the package signature itself and restarts on the new version.
    public async Task<AgentReply> SendUpdateAsync(Target target, byte[] manifest, byte[] signature, string zipPath, CancellationToken ct)
    {
        byte[] bodyHash;
        await using (var hashStream = File.OpenRead(zipPath)) bodyHash = await SHA256.HashDataAsync(hashStream, ct);
        await using var zip = File.OpenRead(zipPath);
        using var msg = Message(target, HttpMethod.Post, "/update", null, bodyHash);
        msg.Headers.Add("X-Manifest", Convert.ToBase64String(manifest));
        msg.Headers.Add("X-Signature", Convert.ToBase64String(signature));
        msg.Content = new StreamContent(zip);
        using var res = await _http.CreateClient(HttpClientName).SendAsync(msg, ct);
        if (res.StatusCode == HttpStatusCode.Unauthorized) return new(false, "The agent rejected the API key.");
        return res.IsSuccessStatusCode ? new(true, "Installing.") : new(false, await ErrorAsync(target.Host, res, ct));
    }

    static byte[] JsonSerializer<T>(T value) => System.Text.Json.JsonSerializer.SerializeToUtf8Bytes(value, AgentJson.Options);

    // HMAC keeps the key off the wire; agents without it still get the key header they were installed with.
    static HttpRequestMessage Message(Target target, HttpMethod method, string path, byte[]? body, byte[]? bodyHash = null)
    {
        var msg = new HttpRequestMessage(method, target.Url.TrimEnd('/') + path);
        if (body is { Length: > 0 }) msg.Content = new ByteArrayContent(body) { Headers = { ContentType = new("application/json") { CharSet = "utf-8" } } };
        if (target.Hmac)
        {
            var timestamp = DateTimeOffset.UtcNow.ToUnixTimeSeconds().ToString();
            var signature = Sign(target.Key, method.Method, path, timestamp, bodyHash ?? SHA256.HashData(body ?? []));
            msg.Headers.Add("X-Timestamp", timestamp);
            msg.Headers.Add("X-Request-Signature", signature);
        }
        else msg.Headers.Add("X-Api-Key", target.Key);
        return msg;
    }

    // Must match the agent's check: METHOD \n path \n unix seconds \n hex SHA-256 of the body.
    public static string Sign(string key, string method, string path, string timestamp, byte[] bodyHash)
    {
        var canonical = $"{method.ToUpperInvariant()}\n{path}\n{timestamp}\n{Convert.ToHexString(bodyHash)}";
        return Convert.ToBase64String(HMACSHA256.HashData(Encoding.UTF8.GetBytes(key), Encoding.UTF8.GetBytes(canonical)));
    }

    // An agent that crashes on a request (usually an older build) answers with an empty body.
    static async Task<string> ErrorAsync(string host, HttpResponseMessage res, CancellationToken ct)
    {
        try { if ((await res.Content.ReadFromJsonAsync<AgentReply>(AgentJson.Options, ct))?.Message is { Length: > 0 } message) return message; }
        catch (System.Text.Json.JsonException) { }
        return $"The agent on {host} answered {(int)res.StatusCode} without a message. Check the agent version.";
    }
}
