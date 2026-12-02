"use client";

import { ArrowUp, ArrowDown, Trash2, Plus, X } from "lucide-react";
import { useTranslations } from "next-intl";
import {
    ApproverMode,
    OrgUnitScope,
    ParticipantRole,
    ParticipantSource,
    StepType,
} from "@/modules/workflow/types/form-route.dto";
import { SearchableSelect, type SelectOption } from "@/components/ui/SearchableSelect";
import { StyledSelect } from "@/components/ui/StyledSelect";
import EmployeeLookupSelect from "@/modules/workflow/components/employees/EmployeeLookupSelect";
import { createDefaultParticipant, type EditableStep } from "./editableRoute";

interface StepCardProps {
    step: EditableStep;
    index: number;
    totalSteps: number;
    orgUnitOptions: SelectOption[];
    jobTitleOptions: SelectOption[];
    onChange: (patch: Partial<EditableStep>) => void;
    onMoveUp: () => void;
    onMoveDown: () => void;
    onRemove: () => void;
}

// Don't add "w-full" here: callers append w-28/w-32 and two w-* classes conflict by CSS order
// (it once stretched the approver select full-width). Add "w-full" at the call site instead.
const fieldBaseClassName =
    "h-9 rounded-lg border border-line bg-card px-2 text-sm text-fg outline-none transition focus:border-brand focus:ring-2 focus:ring-brand-ring";
const fieldClassName = `${fieldBaseClassName} w-full`;
const selectClassName = `${fieldClassName} pr-8`;
const labelClassName = "mb-1 block text-[11px] font-semibold uppercase text-fg-subtle";

export default function StepCard({
    step,
    index,
    totalSteps,
    orgUnitOptions,
    jobTitleOptions,
    onChange,
    onMoveUp,
    onMoveDown,
    onRemove,
}: StepCardProps) {
    const t = useTranslations("Workflow.FormDefinition");

    const addParticipant = () => onChange({ participants: [...step.participants, createDefaultParticipant()] });
    const removeParticipant = (clientId: string) =>
        onChange({ participants: step.participants.filter((p) => p.clientId !== clientId) });
    const updateParticipant = (clientId: string, patch: Partial<EditableStep["participants"][number]>) =>
        onChange({
            participants: step.participants.map((p) => (p.clientId === clientId ? { ...p, ...patch } : p)),
        });

    return (
        <div className="rounded-lg border border-line bg-sunken p-3">
            <div className="flex items-center justify-between gap-2">
                <span className="shrink-0 rounded-full bg-card px-2 py-0.5 text-xs font-semibold text-fg-muted">
                    {t("stepOrderLabel", { order: index + 1 })}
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
                        <ArrowUp className="h-3.5 w-3.5" />
                    </button>
                    <button
                        type="button"
                        onClick={onMoveDown}
                        disabled={index === totalSteps - 1}
                        aria-label={t("moveDown")}
                        title={t("moveDown")}
                        className="cursor-pointer p-1 text-fg-muted hover:text-fg disabled:opacity-30"
                    >
                        <ArrowDown className="h-3.5 w-3.5" />
                    </button>
                    <button type="button" onClick={onRemove} className="flex cursor-pointer items-center gap-1 whitespace-nowrap p-1 text-xs font-semibold text-danger hover:text-brand">
                        <Trash2 className="h-3.5 w-3.5" /> {t("removeStep")}
                    </button>
                </div>
            </div>

            <div className="mt-2 grid grid-cols-2 gap-x-4 gap-y-2.5 sm:flex sm:flex-wrap sm:items-end">
                <label className="col-span-2 block sm:w-64">
                    <span className={labelClassName}>{t("stepNameVn")}</span>
                    <input value={step.nameVn} onChange={(e) => onChange({ nameVn: e.target.value })} className={fieldClassName} />
                </label>
                <label className="block sm:w-32">
                    <span className={labelClassName}>{t("stepType")}</span>
                    <StyledSelect<StepType>
                        options={[
                            { value: StepType.Approve, label: t("stepTypeApprove") },
                            { value: StepType.Confirm, label: t("stepTypeConfirm") },
                        ]}
                        value={step.stepType}
                        onChange={(stepType) => onChange({ stepType })}
                        triggerClassName={selectClassName}
                        ariaLabel={t("stepType")}
                    />
                </label>
                <label className="block sm:w-52">
                    <span className={labelClassName}>{t("approverMode")}</span>
                    <StyledSelect<ApproverMode>
                        options={[
                            { value: ApproverMode.Any, label: t("approverModeAny") },
                            { value: ApproverMode.All, label: t("approverModeAll") },
                        ]}
                        value={step.approverMode}
                        onChange={(approverMode) => onChange({ approverMode })}
                        triggerClassName={selectClassName}
                        ariaLabel={t("approverMode")}
                    />
                </label>

                <label className="col-span-2 block sm:w-48">
                    <span className={labelClassName}>{t("orgUnitScope")}</span>
                    <StyledSelect<OrgUnitScope>
                        options={[
                            { value: OrgUnitScope.ApplicantUnit, label: t("orgUnitScopeApplicantUnit") },
                            { value: OrgUnitScope.Fixed, label: t("orgUnitScopeFixed") },
                        ]}
                        value={step.orgUnitScope}
                        onChange={(scope) => onChange({ orgUnitScope: scope, orgUnitId: scope === OrgUnitScope.Fixed ? step.orgUnitId : null })}
                        triggerClassName={selectClassName}
                        ariaLabel={t("orgUnitScope")}
                    />
                </label>
                {step.orgUnitScope === OrgUnitScope.Fixed && (
                    <div className="col-span-2 min-w-0 sm:w-72">
                        <span className={labelClassName}>{t("stepOrgUnit")}</span>
                        <SearchableSelect
                            options={orgUnitOptions}
                            value={step.orgUnitId ?? ""}
                            onChange={(v) => onChange({ orgUnitId: v === "" ? null : v })}
                            placeholder={t("stepOrgUnitPlaceholder")}
                            triggerClassName={fieldClassName}
                        />
                    </div>
                )}

                <div className="col-span-2 flex basis-full flex-wrap gap-x-5 gap-y-2">
                    <label className="flex cursor-pointer items-center gap-1.5">
                        <input type="checkbox" checked={step.requireSignature} onChange={(e) => onChange({ requireSignature: e.target.checked })} className="h-4 w-4 rounded border-line text-brand" />
                        <span className="text-xs text-fg-muted">{t("requireSignature")}</span>
                    </label>
                    <label className="flex cursor-pointer items-center gap-1.5">
                        <input type="checkbox" checked={step.allowSendBack} onChange={(e) => onChange({ allowSendBack: e.target.checked })} className="h-4 w-4 rounded border-line text-brand" />
                        <span className="text-xs text-fg-muted">{t("allowSendBack")}</span>
                    </label>
                    <label className="flex cursor-pointer items-center gap-1.5">
                        <input type="checkbox" checked={step.allowAddApprover} onChange={(e) => onChange({ allowAddApprover: e.target.checked })} className="h-4 w-4 rounded border-line text-brand" />
                        <span className="text-xs text-fg-muted">{t("allowAddApprover")}</span>
                    </label>
                </div>
            </div>

            <div className="mt-3 border-t border-line pt-2">
                <div className="mb-1.5 flex items-center justify-between">
                    <span className={labelClassName}>{t("participants")}</span>
                    <button type="button" onClick={addParticipant} className="flex cursor-pointer items-center gap-1 text-xs font-semibold text-fg hover:text-brand">
                        <Plus className="h-3 w-3" /> {t("addParticipant")}
                    </button>
                </div>

                {step.participants.length === 0 ? (
                    <div className="rounded border border-dashed border-line px-3 py-2 text-center text-xs text-fg-subtle">{t("noParticipants")}</div>
                ) : (
                    <div className="space-y-2">
                        {step.participants.map((participant) => {
                            const missingTarget = participant.employeeId === null && participant.jobTitleId === null;
                            return (
                            // Below sm the target picker drops to its own full-width line so the row never overflows.
                            <div key={participant.clientId} className="flex flex-wrap items-center gap-2 rounded bg-card p-2 sm:flex-nowrap">
                                <div className="w-32 shrink-0">
                                    <StyledSelect<ParticipantSource>
                                        options={[
                                            { value: ParticipantSource.Employee, label: t("participantSourceEmployee") },
                                            { value: ParticipantSource.JobTitle, label: t("participantSourceJobTitle") },
                                        ]}
                                        value={participant.participantSource}
                                        onChange={(source) =>
                                            updateParticipant(participant.clientId, {
                                                participantSource: source,
                                                employeeId: source === ParticipantSource.Employee ? participant.employeeId : null,
                                                jobTitleId: source === ParticipantSource.JobTitle ? participant.jobTitleId : null,
                                            })
                                        }
                                        triggerClassName={selectClassName}
                                    />
                                </div>

                                <div className="order-last w-full min-w-0 sm:order-none sm:w-auto sm:max-w-md sm:flex-1">
                                    {participant.participantSource === ParticipantSource.Employee ? (
                                        <EmployeeLookupSelect
                                            value={participant.employeeId ?? ""}
                                            onChange={(v) => updateParticipant(participant.clientId, { employeeId: v === "" ? null : v })}
                                            requireAccount={participant.participantRole === ParticipantRole.Approver}
                                            placeholder={t("accessTargetPlaceholderEmployee")}
                                            triggerClassName={`${fieldClassName} ${missingTarget ? "!border-danger !ring-2 !ring-[#f3b4b4] dark:!ring-brand-ring" : ""}`}
                                        />
                                    ) : (
                                        <SearchableSelect
                                            options={jobTitleOptions}
                                            value={participant.jobTitleId ?? ""}
                                            onChange={(v) => updateParticipant(participant.clientId, { jobTitleId: v === "" ? null : v })}
                                            placeholder={t("participantJobTitlePlaceholder")}
                                            triggerClassName={`${fieldClassName} ${missingTarget ? "!border-danger !ring-2 !ring-[#f3b4b4] dark:!ring-brand-ring" : ""}`}
                                        />
                                    )}
                                    {missingTarget && <p className="mt-1 text-[11px] font-semibold text-danger">{t("participantTargetRequired")}</p>}
                                </div>

                                <div className="w-28 shrink-0">
                                    <StyledSelect<ParticipantRole>
                                        options={[
                                            { value: ParticipantRole.Approver, label: t("participantRoleApprover") },
                                            { value: ParticipantRole.Viewer, label: t("participantRoleViewer") },
                                        ]}
                                        value={participant.participantRole}
                                        onChange={(participantRole) => updateParticipant(participant.clientId, { participantRole })}
                                        triggerClassName={selectClassName}
                                    />
                                </div>

                                <button
                                    type="button"
                                    onClick={() => removeParticipant(participant.clientId)}
                                    className="ml-auto shrink-0 cursor-pointer p-1 text-danger hover:text-brand sm:ml-0"
                                    aria-label={t("removeParticipant")}
                                    title={t("removeParticipant")}
                                >
                                    <X className="h-4 w-4" />
                                </button>
                            </div>
                            );
                        })}
                    </div>
                )}
            </div>
        </div>
    );
}
