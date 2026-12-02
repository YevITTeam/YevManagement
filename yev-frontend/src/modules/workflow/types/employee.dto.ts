export interface EmployeeDto {
    id: number;
    employeeCode: string;
    fullName: string;
    fullNameJp: string | null;
    email: string | null;
    position: string | null;
    userId: number | null;
    isActive: boolean;
    primaryOrgUnitNameVn: string | null;
    primaryJobTitleNameVn: string | null;
}

export interface EmployeeLookupDto {
    id: number;
    employeeCode: string;
    fullName: string;
    // False = cannot log in, so cannot approve or create requests.
    hasAccount: boolean;
}

export interface AttendanceSyncResultDto {
    orgUnitsCreated: number;
    orgUnitsUpdated: number;
    jobTitlesCreated: number;
    employeesCreated: number;
    employeesUpdated: number;
    employeesDeactivated: number;
    employeesLinkedToAccount: number;
    assignmentsAdded: number;
    assignmentsRemoved: number;
    accountsMovedFrom: string[];
}

export interface CreateUpdateEmployeeDto {
    employeeCode: string;
    fullName: string;
    fullNameJp: string | null;
    email: string | null;
    position: string | null;
    userId: number | null;
    isActive: boolean;
}
