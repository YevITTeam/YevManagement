using System.Security.AccessControl;
using FileAccess.Application.Dtos.Folders;
using FileAccess.Application.Interfaces.Service;
using FileAccess.Domain.Entities;

namespace FileAccess.Application.Helpers;

public static class EffectivePermissions
{
    // Deep folders store explicit entries only, so a folder's rules are its own plus those passed down from its parents,
    // walking up until a folder with inheritance disabled.
    public static async Task<List<EffectiveRuleDto>> ResolveAsync(IFileAccessUnitOfWork uow, TrackedFolder start)
    {
        var result = new List<EffectiveRuleDto>();
        var seen = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        var inheritedCopies = new List<(EffectiveRuleDto Rule, string Key)>();

        // An entry passed down applies to the subfolder unless it only carries on to files, so its inherit-only flag is recomputed.
        static (InheritanceFlags Inheritance, PropagationFlags Propagation) Scope(FolderPermission p, bool passedDown)
        {
            var inheritance = (InheritanceFlags)p.InheritanceFlags;
            return passedDown
                ? (inheritance, inheritance.HasFlag(InheritanceFlags.ContainerInherit) ? PropagationFlags.None : PropagationFlags.InheritOnly)
                : (inheritance, (PropagationFlags)p.PropagationFlags);
        }
        static string Key(FolderPermission p, bool passedDown)
        {
            var s = Scope(p, passedDown);
            return $"{p.AccountName}|{p.FileSystemRights}|{p.AccessControlType}|{(int)s.Inheritance}|{(int)s.Propagation}";
        }
        static EffectiveRuleDto Rule(FolderPermission p, bool inherited, bool passedDown, string? from)
        {
            var s = Scope(p, passedDown);
            return new(p.Id, p.AccountName, p.IdentityReference, p.IdentityType, p.FileSystemRights, p.AccessControlType, inherited, from,
                RightsHelper.Classify(p.FileSystemRights, s.Inheritance), (int)(RightsHelper.Mask(p.FileSystemRights) & RightsHelper.Selectable),
                AppliesToHelper.From(s.Inheritance, s.Propagation));
        }

        for (var cur = start; cur != null;)
        {
            var folderId = cur.Id;
            var perms = await uow.FolderPermissions.SelectAsync(p => p.FolderId == folderId, p => p);
            var passedDown = cur.Id != start.Id;
            foreach (var p in perms)
            {
                if (p.IsInherited) inheritedCopies.Add((Rule(p, true, false, null), Key(p, false)));
                else if (passedDown && ((InheritanceFlags)p.InheritanceFlags & (InheritanceFlags.ContainerInherit | InheritanceFlags.ObjectInherit)) == 0) continue; // "this folder only" stops here
                else if (seen.Add(Key(p, passedDown))) result.Add(Rule(p, passedDown, passedDown, passedDown ? cur.FullPath : null));
            }
            if (cur.IsInheritanceBroken || cur.ParentId == null) break;
            var parentId = cur.ParentId;
            cur = (await uow.TrackedFolders.SelectAsync(f => f.Id == parentId, f => f)).FirstOrDefault();
        }
        // Inherited entries whose origin is not stored (e.g. inherited from a drive root) must still be shown.
        foreach (var (rule, key) in inheritedCopies.Where(c => seen.Add(c.Key))) result.Add(rule);
        return result;
    }
}
