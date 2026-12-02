using System.Security.AccessControl;
using System.Security.Principal;
using FileAccess.Application.Dtos.Agents;
using FileAccess.Domain.Enums;

namespace FileAccess.Infrastructure.Permissions;

// How each change edits a DACL over SMB. PermissionMatrix.Agent has its own copy of these rules; change both together.
public static class AclEdit
{
    // Returns false when Change or Revoke found no entry equal to the one to remove (it changed meanwhile); nothing is edited then.
    public static bool Apply(DirectorySecurity acl, AclOp op, AclEntry? entry, AclEntry? replaces, AclEntry? extra = null)
    {
        switch (op)
        {
            case AclOp.DisableInheritanceKeep:
                Protect(acl, _ => true);
                return true;
            case AclOp.DisableInheritanceRemove:
                Protect(acl, IsProtected);
                // Windows allows an empty DACL, but then only the owner and administrators can open the folder again.
                if (!acl.GetAccessRules(true, false, typeof(SecurityIdentifier)).Cast<FileSystemAccessRule>().Any(r => r.AccessControlType == AccessControlType.Allow))
                    throw new ArgumentException("Removing the inherited permissions would leave nobody with access. Grant someone access first.");
                return true;
            case AclOp.EnableInheritance:
                acl.SetAccessRuleProtection(false, false);
                return true;
        }

        if (entry == null) throw new ArgumentException("This change needs an entry.");
        switch (op)
        {
            case AclOp.Restrict:
                // Deny entries stay: dropping one would open the folder to the people it keeps out.
                Protect(acl, r => r.AccessControlType == AccessControlType.Deny || IsProtected(r) || (r.IdentityReference is SecurityIdentifier sid && Administrative.Contains(sid)));
                acl.AddAccessRule(Rule(entry));
                if (extra != null) acl.AddAccessRule(Rule(extra));
                return true;
            case AclOp.Grant:
                acl.AddAccessRule(Rule(entry));
                return true;
            case AclOp.Change:
                if (replaces == null) throw new ArgumentException("Change needs the entry to replace.");
                RefuseProtected(replaces);
                if (!Remove(acl, replaces)) return false;
                acl.AddAccessRule(Rule(entry));
                return true;
            default:
                RefuseProtected(entry);
                return Remove(acl, entry);
        }
    }

    public const string ProtectedAccount = @"YEV\YEVAdmin";
    // Matched by SID so a rename opens no gap; a recreated account has a new SID and must be updated here and in the agent.
    static readonly SecurityIdentifier ProtectedSid = new("S-1-5-21-456065443-1082921291-3632266379-6608");

    static bool IsProtected(FileSystemAccessRule r) => r.IdentityReference.Equals(ProtectedSid);

    static void RefuseProtected(AclEntry e)
    {
        if (ToSid(e.Principal).Equals(ProtectedSid)) throw new ArgumentException($"The permissions of {ProtectedAccount} cannot be changed or removed.");
    }

    // SYSTEM, Administrators and CREATOR OWNER: what an administrator keeps when closing a folder.
    static readonly HashSet<SecurityIdentifier> Administrative = new[] { "S-1-5-18", "S-1-5-32-544", "S-1-3-0" }.Select(s => new SecurityIdentifier(s)).ToHashSet();

    // Protecting with "preserve" would leave the copies flagged as inherited, so the kept ones are re-added as explicit entries.
    static void Protect(DirectorySecurity acl, Func<FileSystemAccessRule, bool> keep)
    {
        var inherited = acl.GetAccessRules(false, true, typeof(SecurityIdentifier)).Cast<FileSystemAccessRule>().ToList();
        acl.SetAccessRuleProtection(true, false);
        foreach (var r in inherited.Where(keep)) acl.AddAccessRule(new FileSystemAccessRule(r.IdentityReference, r.FileSystemRights, r.InheritanceFlags, r.PropagationFlags, r.AccessControlType));
    }

    // Exact match on principal, type, rights and scope, so the principal's other entries stay. ModifyAccessRule reports success even when nothing matched.
    static bool Remove(DirectorySecurity acl, AclEntry entry)
    {
        var sid = ToSid(entry.Principal);
        var exists = acl.GetAccessRules(true, false, typeof(SecurityIdentifier)).Cast<FileSystemAccessRule>().Any(r =>
            r.IdentityReference.Equals(sid) && r.AccessControlType == entry.Type && r.FileSystemRights == entry.Rights && r.InheritanceFlags == entry.Inheritance && r.PropagationFlags == entry.Propagation);
        if (exists) acl.RemoveAccessRuleSpecific(Rule(entry));
        return exists;
    }

    static FileSystemAccessRule Rule(AclEntry e) => new(ToSid(e.Principal), e.Rights, e.Inheritance, e.Propagation, e.Type);

    public static SecurityIdentifier ToSid(string principal) =>
        principal.StartsWith("S-1-", StringComparison.Ordinal) ? new SecurityIdentifier(principal) : (SecurityIdentifier)new NTAccount(principal).Translate(typeof(SecurityIdentifier));
}
