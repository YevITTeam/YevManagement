using FileAccess.Domain.Enums;

namespace FileAccess.Application.Dtos.Scans;

// Live state of the one running scan; FE matches the Phase codes.
public class ScanProgress
{
    public const string Idle = "Idle", LoadingDirectory = "LoadingDirectory", SavingDirectory = "SavingDirectory",
        ScanningFolders = "ScanningFolders", Finished = "Finished";

    int _folders, _changed, _groups, _denied, _errors;
    readonly List<string> _warnings = [];

    public bool Running { get; private set; }
    public string Phase { get; set; } = Idle;
    public string? CurrentPath { get; set; }
    public string? Message { get; set; }
    public string RunAs { get; private set; } = "";
    public DateTime? StartedAt { get; private set; }
    public DateTime? FinishedAt { get; private set; }
    public int? RunId { get; set; }
    public int Folders => _folders;
    public int Changed => _changed;
    public int AccessDenied => _denied;
    public int Errors => _errors;
    public string[] Warnings { get { lock (_warnings) return [.. _warnings]; } }

    public void Warn(string message) { lock (_warnings) _warnings.Add(message); }

    /// <summary>A share or server that could not be scanned at all: counted as an error so the run does not read as clean.</summary>
    public void Fail(string message) { Warn(message); Interlocked.Increment(ref _errors); }

    public void Start(string runAs, DateTime now)
    {
        lock (_warnings) _warnings.Clear();
        _folders = _changed = _groups = _denied = _errors = 0;
        (RunAs, Message, StartedAt, FinishedAt, RunId, Running, Phase) = (runAs, null, now, null, null, true, LoadingDirectory);
    }

    public void Finish(DateTime now) { Running = false; FinishedAt = now; Phase = Finished; CurrentPath = null; }

    public void FolderScanned(ScanStatus s) { Interlocked.Increment(ref _folders); ListingFailed(s); }

    // For a folder already counted whose subfolders then could not be listed.
    public void ListingFailed(ScanStatus s)
    {
        if (s == ScanStatus.AccessDenied) Interlocked.Increment(ref _denied);
        else if (s == ScanStatus.Error) Interlocked.Increment(ref _errors);
    }

    public void FoldersChanged(int n) => Interlocked.Add(ref _changed, n);

    public void GroupResolved() => Interlocked.Increment(ref _groups);

    public ScanProgressDto ToDto() => new(Running, Phase, CurrentPath, Message, Warnings, RunAs, StartedAt, FinishedAt,
        _folders, _changed, _groups, _denied, _errors, RunId);
}
