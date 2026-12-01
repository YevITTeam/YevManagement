export interface ProductionEmployeeSearchItemDto {
    employeeId: number;
    employeeCode: string;
    fullName: string;
    congDoan: string | null;
    taskName: string | null;
    blockCode: string | null;
    teamCode: string | null;
    shiftTeamCode: string | null;
    shiftTeamNameVn: string | null;
    isLeader: boolean;
    // Actual + other pending forms; only meaningful when ProductionEmployeeApi.search is called with `date`.
    projectedDayToDate: number;
    projectedMonthToDate: number;
    projectedYearToDate: number;
    // Per-employee monthly/yearly limits; null = global default.
    customMonthlyOtHourLimit: number | null;
    customYearlyOtHourLimit: number | null;
}

export interface ProductionOptionDto {
    id: number;
    code: string;
    nameVn: string | null;
    // Task options only.
    staffKind?: string | null;
    // Task and team options: team codes repeat across workshops.
    workshopId?: number | null;
}
