using FileAccess.Domain.Enums;

namespace FileAccess.Application.Dtos.Jobs;

// A change running in the background. FolderId/Path or Group say what it touches; Message is the result once it is no longer Running.
public record JobDto(
    Guid Id, JobKind Kind, string Title, int? FolderId, string? Path, string? Group, string StartedBy, DateTime StartedAt, DateTime? FinishedAt,
    JobStatus Status, string? Message);
