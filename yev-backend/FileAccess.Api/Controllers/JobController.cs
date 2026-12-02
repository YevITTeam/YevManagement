using FileAccess.Application.Dtos.Jobs;
using FileAccess.Application.Interfaces.Engine;
using Microsoft.AspNetCore.Mvc;
using Shared.Application.Authorization;
using Shared.Application.Wrapper;

namespace FileAccess.Api.Controllers
{
    // Long changes the current user started, so the job tray can follow them from any screen.
    public class JobController : FileAccessBaseController
    {
        private readonly IJobBoard _jobs;

        public JobController(IJobBoard jobs)
        {
            _jobs = jobs;
        }

        [RequirePermission(View)]
        [HttpGet]
        public ActionResult<ApiResponse<IReadOnlyList<JobDto>>> Mine() => Success(_jobs.Jobs(CurrentUserName));
    }
}
