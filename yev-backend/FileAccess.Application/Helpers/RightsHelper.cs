using System.Security.AccessControl;
using FileAccess.Domain.Enums;

namespace FileAccess.Application.Helpers;

public static class RightsHelper
{
    // The rights offered as tick boxes, as in Advanced Security Settings (Synchronize is not one of them).
    public const FileSystemRights Selectable = (FileSystemRights)0xF01FF;

    const FileSystemRights NoSync = ~FileSystemRights.Synchronize;

    // The stored FileSystemRights.ToString() back as the exact rights of the entry; null when it cannot be read.
    public static FileSystemRights? Exact(string rights) => Enum.TryParse<FileSystemRights>(rights, out var parsed) ? parsed : null;

    // Generic rights have no name and are stored as a number, so they are mapped onto the file rights they stand for.
    public static FileSystemRights Mask(string rights)
    {
        if (!long.TryParse(rights, out var n)) return Enum.TryParse<FileSystemRights>(rights, out var named) ? named : 0;
        if ((n & 0x10000000) != 0) return FileSystemRights.FullControl; // GENERIC_ALL
        var mask = (FileSystemRights)(n & 0x1F01FF);
        if ((n & 0x80000000) != 0) mask |= FileSystemRights.Read;
        if ((n & 0x40000000) != 0) mask |= FileSystemRights.Write;
        if ((n & 0x20000000) != 0) mask |= FileSystemRights.ReadAndExecute;
        return mask;
    }

    public static RightsLevel Classify(string rights, InheritanceFlags inheritance = InheritanceFlags.ContainerInherit | InheritanceFlags.ObjectInherit)
    {
        var mask = Mask(rights) & NoSync; // Windows sets Synchronize on basic permissions only, so it never decides the name
        bool Is(FileSystemRights basic) => mask == (basic & NoSync);
        if (Is(FileSystemRights.FullControl)) return RightsLevel.FullControl;
        if (Is(FileSystemRights.Modify)) return RightsLevel.Modify;
        if (Is(FileSystemRights.ReadAndExecute))
            // List folder contents has the rights of Read & execute but applies to folders only.
            return !inheritance.HasFlag(InheritanceFlags.ObjectInherit) && inheritance.HasFlag(InheritanceFlags.ContainerInherit) ? RightsLevel.ListFolderContents : RightsLevel.ReadAndExecute;
        if (Is(FileSystemRights.Read)) return RightsLevel.Read;
        if (Is(FileSystemRights.Write)) return RightsLevel.Write;
        return RightsLevel.Special;
    }

    public static string Name(RightsLevel level) => level switch
    {
        RightsLevel.FullControl => "Full control",
        RightsLevel.ReadAndExecute => "Read & execute",
        RightsLevel.ListFolderContents => "List folder contents",
        RightsLevel.Special => "Special permissions",
        _ => level.ToString()
    };
}
