using Microsoft.AspNetCore.Mvc;
using Shared.Application.Authorization;
using Shared.Application.Wrapper;
using Workflow.Application.Dtos.EmployeeOrgUnits;
using Workflow.Application.Dtos.Employees;
using Workflow.Application.Interfaces.Service;

namespace Workflow.Api.Controllers
{
    public class EmployeeController : WorkflowBaseController
    {
        private readonly IEmployeeService _employeeService;
        private readonly IAttendanceSyncService _attendanceSyncService;

        public EmployeeController(IEmployeeService employeeService, IAttendanceSyncService attendanceSyncService)
        {
            _employeeService = employeeService;
            _attendanceSyncService = attendanceSyncService;
        }

        [RequirePermission("Workflow.Organization.Manage")]
        [HttpPost("sync-from-attendance")]
        public async Task<ActionResult<ApiResponse<AttendanceSyncResultDto>>> SyncFromAttendance()
        {
            var result = await _attendanceSyncService.SyncFromAttendanceAsync();
            return Success(result, "Đồng bộ nhân sự từ Attendance thành công.");
        }

        [RequirePermission("Workflow.Organization.View")]
        [HttpGet("grid-list")]
        public async Task<ActionResult<ApiResponse<PagedResponse<EmployeeDto>>>> GetPaged(
            [FromQuery] int pageIndex = 1, [FromQuery] int pageSize = 50, [FromQuery] string? keyword = null)
        {
            var result = await _employeeService.GetPagedAsync(pageIndex, pageSize, keyword);
            return Success(result);
        }

        // Open to designers and requesters: every employee picker searches here instead of loading the whole list.
        [RequirePermission("Workflow.Organization.View", "Workflow.FormDesign.View", "Workflow.Request.Create")]
        [HttpGet("lookup")]
        public async Task<ActionResult<ApiResponse<List<EmployeeLookupDto>>>> Lookup([FromQuery] string? keyword = null, [FromQuery] int[]? ids = null)
        {
            var result = await _employeeService.LookupAsync(keyword, ids ?? Array.Empty<int>());
            return Success(result);
        }

        [RequirePermission("Workflow.Organization.View")]
        [HttpGet("{id}")]
        public async Task<ActionResult<ApiResponse<EmployeeDto>>> GetById(int id)
        {
            var result = await _employeeService.GetByIdAsync(id);
            return Success(result);
        }

        [RequirePermission("Workflow.Organization.Manage")]
        [HttpPost]
        public async Task<IActionResult> Create([FromBody] CreateEmployeeDto request)
        {
            var result = await _employeeService.CreateAsync(request);
            return CreatedSuccess(nameof(GetById), new { id = result.Id }, result, "Thêm nhân sự thành công.");
        }

        [RequirePermission("Workflow.Organization.Manage")]
        [HttpPut("{id}")]
        public async Task<ActionResult<ApiResponse<bool>>> Update(int id, [FromBody] UpdateEmployeeDto request)
        {
            if (id != request.Id) return Fail<bool>("Id không khớp.");

            await _employeeService.UpdateAsync(request);
            return Success(true, "Cập nhật nhân sự thành công.");
        }

        [RequirePermission("Workflow.Organization.Manage")]
        [HttpDelete("{id}")]
        public async Task<ActionResult<ApiResponse<bool>>> Delete(int id)
        {
            await _employeeService.DeleteAsync(id);
            return Success(true, "Xóa nhân sự thành công.");
        }

        [RequirePermission("Workflow.Organization.View")]
        [HttpGet("{id}/org-units")]
        public async Task<ActionResult<ApiResponse<List<EmployeeOrgUnitDto>>>> GetOrgUnits(int id)
        {
            var result = await _employeeService.GetOrgUnitsAsync(id);
            return Success(result);
        }

        [RequirePermission("Workflow.Organization.Manage")]
        [HttpPut("{id}/org-units")]
        public async Task<ActionResult<ApiResponse<List<EmployeeOrgUnitDto>>>> ReplaceOrgUnits(int id, [FromBody] ReplaceEmployeeOrgUnitsDto request)
        {
            var result = await _employeeService.ReplaceOrgUnitsAsync(id, request);
            return Success(result, "Cập nhật đơn vị/chức danh kiêm nhiệm thành công.");
        }

        [RequirePermission("Workflow.Organization.Manage")]
        [HttpPost("{id}/org-units")]
        public async Task<ActionResult<ApiResponse<List<EmployeeOrgUnitDto>>>> AddOrgUnit(int id, [FromBody] ReplaceEmployeeOrgUnitItemDto request)
        {
            var result = await _employeeService.AddOrgUnitAsync(id, request);
            return Success(result, "Gán nhân sự vào đơn vị thành công.");
        }

        [RequirePermission("Workflow.Organization.Manage")]
        [HttpPut("org-unit-assignments/{assignmentId}")]
        public async Task<ActionResult<ApiResponse<List<EmployeeOrgUnitDto>>>> UpdateOrgUnit(int assignmentId, [FromBody] ReplaceEmployeeOrgUnitItemDto request)
        {
            var result = await _employeeService.UpdateOrgUnitAsync(assignmentId, request);
            return Success(result, "Cập nhật gán đơn vị thành công.");
        }

        [RequirePermission("Workflow.Organization.Manage")]
        [HttpDelete("org-unit-assignments/{assignmentId}")]
        public async Task<ActionResult<ApiResponse<bool>>> RemoveOrgUnit(int assignmentId)
        {
            await _employeeService.RemoveOrgUnitAsync(assignmentId);
            return Success(true, "Gỡ nhân sự khỏi đơn vị thành công.");
        }
    }
}
