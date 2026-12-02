using System.Collections.Concurrent;
using System.DirectoryServices;
using System.Net;
using FileAccess.Application.Interfaces.Engine;
using FileAccess.Domain.Enums;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging;

namespace FileAccess.Infrastructure.Ad;

public record AdIdentity(
    string SamAccountName, IdentityType Type, string? DisplayName = null, string? DistinguishedName = null,
    string? Description = null, string? Department = null, string? Email = null, bool IsActive = true);

public record AdMemberRow(string MemberSam, MemberType MemberType, string? ResolvedUserSam);

// Every user and security group of the domain, plus each group's members with nested groups expanded.
public class AdDirectoryData
{
    public List<AdIdentity> Users { get; } = [];
    public List<AdIdentity> Groups { get; } = [];
    public Dictionary<string, HashSet<AdMemberRow>> Memberships { get; } = new(StringComparer.OrdinalIgnoreCase);
}

// Reads users and security groups over LDAP (as the app pool account, or the scan's user) and edits groups as the acting user.
public class LdapDirectory : IDirectoryWriter
{
    // Security groups only (flag 0x80000000); distribution groups are left out.
    const string SecurityGroupFilter = "(&(objectCategory=group)(groupType:1.2.840.113556.1.4.803:=2147483648))";
    const string UserFilter = "(&(objectCategory=person)(objectClass=user))";
    static readonly string[] Props = ["sAMAccountName", "displayName", "distinguishedName", "description", "department", "mail", "userAccountControl", "objectClass", "cn"];
    static readonly AdIdentity NotFound = new("", IdentityType.Unknown);

    readonly ConcurrentDictionary<string, AdIdentity> _cache = new(StringComparer.OrdinalIgnoreCase);
    readonly object _sync = new();
    readonly string _host;
    readonly ILogger<LdapDirectory> _log;
    string? _baseDn;
    bool _loaded; // the whole directory is cached, so a miss means "not a domain user or group"
    NetworkCredential? _override;

    public bool IsAvailable { get; private set; } = true;

    public LdapDirectory(IConfiguration cfg, ILogger<LdapDirectory> log)
    {
        _log = log;
        _host = cfg["FileAccess:AdServer"] is { Length: > 0 } server ? server : cfg["ActiveDirectory:Domain"] ?? "";
    }

    // Called at the start of each scan; credential makes every query of the scan run as that user.
    public void ResetCache(NetworkCredential? credential = null)
    {
        lock (_sync) { _cache.Clear(); _baseDn = null; _loaded = false; IsAvailable = true; _override = credential; }
    }

    public AdIdentity ResolveIdentity(string sam)
    {
        if (_cache.TryGetValue(sam, out var hit)) return hit;
        lock (_sync) // concurrent scan threads query the DC once per name
        {
            if (_cache.TryGetValue(sam, out hit)) return hit;
            return _cache[sam] = Lookup(sam);
        }
    }

    AdIdentity Lookup(string sam)
    {
        var unknown = new AdIdentity(sam, IdentityType.Unknown);
        if (!IsAvailable || _loaded || sam.StartsWith("S-1-", StringComparison.Ordinal)) return unknown;
        try
        {
            using var root = Bind(BaseDn());
            using var s = new DirectorySearcher(root, $"(&(sAMAccountName={Esc(sam)})(|{UserFilter}{SecurityGroupFilter}))", Props, SearchScope.Subtree);
            var r = s.FindOne();
            return r == null ? unknown : ToIdentity(r.Properties, unknown);
        }
        catch (Exception ex)
        {
            IsAvailable = false;
            _log.LogWarning(ex, "Could not query Active Directory ({Host}); identities will be Unknown", _host);
            return unknown;
        }
    }

    // Returns an empty directory when Active Directory is unreachable.
    public AdDirectoryData LoadDirectory(CancellationToken ct)
    {
        var dir = new AdDirectoryData();
        if (!IsAvailable) return dir;
        try
        {
            using var root = Bind(BaseDn());
            var byDn = new Dictionary<string, AdIdentity>(StringComparer.OrdinalIgnoreCase);
            var children = new Dictionary<string, List<string>>(StringComparer.OrdinalIgnoreCase);

            foreach (var r in Search(root, UserFilter, Props, ct))
            {
                var u = ToIdentity(r.Properties, NotFound);
                if (u.Type == IdentityType.User && u.DistinguishedName != null) byDn[u.DistinguishedName] = u;
            }
            foreach (var r in Search(root, SecurityGroupFilter, [.. Props, "member"], ct))
            {
                var g = ToIdentity(r.Properties, NotFound);
                if (g.Type != IdentityType.Group || g.DistinguishedName == null) continue;
                byDn[g.DistinguishedName] = g;
                dir.Groups.Add(g);
                var key = r.Properties.PropertyNames.Cast<string>().FirstOrDefault(n => n.StartsWith("member", StringComparison.OrdinalIgnoreCase));
                // A group over 1500 members comes back as "member;range=0-1499"; MemberDns pages through the rest.
                children[g.DistinguishedName] = key == null ? [] : key.Contains("range=") && !key.EndsWith("-*") ? MemberDns(g.DistinguishedName) : r.Properties[key].Cast<string>().ToList();
            }
            dir.Users.AddRange(byDn.Values.Where(i => i.Type == IdentityType.User));

            // ponytail: the nested walk repeats per group (no memoization), fine up to a few thousand groups
            foreach (var g in dir.Groups)
            {
                ct.ThrowIfCancellationRequested();
                var rows = new HashSet<AdMemberRow>();
                foreach (var dn in children[g.DistinguishedName!])
                {
                    if (!byDn.TryGetValue(dn, out var m)) continue; // computers and foreign principals are not tracked
                    if (m.Type == IdentityType.User) { rows.Add(new(m.SamAccountName, MemberType.User, m.SamAccountName)); continue; }
                    rows.Add(new(m.SamAccountName, MemberType.Group, null));
                    // A visited set per branch: a cycle cannot loop, yet a group reachable through two branches is listed under both.
                    foreach (var u in NestedUsers(m.DistinguishedName!, new(StringComparer.OrdinalIgnoreCase) { g.DistinguishedName! }, byDn, children))
                        rows.Add(new(m.SamAccountName, MemberType.Group, u));
                }
                dir.Memberships[g.SamAccountName] = rows;
            }

            lock (_sync) { foreach (var i in dir.Users.Concat(dir.Groups)) _cache[i.SamAccountName] = i; _loaded = true; }
            return dir;
        }
        catch (Exception ex) when (ex is not OperationCanceledException)
        {
            IsAvailable = false;
            _log.LogWarning(ex, "Could not read the Active Directory directory ({Host})", _host);
            return new AdDirectoryData();
        }
    }

    public void AddMember(string groupDn, string memberDn, NetworkCredential credential)
    {
        using var group = Bind(EscDn(groupDn), credential);
        group.Properties["member"].Add(memberDn);
        group.CommitChanges();
    }

    public void RemoveMember(string groupDn, string memberDn, NetworkCredential credential)
    {
        using var group = Bind(EscDn(groupDn), credential);
        group.Properties["member"].Remove(memberDn);
        group.CommitChanges();
    }

    public string CreateGroup(string? containerDn, string sam, string? description, NetworkCredential credential)
    {
        var container = containerDn is { Length: > 0 } ? containerDn : "CN=Users," + BaseDn();
        using var parent = Bind(EscDn(container), credential);
        var rdn = "CN=" + EscRdn(sam);
        using var group = parent.Children.Add(rdn, "group");
        group.Properties["sAMAccountName"].Value = sam;
        group.Properties["groupType"].Value = unchecked((int)0x80000002); // global scope, security-enabled
        if (!string.IsNullOrWhiteSpace(description)) group.Properties["description"].Value = description.Trim();
        group.CommitChanges();
        return rdn + "," + container;
    }

    static IEnumerable<SearchResult> Search(DirectoryEntry root, string filter, string[] props, CancellationToken ct)
    {
        using var s = new DirectorySearcher(root, filter, props, SearchScope.Subtree) { PageSize = 1000 };
        using var results = s.FindAll();
        foreach (SearchResult r in results) { ct.ThrowIfCancellationRequested(); yield return r; }
    }

    static IEnumerable<string> NestedUsers(string groupDn, HashSet<string> visited, Dictionary<string, AdIdentity> byDn, Dictionary<string, List<string>> children)
    {
        if (!visited.Add(groupDn) || !children.TryGetValue(groupDn, out var members)) yield break;
        foreach (var dn in members)
        {
            if (!byDn.TryGetValue(dn, out var m)) continue;
            if (m.Type == IdentityType.User) yield return m.SamAccountName;
            else foreach (var u in NestedUsers(m.DistinguishedName!, visited, byDn, children)) yield return u;
        }
    }

    // Range retrieval: keep paging "member;range=low-*" until the last page.
    List<string> MemberDns(string groupDn)
    {
        var all = new List<string>();
        using var entry = Bind(EscDn(groupDn));
        for (int low = 0; ;)
        {
            using var s = new DirectorySearcher(entry, "(objectClass=*)", [$"member;range={low}-*"], SearchScope.Base);
            var res = s.FindOne();
            var key = res?.Properties.PropertyNames.Cast<string>().FirstOrDefault(n => n.StartsWith("member", StringComparison.OrdinalIgnoreCase));
            if (res == null || key == null) break;
            all.AddRange(res.Properties[key].Cast<string>());
            if (!key.Contains("range=") || key.EndsWith("-*")) break;
            low = int.Parse(key[(key.LastIndexOf('-') + 1)..]) + 1;
        }
        return all;
    }

    static AdIdentity ToIdentity(ResultPropertyCollection p, AdIdentity fallback)
    {
        string? Get(string n) => p[n].Count > 0 ? p[n][0]?.ToString() : null;
        var classes = p["objectClass"].Cast<object>().Select(o => o.ToString()!.ToLowerInvariant()).ToList();
        var sam = Get("sAMAccountName");
        if (sam == null || classes.Contains("computer")) return fallback;
        var type = classes.Contains("group") ? IdentityType.Group : classes.Contains("user") ? IdentityType.User : IdentityType.Unknown;
        int.TryParse(Get("userAccountControl"), out var uac);
        return new AdIdentity(sam, type, Get("displayName") ?? Get("cn") ?? sam, Get("distinguishedName"),
            Get("description"), Get("department"), Get("mail"), (uac & 2) == 0);
    }

    DirectoryEntry Bind(string dn, NetworkCredential? credential = null)
    {
        var path = "LDAP://" + (_host.Length > 0 ? _host + "/" : "") + dn;
        var acting = credential ?? _override;
        return acting != null ? new DirectoryEntry(path, $@"{acting.Domain}\{acting.UserName}", acting.Password) : new DirectoryEntry(path);
    }

    string BaseDn()
    {
        if (_baseDn != null) return _baseDn;
        using var rootDse = Bind("RootDSE");
        return _baseDn = (string)rootDse.Properties["defaultNamingContext"][0]!;
    }

    static string EscRdn(string v) => System.Text.RegularExpressions.Regex.Replace(v, @"([,\\+""<>;=#])", @"\$1");

    static string EscDn(string dn) => dn.Replace("/", "\\/");

    static string Esc(string v) => v.Replace("\\", "\\5c").Replace("*", "\\2a").Replace("(", "\\28").Replace(")", "\\29").Replace("\0", "\\00");
}
