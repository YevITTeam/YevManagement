using System.Security.AccessControl;
using System.Text.Json;
using System.Text.Json.Serialization;
using FileAccess.Domain.Enums;

namespace FileAccess.Application.Dtos.Agents;

// Wire format of PermissionMatrix.Agent: names and shapes must stay identical, or deployed agents stop understanding the app.

// Principal is DOMAIN\name or a SID.
public record AclEntry(string Principal, FileSystemRights Rights, InheritanceFlags Inheritance, PropagationFlags Propagation, AccessControlType Type);

// Actor is DOMAIN\name; Entry is null for the inheritance operations; Replaces is what a Change swaps out; Extra is the open-only entry of a Restrict.
public record AgentRequest(string Actor, string Share, string RelativePath, AclOp Op, AclEntry? Entry, AclEntry? Replaces = null, AclEntry? Extra = null);

// Sddl is the folder's entries after the change, so the stored copy is refreshed without reading the share again.
public record AgentReply(bool Ok, string Message, string? Sddl = null);

// MaxDepth counts levels below the folder (0 = the folder only).
public record AgentScanRequest(string Share, string RelativePath, int MaxDepth, int Parallelism = 4);

// A folder comes before its children, but branches interleave. Sddl is null when the agent could not read the folder.
public record AgentFolder(string RelativePath, int Depth, string? Sddl, ScanStatus Status, string? Error);

public record AgentPackageManifest(string Version, string Sha256);

// Hmac is absent (false) on agents that only accept the key header.
public record AgentVersion(string Version, bool Hmac = false);

public static class AgentJson
{
    public static readonly JsonSerializerOptions Options = new(JsonSerializerDefaults.Web) { Converters = { new JsonStringEnumConverter() } };
}
