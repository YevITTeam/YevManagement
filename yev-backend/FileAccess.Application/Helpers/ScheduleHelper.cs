namespace FileAccess.Application.Helpers;

public static class ScheduleHelper
{
    // Runs missed while the app was down are not repeated.
    public static DateTime NextRun(TimeSpan at, int days, DateTime now)
    {
        if ((days & 0x7F) == 0) throw new ArgumentOutOfRangeException(nameof(days));
        var next = now.Date + at;
        if (next <= now) next = next.AddDays(1);
        while ((days & (1 << (int)next.DayOfWeek)) == 0) next = next.AddDays(1);
        return next;
    }
}
