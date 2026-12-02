using System.Text;

namespace YevUsbAgent;

// The web's "uninstall remotely": the server signs "uninstall|<machine>|<requested at>" with the release key, so neither a
// spoofed server nor a command meant for another PC can remove the agent without the uninstall password.
internal static class RemoteUninstall
{
    public static bool IsValid(string? payload, string? signature)
        => !string.IsNullOrEmpty(payload) && !string.IsNullOrEmpty(signature)
           && payload.StartsWith($"uninstall|{Environment.MachineName}|", StringComparison.OrdinalIgnoreCase)
           && UpdateKey.Verify(Encoding.UTF8.GetBytes(payload), signature);
}
