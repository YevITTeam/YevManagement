"use client";

import { useState } from "react";
import { ArrowUp, ArrowDown, Trash2, Plus, ListTree } from "lucide-react";
import { useTranslations } from "next-intl";
import { toast } from "react-toastify";
import { RouteConditionType } from "@/modules/workflow/types/form-definition.dto";
import { OrgUnitScope, ParticipantRole, ParticipantSource } from "@/modules/workflow/types/form-route.dto";
import { OrgLevelApi } from "@/modules/workflow/api/org-level.api";
import { OrgUnitApi } from "@/modules/workflow/api/org-unit.api";
import type { OrgUnitTreeDto } from "@/modules/workflow/types/org-unit.dto";
import { SearchableSelect, type SelectOption } from "@/components/ui/SearchableSelect";
import { getApiErrorMessage } from "@/lib/apiError";
import { createDefaultParticipant, createDefaultStep, type EditableRoute, type EditableStep } from "./editableRoute";
import StepCard from "./StepCard";

interface OrgUnitAncestorInfo {
    parentId: number | null;
    orgLevelId: number;
    nameVn: string;
}

// OrgUnitTreeDto has no ParentId, so build this map during traversal to let "fill approval chain" walk up the tree.
function buildOrgUnitsById(nodes: OrgUnitTreeDto[], parentId: number | null, acc: Map<number, OrgUnitAncestorInfo>): void {
    for (const node of nodes) {
        acc.set(node.id, { parentId, orgLevelId: node.orgLevelId, nameVn: node.nameVn });
        buildOrgUnitsById(node.children, node.id, acc);
    }
}

interface RouteCardProps {
    route: EditableRoute;
    index: number;
    totalRoutes: number;
    routeConditionType: RouteConditionType;
    orgUnitOptions: SelectOption[];
    jobTitleOptions: SelectOption[];
    onChange: (patch: Partial<EditableRoute>) => void;
    onMoveUp: () => void;
    onMoveDown: () => void;
    onRemove: () => void;
}

const fieldClassName =
    "h-9 w-full rounded-lg border border-line bg-card px-2 text-sm text-fg outline-none transition focus:border-brand focus:ring-2 focus:ring-brand-ring";
const labelClassName = "mb-1 block text-[11px] font-semibold uppercase text-fg-subtle";

export default function RouteCard({
    route,
    index,
    totalRoutes,
    routeConditionType,
    orgUnitOptions,
    jobTitleOptions,
    onChange,
    onMoveUp,
    onMoveDown,
    onRemove,
}: RouteCardProps) {
    const t = useTranslations("Workflow.FormDefinition");
    const [autoFillFromId, setAutoFillFromId] = useState<number | "">("");
    const [autoFillToId, setAutoFillToId] = useState<number | "">("");
    const [isAutoFilling, setIsAutoFilling] = useState(false);

    const showNumericRange = routeConditionType === RouteConditionType.NumericRange || routeConditionType === RouteConditionType.Both;
    const showClassValue = routeConditionType === RouteConditionType.ClassValue || routeConditionType === RouteConditionType.Both;

    const addStep = () => onChange({ steps: [...route.steps, createDefaultStep(t("stepDefaultName", { order: route.steps.length + 1 }))] });

    // Helper only, BE still validates: adds a Fixed step per ancestor unit from "from" to "to" via orgUnitsById,
    // defaulting to each level's first suggested job title; the user can still edit before saving.
    const autoFillChain = async () => {
        if (autoFillFromId === "" || autoFillToId === "") return;

        setIsAutoFilling(true);
        try {
            // The lookup has no parent/level, so the tree (members included, Organization.View only) is fetched on demand.
            const orgUnitsById = new Map<number, OrgUnitAncestorInfo>();
            buildOrgUnitsById(await OrgUnitApi.getOrgUnitTree(), null, orgUnitsById);

            const chain: number[] = [];
            let cursor: number | null = autoFillFromId;
            while (cursor !== null) {
                chain.push(cursor);
                cursor = orgUnitsById.get(cursor)?.parentId ?? null;
            }
            const toPos = chain.indexOf(autoFillToId);
            if (toPos === -1) {
                toast.error(t("autoFillNotAncestor"));
                return;
            }
            const requiredChain = chain.slice(0, toPos + 1);

            const existingOrgUnitIds = new Set(
                route.steps.filter((s) => s.orgUnitScope === OrgUnitScope.Fixed && s.orgUnitId !== null).map((s) => s.orgUnitId)
            );

            const newSteps: EditableStep[] = [];
            for (const unitId of requiredChain) {
                if (existingOrgUnitIds.has(unitId)) continue;
                const unit = orgUnitsById.get(unitId);
                if (!unit) continue;

                const suggestions = await OrgLevelApi.getJobTitleSuggestions(unit.orgLevelId);
                const step = createDefaultStep(unit.nameVn);
                step.orgUnitScope = OrgUnitScope.Fixed;
                step.orgUnitId = unitId;
                step.participants = [
                    {
                        ...createDefaultParticipant(),
                        participantSource: ParticipantSource.JobTitle,
                        jobTitleId: suggestions[0]?.jobTitleId ?? null,
                        participantRole: ParticipantRole.Approver,
                    },
                ];
                newSteps.push(step);
            }

            if (newSteps.length === 0) {
                toast.info(t("autoFillChainNoneToAdd"));
            } else {
                onChange({ steps: [...route.steps, ...newSteps] });
                toast.success(t("autoFillChainSuccess", { count: newSteps.length }));
            }
        } catch (err) {
            console.error(err);
            toast.error(getApiErrorMessage(err, t("autoFillChainLoadError")));
        } finally {
            setIsAutoFilling(false);
        }
    };
    const updateStep = (clientId: string, patch: Partial<EditableRoute["steps"][number]>) =>
        onChange({ steps: route.steps.map((s) => (s.clientId === clientId ? { ...s, ...patch } : s)) });
    const removeStep = (clientId: string) => onChange({ steps: route.steps.filter((s) => s.clientId !== clientId) });
    const moveStep = (fromIndex: number, toIndex: number) => {
        if (toIndex < 0 || toIndex >= route.steps.length) return;
        const next = [...route.steps];
        const [moved] = next.splice(fromIndex, 1);
        next.splice(toIndex, 0, moved);
        onChange({ steps: next });
    };

    return (
        <div className="rounded-xl border border-line bg-card p-3 shadow-sm sm:p-4">
            <div className="flex items-center justify-between gap-2">
                <span className="shrink-0 rounded-full bg-fill px-2.5 py-1 text-xs font-semibold text-fg">
                    {t("routeOrderLabel", { order: index + 1 })}
                </span>
                <div className="flex shrink-0 items-center gap-1">
                    <button
                        type="button"
                        onClick={onMoveUp}
                        disabled={index === 0}
                        aria-label={t("moveUp")}
                        title={t("moveUp")}
                        className="cursor-pointer p-1 text-fg-muted hover:text-fg disabled:opacity-30"
                    >
                        <ArrowUp className="h-4 w-4" />
                    </button>
                    <button
                        type="button"
                        onClick={onMoveDown}
                        disabled={index === totalRoutes - 1}
                        aria-label={t("moveDown")}
                        title={t("moveDown")}
                        className="cursor-pointer p-1 text-fg-muted hover:text-fg disabled:opacity-30"
                    >
                        <ArrowDown className="h-4 w-4" />
                    </button>
                    <button type="button" onClick={onRemove} className="flex cursor-pointer items-center gap-1 whitespace-nowrap rounded-lg border border-line px-2 py-1 text-xs font-semibold text-danger hover:bg-brand-tint">
                        <Trash2 className="h-3.5 w-3.5" /> {t("removeRoute")}
                    </button>
                </div>
            </div>

            <div className="mt-2 grid grid-cols-2 gap-x-4 gap-y-2.5 sm:flex sm:flex-wrap sm:items-end">
                <label className="col-span-2 block sm:w-64">
                    <span className={labelClassName}>{t("routeNameVn")}</span>
                    <input value={route.nameVn} onChange={(e) => onChange({ nameVn: e.target.value })} className={fieldClassName} />
                </label>
                <label className="col-span-2 block sm:w-64">
                    <span className={labelClassName}>{t("fieldNameJp")}</span>
                    <input value={route.nameJp ?? ""} onChange={(e) => onChange({ nameJp: e.target.value || null })} className={fieldClassName} />
                </label>

                {showNumericRange && !route.isDefault && (
                    <>
                        <label className="block sm:w-32">
                            <span className={labelClassName}>{t("routeMinValue")}</span>
                            <input
                                type="number"
                                value={route.minValue ?? ""}
                                onChange={(e) => onChange({ minValue: e.target.value === "" ? null : Number(e.target.value) })}
                                className={fieldClassName}
                            />
                        </label>
                        <label className="block sm:w-32">
                            <span className={labelClassName}>{t("routeMaxValue")}</span>
                            <input
                                type="number"
                                value={route.maxValue ?? ""}
                                onChange={(e) => onChange({ maxValue: e.target.value === "" ? null : Number(e.target.value) })}
                                className={fieldClassName}
                            />
                        </label>
                    </>
                )}
                {showClassValue && !route.isDefault && (
                    <label className="col-span-2 block sm:w-48">
                        <span className={labelClassName}>{t("routeClassValue")}</span>
                        <input value={route.classValue ?? ""} onChange={(e) => onChange({ classValue: e.target.value || null })} className={fieldClassName} />
                    </label>
                )}

                <label className="col-span-2 flex h-9 cursor-pointer items-center gap-1.5">
                    <input type="checkbox" checked={route.isDefault} onChange={(e) => onChange({ isDefault: e.target.checked })} className="h-4 w-4 rounded border-line text-brand" />
                    <span className="text-xs font-semibold text-fg-muted">{t("routeIsDefault")}</span>
                </label>
            </div>

            <div className="mt-3 border-t border-line pt-3">
                <div className="mb-2 flex items-center justify-between">
                    <span className="text-xs font-semibold uppercase text-fg-subtle">{t("stepsTitle")}</span>
                    <button type="button" onClick={addStep} className="flex cursor-pointer items-center gap-1 whitespace-nowrap rounded-lg border border-line bg-card px-2.5 py-1 text-xs font-semibold text-fg hover:bg-fill">
                        <Plus className="h-3.5 w-3.5" /> {t("addStep")}
                    </button>
                </div>

                <div className="mb-3 flex flex-wrap items-end gap-2 rounded-lg border border-dashed border-line bg-sunken p-2.5">
                    <div className="w-full min-w-0 sm:w-72">
                        <span className={labelClassName}>{t("autoFillChainFromLabel")}</span>
                        <SearchableSelect
                            options={orgUnitOptions}
                            value={autoFillFromId}
                            onChange={(v) => setAutoFillFromId(v === "" ? "" : Number(v))}
                            placeholder={t("stepOrgUnitPlaceholder")}
                            triggerClassName={fieldClassName}
                        />
                    </div>
                    <div className="w-full min-w-0 sm:w-72">
                        <span className={labelClassName}>{t("autoFillChainToLabel")}</span>
                        <SearchableSelect
                            options={orgUnitOptions}
                            value={autoFillToId}
                            onChange={(v) => setAutoFillToId(v === "" ? "" : Number(v))}
                            placeholder={t("stepOrgUnitPlaceholder")}
                            triggerClassName={fieldClassName}
                        />
                    </div>
                    <button
                        type="button"
                        onClick={autoFillChain}
                        disabled={autoFillFromId === "" || autoFillToId === "" || isAutoFilling}
                        className="flex h-9 shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-lg border border-line bg-card px-3 text-xs font-semibold text-fg transition hover:bg-fill disabled:cursor-not-allowed disabled:opacity-50"
                    >
                        <ListTree className="h-3.5 w-3.5" /> {isAutoFilling ? t("saving") : t("autoFillChainButton")}
                    </button>
                </div>

                {route.steps.length === 0 ? (
                    <div className="rounded-lg border border-dashed border-line px-4 py-6 text-center text-sm text-fg-subtle">{t("noSteps")}</div>
                ) : (
                    <div className="space-y-2">
                        {route.steps.map((step, stepIndex) => (
                            <StepCard
                                key={step.clientId}
                                step={step}
                                index={stepIndex}
                                totalSteps={route.steps.length}
                                orgUnitOptions={orgUnitOptions}
                                jobTitleOptions={jobTitleOptions}
                                onChange={(patch) => updateStep(step.clientId, patch)}
                                onMoveUp={() => moveStep(stepIndex, stepIndex - 1)}
                                onMoveDown={() => moveStep(stepIndex, stepIndex + 1)}
                                onRemove={() => removeStep(step.clientId)}
                            />
                        ))}
                    </div>
                )}
            </div>
        </div>
    );
}
