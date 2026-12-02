using FileAccess.Application.Dtos.FileServers;
using FileAccess.Application.Interfaces.Service;
using Microsoft.AspNetCore.Mvc;
using Shared.Application.Authorization;
using Shared.Application.Wrapper;

namespace FileAccess.Api.Controllers
{
    public class FileServerController : FileAccessBaseController
    {
        private readonly IFileServerService _service;

        public FileServerController(IFileServerService service)
        {
            _service = service;
        }

        [RequirePermission(View)]
        [HttpGet]
        public async Task<ActionResult<ApiResponse<List<FileServerDto>>>> GetAll() => Success(await _service.GetAllAsync());

        [RequirePermission(SettingManage)]
        [HttpPost]
        public async Task<ActionResult<ApiResponse<SaveFileServerResultDto>>> Create([FromBody] SaveFileServerDto request) =>
            Success(await _service.CreateAsync(request, CurrentUserName), "Server registered.");

        [RequirePermission(SettingManage)]
        [HttpPut("{id:int}")]
        public async Task<ActionResult<ApiResponse<SaveFileServerResultDto>>> Update(int id, [FromBody] SaveFileServerDto request) =>
            Success(await _service.UpdateAsync(id, request, CurrentUserName), "Server saved.");

        [RequirePermission(SettingManage)]
        [HttpPost("{id:int}/agent-key")]
        public async Task<ActionResult<ApiResponse<AgentKeyDto>>> SetAgentKey(int id, [FromBody] SetAgentKeyDto request) =>
            Success(await _service.SetAgentKeyAsync(id, request, CurrentUserName), "Agent key saved.");

        [RequirePermission(SettingManage)]
        [HttpDelete("{id:int}")]
        public async Task<ActionResult<ApiResponse<bool>>> Delete(int id)
        {
            await _service.DeleteAsync(id);
            return Success(true, "Server deleted.");
        }

        [RequirePermission(View)]
        [HttpPost("{id:int}/check")]
        public async Task<ActionResult<ApiResponse<FileServerDto>>> Check(int id) => Success(await _service.CheckAgentAsync(id));
    }
}
