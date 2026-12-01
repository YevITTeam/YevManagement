"use client";

import { useState } from "react";
import { Plus, Trash2, Save, GitBranch } from "lucide-react";
import { toast } from "react-toastify";
import { useTranslations } from "next-intl";
import { FormDefinitionApi } from "@/modules/workflow/api/form-definition.api";
import type { FormFieldDto } from "@/modules/workflow/types/form-field.dto";
import { ConditionOperator, ConditionEffect, type ReplaceFormFieldConditionItemDto } from "@/modules/workflow/types/form-field-condition.dto";
import { Skeleton } from "@/components/ui/Skeleton";
import { StyledSelect } from "@/components/ui/StyledSelect";
import { EmptyState } from "@/components/common/EmptyState";
import { useFetchEffect } from "@/modules/common/hooks/useFetchEffect";
import { getApiErrorMessage } from "@/lib/apiError";

interface FormFieldConditionsPanelProps {
    formDefinitionId: number;
}

const fieldBaseClassName =
    "h-9 rounded-lg border border-line bg-card px-2 text-sm text-fg outline-none transition focus:border-brand focus:ring-2 focus:ring-brand-ring";
const selectClassName = `${fieldBaseClassName} w-full`;
const triggerClassName = `${selectClassName} pr-8`;

// Target/Source must be saved fields (FKs to FormFields.Id), not unsaved ones from the fields tab. No autosave.
export default function FormFieldConditionsPanel({ formDefinitionId }: FormFieldConditionsPanelProps) {
    const t = useTranslations("Workflow.FormDefinition");
    const [fields, setFields] = useState<FormFieldDto[]>([]);
    const [items, setItems] = useState<ReplaceFormFieldConditionItemDto[]>([]);
    const [isSaving, setIsSaving] = useState(false);

    const { isLoading, error } = useFetchEffect(
        async () => {
            const [savedFields, conditions] = await Promise.all([
                FormDefinitionApi.getFields(formDefinitionId),
                FormDefinitionApi.getConditions(formDefinitionId),
            ]);
            return { savedFields, conditions };
        },
        [formDefinitionId],
        (result) => {
            setFields(result.savedFields);
            setItems(
                result.conditions.map((c) => ({
                    targetFieldId: c.targetFieldId,
                    sourceFieldId: c.sourceFieldId,
                    operator: c.operator,
                    compareValue: c.compareValue,
                    compareValue2: c.compareValue2,
                    effect: c.effect,
                    logicGroup: c.logicGroup,
                }))
            );
        },
        t("loadConditionsError"),
        (message) => toast.error(message)
    );

    const addRow = () => {
        if (fields.length < 2) return;
        setItems((current) => [
            ...current,
            {
                targetFieldId: fields[0].id,
                sourceFieldId: fields[1].id,
                operator: ConditionOperator.Equals,
                compareValue: "",
                compareValue2: null,
                effect: ConditionEffect.Show,
                logicGroup: 1,
            },
        ]);
    };

    const removeRow = (index: number) => setItems((current) => current.filter((_, i) => i !== index));

    const updateRow = (index: number, patch: Partial<ReplaceFormFieldConditionItemDto>) =>
        setItems((current) => current.map((item, i) => (i === index ? { ...item, ...patch } : item)));

    const handleSave = async () => {
        setIsSaving(true);
        try {
            const result = await FormDefinitionApi.replaceConditions(formDefinitionId, items);
            setItems(
                result.map((c) => ({
                    targetFieldId: c.targetFieldId,
                    sourceFieldId: c.sourceFieldId,
                    operator: c.operator,
                    compareValue: c.compareValue,
                    compareValue2: c.compareValue2,
                    effect: c.effect,
                    logicGroup: c.logicGroup,
                }))
            );
            toast.success(t("saveConditionsSuccess"));
        } catch (err) {
            console.error(err);
            toast.error(getApiErrorMessage(err, t("saveConditionsError")));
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

    if (fields.length < 2) {
        return <div className="rounded-lg border border-warn-line bg-warn-tint px-4 py-3 text-sm text-warn">{t("needAtLeastTwoFields")}</div>;
    }

    const fieldOptions = fields.map((f) => ({ value: f.id, label: f.labelVn }));
    const operatorOptions = [
        { value: ConditionOperator.Equals, label: t("operatorEquals") },
        { value: ConditionOperator.NotEquals, label: t("operatorNotEquals") },
        { value: ConditionOperator.Contains, label: t("operatorContains") },
        { value: ConditionOperator.GreaterThan, label: t("operatorGreaterThan") },
        { value: ConditionOperator.LessThan, label: t("operatorLessThan") },
        { value: ConditionOperator.Between, label: t("operatorBetween") },
        { value: ConditionOperator.IsEmpty, label: t("operatorIsEmpty") },
        { value: ConditionOperator.IsNotEmpty, label: t("operatorIsNotEmpty") },
    ];
    const effectOptions = [
        { value: ConditionEffect.Show, label: t("effectShow") },
        { value: ConditionEffect.Hide, label: t("effectHide") },
        { value: ConditionEffect.Require, label: t("effectRequire") },
        { value: ConditionEffect.ReadOnly, label: t("effectReadOnly") },
    ];

    return (
        <div className="space-y-4">
            <div className="flex items-center gap-2">
                <button
                    type="button"
                    onClick={addRow}
                    className="flex cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-lg border border-line bg-card px-3 py-2 text-sm font-semibold text-fg transition hover:bg-fill"
                >
                    <Plus className="h-3.5 w-3.5" /> {t("addCondition")}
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
                    <EmptyState icon={GitBranch} title={t("noConditions")} />
                </div>
            ) : (
                <div className="space-y-3">
                    {items.map((item, index) => {
                        const needsCompareValue2 = item.operator === ConditionOperator.Between;
                        const needsCompareValue = item.operator !== ConditionOperator.IsEmpty && item.operator !== ConditionOperator.IsNotEmpty;

                        return (
                            <div key={index} className="rounded-lg border border-line bg-card p-3">
                                <div className="grid grid-cols-2 gap-x-4 gap-y-2.5 sm:flex sm:flex-wrap sm:items-end">
                                    <label className="block sm:w-48">
                                        <span className="mb-1 block text-[11px] font-semibold uppercase text-fg-subtle">{t("conditionTarget")}</span>
                                        <StyledSelect<number>
                                            options={fieldOptions}
                                            value={item.targetFieldId}
                                            onChange={(targetFieldId) => updateRow(index, { targetFieldId })}
                                            triggerClassName={triggerClassName}
                                            ariaLabel={t("conditionTarget")}
                                        />
                                    </label>

                                    <label className="block sm:w-48">
                                        <span className="mb-1 block text-[11px] font-semibold uppercase text-fg-subtle">{t("conditionSource")}</span>
                                        <StyledSelect<number>
                                            options={fieldOptions}
                                            value={item.sourceFieldId}
                                            onChange={(sourceFieldId) => updateRow(index, { sourceFieldId })}
                                            triggerClassName={triggerClassName}
                                            ariaLabel={t("conditionSource")}
                                        />
                                    </label>

                                    <label className="block sm:w-36">
                                        <span className="mb-1 block text-[11px] font-semibold uppercase text-fg-subtle">{t("conditionOperator")}</span>
                                        <StyledSelect<ConditionOperator>
                                            options={operatorOptions}
                                            value={item.operator}
                                            onChange={(operator) => updateRow(index, { operator })}
                                            triggerClassName={triggerClassName}
                                            ariaLabel={t("conditionOperator")}
                                        />
                                    </label>

                                    {needsCompareValue && (
                                        <label className="block sm:w-36">
                                            <span className="mb-1 block text-[11px] font-semibold uppercase text-fg-subtle">
                                                {t("conditionCompareValue")}
                                            </span>
                                            <input
                                                value={item.compareValue ?? ""}
                                                onChange={(event) => updateRow(index, { compareValue: event.target.value })}
                                                className={selectClassName}
                                            />
                                        </label>
                                    )}

                                    {needsCompareValue2 && (
                                        <label className="block sm:w-36">
                                            <span className="mb-1 block text-[11px] font-semibold uppercase text-fg-subtle">
                                                {t("conditionCompareValue2")}
                                            </span>
                                            <input
                                                value={item.compareValue2 ?? ""}
                                                onChange={(event) => updateRow(index, { compareValue2: event.target.value })}
                                                className={selectClassName}
                                            />
                                        </label>
                                    )}

                                    <label className="block sm:w-36">
                                        <span className="mb-1 block text-[11px] font-semibold uppercase text-fg-subtle">{t("conditionEffect")}</span>
                                        <StyledSelect<ConditionEffect>
                                            options={effectOptions}
                                            value={item.effect}
                                            onChange={(effect) => updateRow(index, { effect })}
                                            triggerClassName={triggerClassName}
                                            ariaLabel={t("conditionEffect")}
                                        />
                                    </label>

                                    <label className="block">
                                        <span className="mb-1 block text-[11px] font-semibold uppercase text-fg-subtle">{t("conditionLogicGroup")}</span>
                                        <input
                                            type="number"
                                            min={1}
                                            value={item.logicGroup}
                                            onChange={(event) => updateRow(index, { logicGroup: Number(event.target.value) })}
                                            className={`${fieldBaseClassName} w-20`}
                                        />
                                    </label>

                                    <button
                                        type="button"
                                        onClick={() => removeRow(index)}
                                        title={t("removeCondition")}
                                        aria-label={t("removeCondition")}
                                        className="col-span-2 flex h-9 w-9 cursor-pointer items-center justify-center justify-self-end rounded-md text-danger transition hover:bg-brand-tint sm:ml-auto"
                                    >
                                        <Trash2 className="h-4 w-4" />
                                    </button>
                                </div>
                            </div>
                        );
                    })}
                </div>
            )}
        </div>
    );
}
