using System.Net;
using FileAccess.Application.Dtos.Directory;
using FileAccess.Application.Dtos.Jobs;
using FileAccess.Application.Interfaces.Engine;
using FileAccess.Application.Interfaces.Service;
using FileAccess.Domain.Enums;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging;
using Shared.Application.Services;
using Shared.Core.Exceptions;

namespace FileAccess.Application.Services
{
    // Every change is made with the signed-in user's own credentials, so Active Directory decides whether they may make it.
    public class AdGroupEditService : BaseService<IFileAccessUnitOfWork>, IAdGroupEditService
    {
        private readonly IDomainCredentials _credentials;
        private readonly IDirectoryWriter _directory;
        private readonly IScanRunner _runner;
        private readonly IJobBoard _jobs;
        private readonly IConfiguration _configuration;
        private readonly ILogger<AdGroupEditService> _logger;

        public AdGroupEditService(IFileAccessUnitOfWork unitOfWork, IDomainCredentials credentials, IDirectoryWriter directory, IScanRunner runner, IJobBoard jobs,
            IConfiguration configuration, ILogger<AdGroupEditService> logger) : base(unitOfWork)
        {
            _credentials = credentials;
            _directory = directory;
            _runner = runner;
            _jobs = jobs;
            _configuration = configuration;
            _logger = logger;
        }

        public async Task<JobDto> CreateAsync(CreateAdGroupDto request, string userName)
        {
            var name = request.Name.Trim();
            var taken = (await _unitOfWork.AdGroups.SelectAsync(g => g.SamAccountName == name, g => 1)).Count > 0
                || (await _unitOfWork.AdUsers.SelectAsync(u => u.SamAccountName == name, u => 1)).Count > 0;
            if (taken) throw new DomainException("A group or user with this name already exists.");

            var container = _configuration["FileAccess:GroupContainer"];
            return await ApplyAsync(userName, request.Password, name, $"Create group {name}",
                c => _directory.CreateGroup(container, name, request.Description, c), $"Created {name}.");
        }

        public async Task<JobDto> AddMemberAsync(string group, AdGroupMemberChangeDto request, string userName)
        {
            var member = request.Member.Trim();
            if (group.Equals(member, StringComparison.OrdinalIgnoreCase)) throw new DomainException("A group cannot be a member of itself.");
            var (groupDn, memberDn) = await FindAsync(group, member);
            return await ApplyAsync(userName, request.Password, group, $"Add {member} to {group}",
                c => _directory.AddMember(groupDn, memberDn, c), $"Added {member} to {group}.");
        }

        public async Task<JobDto> RemoveMemberAsync(string group, AdGroupMemberChangeDto request, string userName)
        {
            var member = request.Member.Trim();
            var (groupDn, memberDn) = await FindAsync(group, member);
            return await ApplyAsync(userName, request.Password, group, $"Remove {member} from {group}",
                c => _directory.RemoveMember(groupDn, memberDn, c), $"Removed {member} from {group}.");
        }

        // The job ends once the directory sync has refreshed the stored copy, so the screens reload with the change in place.
        async Task<JobDto> ApplyAsync(string userName, string password, string group, string title, Action<NetworkCredential> change, string okMessage)
        {
            var session = await _credentials.OpenSessionAsync(userName, password);
            var (runner, logger) = (_runner, _logger);
            return _jobs.Start(userName, JobKind.Group, title, null, null, group, async _ =>
            {
                var handedOver = false;
                try
                {
                    try
                    {
                        await Task.Run(() => change(session.Credential));
                    }
                    catch (Exception ex) when (ex is not BaseException)
                    {
                        logger.LogWarning(ex, "Directory change by {Actor} failed: {Change}", userName, title);
                        throw new DomainException(Describe(ex));
                    }
                    logger.LogInformation("Directory change by {Actor}: {Change}", userName, title);

                    // The refresh run takes over the session; when a scan is already running the next sync picks the change up.
                    handedOver = runner.TryStart(new ScanStartRequest([], null, true, userName, session.Account, session));
                    if (!handedOver) return okMessage + " Run 'Sync AD only' on Scan & report to refresh the view.";
                    while (runner.Progress.Running) await Task.Delay(1000);
                    return okMessage;
                }
                finally
                {
                    if (!handedOver) session.Dispose();
                }
            });
        }

        async Task<(string GroupDn, string MemberDn)> FindAsync(string group, string member)
        {
            var groupDn = (await _unitOfWork.AdGroups.SelectAsync(g => g.SamAccountName == group, g => g.DistinguishedName)).FirstOrDefault();
            var memberDn = (await _unitOfWork.AdUsers.SelectAsync(u => u.SamAccountName == member, u => u.DistinguishedName)).FirstOrDefault()
                ?? (await _unitOfWork.AdGroups.SelectAsync(g => g.SamAccountName == member, g => g.DistinguishedName)).FirstOrDefault();
            if (string.IsNullOrEmpty(groupDn)) throw new DomainException("Group not found. Sync the directory first.");
            if (string.IsNullOrEmpty(memberDn)) throw new DomainException("User or group not found. Sync the directory first.");
            return (groupDn, memberDn);
        }

        // The common Active Directory failures as one short sentence.
        static string Describe(Exception ex) => (ex as System.Runtime.InteropServices.COMException)?.ErrorCode switch
        {
            unchecked((int)0x80072098) => "Access denied: your account cannot make this change in Active Directory.",
            unchecked((int)0x80071392) => "Already exists in Active Directory.",
            unchecked((int)0x80072030) => "Not found in Active Directory. Sync the directory and try again.",
            unchecked((int)0x8007052E) => "Could not sign in to Active Directory with your account.",
            _ => ex is UnauthorizedAccessException ? "Access denied: your account cannot make this change in Active Directory." : ex.Message.Trim()
        };
    }
}
