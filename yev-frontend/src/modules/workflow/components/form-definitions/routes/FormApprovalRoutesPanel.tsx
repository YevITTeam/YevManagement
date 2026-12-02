"use client";

import { useState } from "react";
import { Plus, Save, Route } from "lucide-react";
import { toast } from "react-toastify";
import { useTranslations } from "next-intl";
import { FormDefinitionApi } from "@/modules/workflow/api/form-definition.api";
import { JobTitleApi } from "@/modules/workflow/api/job-title.api";
import { OrgUnitApi } from "@/modules/workflow/api/org-unit.api";
import type { RouteConditionType } from "@/modules/workflow/types/form-definition.dto";
import { ParticipantRole } from "@/modules/workflow/types/form-route.dto";
import type { SelectOption } from "@/components/ui/SearchableSelect";
import { Skeleton } from "@/components/ui/Skeleton";
import { EmptyState } from "@/components/common/EmptyState";
import { useFetchEffect } from "@/modules/common/hooks/useFetchEffect";
import { getApiErrorMessage } from "@/lib/apiError";
import { createDefaultRoute, fromRouteDto, toReplaceRouteItem, type EditableRoute } from "./editableRoute";
import RouteCard from "./RouteCard";

interface FormApprovalRoutesPanelProps {
    formDefinitionId: number;
    routeConditionType: RouteConditionType;
}

// No autosave: one "Save changes" resends the entire route/step/participant tree.
export default function FormApprovalRoutesPanel({ formDefinitionId, routeConditionType }: FormApprovalRoutesPanelProps) {
    const t = useTranslations("Workflow.FormDefinition");
    const [routes, setRoutes] = useState<EditableRoute[]>([]);
    const [orgUnitOptions, setOrgUnitOptions] = useState<SelectOption[]>([]);
    const [jobTitleOptions, setJobTitleOptions] = useState<SelectOption[]>([]);
    const [isSaving, setIsSaving] = useState(false);

    const { isLoading, error } = useFetchEffect(
        async () => {
            const [routeList, orgUnits, jobTitles] = await Promise.all([
                FormDefinitionApi.getRoutes(formDefinitionId),
                OrgUnitApi.getLookup(),
                JobTitleApi.getAllJobTitles(),
            ]);
            return { routeList, orgUnits, jobTitles };
        },
        [formDefinitionId],
        (result) => {
            setRoutes(result.routeList.map(fromRouteDto));
            setOrgUnitOptions(
                result.orgUnits.map((u) => ({ value: u.id, label: `${"— ".repeat(u.depth)}${u.code} · ${u.nameVn}`, searchText: `${u.code} ${u.nameVn}`.toLowerCase() }))
            );
            setJobTitleOptions(result.jobTitles.map((x) => ({ value: x.id, label: x.nameVn, searchText: `${x.code} ${x.nameVn}`.toLowerCase() })));
        },
        t("loadRoutesError"),
        (message) => toast.error(message)
    );

    const addRoute = () => setRoutes((current) => [...current, createDefaultRoute(t("routeDefaultName", { order: current.length + 1 }))]);
    const updateRoute = (clientId: string, patch: Partial<EditableRoute>) =>
        setRoutes((current) => current.map((r) => (r.clientId === clientId ? { ...r, ...patch } : r)));
    const removeRoute = (clientId: string) => setRoutes((current) => current.filter((r) => r.clientId !== clientId));
    const moveRoute = (fromIndex: number, toIndex: number) => {
        if (toIndex < 0 || toIndex >= routes.length) return;
        setRoutes((current) => {
            const next = [...current];
            const [moved] = next.splice(fromIndex, 1);
            next.splice(toIndex, 0, moved);
            return next;
        });
    };

    // BE also rejects these, but checking here points to the exact route/step instead of one generic error.
    const findRouteValidationError = (): string | null => {
        for (const route of routes) {
            for (const step of route.steps) {
                const missingParticipant = step.participants.some((p) => p.employeeId === null && p.jobTitleId === null);
                if (missingParticipant) {
                    return t("validationParticipantTargetMissing", { route: route.nameVn, step: step.nameVn });
                }
                const hasApprover = step.participants.some((p) => p.participantRole === ParticipantRole.Approver);
                if (!hasApprover) {
                    return t("validationStepNoApprover", { route: route.nameVn, step: step.nameVn });
                }
            }
        }
        return null;
    };

    const handleSave = async () => {
        const validationError = findRouteValidationError();
        if (validationError) {
            toast.error(validationError);
            return;
        }
        setIsSaving(true);
        try {
            const result = await FormDefinitionApi.replaceRoutes(formDefinitionId, routes.map(toReplaceRouteItem));
            setRoutes(result.map(fromRouteDto));
            toast.success(t("saveRoutesSuccess"));
        } catch (err) {
            console.error(err);
            toast.error(getApiErrorMessage(err, t("saveRoutesError")));
        } finally {
            setIsSaving(false);
        }
    };

    if (isLoading) {
        return (
            <div className="space-y-3">
                <Skeleton className="h-24 w-full" />
                <Skeleton className="h-24 w-full" />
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
                    onClick={addRoute}
                    className="flex cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-lg border border-line bg-card px-3 py-2 text-sm font-semibold text-fg transition hover:bg-fill"
                >
                    <Plus className="h-3.5 w-3.5" /> {t("addRoute")}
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

            {routes.length === 0 ? (
                <div className="rounded-lg border border-dashed border-line">
                    <EmptyState icon={Route} title={t("noRoutes")} />
                </div>
            ) : (
                <div className="space-y-3">
                    {routes.map((route, index) => (
                        <RouteCard
                            key={route.clientId}
                            route={route}
                            index={index}
                            totalRoutes={routes.length}
                            routeConditionType={routeConditionType}
                            orgUnitOptions={orgUnitOptions}
                            jobTitleOptions={jobTitleOptions}
                            onChange={(patch) => updateRoute(route.clientId, patch)}
                            onMoveUp={() => moveRoute(index, index - 1)}
                            onMoveDown={() => moveRoute(index, index + 1)}
                            onRemove={() => removeRoute(route.clientId)}
                        />
                    ))}
                </div>
            )}
        </div>
    );
}
