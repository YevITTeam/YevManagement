using System;
using System.Collections.Generic;
using System.Text;

namespace Shared.Application.Helper
{
    public static class TimeHelper
    {
        // Vietnam wall-clock time. Kind must stay Unspecified: a Utc kind serializes with "Z" and browsers add another 7 hours.
        public static DateTime GetCurrentUtcTime() => DateTime.SpecifyKind(DateTime.UtcNow.AddHours(7), DateTimeKind.Unspecified);
    }
}
