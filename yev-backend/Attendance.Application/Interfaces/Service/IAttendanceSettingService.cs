using Attendance.Application.Dtos.AttendanceSettings;

namespace Attendance.Application.Interfaces.Service
{
    public interface IAttendanceSettingService
    {
        Task<AttendanceSettingDto> GetAsync();

        Task<AttendanceSettingDto> UpdateAsync(UpdateAttendanceSettingDto request);

        // Daily auto-send time for OtFormBatchBackgroundService.
        Task<(TimeOnly RunAt, DateOnly? LastRunDate)> GetBatchScheduleAsync();

        Task<(TimeOnly RunAt, DateOnly? LastRunDate)> GetGeneralAffairsScheduleAsync();

        // Once a day after LogCleanupTime; returns a summary when it ran, null when not due.
        Task<string?> CleanupLogsIfDueAsync();

        // Returns false instead of throwing, matching IEmailService.SendAsync, so the controller picks the message.
        Task<bool> SendTestEmailAsync(SendTestEmailDto request, string senderDisplayName);
    }
}
