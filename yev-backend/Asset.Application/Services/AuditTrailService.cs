using System.Text.Json;
using Asset.Application.Dtos.AuditTrails;
using Asset.Application.Interfaces.Service;
using Shared.Application.Services;
using Shared.Application.Wrapper;

namespace Asset.Application.Services
{
    public class AuditTrailService : BaseService<IAssetUnitOfWork>, IAuditTrailService
    {
        public AuditTrailService(IAssetUnitOfWork unitOfWork) : base(unitOfWork) { }

        public async Task<PagedResponse<AuditTrailDto>> GetPagedAsync(AuditTrailFilterRequest request)
        {
            var query = _unitOfWork.AuditTrails.GetQueryable(false);

            if (!string.IsNullOrWhiteSpace(request.TableName))
            {
                query = query.Where(x => x.TableName == request.TableName);
            }

            if (request.RecordId.HasValue)
            {
                query = query.Where(x => x.RecordId == request.RecordId.Value);
            }

            if (!string.IsNullOrWhiteSpace(request.RecordName))
            {
                query = query.Where(x => x.RecordName != null && x.RecordName.Contains(request.RecordName));
            }

            if (!string.IsNullOrWhiteSpace(request.Action))
            {
                query = query.Where(x => x.Action == request.Action);
            }

            if (!string.IsNullOrWhiteSpace(request.ChangedBy))
            {
                query = query.Where(x => x.ChangedBy.Contains(request.ChangedBy));
            }

            if (request.FromDate.HasValue)
            {
                query = query.Where(x => x.ChangedAt >= request.FromDate.Value);
            }

            if (request.ToDate.HasValue)
            {
                query = query.Where(x => x.ChangedAt <= request.ToDate.Value);
            }

            query = query.OrderByDescending(x => x.ChangedAt);

            return await _unitOfWork.AuditTrails.ToPagedResponseAsync(
                query,
                request.PageIndex,
                request.PageSize,
                x => new AuditTrailDto
                {
                    Id = x.Id,
                    TableName = x.TableName,
                    RecordId = x.RecordId,
                    RecordName = x.RecordName,
                    AffectedCount = x.AffectedCount,
                    Action = x.Action,
                    OldValues = x.OldValues,
                    NewValues = x.NewValues,
                    ChangedBy = x.ChangedBy,
                    ChangedAt = x.ChangedAt
                });
        }

        public async Task<PagedResponse<AuditOperationDto>> GetOperationsPagedAsync(AuditOperationFilterRequest request)
        {
            var query = _unitOfWork.AuditTrails.GetQueryable(false);
            if (!string.IsNullOrWhiteSpace(request.Keyword))
                query = query.Where(x => x.RecordName != null && x.RecordName.Contains(request.Keyword.Trim()));
            if (!string.IsNullOrWhiteSpace(request.ChangedBy))
                query = query.Where(x => x.ChangedBy.Contains(request.ChangedBy.Trim()));
            if (request.FromDate.HasValue)
                query = query.Where(x => x.ChangedAt >= request.FromDate.Value.Date);
            if (request.ToDate.HasValue)
            {
                var end = request.ToDate.Value.Date.AddDays(1);
                query = query.Where(x => x.ChangedAt < end);
            }

            var pageSize = Math.Clamp(request.PageSize, 1, 100);
            var pageIndex = Math.Max(request.PageIndex, 1);
            var (total, ids) = await _unitOfWork.AuditTrails.PageOperationsAsync(query, pageIndex, pageSize);

            var rows = await _unitOfWork.AuditTrails.ToListAsync(
                _unitOfWork.AuditTrails.GetQueryable(false).Where(x => ids.Contains(x.OperationId)).OrderBy(x => x.Id),
                x => new { x.OperationId, x.Operation, Dto = ToDto(x) });

            var refs = await LoadRefsAsync(rows.Select(r => r.Dto).ToList());
            var operations = rows.GroupBy(r => r.OperationId)
                .OrderBy(g => ids.IndexOf(g.Key))
                .Select(g =>
                {
                    var entries = g.Select(r => r.Dto).ToList();
                    return new AuditOperationDto
                    {
                        OperationId = g.Key,
                        Operation = g.First().Operation,
                        ChangedBy = entries[0].ChangedBy,
                        ChangedAt = entries.Max(e => e.ChangedAt),
                        Entries = entries,
                        Refs = CollectRefIds(entries).ToDictionary(f => f.Key, f => refs[f.Key].Where(n => f.Value.Contains(n.Key)).ToDictionary(n => n.Key, n => n.Value))
                    };
                })
                .ToList();

            return new PagedResponse<AuditOperationDto>(operations, total, pageIndex, pageSize);
        }

        private static readonly Dictionary<string, string> RefKinds = new()
        {
            ["DeviceId"] = "Device", ["OldDeviceId"] = "Device", ["NewDeviceId"] = "Device", ["SuggestedNewDeviceId"] = "Device",
            ["BranchId"] = "Branch", ["ServerCheckBranchId"] = "Branch",
            ["DepartmentId"] = "Department", ["GroupId"] = "Group", ["SupplierId"] = "Supplier", ["DeviceTypeId"] = "DeviceType",
            ["SoftwareId"] = "Software", ["SoftwareGroupId"] = "SoftwareGroup", ["IpPrefixId"] = "IpPrefix", ["UsbDeviceId"] = "UsbDevice"
        };

        // Foreign-key field -> ids found in the logged JSON.
        private static Dictionary<string, HashSet<int>> CollectRefIds(IEnumerable<AuditTrailDto> entries)
        {
            var idsByField = new Dictionary<string, HashSet<int>>();
            foreach (var json in entries.SelectMany(e => new[] { e.OldValues, e.NewValues }).Where(j => j != null && j.StartsWith('{')))
            {
                using var doc = JsonDocument.Parse(json!);
                foreach (var prop in doc.RootElement.EnumerateObject())
                {
                    if (!RefKinds.ContainsKey(prop.Name) || prop.Value.ValueKind != JsonValueKind.Number || !prop.Value.TryGetInt32(out var id)) continue;
                    (idsByField.TryGetValue(prop.Name, out var set) ? set : idsByField[prop.Name] = new HashSet<int>()).Add(id);
                }
            }
            return idsByField;
        }

        // Turns ids in the logged JSON into names with one query per referenced table.
        private async Task<Dictionary<string, Dictionary<int, string>>> LoadRefsAsync(List<AuditTrailDto> entries)
        {
            var idsByField = CollectRefIds(entries);

            var names = new Dictionary<string, Dictionary<int, string>>();
            foreach (var kind in idsByField.GroupBy(f => RefKinds[f.Key]))
            {
                var ids = kind.SelectMany(f => f.Value).Distinct().ToList();
                names[kind.Key] = kind.Key switch
                {
                    "Device" => (await _unitOfWork.Devices.SelectAsync(x => ids.Contains(x.Id), x => new { x.Id, Name = x.DeviceCode })).ToDictionary(x => x.Id, x => x.Name),
                    "Branch" => (await _unitOfWork.Branches.SelectAsync(x => ids.Contains(x.Id), x => new { x.Id, Name = x.BranchName })).ToDictionary(x => x.Id, x => x.Name),
                    "Department" => (await _unitOfWork.DeviceDepartments.SelectAsync(x => ids.Contains(x.Id), x => new { x.Id, Name = x.DepartmentName })).ToDictionary(x => x.Id, x => x.Name),
                    "Group" => (await _unitOfWork.DeviceGroups.SelectAsync(x => ids.Contains(x.Id), x => new { x.Id, Name = x.GroupName })).ToDictionary(x => x.Id, x => x.Name),
                    "Supplier" => (await _unitOfWork.Suppliers.SelectAsync(x => ids.Contains(x.Id), x => new { x.Id, Name = x.SupplierName })).ToDictionary(x => x.Id, x => x.Name),
                    "DeviceType" => (await _unitOfWork.DeviceTypes.SelectAsync(x => ids.Contains(x.Id), x => new { x.Id, Name = x.TypeName })).ToDictionary(x => x.Id, x => x.Name),
                    "Software" => (await _unitOfWork.Softwares.SelectAsync(x => ids.Contains(x.Id), x => new { x.Id, Name = x.SoftwareName })).ToDictionary(x => x.Id, x => x.Name),
                    "SoftwareGroup" => (await _unitOfWork.SoftwareGroups.SelectAsync(x => ids.Contains(x.Id), x => new { x.Id, Name = x.GroupName })).ToDictionary(x => x.Id, x => x.Name),
                    "IpPrefix" => (await _unitOfWork.IpPrefixes.SelectAsync(x => ids.Contains(x.Id), x => new { x.Id, Name = x.Prefix + ".x" })).ToDictionary(x => x.Id, x => x.Name),
                    "UsbDevice" => (await _unitOfWork.UsbDevices.SelectAsync(x => ids.Contains(x.Id), x => new { x.Id, Name = x.Alias ?? x.FriendlyName ?? x.SerialNumber })).ToDictionary(x => x.Id, x => x.Name),
                    _ => new Dictionary<int, string>()
                };
            }

            return idsByField.ToDictionary(f => f.Key, f => names[RefKinds[f.Key]].Where(n => f.Value.Contains(n.Key)).ToDictionary(n => n.Key, n => n.Value));
        }

        private static AuditTrailDto ToDto(Asset.Domain.Models.AuditTrail x) => new()
        {
            Id = x.Id,
            TableName = x.TableName,
            RecordId = x.RecordId,
            RecordName = x.RecordName,
            AffectedCount = x.AffectedCount,
            Action = x.Action,
            OldValues = x.OldValues,
            NewValues = x.NewValues,
            ChangedBy = x.ChangedBy,
            ChangedAt = x.ChangedAt
        };

        public async Task<List<AuditTrailDto>> GetByRecordAsync(string tableName, int recordId)
        {
            var query = _unitOfWork.AuditTrails.GetQueryable(false)
                .Where(x => x.TableName == tableName && x.RecordId == recordId)
                .OrderByDescending(x => x.ChangedAt);

            return await _unitOfWork.AuditTrails.ToListAsync(
                query,
                x => new AuditTrailDto
                {
                    Id = x.Id,
                    TableName = x.TableName,
                    RecordId = x.RecordId,
                    RecordName = x.RecordName,
                    AffectedCount = x.AffectedCount,
                    Action = x.Action,
                    OldValues = x.OldValues,
                    NewValues = x.NewValues,
                    ChangedBy = x.ChangedBy,
                    ChangedAt = x.ChangedAt
                });
        }
    }
}
