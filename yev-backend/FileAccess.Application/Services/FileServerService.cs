using System.Security.Cryptography;
using FileAccess.Application.Dtos.FileServers;
using FileAccess.Application.Helpers;
using FileAccess.Application.Interfaces.Engine;
using FileAccess.Application.Interfaces.Service;
using FileAccess.Domain.Entities;
using FileAccess.Domain.Enums;
using Microsoft.AspNetCore.DataProtection;
using Shared.Application.Helper;
using Shared.Application.Services;
using Shared.Core.Exceptions;

namespace FileAccess.Application.Services
{
    public class FileServerService : BaseService<IFileAccessUnitOfWork>, IFileServerService
    {
        // Infrastructure unprotects with the same purpose.
        public const string AgentKeyPurpose = "FileAccess.AgentKey";

        private readonly IDataProtector _protector;
        private readonly IAgentGateway _agents;

        public FileServerService(IFileAccessUnitOfWork unitOfWork, IDataProtectionProvider dataProtection, IAgentGateway agents) : base(unitOfWork)
        {
            _protector = dataProtection.CreateProtector(AgentKeyPurpose);
            _agents = agents;
        }

        public async Task<List<FileServerDto>> GetAllAsync()
        {
            var servers = await _unitOfWork.FileServers.GetAllAsync();
            var folders = _unitOfWork.TrackedFolders.GetQueryable();

            // Server nodes are the roots; their direct children are the shares (both seek the ParentId index).
            var nodes = await _unitOfWork.TrackedFolders.ToListAsync(folders.Where(f => f.ParentId == null && f.ShareName == ""),
                f => new { f.Id, f.ServerIpOrHost });
            var nodeIds = nodes.Select(n => (int?)n.Id).ToList();
            var shareCounts = await _unitOfWork.TrackedFolders.GroupCountAsync(folders.Where(f => nodeIds.Contains(f.ParentId)),
                f => f.ParentId, g => new { ParentId = g.Key, Count = g.Count() });
            var folderCounts = await _unitOfWork.TrackedFolders.GroupCountAsync(folders, f => f.ServerIpOrHost, g => new { Host = g.Key, Count = g.Count() });

            int Shares(string host) => nodes.Where(n => n.ServerIpOrHost.Equals(host, StringComparison.OrdinalIgnoreCase))
                .Sum(n => shareCounts.FirstOrDefault(c => c.ParentId == n.Id)?.Count ?? 0);
            int Folders(string host) => folderCounts.Where(c => c.Host.Equals(host, StringComparison.OrdinalIgnoreCase)).Sum(c => c.Count);

            var result = servers.Select(s => ToDto(s, Shares(s.Host), Folders(s.Host))).ToList();
            var unregistered = nodes.Select(n => UncPath.NormalizeHost(n.ServerIpOrHost)).Distinct()
                .Where(h => !servers.Any(s => s.Host.Equals(h, StringComparison.OrdinalIgnoreCase)))
                .Select(h => new FileServerDto(null, h, null, false, null, false, false, null, AgentStatus.None, null, Shares(h), Folders(h)));
            return result.Concat(unregistered).OrderBy(s => s.Host).ToList();
        }

        public async Task<SaveFileServerResultDto> CreateAsync(SaveFileServerDto request, string userName)
        {
            var host = ValidHost(request.Host);
            var existing = await _unitOfWork.FileServers.FirstOrDefaultAsync(s => s.Host == host);
            if (existing != null) throw new DomainException($"Server '{host}' is already registered.");

            var server = new FileServer
            {
                Host = host,
                Note = Clean(request.Note),
                ScanEnabled = request.ScanEnabled,
                AgentUrl = ValidAgentUrl(request.AgentUrl),
                CreatedBy = userName,
                CreatedAt = TimeHelper.GetCurrentUtcTime()
            };
            var key = server.AgentUrl == null ? null : SetKey(server, request.AgentKey);
            await _unitOfWork.FileServers.AddAsync(server);
            await _unitOfWork.SaveChangesAsync();
            _agents.Invalidate();
            return new(ToDto(server, 0, 0), key);
        }

        public async Task<SaveFileServerResultDto> UpdateAsync(int id, SaveFileServerDto request, string userName)
        {
            var server = (await _unitOfWork.FileServers.GetByIdAsync(id)).OrThrowNotFound("File server", id);
            // The host names the stored folders, so changing it would orphan them; register a new server instead.
            if (!server.Host.Equals(UncPath.NormalizeHost(request.Host), StringComparison.OrdinalIgnoreCase))
                throw new DomainException("The server address cannot be changed. Delete the server and register it again.");

            server.Note = Clean(request.Note);
            server.ScanEnabled = request.ScanEnabled;
            var url = ValidAgentUrl(request.AgentUrl);
            AgentKeyDto? key = null;
            if (url == null) ClearAgent(server);
            else
            {
                if (!string.Equals(url, server.AgentUrl, StringComparison.OrdinalIgnoreCase)) server.AgentStatus = AgentStatus.None;
                server.AgentUrl = url;
                if (server.AgentKeyProtected == null || !string.IsNullOrWhiteSpace(request.AgentKey)) key = SetKey(server, request.AgentKey);
            }
            server.UpdatedBy = userName;
            server.UpdatedAt = TimeHelper.GetCurrentUtcTime();
            _unitOfWork.FileServers.Update(server);
            await _unitOfWork.SaveChangesAsync();
            _agents.Invalidate();
            return new(await DtoAsync(server), key);
        }

        public async Task<AgentKeyDto> SetAgentKeyAsync(int id, SetAgentKeyDto request, string userName)
        {
            var server = (await _unitOfWork.FileServers.GetByIdAsync(id)).OrThrowNotFound("File server", id);
            if (server.AgentUrl == null) throw new DomainException("This server has no agent. Enter the agent URL first.");
            var key = SetKey(server, request.Key);
            server.UpdatedBy = userName;
            server.UpdatedAt = TimeHelper.GetCurrentUtcTime();
            _unitOfWork.FileServers.Update(server);
            await _unitOfWork.SaveChangesAsync();
            _agents.Invalidate();
            return key;
        }

        public async Task DeleteAsync(int id)
        {
            var server = (await _unitOfWork.FileServers.GetByIdAsync(id)).OrThrowNotFound("File server", id);
            _unitOfWork.FileServers.Delete(server);
            await _unitOfWork.SaveChangesAsync();
            _agents.Invalidate();
        }

        public async Task<FileServerDto> CheckAgentAsync(int id)
        {
            var server = (await _unitOfWork.FileServers.GetByIdAsync(id)).OrThrowNotFound("File server", id);
            if (server.AgentUrl == null) throw new DomainException("This server has no agent.");
            await CheckAsync(server, CancellationToken.None);
            await _unitOfWork.SaveChangesAsync();
            return await DtoAsync(server);
        }

        public async Task CheckAllAgentsAsync(CancellationToken ct)
        {
            var servers = await _unitOfWork.FileServers.FindAsync(s => s.AgentUrl != null);
            foreach (var server in servers) await CheckAsync(server, ct);
            await _unitOfWork.SaveChangesAsync(ct);
        }

        async Task CheckAsync(FileServer server, CancellationToken ct)
        {
            var result = await _agents.CheckAsync(server, ct);
            var hmacChanged = server.AgentSupportsHmac != result.SupportsHmac;
            server.AgentStatus = result.Status;
            server.AgentVersion = result.Version ?? (result.Status == AgentStatus.Online ? server.AgentVersion : null);
            // An agent that stops answering keeps its last known capability, so a short outage does not downgrade to the key header.
            if (result.Status is AgentStatus.Online or AgentStatus.Outdated) server.AgentSupportsHmac = result.SupportsHmac;
            server.AgentCheckedAt = TimeHelper.GetCurrentUtcTime();
            _unitOfWork.FileServers.Update(server);
            if (hmacChanged) _agents.Invalidate();
        }

        AgentKeyDto SetKey(FileServer server, string? given)
        {
            var key = string.IsNullOrWhiteSpace(given) ? Convert.ToHexString(RandomNumberGenerator.GetBytes(24)) : given.Trim();
            if (key.Length < 16) throw new DomainException("The agent key must be at least 16 characters.");
            server.AgentKeyProtected = _protector.Protect(key);
            server.AgentStatus = AgentStatus.None;
            server.AgentSupportsHmac = false;
            var uri = new Uri(server.AgentUrl!);
            return new(key, $".\\Install-Agent.ps1 -Key \"{key}\" -Ip {uri.Host} -Port {uri.Port}");
        }

        static void ClearAgent(FileServer server)
        {
            server.AgentUrl = null;
            server.AgentKeyProtected = null;
            server.AgentVersion = null;
            server.AgentSupportsHmac = false;
            server.AgentStatus = AgentStatus.None;
            server.AgentCheckedAt = null;
        }

        async Task<FileServerDto> DtoAsync(FileServer server)
        {
            var all = await GetAllAsync();
            return all.FirstOrDefault(s => s.Id == server.Id) ?? ToDto(server, 0, 0);
        }

        static FileServerDto ToDto(FileServer s, int shares, int folders) => new(
            s.Id, s.Host, s.Note, s.ScanEnabled, s.AgentUrl, s.AgentKeyProtected != null, s.AgentSupportsHmac,
            s.AgentVersion, s.AgentStatus, s.AgentCheckedAt, shares, folders);

        static string ValidHost(string raw)
        {
            var host = UncPath.NormalizeHost(raw);
            if (host.Length == 0 || host.Contains('\\') || host.Contains(':') || host.Contains(' '))
                throw new DomainException("Enter only an IP or host name, e.g. 10.45.1.5.");
            return host;
        }

        static string? ValidAgentUrl(string? raw)
        {
            if (string.IsNullOrWhiteSpace(raw)) return null;
            if (!Uri.TryCreate(raw.Trim(), UriKind.Absolute, out var uri) || (uri.Scheme != Uri.UriSchemeHttp && uri.Scheme != Uri.UriSchemeHttps))
                throw new DomainException("The agent URL must look like http://<ip>:<port>.");
            return uri.GetLeftPart(UriPartial.Authority);
        }

        static string? Clean(string? s) => string.IsNullOrWhiteSpace(s) ? null : s.Trim();
    }
}
