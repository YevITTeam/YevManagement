using Shared.Application.Helper;
using Shared.Application.Interfaces;
using Shared.Application.Services;
using Workflow.Application.Dtos.Employees;
using Workflow.Application.Interfaces.Service;
using Workflow.Domain.Entities;

namespace Workflow.Application.Services
{
    // One-way mirror of Attendance's organization into Workflow: Công ty → Xưởng → Bộ phận (per Xưởng) → Nhóm.
    // Rows are matched by code, so units, titles and people created by hand in Workflow are left alone.
    public class AttendanceSyncService : BaseService<IWorkflowUnitOfWork>, IAttendanceSyncService
    {
        private const string CompanyCode = "YEV";
        private const int DepartmentManager = 1;

        private static readonly (int Number, string NameVn, string NameJp)[] Levels =
        {
            (1, "Công ty", "会社"), (2, "Xưởng", "工場"), (3, "Bộ phận", "部署"), (4, "Nhóm", "グループ")
        };

        private readonly IAttendanceOrgDirectoryService _attendanceDirectory;
        private readonly IUserDirectoryService _userDirectory;

        public AttendanceSyncService(
            IWorkflowUnitOfWork unitOfWork, IAttendanceOrgDirectoryService attendanceDirectory, IUserDirectoryService userDirectory) : base(unitOfWork)
        {
            _attendanceDirectory = attendanceDirectory;
            _userDirectory = userDirectory;
        }

        public async Task<AttendanceSyncResultDto> SyncFromAttendanceAsync()
        {
            var source = await _attendanceDirectory.GetSnapshotAsync();
            var result = new AttendanceSyncResultDto();

            var userNames = source.Employees.Where(x => x.IsActive && !string.IsNullOrWhiteSpace(x.UserName)).Select(x => x.UserName!).ToList();
            var userIds = await _userDirectory.GetUserIdsAsync(userNames);
            var emails = await _userDirectory.GetModuleEmailsAsync(userNames, EmailModules.Workflow);

            await _unitOfWork.BeginTransactionAsync();
            try
            {
                var levelIds = await SyncLevelsAsync();
                var unitIdByCode = await SyncUnitsAsync(source, levelIds, result);
                var titleIdByAttendanceId = await SyncJobTitlesAsync(source, result);
                var employeeIdByCode = await SyncEmployeesAsync(source, userIds, emails, result);
                var desired = BuildDesiredAssignments(source, unitIdByCode, titleIdByAttendanceId, employeeIdByCode);
                await SyncAssignmentsAsync(desired, unitIdByCode.Values.ToHashSet(), employeeIdByCode, source, result);
                await MarkUniqueTitlesAsync(desired, titleIdByAttendanceId.Values.ToHashSet());

                await _unitOfWork.CommitTransactionAsync();
            }
            catch
            {
                await _unitOfWork.RollbackTransactionAsync();
                throw;
            }

            return result;
        }

        private async Task<Dictionary<int, int>> SyncLevelsAsync()
        {
            var existing = (await _unitOfWork.OrgLevels.FindAsync(x => true)).ToDictionary(x => x.LevelNumber);
            foreach (var (number, nameVn, nameJp) in Levels)
            {
                if (existing.TryGetValue(number, out var level))
                {
                    level.NameVn = nameVn;
                    level.NameJp = nameJp;
                    level.IsDeleted = false;
                    _unitOfWork.OrgLevels.Update(level);
                }
                else
                {
                    level = new OrgLevel { LevelNumber = number, NameVn = nameVn, NameJp = nameJp };
                    await _unitOfWork.OrgLevels.AddAsync(level);
                    existing[number] = level;
                }
            }
            await _unitOfWork.SaveChangesAsync();
            return existing.ToDictionary(x => x.Key, x => x.Value.Id);
        }

        private static string DepartmentUnitCode(string workshopCode, string departmentCode) => $"{workshopCode}-{departmentCode}";

        // Parents must exist before children, so each tier is saved before the next one is built.
        private async Task<Dictionary<string, int>> SyncUnitsAsync(AttendanceOrgSnapshot source, Dictionary<int, int> levelIds, AttendanceSyncResultDto result)
        {
            var existing = (await _unitOfWork.OrgUnits.FindAsync(x => true)).ToDictionary(x => x.Code, StringComparer.OrdinalIgnoreCase);
            var idByCode = new Dictionary<string, int>(StringComparer.OrdinalIgnoreCase);
            var workshopsById = source.Workshops.ToDictionary(x => x.Id);
            var departmentsById = source.Departments.ToDictionary(x => x.Id);

            async Task Tier(IEnumerable<(string Code, string NameVn, string? NameJp, int Level, string? ParentCode, int Sort)> items)
            {
                var touched = new List<OrgUnit>();
                foreach (var item in items)
                {
                    var parentId = item.ParentCode is null ? (int?)null : idByCode[item.ParentCode];
                    if (existing.TryGetValue(item.Code, out var unit))
                    {
                        unit.NameVn = item.NameVn;
                        unit.NameJp = item.NameJp;
                        unit.OrgLevelId = levelIds[item.Level];
                        unit.ParentId = parentId;
                        unit.SortOrder = item.Sort;
                        unit.IsDeleted = false;
                        _unitOfWork.OrgUnits.Update(unit);
                        result.OrgUnitsUpdated++;
                    }
                    else
                    {
                        unit = new OrgUnit { Code = item.Code, NameVn = item.NameVn, NameJp = item.NameJp, OrgLevelId = levelIds[item.Level], ParentId = parentId, SortOrder = item.Sort };
                        await _unitOfWork.OrgUnits.AddAsync(unit);
                        existing[item.Code] = unit;
                        result.OrgUnitsCreated++;
                    }
                    touched.Add(unit);
                }
                await _unitOfWork.SaveChangesAsync();
                foreach (var unit in touched) idByCode[unit.Code] = unit.Id;
            }

            await Tier(new[] { (CompanyCode, "Công ty", (string?)"会社", 1, (string?)null, 0) });
            await Tier(source.Workshops.OrderBy(x => x.Code).Select((x, i) => (x.Code, x.NameVn, x.NameJp, 2, (string?)CompanyCode, i)));

            // A Bộ phận exists once per Xưởng it has a Nhóm or a manager scope in.
            var departmentPairs = source.Groups.Select(x => (x.WorkshopId, x.DepartmentId))
                .Concat(source.ApprovalScopes.Select(x => (x.WorkshopId, x.DepartmentId)))
                .Where(x => workshopsById.ContainsKey(x.WorkshopId) && departmentsById.ContainsKey(x.DepartmentId))
                .Distinct()
                .OrderBy(x => workshopsById[x.WorkshopId].Code).ThenBy(x => departmentsById[x.DepartmentId].Code)
                .ToList();
            await Tier(departmentPairs.Select((x, i) =>
            {
                var workshop = workshopsById[x.WorkshopId];
                var department = departmentsById[x.DepartmentId];
                return (DepartmentUnitCode(workshop.Code, department.Code), department.NameVn, department.NameJp, 3, (string?)workshop.Code, i);
            }));

            await Tier(source.Groups
                .Where(x => workshopsById.ContainsKey(x.WorkshopId) && departmentsById.ContainsKey(x.DepartmentId))
                .OrderBy(x => x.Code)
                .Select((x, i) => (x.Code, x.NameVn, x.NameJp, 4,
                    (string?)DepartmentUnitCode(workshopsById[x.WorkshopId].Code, departmentsById[x.DepartmentId].Code), i)));

            return idByCode;
        }

        private async Task<Dictionary<int, int>> SyncJobTitlesAsync(AttendanceOrgSnapshot source, AttendanceSyncResultDto result)
        {
            var existing = (await _unitOfWork.JobTitles.FindAsync(x => true)).ToDictionary(x => x.Code, StringComparer.OrdinalIgnoreCase);
            var touched = new List<(int AttendanceId, JobTitle Title)>();
            foreach (var source_ in source.JobTitles)
            {
                // Attendance ranks larger = higher, Workflow smaller = higher.
                var rank = 100 - source_.RankOrder;
                if (existing.TryGetValue(source_.Code, out var title))
                {
                    title.NameVn = source_.Name;
                    title.RankOrder = rank;
                    title.IsDeleted = false;
                    _unitOfWork.JobTitles.Update(title);
                }
                else
                {
                    title = new JobTitle { Code = source_.Code, NameVn = source_.Name, RankOrder = rank };
                    await _unitOfWork.JobTitles.AddAsync(title);
                    result.JobTitlesCreated++;
                }
                touched.Add((source_.Id, title));
            }
            await _unitOfWork.SaveChangesAsync();
            return touched.ToDictionary(x => x.AttendanceId, x => x.Title.Id);
        }

        // Account and email are only overwritten when Identity knows the UserName, so links made by hand in Workflow survive.
        private async Task<Dictionary<string, int>> SyncEmployeesAsync(
            AttendanceOrgSnapshot source, IReadOnlyDictionary<string, int> userIds, IReadOnlyDictionary<string, string> emails, AttendanceSyncResultDto result)
        {
            var all = (await _unitOfWork.Employees.FindAsync(x => true)).ToList();
            var byCode = all.ToDictionary(x => x.EmployeeCode, StringComparer.OrdinalIgnoreCase);

            // The account moves to the Attendance employee first, in its own save, so the unique UserId index never sees two holders.
            var wantedUserIdByCode = source.Employees
                .Where(x => x.IsActive && x.UserName is not null && userIds.ContainsKey(x.UserName))
                .ToDictionary(x => x.Code, x => userIds[x.UserName!], StringComparer.OrdinalIgnoreCase);
            var wantedCodeByUserId = wantedUserIdByCode.ToDictionary(x => x.Value, x => x.Key);
            foreach (var employee in all.Where(x => x.UserId is int id && wantedCodeByUserId.TryGetValue(id, out var code) &&
                                                    !string.Equals(code, x.EmployeeCode, StringComparison.OrdinalIgnoreCase)))
            {
                result.AccountsMovedFrom.Add($"{employee.EmployeeCode} - {employee.FullName}");
                employee.UserId = null;
                _unitOfWork.Employees.Update(employee);
            }
            await _unitOfWork.SaveChangesAsync();

            foreach (var item in source.Employees)
            {
                var hasUserId = wantedUserIdByCode.TryGetValue(item.Code, out var userId);
                var email = item.UserName is not null && emails.TryGetValue(item.UserName, out var e) ? e : null;

                if (byCode.TryGetValue(item.Code, out var employee))
                {
                    var wasActive = employee.IsActive && !employee.IsDeleted;
                    var changed = employee.FullName != item.FullName || employee.IsActive != item.IsActive ||
                                  (item.IsActive && employee.IsDeleted) || (hasUserId && employee.UserId != userId) ||
                                  (email is not null && employee.Email != email);
                    if (!changed) continue;

                    if (hasUserId && employee.UserId != userId) result.EmployeesLinkedToAccount++;
                    employee.FullName = item.FullName;
                    employee.IsActive = item.IsActive;
                    if (item.IsActive) employee.IsDeleted = false;
                    if (hasUserId) employee.UserId = userId;
                    if (email is not null) employee.Email = email;
                    _unitOfWork.Employees.Update(employee);

                    if (wasActive && !item.IsActive) result.EmployeesDeactivated++;
                    else result.EmployeesUpdated++;
                }
                else if (item.IsActive)
                {
                    employee = new Employee
                    {
                        EmployeeCode = item.Code,
                        FullName = item.FullName,
                        Email = email,
                        UserId = hasUserId ? userId : null,
                        IsActive = true
                    };
                    await _unitOfWork.Employees.AddAsync(employee);
                    byCode[item.Code] = employee;
                    result.EmployeesCreated++;
                    if (hasUserId) result.EmployeesLinkedToAccount++;
                }
            }
            await _unitOfWork.SaveChangesAsync();

            return source.Employees
                .Where(x => byCode.ContainsKey(x.Code))
                .ToDictionary(x => x.Code, x => byCode[x.Code].Id, StringComparer.OrdinalIgnoreCase);
        }

        // Mirrors Attendance's placement rules: Nhóm for ordinary staff, every scoped Bộ phận for a Manager, Công ty for
        // Factory Manager / Director. The first placement is the primary one.
        private static Dictionary<int, List<(int OrgUnitId, int? JobTitleId)>> BuildDesiredAssignments(
            AttendanceOrgSnapshot source, Dictionary<string, int> unitIdByCode, Dictionary<int, int> titleIdByAttendanceId, Dictionary<string, int> employeeIdByCode)
        {
            var workshopsById = source.Workshops.ToDictionary(x => x.Id);
            var departmentsById = source.Departments.ToDictionary(x => x.Id);
            var groupsById = source.Groups.ToDictionary(x => x.Id);
            var titlesById = source.JobTitles.ToDictionary(x => x.Id);
            var scopesByEmployee = source.ApprovalScopes.ToLookup(x => x.EmployeeId);

            int? DepartmentUnit(int workshopId, int departmentId) =>
                workshopsById.TryGetValue(workshopId, out var w) && departmentsById.TryGetValue(departmentId, out var d) &&
                unitIdByCode.TryGetValue(DepartmentUnitCode(w.Code, d.Code), out var id) ? id : null;

            int? FirstDepartmentUnit(int departmentId) =>
                source.Workshops.OrderBy(x => x.Code).Select(w => DepartmentUnit(w.Id, departmentId)).FirstOrDefault(x => x is not null);

            var desired = new Dictionary<int, List<(int, int?)>>();
            foreach (var employee in source.Employees.Where(x => x.IsActive && employeeIdByCode.ContainsKey(x.Code)))
            {
                var title = employee.JobTitleId is int tid && titlesById.TryGetValue(tid, out var t) ? t : null;
                int? titleId = title is not null && titleIdByAttendanceId.TryGetValue(title.Id, out var wt) ? wt : null;
                var units = new List<int?>();

                if (title?.TerminalLevel > DepartmentManager)
                {
                    units.Add(unitIdByCode[CompanyCode]);
                }
                else if (title?.TerminalLevel == DepartmentManager)
                {
                    units.AddRange(scopesByEmployee[employee.Id].Select(s => DepartmentUnit(s.WorkshopId, s.DepartmentId)));
                    if (units.All(x => x is null) && employee.DepartmentId is int deptId) units.Add(FirstDepartmentUnit(deptId));
                }
                else if (employee.GroupId is int groupId && groupsById.TryGetValue(groupId, out var group) && unitIdByCode.TryGetValue(group.Code, out var groupUnitId))
                {
                    units.Add(groupUnitId);
                }
                else if (employee.DepartmentId is int deptId)
                {
                    units.Add(FirstDepartmentUnit(deptId));
                }

                var placements = units.OfType<int>().Distinct().Select(u => (u, titleId)).ToList();
                if (placements.Count > 0) desired[employeeIdByCode[employee.Code]] = placements;
            }
            return desired;
        }

        // Only assignments on synced units are managed; hand-made ones on Workflow-only units stay, minus their primary flag.
        private async Task SyncAssignmentsAsync(
            Dictionary<int, List<(int OrgUnitId, int? JobTitleId)>> desired, HashSet<int> syncedUnitIds,
            Dictionary<string, int> employeeIdByCode, AttendanceOrgSnapshot source, AttendanceSyncResultDto result)
        {
            var syncedEmployeeIds = employeeIdByCode.Values.ToHashSet();
            var existing = (await _unitOfWork.EmployeeOrgUnits.FindAsync(x => true))
                .Where(x => syncedEmployeeIds.Contains(x.EmployeeId))
                .ToLookup(x => x.EmployeeId);

            foreach (var employeeId in syncedEmployeeIds)
            {
                var wanted = desired.GetValueOrDefault(employeeId) ?? new List<(int, int?)>();
                var rows = existing[employeeId].ToList();

                foreach (var row in rows)
                {
                    var index = wanted.IndexOf((row.OrgUnitId, row.JobTitleId));
                    var isSynced = syncedUnitIds.Contains(row.OrgUnitId);
                    if (index >= 0)
                    {
                        if (row.IsDeleted) result.AssignmentsAdded++;
                        row.IsDeleted = false;
                        row.IsPrimary = index == 0;
                    }
                    else if (isSynced && !row.IsDeleted)
                    {
                        row.IsDeleted = true;
                        row.IsPrimary = false;
                        result.AssignmentsRemoved++;
                    }
                    else if (!isSynced && wanted.Count > 0)
                    {
                        row.IsPrimary = false;
                    }
                    _unitOfWork.EmployeeOrgUnits.Update(row);
                }

                for (var i = 0; i < wanted.Count; i++)
                {
                    var (orgUnitId, jobTitleId) = wanted[i];
                    if (rows.Any(r => r.OrgUnitId == orgUnitId && r.JobTitleId == jobTitleId)) continue;
                    await _unitOfWork.EmployeeOrgUnits.AddAsync(new EmployeeOrgUnit
                    {
                        EmployeeId = employeeId, OrgUnitId = orgUnitId, JobTitleId = jobTitleId, IsPrimary = i == 0
                    });
                    result.AssignmentsAdded++;
                }
            }
            await _unitOfWork.SaveChangesAsync();
        }

        // A title can be named as an approver only when one person holds it per unit, so derive the flag from the data.
        private async Task MarkUniqueTitlesAsync(Dictionary<int, List<(int OrgUnitId, int? JobTitleId)>> desired, HashSet<int> syncedTitleIds)
        {
            var maxHolders = desired.Values.SelectMany(x => x)
                .Where(x => x.JobTitleId is not null)
                .GroupBy(x => x)
                .GroupBy(g => g.Key.JobTitleId!.Value, g => g.Count())
                .ToDictionary(g => g.Key, g => g.Max());

            var titles = await _unitOfWork.JobTitles.FindAsync(x => syncedTitleIds.Contains(x.Id));
            foreach (var title in titles)
            {
                title.IsUniquePerOrgUnit = maxHolders.GetValueOrDefault(title.Id) <= 1;
                _unitOfWork.JobTitles.Update(title);
            }
            await _unitOfWork.SaveChangesAsync();
        }
    }
}
