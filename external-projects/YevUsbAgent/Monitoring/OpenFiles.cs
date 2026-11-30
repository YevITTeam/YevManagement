using System.Runtime.InteropServices;

namespace YevUsbAgent;

// Disk files another process holds open, read from the system handle table (needs the right to duplicate its handles).
internal static class OpenFiles
{
    private const int SystemExtendedHandleInformation = 64;
    private const int StatusInfoLengthMismatch = unchecked((int)0xC0000004);
    private const uint ProcessDupHandle = 0x0040;
    private const uint DuplicateSameAccess = 2;
    private const uint FileTypeDisk = 1;

    [DllImport("ntdll.dll")]
    private static extern int NtQuerySystemInformation(int infoClass, IntPtr buffer, int length, out int needed);

    [DllImport("kernel32.dll", SetLastError = true)]
    private static extern IntPtr OpenProcess(uint access, bool inherit, int pid);

    [DllImport("kernel32.dll", SetLastError = true)]
    private static extern bool DuplicateHandle(IntPtr sourceProcess, IntPtr source, IntPtr targetProcess, out IntPtr target, uint access, bool inherit, uint options);

    [DllImport("kernel32.dll")]
    private static extern IntPtr GetCurrentProcess();

    [DllImport("kernel32.dll")]
    private static extern bool CloseHandle(IntPtr handle);

    [DllImport("kernel32.dll")]
    private static extern uint GetFileType(IntPtr handle);

    [DllImport("kernel32.dll", CharSet = CharSet.Unicode)]
    private static extern uint GetFinalPathNameByHandleW(IntPtr handle, char[] path, uint length, uint flags);

    public static List<string> Of(int pid)
    {
        var result = new List<string>();
        var process = OpenProcess(ProcessDupHandle, false, pid);
        if (process == IntPtr.Zero) return result;

        var size = 1 << 22;
        var buffer = Marshal.AllocHGlobal(size);
        try
        {
            int status;
            while ((status = NtQuerySystemInformation(SystemExtendedHandleInformation, buffer, size, out var needed)) == StatusInfoLengthMismatch)
            {
                size = Math.Max(needed, size) + (1 << 20);
                buffer = Marshal.ReAllocHGlobal(buffer, size);
            }
            if (status != 0) return result;

            // SYSTEM_HANDLE_INFORMATION_EX: count, reserved, then entries of {object, pid, handle, 4 x uint32}.
            var count = (long)Marshal.ReadIntPtr(buffer);
            var entrySize = IntPtr.Size * 3 + 16;
            var path = new char[1024];
            for (long i = 0; i < count; i++)
            {
                var entry = buffer + checked((int)(IntPtr.Size * 2 + i * entrySize));
                if ((long)Marshal.ReadIntPtr(entry, IntPtr.Size) != pid) continue;
                if (!DuplicateHandle(process, Marshal.ReadIntPtr(entry, IntPtr.Size * 2), GetCurrentProcess(), out var copy, 0, false, DuplicateSameAccess))
                    continue;
                try
                {
                    // Only disk files: asking the path of a pipe handle can hang.
                    if (GetFileType(copy) != FileTypeDisk) continue;
                    var length = GetFinalPathNameByHandleW(copy, path, (uint)path.Length, 0);
                    if (length == 0 || length >= path.Length) continue;
                    var full = new string(path, 0, (int)length);
                    result.Add(full.StartsWith(@"\\?\", StringComparison.Ordinal) ? full[4..] : full);
                }
                finally { CloseHandle(copy); }
            }
        }
        finally
        {
            Marshal.FreeHGlobal(buffer);
            CloseHandle(process);
        }
        return result;
    }

    // The files a Bluetooth wizard is transferring, not the system files and caches it also keeps open.
    public static bool IsUserDocument(string path)
    {
        if (!File.Exists(path)) return false;
        if (IsReceiveTemp(path)) return true;
        foreach (var folder in new[] { Environment.SpecialFolder.Windows, Environment.SpecialFolder.ProgramFiles, Environment.SpecialFolder.ProgramFilesX86, Environment.SpecialFolder.CommonApplicationData })
        {
            var root = Environment.GetFolderPath(folder);
            if (root.Length > 0 && path.StartsWith(root + "\\", StringComparison.OrdinalIgnoreCase)) return false;
        }
        return !path.Contains(@"\AppData\", StringComparison.OrdinalIgnoreCase);
    }

    // Windows receives into %TEMP%\FSQ_xxxx before moving the file where the user saves it.
    public static bool IsReceiveTemp(string path) => path.Contains(@"\Temp\FSQ_", StringComparison.OrdinalIgnoreCase);
}
