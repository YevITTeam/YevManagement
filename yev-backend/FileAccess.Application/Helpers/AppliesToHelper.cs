using System.Security.AccessControl;
using FileAccess.Domain.Enums;

namespace FileAccess.Application.Helpers;

public static class AppliesToHelper
{
    public static (InheritanceFlags Inheritance, PropagationFlags Propagation) ToFlags(AppliesTo applies) => applies switch
    {
        AppliesTo.ThisFolderOnly => (InheritanceFlags.None, PropagationFlags.None),
        AppliesTo.ThisFolderSubfolders => (InheritanceFlags.ContainerInherit, PropagationFlags.None),
        AppliesTo.ThisFolderFiles => (InheritanceFlags.ObjectInherit, PropagationFlags.None),
        AppliesTo.SubfoldersFilesOnly => (InheritanceFlags.ContainerInherit | InheritanceFlags.ObjectInherit, PropagationFlags.InheritOnly),
        AppliesTo.SubfoldersOnly => (InheritanceFlags.ContainerInherit, PropagationFlags.InheritOnly),
        AppliesTo.FilesOnly => (InheritanceFlags.ObjectInherit, PropagationFlags.InheritOnly),
        _ => (InheritanceFlags.ContainerInherit | InheritanceFlags.ObjectInherit, PropagationFlags.None)
    };

    // ponytail: NoPropagateInherit ("this level only") is ignored, so such an entry reads as its plain scope; add a flag to the DTOs if it matters
    public static AppliesTo From(InheritanceFlags inheritance, PropagationFlags propagation)
    {
        var containers = inheritance.HasFlag(InheritanceFlags.ContainerInherit);
        var files = inheritance.HasFlag(InheritanceFlags.ObjectInherit);
        var inheritOnly = propagation.HasFlag(PropagationFlags.InheritOnly);
        return (containers, files, inheritOnly) switch
        {
            (false, false, _) => AppliesTo.ThisFolderOnly,
            (true, false, false) => AppliesTo.ThisFolderSubfolders,
            (false, true, false) => AppliesTo.ThisFolderFiles,
            (true, true, true) => AppliesTo.SubfoldersFilesOnly,
            (true, false, true) => AppliesTo.SubfoldersOnly,
            (false, true, true) => AppliesTo.FilesOnly,
            _ => AppliesTo.ThisFolderSubfoldersFiles
        };
    }
}
