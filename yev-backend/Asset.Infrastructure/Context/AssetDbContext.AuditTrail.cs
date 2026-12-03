using System.Text.Encodings.Web;
using System.Text.Json;
using Asset.Domain.Entities;
using Asset.Domain.Models;
using Microsoft.AspNetCore.Http;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.ChangeTracking;
using Microsoft.Extensions.Logging;
using Shared.Application.Helper;

namespace Asset.Infrastructure.Context;

// Audits every Create/Update/Delete in one place (SaveChangesAsync) so new entities are covered automatically.
// Same table + action within one SaveChanges is collapsed into one row with AffectedCount.
public partial class AssetDbContext
{
    private readonly IHttpContextAccessor? _auditHttpContextAccessor;
    private readonly ILogger<AssetDbContext>? _auditLogger;

    // These tables are themselves logs/snapshots (already their own audit) — avoid nesting audit inside audit.
    private static readonly HashSet<Type> AuditExcludedTypes = new()
    {
        typeof(AuditTrail),
        typeof(DeviceConfigurationHistory),
        typeof(DeviceConfigurationInitial),
        // These are the daily check's own log; auditing them would duplicate every scan.
        typeof(ServerCheckSession),
        typeof(ServerCheckItem),
        typeof(ServerCheckManualResult),
        // USB logs are append-only and high volume; the IsUseUsb flip they cause is audited on Device.
        typeof(UsbDevice),
        typeof(UsbSession),
        typeof(UsbFileEvent),
        typeof(UsbAgent),
        typeof(UsbAgentEvent)
    };

    // A grouped row keeps at most this many record names in NewValues — enough to know what was
    // touched, without dumping a few hundred names into a single column.
    private const int MaxNamesInGroupedEntry = 50;

    // Keeps Vietnamese readable in the stored JSON instead of \u escapes.
    private static readonly JsonSerializerOptions AuditJsonOptions = new() { Encoder = JavaScriptEncoder.UnsafeRelaxedJsonEscaping };

    private const string OperationIdItemKey = "AuditOperationId";

    // Run markers written by background jobs; auditing them adds a "System" row every day.
    private static readonly HashSet<string> IgnoredProperties = new() { nameof(AssetSetting.LastLogCleanupDate), nameof(AssetSetting.LastAutoDeleteRunAt) };

    public AssetDbContext(
        DbContextOptions<AssetDbContext> options,
        IHttpContextAccessor httpContextAccessor,
        ILogger<AssetDbContext> logger) : base(options)
    {
        _auditHttpContextAccessor = httpContextAccessor;
        _auditLogger = logger;
    }

    // Captured before SaveChanges (original values are lost after) and finalized after it (Added keys are known only then).
    private sealed class PendingAudit
    {
        public required EntityEntry Entry { get; init; }
        public required string TableName { get; init; }
        public required string Action { get; init; }
        public required object Entity { get; init; }
        public int? RecordId { get; set; }
        public Dictionary<string, object?>? OldValues { get; init; }
        public Dictionary<string, object?>? NewValues { get; set; }
    }

    public override async Task<int> SaveChangesAsync(CancellationToken cancellationToken = default)
    {
        ChangeTracker.DetectChanges();

        var pendings = new List<PendingAudit>();

        foreach (var entry in ChangeTracker.Entries())
        {
            if (entry.State is EntityState.Unchanged or EntityState.Detached) continue;

            var entityType = entry.Entity.GetType();
            if (AuditExcludedTypes.Contains(entityType)) continue;

            switch (entry.State)
            {
                case EntityState.Added:
                    // RecordId and NewValues are read after the main save, once identity keys are real.
                    pendings.Add(new PendingAudit
                    {
                        Entry = entry,
                        TableName = entityType.Name,
                        Action = "Create",
                        Entity = entry.Entity
                    });
                    break;

                case EntityState.Modified:
                    var (oldValues, newValues) = DiffModifiedProperties(entry);
                    if (oldValues.Count == 0) break; // Update() was called but no field actually changed
                    pendings.Add(new PendingAudit
                    {
                        Entry = entry,
                        TableName = entityType.Name,
                        Action = DetectModifiedAction(entry),
                        Entity = entry.Entity,
                        RecordId = ReadPrimaryKey(entry, useOriginalValue: false),
                        OldValues = oldValues,
                        NewValues = newValues
                    });
                    break;

                case EntityState.Deleted:
                    pendings.Add(new PendingAudit
                    {
                        Entry = entry,
                        TableName = entityType.Name,
                        Action = "Delete",
                        Entity = entry.Entity,
                        RecordId = ReadPrimaryKey(entry, useOriginalValue: true),
                        OldValues = entry.Properties.ToDictionary(p => p.Metadata.Name, p => p.OriginalValue)
                    });
                    break;
            }
        }

        // Save the main business data first — Added entries only get their Id (identity) after this step.
        var result = await base.SaveChangesAsync(cancellationToken);

        if (pendings.Count == 0) return result;

        try
        {
            foreach (var pending in pendings.Where(p => p.Action == "Create"))
            {
                pending.RecordId = ReadPrimaryKey(pending.Entry, useOriginalValue: false);
                pending.NewValues = pending.Entry.Properties.Where(p => p.CurrentValue != null).ToDictionary(p => p.Metadata.Name, p => p.CurrentValue);
            }

            var deviceCodes = await LoadDeviceCodesAsync(pendings, cancellationToken);
            var usbNames = await LoadUsbNamesAsync(pendings, cancellationToken);
            var audits = BuildAuditTrails(pendings, deviceCodes, usbNames);

            if (audits.Count > 0)
            {
                AuditTrails.AddRange(audits);
                await base.SaveChangesAsync(cancellationToken);
            }
        }
        catch (Exception ex)
        {
            // Audit logging is best-effort: a logging failure must not lose the main business data
            // that was already saved successfully in the base.SaveChangesAsync step above.
            _auditLogger?.LogError(ex, "Ghi AuditTrail thất bại sau khi lưu dữ liệu chính.");
        }

        return result;
    }

    private static int? ReadPrimaryKey(EntityEntry entry, bool useOriginalValue)
    {
        // AuditTrail.RecordId holds one int, so composite keys use the first column; the rest stays in values/RecordName.
        var pkProperty = entry.Metadata.FindPrimaryKey()?.Properties[0];
        if (pkProperty is null) return null;

        var property = entry.Property(pkProperty.Name);
        var value = useOriginalValue ? property.OriginalValue : property.CurrentValue;
        return value is null ? 0 : Convert.ToInt32(value);
    }

    private static (Dictionary<string, object?> oldValues, Dictionary<string, object?> newValues) DiffModifiedProperties(EntityEntry entry)
    {
        var oldValues = new Dictionary<string, object?>();
        var newValues = new Dictionary<string, object?>();

        foreach (var property in entry.Properties)
        {
            if (Equals(property.OriginalValue, property.CurrentValue) || IgnoredProperties.Contains(property.Metadata.Name)) continue;
            oldValues[property.Metadata.Name] = property.OriginalValue;
            newValues[property.Metadata.Name] = property.CurrentValue;
        }

        return (oldValues, newValues);
    }

    // Soft delete and restore are both Modified; infer the action from IsDeleted.
    private static string DetectModifiedAction(EntityEntry entry)
    {
        var isDeletedProperty = entry.Properties.FirstOrDefault(p => p.Metadata.Name == "IsDeleted");
        if (isDeletedProperty == null) return "Update";

        var wasDeleted = isDeletedProperty.OriginalValue is true;
        var isDeleted = isDeletedProperty.CurrentValue is true;

        if (!wasDeleted && isDeleted) return "Delete";
        if (wasDeleted && !isDeleted) return "Restore";
        return "Update";
    }

    // Child entities only know DeviceId; resolve to the device code users recognize with one extra query.
    private async Task<Dictionary<int, string>> LoadDeviceCodesAsync(List<PendingAudit> pendings, CancellationToken cancellationToken)
    {
        var deviceIds = pendings
            .SelectMany(p => GetReferencedDeviceIds(p.Entity))
            .Distinct()
            .ToList();

        if (deviceIds.Count == 0) return new Dictionary<int, string>();

        return await Devices.AsNoTracking()
            .Where(d => deviceIds.Contains(d.Id))
            .Select(d => new { d.Id, d.DeviceCode })
            .ToDictionaryAsync(d => d.Id, d => d.DeviceCode, cancellationToken);
    }

    private static IEnumerable<int> GetReferencedDeviceIds(object entity)
    {
        switch (entity)
        {
            case DeviceConfiguration configuration:
                yield return configuration.DeviceId;
                break;
            case DeviceEmail email:
                yield return email.DeviceId;
                break;
            case DeviceSoftware software:
                yield return software.DeviceId;
                break;
            case IpAddress { DeviceId: not null } ipAddress:
                yield return ipAddress.DeviceId!.Value;
                break;
            case TransferHistory transfer:
                yield return transfer.OldDeviceId;
                yield return transfer.NewDeviceId;
                break;
            case InventorySessionItem item:
                yield return item.DeviceId;
                break;
            case UsbDeviceMachine machine:
                yield return machine.DeviceId;
                break;
        }
    }

    private async Task<Dictionary<int, string>> LoadUsbNamesAsync(List<PendingAudit> pendings, CancellationToken cancellationToken)
    {
        var ids = pendings.Select(p => p.Entity).OfType<UsbDeviceMachine>().Select(m => m.UsbDeviceId).Distinct().ToList();
        if (ids.Count == 0) return new Dictionary<int, string>();

        return await UsbDevices.AsNoTracking()
            .Where(u => ids.Contains(u.Id))
            .Select(u => new { u.Id, Name = u.Alias ?? u.FriendlyName ?? u.SerialNumber })
            .ToDictionaryAsync(u => u.Id, u => u.Name, cancellationToken);
    }

    // One id per request so several SaveChanges in one action still read as one operation; background work gets one per save.
    private (Guid Id, string? Name) ResolveOperation()
    {
        var http = _auditHttpContextAccessor?.HttpContext;
        if (http == null) return (Guid.NewGuid(), null);

        if (http.Items[OperationIdItemKey] is not Guid id)
        {
            id = Guid.NewGuid();
            http.Items[OperationIdItemKey] = id;
        }
        var values = http.Request.RouteValues;
        var name = values.TryGetValue("controller", out var controller) && values.TryGetValue("action", out var action) ? $"{controller}.{action}" : null;
        return (id, name);
    }

    // Builds the final rows: entries sharing the same table + action inside one SaveChanges are
    // collapsed into a single summarised row.
    private List<AuditTrail> BuildAuditTrails(List<PendingAudit> pendings, Dictionary<int, string> deviceCodes, Dictionary<int, string> usbNames)
    {
        var changedBy = _auditHttpContextAccessor?.HttpContext?.User?.Identity?.Name ?? "System";
        var changedAt = TimeHelper.GetCurrentUtcTime();
        var (operationId, operation) = ResolveOperation();
        var audits = new List<AuditTrail>();

        foreach (var group in pendings.GroupBy(p => new { p.TableName, p.Action }))
        {
            var items = group.ToList();

            if (items.Count == 1)
            {
                var single = items[0];
                audits.Add(new AuditTrail
                {
                    OperationId = operationId,
                    Operation = operation,
                    TableName = single.TableName,
                    RecordId = single.RecordId ?? 0,
                    RecordName = ResolveRecordName(single.Entity, deviceCodes, usbNames),
                    AffectedCount = 1,
                    Action = single.Action,
                    OldValues = Serialize(single.OldValues),
                    NewValues = Serialize(single.NewValues),
                    ChangedBy = changedBy,
                    ChangedAt = changedAt
                });
                continue;
            }

            // Bulk operation: keep the list of affected names only — dumping every column of every
            // row is what used to flood the table (255 rows per IP prefix).
            var names = items
                .Select(item => ResolveRecordName(item.Entity, deviceCodes, usbNames) ?? $"#{item.RecordId}")
                .ToList();

            audits.Add(new AuditTrail
            {
                OperationId = operationId,
                Operation = operation,
                TableName = group.Key.TableName,
                RecordId = items[0].RecordId ?? 0,
                RecordName = BuildGroupSummary(names),
                AffectedCount = items.Count,
                Action = group.Key.Action,
                OldValues = null,
                NewValues = JsonSerializer.Serialize(new
                {
                    AffectedCount = items.Count,
                    RecordIds = items.Take(MaxNamesInGroupedEntry).Select(i => i.RecordId).ToList(),
                    RecordNames = names.Take(MaxNamesInGroupedEntry).ToList(),
                    Truncated = items.Count > MaxNamesInGroupedEntry
                }, AuditJsonOptions),
                ChangedBy = changedBy,
                ChangedAt = changedAt
            });
        }

        return audits;
    }

    private static string BuildGroupSummary(List<string> names)
    {
        var summary = names.Count > 1
            ? $"{names[0]} → {names[^1]} ({names.Count} bản ghi)"
            : $"{names[0]} ({names.Count} bản ghi)";

        return summary.Length > 255 ? summary[..255] : summary;
    }

    private static string? Serialize(Dictionary<string, object?>? values)
        => values is { Count: > 0 } ? JsonSerializer.Serialize(values, AuditJsonOptions) : null;

    // Friendly label so the log reads "PC-001 - <name>" rather than "Device #12".
    private static string? ResolveRecordName(object entity, Dictionary<int, string> deviceCodes, Dictionary<int, string> usbNames)
    {
        var name = entity switch
        {
            Device device => $"{device.DeviceCode} - {device.DeviceName}",
            IpAddress ipAddress => ipAddress.DeviceId.HasValue
                ? $"{ipAddress.IpAddress1} ({DeviceLabel(ipAddress.DeviceId.Value, deviceCodes)})"
                : ipAddress.IpAddress1,
            IpPrefix prefix => $"{prefix.Prefix}.x",
            Branch branch => $"{branch.BranchCode} - {branch.BranchName}",
            Supplier supplier => $"{supplier.SupplierCode} - {supplier.SupplierName}",
            DeviceType deviceType => $"{deviceType.TypeCode} - {deviceType.TypeName}",
            DeviceGroup deviceGroup => $"{deviceGroup.GroupCode} - {deviceGroup.GroupName}",
            DeviceDepartment department => $"{department.DepartmentCode} - {department.DepartmentName}",
            Software software => $"{software.SoftwareCode} - {software.SoftwareName}",
            SoftwareGroup softwareGroup => $"{softwareGroup.GroupCode} - {softwareGroup.GroupName}",
            DeviceConfiguration configuration => DeviceLabel(configuration.DeviceId, deviceCodes),
            DeviceEmail email => $"{email.Email} ({DeviceLabel(email.DeviceId, deviceCodes)})",
            DeviceSoftware deviceSoftware => $"{DeviceLabel(deviceSoftware.DeviceId, deviceCodes)} - Phần mềm #{deviceSoftware.SoftwareId}",
            TransferHistory transfer => $"{DeviceLabel(transfer.OldDeviceId, deviceCodes)} → {DeviceLabel(transfer.NewDeviceId, deviceCodes)}",
            AssetSetting => "Cấu hình hệ thống",
            ServerCheckManualItem manualItem => manualItem.Name,
            ServerCheckAssignment assignment => $"{assignment.UserName} → xưởng #{assignment.BranchId}",
            InventoryAssignment assignment => $"{assignment.UserName} → xưởng #{assignment.BranchId}",
            InventorySession session => $"Phiên kiểm kê #{session.Id}",
            InventorySessionItem item => DeviceLabel(item.DeviceId, deviceCodes),
            UsbDeviceMachine machine => $"{(usbNames.TryGetValue(machine.UsbDeviceId, out var usb) ? usb : $"#{machine.UsbDeviceId}")} ({DeviceLabel(machine.DeviceId, deviceCodes)})",
            UsbAgentRelease release => $"Agent {release.Version}",
            AppRelease release => $"{release.VersionName} ({release.VersionCode})",
            _ => null
        };

        if (string.IsNullOrWhiteSpace(name)) return null;
        return name.Length > 255 ? name[..255] : name;
    }

    private static string DeviceLabel(int deviceId, Dictionary<int, string> deviceCodes)
        => deviceCodes.TryGetValue(deviceId, out var code) ? code : $"Thiết bị #{deviceId}";
}
