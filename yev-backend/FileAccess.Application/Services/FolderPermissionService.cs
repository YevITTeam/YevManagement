using System.Security.AccessControl;
using FileAccess.Application.Dtos.Agents;
using FileAccess.Application.Dtos.Jobs;
using FileAccess.Application.Dtos.Permissions;
using FileAccess.Application.Helpers;
using FileAccess.Application.Interfaces.Engine;
using FileAccess.Application.Interfaces.Service;
using FileAccess.Domain.Enums;
using Shared.Application.Services;
using Shared.Core.Exceptions;

namespace FileAccess.Application.Services
{
    // Whoever may use the screen may try a change; Windows (or the agent's Authz check) decides with the user's own rights.
    public class FolderPermissionService : BaseService<IFileAccessUnitOfWork>, IFolderPermissionService
    {
        private const string NotFoundMessage = "Permission not found. Refresh and try again.";
        private const FileSystemRights OpenOnly = FileSystemRights.Traverse | FileSystemRights.ListDirectory | FileSystemRights.ReadAttributes | FileSystemRights.ReadExtendedAttributes;

        private readonly IFolderAclWriter _writer;
        private readonly IDomainCredentials _credentials;

        public FolderPermissionService(IFileAccessUnitOfWork unitOfWork, IFolderAclWriter writer, IDomainCredentials credentials) : base(unitOfWork)
        {
            _writer = writer;
            _credentials = credentials;
        }

        public async Task<JobDto> GrantAsync(int folderId, GrantAccessDto request, string userName)
        {
            var rights = Rights(request.Rights);
            var principal = request.Principal.Trim();
            var path = await PathAsync(folderId);
            await EnsurePrincipalAsync(principal);
            var entry = Entry($@"{_credentials.Domain}\{principal}", rights, request.AppliesTo, AccessControlType.Allow);
            return await _writer.StartAsync(userName, request.Password, folderId, path, AclOp.Grant, entry, null, null,
                $"Grant {Name(entry)} to {principal}", $"Granted {Name(entry)} to {principal}.");
        }

        public async Task<JobDto> ChangeAsync(int folderId, ChangeAccessDto request, string userName)
        {
            var rights = Rights(request.Rights);
            var (path, old) = await ExplicitEntryAsync(folderId, request.EntryId);
            if (old.Type != AccessControlType.Allow) throw new DomainException("Only Allow entries can be changed. Remove it instead.");
            var entry = Entry(old.Principal, rights, request.AppliesTo, AccessControlType.Allow);
            return await _writer.StartAsync(userName, request.Password, folderId, path, AclOp.Change, entry, old, null,
                $"Change {old.Principal} to {Name(entry)}", $"Changed {old.Principal} to {Name(entry)}.");
        }

        public async Task<JobDto> RevokeAsync(int folderId, RevokeAccessDto request, string userName)
        {
            var (path, old) = await ExplicitEntryAsync(folderId, request.EntryId);
            return await _writer.StartAsync(userName, request.Password, folderId, path, AclOp.Revoke, old, null, null,
                $"Remove {Name(old)} of {old.Principal}", $"Removed {Name(old)} of {old.Principal} from this folder.");
        }

        public async Task<JobDto> RestrictAsync(int folderId, RestrictAccessDto request, string userName)
        {
            var rights = Rights(request.Rights);
            var principal = request.Principal.Trim();
            var path = await PathAsync(folderId);
            await EnsurePrincipalAsync(principal);
            var entry = Entry($@"{_credentials.Domain}\{principal}", rights, request.AppliesTo, AccessControlType.Allow);
            var open = request.EveryoneCanOpen ? Entry($@"{_credentials.Domain}\Domain Users", OpenOnly, AppliesTo.ThisFolderOnly, AccessControlType.Allow) : null;
            return await _writer.StartAsync(userName, request.Password, folderId, path, AclOp.Restrict, entry, null, open,
                $"Restrict access to {principal}", $"Restricted access to {principal} ({Name(entry)}).");
        }

        public async Task<JobDto> SetInheritanceAsync(int folderId, SetInheritanceDto request, string userName)
        {
            var path = await PathAsync(folderId);
            var (op, title, done) = request.Enabled ? (AclOp.EnableInheritance, "Enable inheritance", "Inheritance enabled.")
                : request.Keep ? (AclOp.DisableInheritanceKeep, "Disable inheritance", "Inheritance disabled. The inherited permissions are now explicit.")
                : (AclOp.DisableInheritanceRemove, "Disable inheritance", "Inheritance disabled. The inherited permissions were removed.");
            return await _writer.StartAsync(userName, request.Password, folderId, path, op, null, null, null, title, done);
        }

        // Rights must come from the tick boxes; Synchronize is added as Windows does for basic permissions because programs open files with it.
        static FileSystemRights Rights(int mask)
        {
            var rights = (FileSystemRights)mask;
            if (rights == 0 || (rights & ~RightsHelper.Selectable) != 0) throw new DomainException("Choose at least one permission.");
            return rights;
        }

        static AclEntry Entry(string principal, FileSystemRights rights, AppliesTo appliesTo, AccessControlType type)
        {
            var (inheritance, propagation) = AppliesToHelper.ToFlags(appliesTo);
            return new(principal, rights | FileSystemRights.Synchronize, inheritance, propagation, type);
        }

        static string Name(AclEntry e) => RightsHelper.Name(RightsHelper.Classify(e.Rights.ToString(), e.Inheritance));

        // Server nodes have no permissions of their own.
        async Task<string> PathAsync(int folderId) =>
            (await _unitOfWork.TrackedFolders.SelectAsync(f => f.Id == folderId && f.ShareName != "", f => f.FullPath)).FirstOrDefault()
                ?? throw new NotFoundException("Folder", folderId);

        async Task EnsurePrincipalAsync(string principal)
        {
            var known = (await _unitOfWork.AdUsers.SelectAsync(u => u.SamAccountName == principal, u => 1)).Count > 0
                || (await _unitOfWork.AdGroups.SelectAsync(g => g.SamAccountName == principal, g => 1)).Count > 0;
            if (!known) throw new DomainException("Principal not found. Sync the directory first.");
        }

        // The stored explicit entry exactly as it is on the folder, so the agent removes that entry and no other.
        async Task<(string Path, AclEntry Entry)> ExplicitEntryAsync(int folderId, long entryId)
        {
            var path = await PathAsync(folderId);
            var row = (await _unitOfWork.FolderPermissions.SelectAsync(p => p.Id == entryId && p.FolderId == folderId && !p.IsInherited, p => p)).FirstOrDefault();
            if (row == null || RightsHelper.Exact(row.FileSystemRights) is not { } rights || !Enum.TryParse<AccessControlType>(row.AccessControlType, out var type))
                throw new DomainException(NotFoundMessage);
            return (path, new AclEntry(row.IdentityReference, rights, (InheritanceFlags)row.InheritanceFlags, (PropagationFlags)row.PropagationFlags, type));
        }
    }
}
