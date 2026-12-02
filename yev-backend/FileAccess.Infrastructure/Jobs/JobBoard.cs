using System.Collections.Concurrent;
using FileAccess.Application.Dtos.Jobs;
using FileAccess.Application.Interfaces.Engine;
using FileAccess.Domain.Enums;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;
using Shared.Application.Helper;
using Shared.Core.Exceptions;

namespace FileAccess.Infrastructure.Jobs;

// Changes that run for minutes (ACLs over SMB, AD edits waiting for the sync, deleting large trees) run here so the request returns at once.
public class JobBoard : IJobBoard
{
    // ponytail: in memory, so a job running during an app pool recycle is lost (its change may be half done); persist if that matters.
    static readonly ConcurrentDictionary<Guid, JobDto> List = new();
    static readonly TimeSpan KeepFinished = TimeSpan.FromHours(12);

    readonly IServiceScopeFactory _scopes;
    readonly ILogger<JobBoard> _log;

    public JobBoard(IServiceScopeFactory scopes, ILogger<JobBoard> log)
    {
        _scopes = scopes;
        _log = log;
    }

    public JobDto Start(string userName, JobKind kind, string title, int? folderId, string? path, string? group, Func<IServiceProvider, Task<string>> work)
    {
        var now = TimeHelper.GetCurrentUtcTime();
        foreach (var old in List.Values.Where(j => j.FinishedAt < now - KeepFinished)) List.TryRemove(old.Id, out _);
        var job = new JobDto(Guid.NewGuid(), kind, title, folderId, path, group, userName, now, null, JobStatus.Running, null);
        List[job.Id] = job;

        _ = Task.Run(async () =>
        {
            var (status, message) = (JobStatus.Failed, "");
            try
            {
                // The request scope is gone by now, so the work gets its own (DbContext, unit of work).
                await using var scope = _scopes.CreateAsyncScope();
                (status, message) = (JobStatus.Succeeded, await work(scope.ServiceProvider));
            }
            catch (BaseException ex) { message = ex.Message; }
            catch (Exception ex)
            {
                _log.LogError(ex, "{Title} by {Actor} failed", title, userName);
                message = "Failed: " + ex.GetBaseException().Message;
            }
            List[job.Id] = job with { Status = status, Message = message, FinishedAt = TimeHelper.GetCurrentUtcTime() };
        });
        return job;
    }

    public IReadOnlyList<JobDto> Jobs(string userName) =>
        List.Values.Where(j => j.StartedBy.Equals(userName, StringComparison.OrdinalIgnoreCase)).OrderByDescending(j => j.StartedAt).ToList();
}
