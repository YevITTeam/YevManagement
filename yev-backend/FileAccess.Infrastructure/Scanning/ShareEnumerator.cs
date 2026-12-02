using System.ComponentModel;
using System.Runtime.InteropServices;

namespace FileAccess.Infrastructure.Scanning;

// Data shares of a file server; administrative shares (C$, ADMIN$, IPC$, print$, ...) are skipped.
public static class ShareEnumerator
{
    [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
    struct ShareInfo1 { public string Name; public uint Type; public string? Remark; }

    [DllImport("netapi32.dll", CharSet = CharSet.Unicode)]
    static extern int NetShareEnum(string server, int level, out IntPtr buffer, int preferredMax, out int entries, out int total, ref int resume);

    [DllImport("netapi32.dll")]
    static extern int NetApiBufferFree(IntPtr buffer);

    const uint StypeDiskTree = 0, StypeMask = 0xFF, StypeSpecial = 0x80000000;

    public static List<string> List(string host)
    {
        var resume = 0;
        var rc = NetShareEnum(@"\\" + host, 1, out var buffer, -1, out var count, out _, ref resume);
        if (rc != 0) throw new Win32Exception(rc);
        try
        {
            var size = Marshal.SizeOf<ShareInfo1>();
            return Enumerable.Range(0, count)
                .Select(i => Marshal.PtrToStructure<ShareInfo1>(buffer + i * size))
                .Where(s => (s.Type & StypeMask) == StypeDiskTree && (s.Type & StypeSpecial) == 0 && !s.Name.EndsWith('$'))
                .Select(s => s.Name).OrderBy(n => n, StringComparer.OrdinalIgnoreCase).ToList();
        }
        finally { NetApiBufferFree(buffer); }
    }
}
