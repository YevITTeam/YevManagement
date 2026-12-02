// One Line × Ca the group covers; codes are filled on read only.
export interface GroupLineDto {
    productionLineId: number;
    shiftTeamId: number;
    lineCode?: string | null;
    teamCode?: string | null;
    shiftTeamCode?: string | null;
    // Working members on the pair; only GroupApi.getAllGroups fills it.
    employeeCount?: number | null;
}

export interface GroupDto {
    id: number;
    groupCode: string;
    groupNameVn: string;
    groupNameJp: string | null;
    departmentId: number;
    departmentNameVn: string;
    workshopId: number;
    workshopNameVn: string;
    allowEatLater: boolean;
    lines: GroupLineDto[];
}
