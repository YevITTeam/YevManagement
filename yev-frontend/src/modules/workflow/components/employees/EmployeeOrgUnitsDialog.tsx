"use client";

import { useState } from "react";
import { X, Plus, Trash2 } from "lucide-react";
import { toast } from "react-toastify";
import { useTranslations } from "next-intl";

import { EmployeeApi } from "@/modules/workflow/api/employee.api";
import { OrgUnitApi } from "@/modules/workflow/api/org-unit.api";
import { JobTitleApi } from "@/modules/workflow/api/job-title.api";
import type { EmployeeDto } from "@/modules/workflow/types/employee.dto";
import type { OrgUnitTreeDto } from "@/modules/workflow/types/org-unit.dto";
import type { JobTitleDto } from "@/modules/workflow/types/job-title.dto";
import type { ReplaceEmployeeOrgUnitItemDto } from "@/modules/workflow/types/employee-org-unit.dto";
import { getApiErrorMessage } from "@/lib/apiError";
import { StyledSelect } from "@/components/ui/StyledSelect";
import { randomClientId } from "@/lib/uuid";
import { useFetchEffect } from "@/modules/common/hooks/useFetchEffect";

interface EmployeeOrgUnitsDialogProps {
    employee: EmployeeDto;
    onClose: () => void;
}

// clientId is local-only (React key), stripped before sending to the API.
type EditableRow = ReplaceEmployeeOrgUnitItemDto & { clientId: string };

interface FlatUnit {
    id: number;
    label: string;
}

function flattenUnits(nodes: OrgUnitTreeDto[], depth = 0): FlatUnit[] {
    const result: FlatUnit[] = [];
    for (const node of nodes) {
        result.push({ id: node.id, label: `${"— ".repeat(depth)}${node.code} · ${node.nameVn}` });
        result.push(...flattenUnits(node.children, depth + 1));
    }
    return result;
}

// PUT replaces the whole list (rows have no ids), so Save resends the full array.
export default function EmployeeOrgUnitsDialog({ employee, onClose }: EmployeeOrgUnitsDialogProps) {
    const t = useTranslations("Workflow.Employee");
    const tCommon = useTranslations("Common");

    const [items, setItems] = useState<EditableRow[]>([]);
    const [flatUnits, setFlatUnits] = useState<FlatUnit[]>([]);
    const [jobTitles, setJobTitles] = useState<JobTitleDto[]>([]);
    const [isSaving, setIsSaving] = useState(false);

    const { isLoading, error } = useFetchEffect(
        async () => {
            const [assigned, tree, titles] = await Promise.all([
                EmployeeApi.getEmployeeOrgUnits(employee.id),
                OrgUnitApi.getOrgUnitTree(),
                JobTitleApi.getAllJobTitles(),
            ]);
            return { assigned, flat: flattenUnits(tree), titles };
        },
        [employee.id],
        (result) => {
            setItems(
                result.assigned.map((x) => ({
                    clientId: randomClientId(),
                    orgUnitId: x.orgUnitId,
                    jobTitleId: x.jobTitleId,
                    isPrimary: x.isPrimary,
                    validFrom: x.validFrom,
                    validTo: x.validTo,
                }))
            );
            setFlatUnits(result.flat);
            setJobTitles(result.titles);
        },
        t("orgUnitsLoadError"),
        (message) => toast.error(message)
    );

    const addRow = () => {
        if (flatUnits.length === 0) return;
        setItems((current) => [
            ...current,
            { clientId: randomClientId(), orgUnitId: flatUnits[0].id, jobTitleId: null, isPrimary: current.length === 0, validFrom: null, validTo: null },
        ]);
    };

    const removeRow = (clientId: string) => {
        setItems((current) => current.filter((item) => item.clientId !== clientId));
    };

    const updateRow = (clientId: string, patch: Partial<ReplaceEmployeeOrgUnitItemDto>) => {
        setItems((current) =>
            current.map((item) => {
                if (item.clientId !== clientId) {
                    // BE allows at most one IsPrimary row, so marking one unticks the others.
                    return patch.isPrimary ? { ...item, isPrimary: false } : item;
                }
                return { ...item, ...patch };
            })
        );
    };

    const findDuplicateRowError = (): string | null => {
        const seen = new Set<string>();
        for (const item of items) {
            const key = `${item.orgUnitId}:${item.jobTitleId ?? "none"}`;
            if (seen.has(key)) return t("orgUnitsDuplicateRow");
            seen.add(key);
        }
        return null;
    };

    const handleSave = async () => {
        const duplicateError = findDuplicateRowError();
        if (duplicateError) {
            toast.error(duplicateError);
            return;
        }
        setIsSaving(true);
        try {
            const payload: ReplaceEmployeeOrgUnitItemDto[] = items.map((item) => ({
                orgUnitId: item.orgUnitId,
                jobTitleId: item.jobTitleId,
                isPrimary: item.isPrimary,
                validFrom: item.validFrom,
                validTo: item.validTo,
            }));
            await EmployeeApi.replaceEmployeeOrgUnits(employee.id, payload);
            toast.success(t("orgUnitsSaveSuccess"));
            onClose();
        } catch (err) {
            console.error(err);
            toast.error(getApiErrorMessage(err, t("orgUnitsSaveError")));
        } finally {
            setIsSaving(false);
        }
    };

    const fieldClassName =
        "h-9 w-full rounded-lg border border-line bg-card px-2 pr-8 text-sm text-fg outline-none transition focus:border-brand focus:ring-2 focus:ring-brand-ring disabled:cursor-not-allowed disabled:bg-sunken";

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 motion-safe:dialog-in">
            <div className="fixed inset-0 bg-black/40" onClick={() => !isSaving && onClose()} />

            <div
                role="dialog"
                aria-modal="true"
                aria-labelledby="employee-org-units-title"
                className="z-60 flex max-h-full w-full max-w-3xl flex-col rounded-xl border border-line bg-card shadow-xl"
            >
                <div className="flex items-center justify-between gap-3 border-b border-line px-6 py-4">
                    <div className="min-w-0">
                        <h3 id="employee-org-units-title" className="text-lg font-semibold text-fg">
                            {t("orgUnitsTitle")}
                        </h3>
                        <p className="mt-1 text-sm text-fg-muted">
                            {employee.fullName} ({employee.employeeCode})
                        </p>
                    </div>
                    <button
                        type="button"
                        onClick={() => !isSaving && onClose()}
                        className="cursor-pointer text-fg-muted transition hover:text-fg"
                        aria-label={tCommon("close")}
                    >
                        <X className="h-5 w-5" />
                    </button>
                </div>

                {isLoading ? (
                    <div className="px-6 py-10 text-center text-sm text-fg-muted">{tCommon("loading")}</div>
                ) : error ? (
                    <div className="m-6 rounded-lg border border-brand-line bg-brand-tint px-4 py-3 text-sm text-danger">{error}</div>
                ) : (
                    <>
                        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-6 py-4">
                            <div className="overflow-x-auto">
                                <table className="w-full min-w-[34rem] border-collapse text-left">
                                    <thead>
                                        <tr className="border-b border-line text-xs font-semibold uppercase tracking-[0.15em] text-fg-muted">
                                            <th className="py-2 pr-3">{t("orgUnitsColOrgUnit")}</th>
                                            <th className="py-2 pr-3">{t("orgUnitsColJobTitle")}</th>
                                            <th className="py-2 pr-3 text-center">{t("orgUnitsColPrimary")}</th>
                                            <th className="py-2 pr-3"></th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {items.length === 0 && (
                                            <tr>
                                                <td colSpan={4} className="py-6 text-center text-sm text-fg-muted">
                                                    {t("orgUnitsNoData")}
                                                </td>
                                            </tr>
                                        )}
                                        {items.map((item) => (
                                            <tr key={item.clientId} className="border-b border-line-soft">
                                                <td className="py-2 pr-3">
                                                    <StyledSelect
                                                        value={item.orgUnitId}
                                                        onChange={(orgUnitId) => updateRow(item.clientId, { orgUnitId })}
                                                        disabled={isSaving}
                                                        ariaLabel={t("orgUnitsColOrgUnit")}
                                                        triggerClassName={fieldClassName}
                                                        options={flatUnits.map((unit) => ({ value: unit.id, label: unit.label }))}
                                                    />
                                                </td>
                                                <td className="py-2 pr-3">
                                                    <StyledSelect
                                                        value={item.jobTitleId ?? 0}
                                                        onChange={(v) => updateRow(item.clientId, { jobTitleId: v === 0 ? null : v })}
                                                        disabled={isSaving}
                                                        ariaLabel={t("orgUnitsColJobTitle")}
                                                        triggerClassName={fieldClassName}
                                                        options={[{ value: 0, label: t("orgUnitsNoJobTitle") }, ...jobTitles.map((jt) => ({ value: jt.id, label: jt.nameVn }))]}
                                                    />
                                                </td>
                                                <td className="py-2 pr-3 text-center">
                                                    <input
                                                        type="checkbox"
                                                        checked={item.isPrimary}
                                                        onChange={(event) => updateRow(item.clientId, { isPrimary: event.target.checked })}
                                                        disabled={isSaving}
                                                        className="h-4 w-4 rounded border-line text-brand focus:ring-[#e3000f]"
                                                    />
                                                </td>
                                                <td className="py-2 pr-1 text-right">
                                                    <button
                                                        type="button"
                                                        onClick={() => removeRow(item.clientId)}
                                                        disabled={isSaving}
                                                        title={tCommon("delete")}
                                                        aria-label={tCommon("delete")}
                                                        className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-md text-danger hover:bg-brand-tint disabled:opacity-50"
                                                    >
                                                        <Trash2 className="h-3.5 w-3.5" />
                                                    </button>
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>

                            <button
                                type="button"
                                onClick={addRow}
                                disabled={isSaving || flatUnits.length === 0}
                                className="flex cursor-pointer items-center gap-1.5 rounded-lg border border-line bg-card px-3 py-1.5 text-xs font-semibold text-fg transition hover:bg-fill disabled:opacity-50"
                            >
                                <Plus className="h-3.5 w-3.5" /> {t("orgUnitsAddRow")}
                            </button>
                        </div>

                        <div className="flex justify-end gap-3 border-t border-line px-6 py-4">
                            <button
                                type="button"
                                onClick={onClose}
                                disabled={isSaving}
                                className="cursor-pointer rounded-lg border border-line bg-card px-4 py-2 text-sm font-semibold text-fg transition hover:bg-fill disabled:cursor-not-allowed disabled:opacity-50"
                            >
                                {tCommon("cancel")}
                            </button>
                            <button
                                type="button"
                                onClick={handleSave}
                                disabled={isSaving}
                                className="cursor-pointer rounded-lg bg-[#e3000f] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#b40009] disabled:cursor-not-allowed disabled:opacity-50"
                            >
                                {isSaving ? tCommon("processing") : tCommon("save")}
                            </button>
                        </div>
                    </>
                )}
            </div>
        </div>
    );
}
