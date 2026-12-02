using System.Text;
using FileAccess.Application.Dtos.Scans;
using FileAccess.Application.Interfaces.Service;
using Microsoft.AspNetCore.Mvc;
using Shared.Application.Authorization;
using Shared.Application.Wrapper;

namespace FileAccess.Api.Controllers
{
    public class ScanController : FileAccessBaseController
    {
        private readonly IScanService _service;

        public ScanController(IScanService service)
        {
            _service = service;
        }

        [RequirePermission(View)]
        [HttpGet("status")]
        public async Task<ActionResult<ApiResponse<ScanStatusDto>>> Status() => Success(await _service.GetStatusAsync());

        [RequirePermission(ScanRun)]
        [HttpPost("start")]
        public async Task<ActionResult<ApiResponse<ScanProgressDto>>> Start([FromBody] StartScanDto request) =>
            Success(await _service.StartAsync(request, CurrentUserName), "Scan started.");

        [RequirePermission(ScanRun)]
        [HttpPost("cancel")]
        public ActionResult<ApiResponse<bool>> Cancel()
        {
            _service.Cancel();
            return Success(true, "Cancelling the scan.");
        }

        [RequirePermission(View)]
        [HttpGet("schedule")]
        public async Task<ActionResult<ApiResponse<ScanScheduleDto>>> GetSchedule() => Success(await _service.GetScheduleAsync());

        [RequirePermission(SettingManage)]
        [HttpPut("schedule")]
        public async Task<ActionResult<ApiResponse<ScanScheduleDto>>> SaveSchedule([FromBody] SaveScanScheduleDto request) =>
            Success(await _service.SaveScheduleAsync(request), "Scan schedule saved.");

        [RequirePermission(View)]
        [HttpGet("runs")]
        public async Task<ActionResult<ApiResponse<PagedResponse<ScanRunDto>>>> Runs([FromQuery] int pageIndex = 1, [FromQuery] int pageSize = 20) =>
            Success(await _service.GetRunsAsync(pageIndex, pageSize));

        // Explicit entries only, paged; the full table is the CSV export.
        [RequirePermission(View)]
        [HttpGet("report")]
        public async Task<ActionResult<ApiResponse<PagedResponse<ReportRowDto>>>> Report(
            [FromQuery] int pageIndex = 1, [FromQuery] int pageSize = 50, [FromQuery] string? keyword = null) =>
            Success(await _service.GetReportAsync(pageIndex, pageSize, keyword));

        // Streamed row by row: the full export has millions of rows and must not be built in memory.
        [RequirePermission(View)]
        [HttpGet("export")]
        public async Task Export([FromQuery] bool explicitOnly = true, CancellationToken ct = default)
        {
            Response.ContentType = "text/csv; charset=utf-8";
            Response.Headers.ContentDisposition = $"attachment; filename=\"folder-permissions-{DateTime.Now:yyyyMMdd-HHmm}.csv\"";
            await using var writer = new StreamWriter(Response.Body, new UTF8Encoding(true), 64 * 1024); // BOM so Excel reads non-ASCII folder names
            await writer.WriteAsync("Server,Share,Path,Level,Inheritance disabled,Scan status,Principal,Type,Permissions,Allow/Deny,Inherited\r\n");
            await foreach (var r in _service.ExportAsync(explicitOnly, ct))
            {
                await writer.WriteAsync(string.Join(',', Csv(r.Server), Csv(r.Share), Csv(r.Path), r.Depth, r.InheritanceDisabled, r.Status,
                    Csv(r.Principal), r.Type, Csv(r.Rights), r.AccessType, r.Inherited));
                await writer.WriteAsync("\r\n");
            }
        }

        static string Csv(string? s) => "\"" + (s ?? "").Replace("\"", "\"\"") + "\"";
    }
}
