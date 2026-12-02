using FileAccess.Application.Dtos.Folders;
using FileAccess.Application.Dtos.Jobs;
using FileAccess.Application.Dtos.Permissions;
using FileAccess.Application.Interfaces.Service;
using Microsoft.AspNetCore.Mvc;
using Shared.Application.Authorization;
using Shared.Application.Wrapper;

namespace FileAccess.Api.Controllers
{
    public class FolderController : FileAccessBaseController
    {
        private readonly IFolderService _folders;
        private readonly IFolderPermissionService _permissions;

        public FolderController(IFolderService folders, IFolderPermissionService permissions)
        {
            _folders = folders;
            _permissions = permissions;
        }

        // A null parentId returns the server nodes.
        [RequirePermission(View)]
        [HttpGet("children")]
        public async Task<ActionResult<ApiResponse<List<FolderNodeDto>>>> Children([FromQuery] int? parentId) => Success(await _folders.GetChildrenAsync(parentId));

        [RequirePermission(View)]
        [HttpGet("search")]
        public async Task<ActionResult<ApiResponse<List<FolderNodeDto>>>> Search([FromQuery] string? q) => Success(await _folders.SearchAsync(q));

        [RequirePermission(View)]
        [HttpGet("{id:int}/permissions")]
        public async Task<ActionResult<ApiResponse<FolderPermissionsDto>>> Permissions(int id) => Success(await _folders.GetPermissionsAsync(id));

        [RequirePermission(View)]
        [HttpGet("advisor")]
        public async Task<ActionResult<ApiResponse<AdvisorDto>>> Advisor([FromQuery] string? path) => Success(await _folders.AdviseAsync(path));

        [RequirePermission(ScanRun)]
        [HttpPost("{id:int}/rescan")]
        public async Task<ActionResult<ApiResponse<JobDto>>> Rescan(int id) => Started(await _folders.RescanAsync(id, CurrentUserName));

        // Removes the folder and its subfolders from the stored data only; nothing changes on the file server.
        [RequirePermission(SettingManage)]
        [HttpDelete("{id:int}")]
        public async Task<ActionResult<ApiResponse<JobDto>>> Remove(int id) => Started(await _folders.RemoveAsync(id, CurrentUserName));

        // A change runs in the background (minutes on a large tree): the reply only means the password was accepted and it started.
        [RequirePermission(FolderEdit)]
        [HttpPost("{id:int}/grant")]
        public async Task<ActionResult<ApiResponse<JobDto>>> Grant(int id, [FromBody] GrantAccessDto request) =>
            Started(await _permissions.GrantAsync(id, request, CurrentUserName));

        [RequirePermission(FolderEdit)]
        [HttpPost("{id:int}/change")]
        public async Task<ActionResult<ApiResponse<JobDto>>> Change(int id, [FromBody] ChangeAccessDto request) =>
            Started(await _permissions.ChangeAsync(id, request, CurrentUserName));

        [RequirePermission(FolderEdit)]
        [HttpPost("{id:int}/revoke")]
        public async Task<ActionResult<ApiResponse<JobDto>>> Revoke(int id, [FromBody] RevokeAccessDto request) =>
            Started(await _permissions.RevokeAsync(id, request, CurrentUserName));

        [RequirePermission(FolderEdit)]
        [HttpPost("{id:int}/restrict")]
        public async Task<ActionResult<ApiResponse<JobDto>>> Restrict(int id, [FromBody] RestrictAccessDto request) =>
            Started(await _permissions.RestrictAsync(id, request, CurrentUserName));

        [RequirePermission(FolderEdit)]
        [HttpPost("{id:int}/inheritance")]
        public async Task<ActionResult<ApiResponse<JobDto>>> Inheritance(int id, [FromBody] SetInheritanceDto request) =>
            Started(await _permissions.SetInheritanceAsync(id, request, CurrentUserName));
    }
}
