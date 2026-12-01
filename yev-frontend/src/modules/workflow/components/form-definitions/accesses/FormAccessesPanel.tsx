"use client";

import { useState } from "react";
import { Plus, Trash2, Save, ShieldCheck } from "lucide-react";
import { toast } from "react-toastify";
import { useTranslations } from "next-intl";
import { FormDefinitionApi } from "@/modules/workflow/api/form-definition.api";
import { EmployeeApi } from "@/modules/workflow/api/employee.api";
import { OrgUnitApi } from "@/modules/workflow/api/org-unit.api";
import { AuthApi } from "@/modules/auth/api/auth.api";
import { AccessTargetType, type ReplaceFormAccessItemDto } from "@/modules/workflow/types/form-access.dto";
import type { OrgUnitTreeDto } from "@/modules/workflow/types/org-unit.dto";
import { SearchableSelect, type SelectOption } from "@/components/ui/SearchableSelect";
import { Skeleton } from "@/components/ui/Skeleton";
import { StyledSelect } from "@/components/ui/StyledSelect";
import { EmptyState } from "@/components/common/EmptyState";
import { useFetchEffect } from "@/modules/common/hooks/useFetchEffect";
import { getApiErrorMessage } from "@/lib/apiError";

interface FormAccessesPanelProps {
    formDefinitionId: number;
}

const selectClassName =
    "h-9 w-full rounded-lg border border-line bg-card px-2 text-sm text-fg outline-none transition focus:border-brand focus:ring-2 focus:ring-brand-ring";

// Parent units indented by tree depth.
function flattenOrgUnits(nodes: OrgUnitTreeDto[], depth = 0): SelectOption[] {
    const result: SelectOption[] = [];
    for (const node of nodes) {
        const label = `${"— ".repeat(depth)}${node.code} · ${node.nameVn}`;
        result.push({ value: node.id, label, searchText: `${node.code} ${node.nameVn}`.toLowerCase() });
        result.push(...flattenOrgUnits(node.children, depth + 1));
    }
    return result;
}

// Who may SUBMIT this form (not who edits its config). No autosave: one Save replaces the whole list.
export default function FormAccessesPanel({ formDefinitionId }: FormAccessesPanelProps) {
    const t = useTranslations("Workflow.FormDefinition");
    const [roleOptions, setRoleOptions] = useState<SelectOption[]>([]);
    const [orgUnitOptions, setOrgUnitOptions] = useState<SelectOption[]>([]);
    const [employeeOptions, setEmployeeOptions] = useState<SelectOption[]>([]);
    const [items, setItems] = useState<ReplaceFormAccessItemDto[]>([]);
    const [isSaving, setIsSaving] = useState(false);

    const { isLoading, error } = useFetchEffect(
        async () => {
            const [accesses, roles, orgUnitTree, employees] = await Promise.all([
                FormDefinitionApi.getAccesses(formDefinitionId),
                AuthApi.getAllRoles(),
                OrgUnitApi.getOrgUnitTree(),
                EmployeeApi.getEmployeePageNation({ pageSize: 1000 }),
            ]);
            return { accesses, roles, orgUnitTree, employees: employees.data };
        },
        [formDefinitionId],
        (result) => {
            setItems(
                result.accesses.map((x) => ({
                    targetType: x.targetType,
                    roleId: x.roleId,
                    orgUnitId: x.orgUnitId,
                    employeeId: x.employeeId,
                }))
            );
            setRoleOptions(result.roles.map((r) => ({ value: r.id, label: r.roleName, searchText: r.roleName.toLowerCase() })));
            setOrgUnitOptions(flattenOrgUnits(result.orgUnitTree));
            setEmployeeOptions(
                result.employees
                    .filter((x) => x.isActive)
                    .map((x) => ({ value: x.id, label: `${x.fullName} (${x.employeeCode})`, searchText: `${x.employeeCode} ${x.fullName}`.toLowerCase() }))
            );
        },
        t("loadAccessesError"),
        (message) => toast.error(message)
    );

    const addRow = () => {
        setItems((current) => [...current, { targetType: AccessTargetType.Employee, roleId: null, orgUnitId: null, employeeId: null }]);
    };

    const removeRow = (index: number) => setItems((current) => current.filter((_, i) => i !== index));

    const updateRow = (index: number, patch: Partial<ReplaceFormAccessItemDto>) =>
        setItems((current) => current.map((item, i) => (i === index ? { ...item, ...patch } : item)));

    const changeTargetType = (index: number, targetType: AccessTargetType) =>
        updateRow(index, { targetType, roleId: null, orgUnitId: null, employeeId: null });

    const handleSave = async () => {
        setIsSaving(true);
        try {
            const result = await FormDefinitionApi.replaceAccesses(formDefinitionId, items);
            setItems(result.map((x) => ({ targetType: x.targetType, roleId: x.roleId, orgUnitId: x.orgUnitId, employeeId: x.employeeId })));
            toast.success(t("saveAccessesSuccess"));
        } catch (err) {
            console.error(err);
            toast.error(getApiErrorMessage(err, t("saveAccessesError")));
        } finally {
            setIsSaving(false);
        }
    };

    if (isLoading) {
        return (
            <div className="space-y-3">
                <Skeleton className="h-9 w-full" />
                <Skeleton className="h-9 w-full" />
                <Skeleton className="h-9 w-full" />
            </div>
        );
    }

    if (error) {
        return <div className="rounded-lg border border-brand-line bg-brand-tint px-4 py-3 text-sm text-danger">{error}</div>;
    }

    return (
        <div className="space-y-4">
            <div className="flex items-center gap-2">
                <button
                    type="button"
                    onClick={addRow}
                    className="flex cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-lg border border-line bg-card px-3 py-2 text-sm font-semibold text-fg transition hover:bg-fill"
                >
                    <Plus className="h-3.5 w-3.5" /> {t("addAccess")}
                </button>
                <button
                    type="button"
                    onClick={handleSave}
                    disabled={isSaving}
                    className="flex cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-lg bg-[#e3000f] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#b40009] disabled:cursor-not-allowed disabled:opacity-50"
                >
                    <Save className="h-3.5 w-3.5" /> {isSaving ? t("saving") : t("saveChanges")}
                </button>
            </div>

            {items.length === 0 ? (
                <div className="rounded-lg border border-dashed border-line">
                    <EmptyState icon={ShieldCheck} title={t("noAccesses")} />
                </div>
            ) : (
                <div className="space-y-3">
                    {items.map((item, index) => (
                        <div key={index} className="flex flex-wrap items-end gap-x-3 gap-y-2.5 rounded-lg border border-line bg-card p-3">
                            <label className="block w-40 shrink-0">
                                <span className="mb-1 block text-[11px] font-semibold uppercase text-fg-subtle">{t("accessTargetType")}</span>
                                <StyledSelect<AccessTargetType>
                                    options={[
                                        { value: AccessTargetType.Employee, label: t("targetTypeEmployee") },
                                        { value: AccessTargetType.OrgUnit, label: t("targetTypeOrgUnit") },
                                        { value: AccessTargetType.Role, label: t("targetTypeRole") },
                                    ]}
                                    value={item.targetType}
                                    onChange={(targetType) => changeTargetType(index, targetType)}
                                    triggerClassName={`${selectClassName} pr-8`}
                                    ariaLabel={t("accessTargetType")}
                                />
                            </label>

                            <div className="order-last w-full min-w-0 sm:order-none sm:w-auto sm:max-w-md sm:flex-1">
                                <span className="mb-1 block text-[11px] font-semibold uppercase text-fg-subtle">{t("accessTarget")}</span>
                                {item.targetType === AccessTargetType.Employee && (
                                    <SearchableSelect
                                        options={employeeOptions}
                                        value={item.employeeId ?? ""}
                                        onChange={(v) => updateRow(index, { employeeId: v === "" ? null : v })}
                                        placeholder={t("accessTargetPlaceholderEmployee")}
                                        triggerClassName={selectClassName}
                                    />
                                )}
                                {item.targetType === AccessTargetType.OrgUnit && (
                                    <SearchableSelect
                                        options={orgUnitOptions}
                                        value={item.orgUnitId ?? ""}
                                        onChange={(v) => updateRow(index, { orgUnitId: v === "" ? null : v })}
                                        placeholder={t("accessTargetPlaceholderOrgUnit")}
                                        triggerClassName={selectClassName}
                                    />
                                )}
                                {item.targetType === AccessTargetType.Role && (
                                    <SearchableSelect
                                        options={roleOptions}
                                        value={item.roleId ?? ""}
                                        onChange={(v) => updateRow(index, { roleId: v === "" ? null : v })}
                                        placeholder={t("accessTargetPlaceholderRole")}
                                        triggerClassName={selectClassName}
                                    />
                                )}
                            </div>

                            <button
                                type="button"
                                onClick={() => removeRow(index)}
                                title={t("removeAccess")}
                                aria-label={t("removeAccess")}
                                className="ml-auto flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-md text-danger transition hover:bg-brand-tint sm:ml-0"
                            >
                                <Trash2 className="h-4 w-4" />
                            </button>
                        </div>
                    ))}
                </div>
            )}
        </div>
    );
}
