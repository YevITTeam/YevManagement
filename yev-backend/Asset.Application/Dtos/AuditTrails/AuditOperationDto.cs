namespace Asset.Application.Dtos.AuditTrails
{
    // One user action (one request): every table row it wrote, plus names for the foreign keys in those rows.
    public class AuditOperationDto
    {
        public Guid OperationId { get; set; }
        // "Controller.Action", e.g. "Device.Update"; null = background job or rows logged before operations existed.
        public string? Operation { get; set; }
        public string ChangedBy { get; set; } = null!;
        public DateTime ChangedAt { get; set; }
        public List<AuditTrailDto> Entries { get; set; } = new();
        // Field name -> id -> display name, e.g. "SupplierId" -> 12 -> "BABEO".
        public Dictionary<string, Dictionary<int, string>> Refs { get; set; } = new();
    }

    public class AuditOperationFilterRequest
    {
        public int PageIndex { get; set; } = 1;
        public int PageSize { get; set; } = 20;
        // Contains-match on any affected record name.
        public string? Keyword { get; set; }
        public string? ChangedBy { get; set; }
        public DateTime? FromDate { get; set; }
        // Inclusive day.
        public DateTime? ToDate { get; set; }
    }
}
