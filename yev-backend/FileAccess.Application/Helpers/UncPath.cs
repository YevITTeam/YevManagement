namespace FileAccess.Application.Helpers;

public static class UncPath
{
    // "\\host\share\rest" into its parts; null for a local path or a bare server.
    public static (string Host, string Share, string Relative)? Split(string path)
    {
        if (!path.StartsWith(@"\\")) return null;
        var parts = path[2..].Split('\\', 3);
        return parts.Length < 2 || parts[1].Length == 0 ? null : (parts[0], parts[1], parts.Length > 2 ? parts[2] : "");
    }

    // "\\10.45.1.5\", "10.45.1.5 " and "\\10.45.1.5" all name the same host.
    public static string NormalizeHost(string host) => host.Trim().Trim('"').Replace('/', '\\').Trim('\\').ToLowerInvariant();

    public static string NormalizePath(string path) => path.Trim().Trim('"').Replace('/', '\\').TrimEnd('\\');

    // Host of a UNC path or bare host; null for anything else.
    public static string? HostOf(string target)
    {
        var p = NormalizePath(target);
        if (p.StartsWith(@"\\")) return NormalizeHost(p[2..].Split('\\')[0]);
        return p.Contains('\\') || p.Contains(':') || p.Length == 0 ? null : NormalizeHost(p);
    }
}
