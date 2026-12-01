"use client";

import { useEffect, useState, type ReactNode } from "react";
import { Plus, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { GroupApi } from "@/modules/attendance/api/group.api";
import type { GroupDto } from "@/modules/attendance/types/group.dto";
import { DepartmentApi } from "@/modules/attendance/api/department.api";
import type { DepartmentDto } from "@/modules/attendance/types/department.dto";
import { WorkshopApi } from "@/modules/attendance/api/workshop.api";
import type { WorkshopDto } from "@/modules/attendance/types/workshop.dto";
import { SearchableSelect, type SelectOption } from "@/components/ui/SearchableSelect";
import { StyledSelect } from "@/components/ui/StyledSelect";
import { ProductionEmployeeApi } from "@/modules/attendance/api/production-employee.api";
import type { ProductionOptionDto } from "@/modules/attendance/types/production-employee.dto";
import { RequiredMark } from "@/components/ui/RequiredMark";
import { JobTitleApi } from "@/modules/attendance/api/job-title.api";
import type { JobTitleDto } from "@/modules/attendance/types/job-title.dto";
import type { EmployeeDto } from "@/modules/attendance/types/employee.dto";
import type { EmployeeScopeDto } from "@/modules/attendance/api/employee.api";
import { AuthApi } from "@/modules/auth/api/auth.api";
import type { UserDto } from "@/modules/auth/types/auth.dto";
import { useDialogReset } from "@/modules/common/hooks/useDialogReset";
import { useAttendanceSetting } from "@/modules/attendance/hooks/useAttendanceSetting";

// JobTitleTerminalLevel: 0=None, 1=DepartmentManager, 2=WorkshopManager, 3=GeneralDirector.
const TERMINAL_LEVEL_NONE = 0;
const TERMINAL_LEVEL_DEPARTMENT_MANAGER = 1;

export interface EmployeeFormValues {
    code: string;
    firstName: string;
    lastName: string;
    userName: string | null;
    // Depends on the job title's TerminalLevel: None → groupId required; DepartmentManager → departmentId
    // required; WorkshopManager/GeneralDirector → both null.
    groupId: number | null;
    departmentId: number | null;
    // Department Managers: the (workshop, department) pairs they approve for (0 = not chosen yet).
    approvalScopes: { workshopId: number; departmentId: number }[];
    jobTitleId: number | null;
    // Per-employee OT limits; null = global default. No daily override — the daily limit is always shared.
    customMonthlyOtHourLimit: number | null;
    customYearlyOtHourLimit: number | null;
    // Line × Ca × TT/GT of one of the department's groups; picking it also picks that group.
    productionLineId: number | null;
    shiftTeamId: number | null;
    congDoan: string | null;
    taskName: string | null;
}

interface EmployeeFormProps {
    isOpen: boolean;
    mode: "create" | "edit";
    initial?: EmployeeDto | null;
    loading?: boolean;
    onClose: () => void;
    onSubmit: (values: EmployeeFormValues) => void | Promise<void>;
    // Coordinator scope: restricts the dropdowns to what BE actually allows, avoiding a 400 after picking.
    // undefined/null/companyWide = load the whole company.
    scope?: EmployeeScopeDto | null;
    // Show the per-employee OT limit fields when editing (create mode always shows them). Needs
    // Attendance.Employee.UpdateOtLimit because the limits are saved through a separate endpoint.
    canEditOtLimit?: boolean;
}

const emptyValues: EmployeeFormValues = {
    code: "",
    firstName: "",
    lastName: "",
    userName: null,
    groupId: null,
    departmentId: null,
    approvalScopes: [],
    jobTitleId: null,
    customMonthlyOtHourLimit: null,
    customYearlyOtHourLimit: null,
    productionLineId: null,
    shiftTeamId: null,
    congDoan: null,
    taskName: null,
};

interface LinePair {
    groupId: number;
    productionLineId: number;
    shiftTeamId: number;
    lineCode: string;
    teamCode: string | null;
    shiftTeamCode: string;
}

const fieldLabelClassName = "mb-1.5 block text-xs font-medium text-[#5e3f3a]";
const fieldClassName =
    "h-9 w-full rounded-lg border border-[#e0e3e5] bg-white px-3 text-sm text-[#191c1e] outline-none transition focus:border-[#e3000f] focus:ring-2 focus:ring-[#ffe0e3] disabled:cursor-not-allowed disabled:bg-[#f8fafc]";
const hourFieldClassName = fieldClassName.replace("w-full", "w-24");
const selectTriggerClassName = `${fieldClassName} pr-9`;

export default function EmployeeForm({ isOpen, mode, initial, loading = false, onClose, onSubmit, scope, canEditOtLimit = false }: EmployeeFormProps) {
    const t = useTranslations("Attendance.Employee");
    const tProduction = useTranslations("Attendance.ProductionEmployeeList");
    const tCommon = useTranslations("Common");
    const { setting } = useAttendanceSetting();
    const [values, setValues] = useState<EmployeeFormValues>(emptyValues);
    const [groups, setGroups] = useState<GroupDto[]>([]);
    const [departments, setDepartments] = useState<DepartmentDto[]>([]);
    const [workshops, setWorkshops] = useState<WorkshopDto[]>([]);
    const [jobTitles, setJobTitles] = useState<JobTitleDto[]>([]);
    const [usersWithRoles, setUsersWithRoles] = useState<UserDto[]>([]);
    const [showUserSuggestions, setShowUserSuggestions] = useState(false);
    const [shiftTeamNames, setShiftTeamNames] = useState<Record<string, string>>({});
    const [congDoanOptions, setCongDoanOptions] = useState<string[]>([]);
    const [tasks, setTasks] = useState<ProductionOptionDto[]>([]);
    // Only filters the group list: an employee's department is derived from their group, not stored.
    // null = not picked manually, follow the selected group's department.
    const [departmentFilter, setDepartmentFilter] = useState<number | "" | null>(null);
    const [workshopFilter, setWorkshopFilter] = useState<number | "" | null>(null);

    // When restricted, use the lists BE returned in `scope` directly instead of fetching + syncing state in an effect.
    const isScopeRestricted = Boolean(scope && !scope.companyWide);
    const effectiveGroups = isScopeRestricted ? scope!.groups : groups;
    const effectiveDepartments = isScopeRestricted ? scope!.departments : departments;
    const effectiveWorkshops = isScopeRestricted ? scope!.workshops : workshops;

    useEffect(() => {
        if (!isOpen) return;
        if (!isScopeRestricted) {
            GroupApi.getAllGroups()
                .then((data) => setGroups(data))
                .catch((err) => console.error(err));
            DepartmentApi.getAllDepartments()
                .then((data) => setDepartments(data))
                .catch((err) => console.error(err));
            WorkshopApi.getAllWorkshops()
                .then((data) => setWorkshops(data))
                .catch((err) => console.error(err));
        }
        JobTitleApi.getAllJobTitles()
            .then((data) => setJobTitles(data))
            .catch((err) => console.error(err));
        AuthApi.getAllUsersWithRoles()
            .then((data) => setUsersWithRoles(data))
            .catch((err) => console.error(err));
        ProductionEmployeeApi.getShiftTeamOptions()
            .then((data) => setShiftTeamNames(Object.fromEntries(data.map((s) => [s.code, s.nameVn ?? s.code]))))
            .catch((err) => console.error(err));
        ProductionEmployeeApi.getCongDoanOptions()
            .then(setCongDoanOptions)
            .catch((err) => console.error(err));
        ProductionEmployeeApi.getTaskOptions()
            .then(setTasks)
            .catch((err) => console.error(err));
    }, [isOpen, isScopeRestricted]);

    useDialogReset(isOpen, initial, (current) => {
        setDepartmentFilter(null);
        setWorkshopFilter(null);
        setValues(
            current
                ? {
                      code: current.code,
                      firstName: current.firstName,
                      lastName: current.lastName,
                      userName: current.userName,
                      groupId: current.groupId,
                      departmentId: current.departmentId,
                      approvalScopes: current.approvalScopes.map((s) => ({ workshopId: s.workshopId, departmentId: s.departmentId })),
                      jobTitleId: current.jobTitleId,
                      customMonthlyOtHourLimit: current.customMonthlyOtHourLimit,
                      customYearlyOtHourLimit: current.customYearlyOtHourLimit,
                      productionLineId: current.productionLineId ?? null,
                      shiftTeamId: current.shiftTeamId ?? null,
                      congDoan: current.congDoan ?? null,
                      taskName: current.taskName ?? null,
                  }
                : emptyValues
        );
    });

    if (!isOpen) return null;

    const selectedJobTitle = jobTitles.find((jt) => jt.id === values.jobTitleId);
    const terminalLevel = selectedJobTitle?.terminalLevel ?? TERMINAL_LEVEL_NONE;
    const needsGroup = terminalLevel === TERMINAL_LEVEL_NONE;
    const needsDepartment = terminalLevel === TERMINAL_LEVEL_DEPARTMENT_MANAGER;

    const jobTitleOptions: SelectOption[] = jobTitles.map((jt) => ({ value: jt.id, label: jt.name, searchText: jt.name.toLowerCase() }));
    const departmentOptions: SelectOption[] = effectiveDepartments.map((d) => ({
        value: d.id,
        label: d.departmentNameVn,
        searchText: d.departmentNameVn.toLowerCase(),
    }));

    const workshopOptions: SelectOption[] = effectiveWorkshops.map((w) => ({
        value: w.id,
        label: w.workshopNameVn,
        searchText: w.workshopNameVn.toLowerCase(),
    }));

    const selectedGroup = effectiveGroups.find((g) => g.id === values.groupId);
    const effectiveDepartmentFilter = departmentFilter ?? selectedGroup?.departmentId ?? "";
    const effectiveWorkshopFilter = workshopFilter ?? selectedGroup?.workshopId ?? "";
    const filteredGroupOptions = effectiveGroups
        .filter((g) => (effectiveDepartmentFilter === "" || g.departmentId === effectiveDepartmentFilter)
            && (effectiveWorkshopFilter === "" || g.workshopId === effectiveWorkshopFilter))
        .map((g) => ({ value: g.id, label: g.groupNameVn, searchText: g.groupNameVn.toLowerCase() }));

    // Only the Line × Ca the department's groups (same workshop) cover; the group follows the picked pair.
    const linePairs: LinePair[] = selectedGroup
        ? effectiveGroups
              .filter((g) => g.departmentId === selectedGroup.departmentId && g.workshopId === selectedGroup.workshopId)
              .flatMap((g) => (g.lines ?? []).map((l) => ({ ...l, groupId: g.id, lineCode: l.lineCode ?? "", teamCode: l.teamCode ?? null, shiftTeamCode: l.shiftTeamCode ?? "" })))
        : [];
    const uniqueBy = <T,>(items: T[], key: (item: T) => string | number) => items.filter((item, i) => items.findIndex((x) => key(x) === key(item)) === i);
    const lineOptions: SelectOption[] = uniqueBy(linePairs, (p) => p.productionLineId)
        .sort((a, b) => a.lineCode.localeCompare(b.lineCode))
        .map((p) => ({ value: p.productionLineId, label: p.lineCode, searchText: p.lineCode.toLowerCase() }));
    const selectedPair = linePairs.find((p) => p.productionLineId === values.productionLineId);
    const shiftOptions = uniqueBy(linePairs.filter((p) => p.productionLineId === values.productionLineId), (p) => p.shiftTeamId)
        .map((p) => ({ value: p.shiftTeamId, label: shiftTeamNames[p.shiftTeamCode] ?? p.shiftTeamCode }));

    // The task decides TT/GT, so its label carries the kind.
    const workshopTasks = selectedGroup ? tasks.filter((x) => x.workshopId === selectedGroup.workshopId) : [];
    const taskOptions: SelectOption[] = workshopTasks.map((x) => ({ value: x.id, label: `${x.code} · ${x.staffKind}`, searchText: x.code.toLowerCase() }));
    const selectedTask = workshopTasks.find((x) => x.code.toLowerCase() === (values.taskName ?? "").toLowerCase());

    // Keeps whatever the user did not change when possible, then moves the person to the group owning the pair.
    const pickPair = (lineId: number | null, shiftTeamId: number | null) => {
        const onLine = linePairs.filter((p) => p.productionLineId === lineId);
        const pair = onLine.find((p) => p.shiftTeamId === shiftTeamId) ?? onLine[0];
        if (!pair) return;
        setValues((current) => ({
            ...current,
            groupId: pair.groupId,
            productionLineId: pair.productionLineId,
            shiftTeamId: pair.shiftTeamId,
            // A new line brings its own Công đoạn; BE fills it when left blank.
            congDoan: pair.productionLineId === current.productionLineId ? current.congDoan : null,
        }));
    };

    const handleGroupChange = (v: number | "") => {
        const group = effectiveGroups.find((g) => g.id === v);
        setValues((current) => {
            const covered = group?.lines?.some((l) => l.productionLineId === current.productionLineId && l.shiftTeamId === current.shiftTeamId);
            const first = group?.lines?.[0];
            // Tasks are per workshop, so one from another workshop no longer fits.
            const taskName = tasks.some((x) => x.workshopId === group?.workshopId && x.code.toLowerCase() === (current.taskName ?? "").toLowerCase()) ? current.taskName : null;
            if (!group || covered || !first) return { ...current, taskName, groupId: v === "" ? null : v };
            return {
                ...current,
                taskName,
                groupId: group.id,
                productionLineId: first.productionLineId,
                shiftTeamId: first.shiftTeamId,
                congDoan: first.productionLineId === current.productionLineId ? current.congDoan : null,
            };
        });
    };

    const handleDepartmentFilterChange = (v: number | "") => {
        setDepartmentFilter(v);
        // Selected group no longer belongs to the new department → clear it.
        setValues((current) => {
            const currentGroup = effectiveGroups.find((g) => g.id === current.groupId);
            return v !== "" && currentGroup && currentGroup.departmentId !== v ? { ...current, groupId: null } : current;
        });
    };

    const handleWorkshopFilterChange = (v: number | "") => {
        setWorkshopFilter(v);
        setValues((current) => {
            const currentGroup = effectiveGroups.find((g) => g.id === current.groupId);
            return v !== "" && currentGroup && currentGroup.workshopId !== v ? { ...current, groupId: null } : current;
        });
    };

    const updateScope = (index: number, patch: Partial<{ workshopId: number; departmentId: number }>) =>
        setValues((current) => ({
            ...current,
            approvalScopes: current.approvalScopes.map((s, i) => (i === index ? { ...s, ...patch } : s)),
        }));

    const handleJobTitleChange = (value: number | "") => {
        const nextJobTitleId = value === "" ? null : value;
        const nextJobTitle = jobTitles.find((jt) => jt.id === nextJobTitleId);
        const nextTerminalLevel = nextJobTitle?.terminalLevel ?? TERMINAL_LEVEL_NONE;
        // Changing the job-title kind invalidates the previous department/group, so reset to avoid sending stale fields.
        setValues((current) => ({
            ...current,
            jobTitleId: nextJobTitleId,
            groupId: nextTerminalLevel === TERMINAL_LEVEL_NONE ? current.groupId : null,
            departmentId: nextTerminalLevel === TERMINAL_LEVEL_DEPARTMENT_MANAGER ? current.departmentId : null,
            approvalScopes: nextTerminalLevel === TERMINAL_LEVEL_DEPARTMENT_MANAGER ? current.approvalScopes : [],
        }));
    };

    const handleSubmit = (event: React.FormEvent) => {
        event.preventDefault();
        if (!values.code.trim() || !values.firstName.trim() || !values.lastName.trim()) return;
        if (needsGroup && !values.groupId) return;
        if (needsDepartment && (values.approvalScopes.length === 0 || values.approvalScopes.some((s) => !s.workshopId || !s.departmentId))) return;
        onSubmit({ ...values, departmentId: needsDepartment ? values.approvalScopes[0].departmentId : values.departmentId });
    };

    const userNameFilter = (values.userName ?? "").trim().toLowerCase();
    const filteredUserSuggestions = (
        userNameFilter
            ? usersWithRoles.filter(
                  (u) => u.userName.toLowerCase().includes(userNameFilter) || u.fullName.toLowerCase().includes(userNameFilter)
              )
            : usersWithRoles
    ).slice(0, 8);

    const showOtLimit = mode === "create" || canEditOtLimit;

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <div className="fixed inset-0 bg-black/40" onClick={() => !loading && onClose()} />

            <div
                role="dialog"
                aria-modal="true"
                aria-labelledby="employee-form-title"
                className="z-60 flex max-h-full w-full max-w-4xl flex-col rounded-xl border border-[#e0e3e5] bg-white shadow-xl"
            >
                <div className="flex items-center justify-between border-b border-[#e0e3e5] px-6 py-4">
                    <h3 id="employee-form-title" className="text-lg font-semibold text-[#191c1e]">
                        {mode === "create" ? t("createTitle") : t("editTitle")}
                    </h3>
                    <button
                        type="button"
                        onClick={() => !loading && onClose()}
                        className="cursor-pointer text-[#5e3f3a] transition hover:text-[#191c1e]"
                        aria-label={tCommon("close")}
                    >
                        <X className="h-5 w-5" />
                    </button>
                </div>

                <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
                    <div className="min-h-0 flex-1 divide-y divide-[#f1f5f9] overflow-y-auto px-6 py-5">
                        <FormSection title={t("sectionPersonal")}>
                            <label className="block">
                                <span className={fieldLabelClassName}>{t("fieldCode")}<RequiredMark /></span>
                                <input
                                    value={values.code}
                                    onChange={(event) => setValues((current) => ({ ...current, code: event.target.value }))}
                                    disabled={loading}
                                    autoFocus
                                    required
                                    className={fieldClassName}
                                />
                            </label>
                            <label className="block">
                                <span className={fieldLabelClassName}>{t("fieldLastName")}<RequiredMark /></span>
                                <input
                                    value={values.lastName}
                                    onChange={(event) => setValues((current) => ({ ...current, lastName: event.target.value }))}
                                    placeholder={t("fieldLastNamePlaceholder")}
                                    disabled={loading}
                                    required
                                    className={fieldClassName}
                                />
                            </label>
                            <label className="block">
                                <span className={fieldLabelClassName}>{t("fieldFirstName")}<RequiredMark /></span>
                                <input
                                    value={values.firstName}
                                    onChange={(event) => setValues((current) => ({ ...current, firstName: event.target.value }))}
                                    placeholder={t("fieldFirstNamePlaceholder")}
                                    disabled={loading}
                                    required
                                    className={fieldClassName}
                                />
                            </label>
                            <label className="relative block">
                                <span className={fieldLabelClassName}>{t("fieldUserName")}</span>
                                <input
                                    value={values.userName ?? ""}
                                    onChange={(event) =>
                                        setValues((current) => ({ ...current, userName: event.target.value.trim() ? event.target.value : null }))
                                    }
                                    onFocus={() => setShowUserSuggestions(true)}
                                    onBlur={() => setShowUserSuggestions(false)}
                                    disabled={loading}
                                    autoComplete="off"
                                    className={fieldClassName}
                                />
                                {showUserSuggestions && filteredUserSuggestions.length > 0 && (
                                    <ul className="absolute z-10 mt-1 max-h-56 w-full min-w-56 overflow-y-auto rounded-lg border border-[#e0e3e5] bg-white shadow-lg">
                                        {filteredUserSuggestions.map((u) => (
                                            <li key={u.id}>
                                                <button
                                                    type="button"
                                                    onMouseDown={(event) => event.preventDefault()}
                                                    onClick={() => {
                                                        setValues((current) => ({ ...current, userName: u.userName }));
                                                        setShowUserSuggestions(false);
                                                    }}
                                                    className="block w-full cursor-pointer px-3 py-2 text-left text-sm hover:bg-[#f8fafc]"
                                                >
                                                    <div className="font-semibold text-[#191c1e]">{u.fullName || u.userName}</div>
                                                    <div className="text-xs text-[#5e3f3a]">{u.userName}</div>
                                                </button>
                                            </li>
                                        ))}
                                    </ul>
                                )}
                            </label>
                        </FormSection>

                        <FormSection title={t("sectionOrg")}>
                            <label className="block">
                                <span className={fieldLabelClassName}>{t("fieldJobTitle")}</span>
                                <SearchableSelect
                                    options={jobTitleOptions}
                                    value={values.jobTitleId ?? ""}
                                    onChange={handleJobTitleChange}
                                    placeholder={t("fieldJobTitlePlaceholder")}
                                    disabled={loading}
                                    triggerClassName={selectTriggerClassName}
                                />
                            </label>

                            {needsDepartment && (
                                <div className="space-y-2 sm:col-span-2 lg:col-span-3">
                                    <span className={fieldLabelClassName}>{t("fieldApprovalScopes")}<RequiredMark /></span>
                                    {values.approvalScopes.map((scopeRow, index) => (
                                        <div key={index} className="flex flex-wrap items-center gap-2">
                                            <div className="w-44 max-w-full">
                                                <SearchableSelect
                                                    options={workshopOptions}
                                                    value={scopeRow.workshopId || ""}
                                                    onChange={(v) => updateScope(index, { workshopId: v === "" ? 0 : v })}
                                                    placeholder={t("fieldWorkshopPlaceholder")}
                                                    ariaLabel={t("fieldWorkshop")}
                                                    disabled={loading}
                                                    triggerClassName={selectTriggerClassName}
                                                />
                                            </div>
                                            <div className="min-w-40 flex-1">
                                                <SearchableSelect
                                                    options={departmentOptions}
                                                    value={scopeRow.departmentId || ""}
                                                    onChange={(v) => updateScope(index, { departmentId: v === "" ? 0 : v })}
                                                    placeholder={t("fieldDepartmentPlaceholder")}
                                                    ariaLabel={t("fieldDepartment")}
                                                    disabled={loading}
                                                    triggerClassName={selectTriggerClassName}
                                                />
                                            </div>
                                            <button
                                                type="button"
                                                onClick={() => setValues((current) => ({ ...current, approvalScopes: current.approvalScopes.filter((_, i) => i !== index) }))}
                                                disabled={loading}
                                                title={t("removeApprovalScope")}
                                                aria-label={t("removeApprovalScope")}
                                                className="inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-[#e0e3e5] text-[#5e3f3a] transition hover:bg-[#f2f4f6] disabled:opacity-50"
                                            >
                                                <X className="h-4 w-4" />
                                            </button>
                                        </div>
                                    ))}
                                    <button
                                        type="button"
                                        onClick={() => setValues((current) => ({ ...current, approvalScopes: [...current.approvalScopes, { workshopId: 0, departmentId: 0 }] }))}
                                        disabled={loading}
                                        className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-dashed border-[#e0e3e5] px-3 py-1.5 text-xs font-semibold text-[#5e3f3a] transition hover:border-[#e3000f] hover:text-[#e3000f] disabled:opacity-50"
                                    >
                                        <Plus className="h-3.5 w-3.5" /> {t("addApprovalScope")}
                                    </button>
                                </div>
                            )}

                            {needsGroup && (
                                <label className="block">
                                    <span className={fieldLabelClassName}>{t("fieldWorkshop")}</span>
                                    <SearchableSelect
                                        options={workshopOptions}
                                        value={effectiveWorkshopFilter}
                                        onChange={(v) => handleWorkshopFilterChange(v)}
                                        placeholder={t("filterAll")}
                                        disabled={loading}
                                        triggerClassName={selectTriggerClassName}
                                    />
                                </label>
                            )}
                            {needsGroup && (
                                <label className="block">
                                    <span className={fieldLabelClassName}>{t("fieldDepartment")}</span>
                                    <SearchableSelect
                                        options={departmentOptions}
                                        value={effectiveDepartmentFilter}
                                        onChange={(v) => handleDepartmentFilterChange(v)}
                                        placeholder={t("filterAll")}
                                        disabled={loading}
                                        triggerClassName={selectTriggerClassName}
                                    />
                                </label>
                            )}
                            {needsGroup && (
                                <label className="block">
                                    <span className={fieldLabelClassName}>{t("fieldGroup")}<RequiredMark /></span>
                                    <SearchableSelect
                                        options={filteredGroupOptions}
                                        value={values.groupId ?? ""}
                                        onChange={handleGroupChange}
                                        disabled={loading}
                                        triggerClassName={selectTriggerClassName}
                                    />
                                </label>
                            )}

                            {/* Workshop Manager / Director carry no group or department. */}
                            {!needsGroup && !needsDepartment && (
                                <p className="text-sm text-[#8a8f94] sm:col-span-2 lg:col-span-3 lg:pt-7">{t("orgUnitCompanyWide")}</p>
                            )}
                        </FormSection>

                        {needsGroup && selectedGroup && (
                            <FormSection title={t("productionFilters")}>
                                {/* Any Line × Ca of the department's groups can be picked; the group follows it. */}
                                {lineOptions.length > 0 && (
                                    <label className="block">
                                        <span className={fieldLabelClassName}>{tProduction("fieldLine")}</span>
                                        <SearchableSelect
                                            options={lineOptions}
                                            value={values.productionLineId ?? ""}
                                            onChange={(v) => v !== "" && pickPair(v, values.shiftTeamId)}
                                            disabled={loading}
                                            triggerClassName={selectTriggerClassName}
                                        />
                                    </label>
                                )}
                                {lineOptions.length > 0 && (
                                    <div>
                                        <span className={fieldLabelClassName}>{tProduction("fieldShiftTeam")}</span>
                                        <StyledSelect
                                            options={shiftOptions}
                                            value={values.shiftTeamId ?? 0}
                                            onChange={(v) => pickPair(values.productionLineId, v)}
                                            disabled={loading || shiftOptions.length === 0}
                                            triggerClassName={`${selectTriggerClassName} text-left`}
                                            ariaLabel={tProduction("fieldShiftTeam")}
                                        />
                                    </div>
                                )}
                                {lineOptions.length > 0 && (
                                    <div>
                                        <span className={fieldLabelClassName}>{tProduction("colTeam")}</span>
                                        {/* Set by the line's team in Danh mục, never typed per person. */}
                                        <div title={t("teamFollowsLineHint")} className={`${fieldClassName} flex items-center bg-[#f8fafc] text-[#5e3f3a]`}>
                                            {selectedPair?.teamCode ?? "-"}
                                        </div>
                                    </div>
                                )}
                                <label className="block">
                                    <span className={fieldLabelClassName}>{tProduction("colCongDoan")}</span>
                                    <input
                                        value={values.congDoan ?? ""}
                                        onChange={(event) => setValues((current) => ({ ...current, congDoan: event.target.value || null }))}
                                        list="employee-cong-doan-options"
                                        maxLength={50}
                                        disabled={loading}
                                        className={fieldClassName}
                                    />
                                    {/* Reports group by exact text, so suggest existing values to avoid near-duplicates. */}
                                    <datalist id="employee-cong-doan-options">
                                        {congDoanOptions.map((option) => (
                                            <option key={option} value={option} />
                                        ))}
                                    </datalist>
                                </label>
                                <label className="block">
                                    <span className={fieldLabelClassName}>{tProduction("colTaskName")}</span>
                                    <SearchableSelect
                                        options={taskOptions}
                                        value={selectedTask?.id ?? ""}
                                        onChange={(v) => {
                                            const task = workshopTasks.find((x) => x.id === v);
                                            setValues((current) => ({ ...current, taskName: task?.code ?? null }));
                                        }}
                                        placeholder={values.taskName && !selectedTask ? values.taskName : ""}
                                        disabled={loading}
                                        triggerClassName={selectTriggerClassName}
                                    />
                                </label>
                            </FormSection>
                        )}

                        {/* Saved apart from the main PUT: POST carries them on create, edit goes through PUT /{id}/ot-limit. */}
                        {showOtLimit && (
                            <FormSection title={t("otLimitDialogTitle")}>
                                {(
                                    [
                                        ["customMonthlyOtHourLimit", t("otLimitMonthly"), setting.monthlyOtHourLimit],
                                        ["customYearlyOtHourLimit", t("otLimitYearly"), setting.yearlyOtHourLimit],
                                    ] as const
                                ).map(([field, label, defaultLimit]) => (
                                    <label key={field} className="block">
                                        <span className={fieldLabelClassName}>{label}</span>
                                        <span className="flex items-center gap-1.5">
                                            <input
                                                type="number"
                                                step="1"
                                                min={1}
                                                value={values[field] ?? ""}
                                                onChange={(event) =>
                                                    setValues((current) => ({
                                                        ...current,
                                                        [field]: event.target.value === "" ? null : Number(event.target.value),
                                                    }))
                                                }
                                                placeholder={String(defaultLimit)}
                                                title={t("fieldCustomOtHourLimitHint")}
                                                disabled={loading}
                                                className={hourFieldClassName}
                                            />
                                            <span className="text-xs text-[#8a8f94]">{t("unitHour")}</span>
                                        </span>
                                    </label>
                                ))}
                            </FormSection>
                        )}
                    </div>

                    <div className="flex justify-end gap-3 border-t border-[#e0e3e5] px-6 py-4">
                        <button
                            type="button"
                            onClick={onClose}
                            disabled={loading}
                            className="cursor-pointer rounded-lg border border-[#e0e3e5] bg-white px-4 py-2 text-sm font-semibold text-[#191c1e] transition hover:bg-[#f2f4f6] disabled:cursor-not-allowed disabled:opacity-50"
                        >
                            {tCommon("cancel")}
                        </button>
                        <button
                            type="submit"
                            disabled={loading}
                            className="cursor-pointer rounded-lg bg-[#e3000f] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#b40009] disabled:cursor-not-allowed disabled:opacity-50"
                        >
                            {loading ? t("saving") : tCommon("save")}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
}

// Long-form grouping (DESIGN_SYSTEM §4.7, same as DeviceForm): title column on the left, 4-column grid on the right.
function FormSection({ title, children }: { title: string; children: ReactNode }) {
    return (
        <section className="grid gap-x-6 gap-y-3 py-5 first:pt-0 last:pb-0 lg:grid-cols-[8rem_1fr]">
            <h4 className="text-sm font-semibold text-[#191c1e] lg:pt-7">{title}</h4>
            <div className="grid content-start gap-x-4 gap-y-3 sm:grid-cols-2 lg:grid-cols-4">{children}</div>
        </section>
    );
}
