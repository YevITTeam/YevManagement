using System.Security.Cryptography;
using System.Text.Json;
using FileAccess.Application.Dtos.Agents;

namespace FileAccess.Infrastructure.Agents;

// Agents install only packages signed with the release key (deploy/Publish-Agent.ps1 of PermissionMatrix); the app merely forwards them.
public static class AgentPackage
{
    public const string ZipFile = "agent.zip", ManifestFile = "manifest.json", SignatureFile = "manifest.sig";

    // Same public key the deployed agents embed; a package the agents would refuse is not even sent.
    public const string PublicKeyPem = """
        -----BEGIN PUBLIC KEY-----
        MFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAE7YHRyN6rcsOYFAQeaQngqUR0rKy1
        nuv+Ly17FzaWzg33VP3xyNPf0q8xH+GmSSCQfnAWEBT9ijL9r04eLkbjRw==
        -----END PUBLIC KEY-----
        """;

    public static AgentPackageManifest? ReadSigned(byte[] manifest, byte[] signature)
    {
        using var key = ECDsa.Create();
        key.ImportFromPem(PublicKeyPem);
        if (!key.VerifyData(manifest, signature, HashAlgorithmName.SHA256)) return null;
        try { return JsonSerializer.Deserialize<AgentPackageManifest>(manifest, AgentJson.Options); }
        catch (JsonException) { return null; }
    }
}
