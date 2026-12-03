namespace Attendance.Application.Dtos.WorkCalendars
{
    public class WorkshopTh2WeekdaysDto
    {
        public int WorkshopId { get; set; }

        // DayOfWeek values: 0 = Sunday … 6 = Saturday.
        public List<int> Weekdays { get; set; } = new();
    }
}
