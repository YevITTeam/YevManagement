using FileAccess.Application.Dtos.Directory;
using FileAccess.Application.Dtos.Jobs;
using FileAccess.Application.Interfaces.Service;
using Microsoft.AspNetCore.Mvc;
using Shared.Application.Authorization;
using Shared.Application.Wrapper;

namespace FileAccess.Api.Controllers
{
    // Users and security groups as last read from Active Directory, and what they can reach.
    public class DirectoryController : FileAccessBaseController
    {
        private readonly IDirectoryAuditService _audit;
        private readonly IAdGroupEditService _groups;

        public DirectoryController(IDirectoryAuditService audit, IAdGroupEditService groups)
        {
            _audit = audit;
            _groups = groups;
        }

        [RequirePermission(View)]
        [HttpGet("users/search")]
        public async Task<ActionResult<ApiResponse<List<AdUserDto>>>> SearchUsers([FromQuery] string? q) => Success(await _audit.SearchUsersAsync(q));

        [RequirePermission(View)]
        [HttpGet("users/{sam}/access")]
        public async Task<ActionResult<ApiResponse<UserAccessDto>>> UserAccess(string sam) =>
            Success(await _audit.GetUserAccessAsync(sam, CurrentUserName, CurrentFullName));

        [RequirePermission(View)]
        [HttpGet("users/{sam}/access/{folderId:int}/children")]
        public async Task<ActionResult<ApiResponse<List<AccessChildDto>>>> UserAccessChildren(string sam, int folderId) =>
            Success(await _audit.GetAccessChildrenAsync(sam, false, folderId));

        [RequirePermission(View)]
        [HttpGet("groups/search")]
        public async Task<ActionResult<ApiResponse<List<AdGroupDto>>>> SearchGroups([FromQuery] string? q) => Success(await _audit.SearchGroupsAsync(q));

        [RequirePermission(View)]
        [HttpGet("groups/{sam}/access")]
        public async Task<ActionResult<ApiResponse<GroupAccessDto>>> GroupAccess(string sam) => Success(await _audit.GetGroupAccessAsync(sam));

        [RequirePermission(View)]
        [HttpGet("groups/{sam}/access/{folderId:int}/children")]
        public async Task<ActionResult<ApiResponse<List<AccessChildDto>>>> GroupAccessChildren(string sam, int folderId) =>
            Success(await _audit.GetAccessChildrenAsync(sam, true, folderId));

        [RequirePermission(View)]
        [HttpGet("groups/{sam}/members")]
        public async Task<ActionResult<ApiResponse<GroupMembersDto>>> GroupMembers(string sam) => Success(await _audit.GetGroupMembersAsync(sam));

        [RequirePermission(GroupEdit)]
        [HttpPost("groups")]
        public async Task<ActionResult<ApiResponse<JobDto>>> CreateGroup([FromBody] CreateAdGroupDto request) =>
            Started(await _groups.CreateAsync(request, CurrentUserName));

        [RequirePermission(GroupEdit)]
        [HttpPost("groups/{sam}/members/add")]
        public async Task<ActionResult<ApiResponse<JobDto>>> AddMember(string sam, [FromBody] AdGroupMemberChangeDto request) =>
            Started(await _groups.AddMemberAsync(sam, request, CurrentUserName));

        [RequirePermission(GroupEdit)]
        [HttpPost("groups/{sam}/members/remove")]
        public async Task<ActionResult<ApiResponse<JobDto>>> RemoveMember(string sam, [FromBody] AdGroupMemberChangeDto request) =>
            Started(await _groups.RemoveMemberAsync(sam, request, CurrentUserName));
    }
}
