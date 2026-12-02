using FileAccess.Application.Dtos.Jobs;
using Microsoft.AspNetCore.Mvc;
using Shared.Application.Wrapper;

namespace FileAccess.Api.Controllers
{
    // "FileAccess/" prefix keeps names like Folder/Scan from clashing with other modules on "api/[controller]".
    [ApiController]
    [Route("api/FileAccess/[controller]")]
    public class FileAccessBaseController : ControllerBase
    {
        public const string View = "FileAccess.Folder.View";
        public const string ScanRun = "FileAccess.Scan.Run";
        public const string FolderEdit = "FileAccess.Folder.Edit";
        public const string GroupEdit = "FileAccess.Group.Edit";
        public const string SettingManage = "FileAccess.Setting.Manage";

        protected ActionResult<ApiResponse<T>> Success<T>(T data, string message = "Success") =>
            Ok(new ApiResponse<T> { IsSuccess = true, Message = message, Data = data });

        // Long changes reply as soon as they are accepted; the job tray reports how they end.
        protected ActionResult<ApiResponse<JobDto>> Started(JobDto job) => Success(job, $"{job.Title}: running in the background.");

        // The domain account (DOMAIN\name) the permission checks and AD changes act as.
        protected string CurrentUserName => User.Identity?.Name
            ?? throw new UnauthorizedAccessException("Could not identify the current user.");

        protected string? CurrentFullName => User.FindFirst("FullName")?.Value;
    }
}
