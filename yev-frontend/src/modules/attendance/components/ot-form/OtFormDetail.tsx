"use client";

import { useMemo, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { TimeRange } from "@/modules/attendance/components/ot-form/TimeRange";
import { toast } from "react-toastify";
import { useLocale, useTranslations } from "next-intl";
import { Car, Check, ChevronDown, Clock, FileText, History, MessageCircle, Pencil, Printer, RotateCcw, Trash2, Upload, User, UserX, X } from "lucide-react";

import { OtFormApi } from "@/modules/attendance/api/ot-form.api";
import type { OtFormApprovalStepDto, OtFormDto, OtFormEditLogDto, OtFormEmployeeDto } from "@/modules/attendance/types/ot-form.dto";
import { UserSignatureApi } from "@/modules/attendance/api/user-signature.api";
import { SecondaryPasswordApi } from "@/modules/attendance/api/secondary-password.api";
import { otFormStatusClasses } from "@/modules/attendance/types/enums";
import OtCaseBadge from "@/modules/attendance/components/OtCaseBadge";
import { useEnumLabels } from "@/modules/attendance/lib/useEnumLabels";
import { bilingualText } from "@/modules/attendance/lib/bilingual";
import { formatHours } from "@/modules/attendance/lib/time";
import { openPaperScan, PAPER_SCAN_BADGE, MAX_PAPER_SCAN_BYTES } from "@/modules/attendance/lib/paperScan";
import { Badge } from "@/components/ui/Badge";
import { Skeleton } from "@/components/ui/Skeleton";
import { IconButton, IconFlag, fieldClassName } from "@/components/ui/ListToolbar";
import { StyledSelect } from "@/components/ui/StyledSelect";
import { effectivePairFilter, lineCodesOf, linePairKey, summarizeLinePairs } from "./linePairs";
import FormDialog from "@/components/common/FormDialog";
import { getApiErrorMessage } from "@/lib/apiError";
import { useAuth } from "@/modules/auth/context/AuthContext";
import { hasPermission } from "@/modules/auth/lib/permissions";
import { Link, useRouter } from "@/navigation";
import { useFetchEffect } from "@/modules/common/hooks/useFetchEffect";
import { useAttendanceSetting } from "@/modules/attendance/hooks/useAttendanceSetting";
import AccumulationHistoryModal from "@/modules/attendance/components/employees/AccumulationHistoryModal";
import {
    AccumulationHours,
    exceededLimits,
    mealCountsText,
    MealTicketTypeBadge,
    ProcessPartTile,
} from "@/modules/attendance/components/ot-form/MealTicketTypeBadge";
import OtFormPrintView from "@/modules/attendance/components/ot-form/OtFormPrintView";

interface OtFormDetailProps {
    id: number;
    // Shown inside another screen's popup: hide every action that navigates away or changes the form.
    readOnly?: boolean;
}

function formatDate(value: string) {
    if (!value) return "-";
    return new Date(value).toLocaleDateString("vi-VN");
}

function formatDateTime(value: string) {
    if (!value) return "-";
    return new Date(value).toLocaleString("vi-VN");
}

function formatTime(value: string) {
    return value?.slice(0, 5) ?? "-";
}

type ApprovalStepState = "done" | "current" | "rejected" | "skipped" | "upcoming";

interface ApprovalStepView {
    step: OtFormApprovalStepDto;
    state: ApprovalStepState;
    history: OtFormDto["approvalHistories"][number] | null;
}

// The chain is the snapshot in form.approvalSteps (sorted by stepOrder); each step's state comes from step.status.
function buildApprovalSteps(form: OtFormDto): ApprovalStepView[] {
    const firstPendingOrder = form.approvalSteps.find((s) => s.status === 0)?.stepOrder;
    return form.approvalSteps.map((step): ApprovalStepView => {
        const history = form.approvalHistories.find((item) => item.stepOrder === step.stepOrder) ?? null;
        if (step.status === 2) return { step, history, state: "rejected" };
        if (step.status === 3) return { step, history, state: "skipped" };
        if (step.status === 1) return { step, history, state: "done" };
        return { step, history: null, state: step.stepOrder === firstPendingOrder ? "current" : "upcoming" };
    });
}

// removedAtLevel holds a StepOrder; resolve the job title name from this form's own snapshot chain.
function stepNameByOrder(form: OtFormDto, stepOrder: number | null): string {
    if (stepOrder === null) return "";
    return form.approvalSteps.find((s) => s.stepOrder === stepOrder)?.jobTitleNameSnapshot ?? `#${stepOrder}`;
}

// Name in the current locale; the other language goes to the tooltip.
function LocalizedName({ vn, jp, locale }: { vn: string | null; jp: string | null; locale: string }) {
    const [main, other] = locale === "ja" && jp ? [jp, vn] : [vn || jp || "-", vn ? jp : null];
    return <span title={other || undefined}>{main}</span>;
}

// `wide` spans both grid columns.
function InfoField({ label, children, wide = false }: { label: string; children: ReactNode; wide?: boolean }) {
    return (
        <div className={wide ? "col-span-2" : undefined}>
            <div className="text-[11px] font-semibold uppercase tracking-[0.1em] text-fg-muted">{label}</div>
            <div className="mt-0.5 text-sm font-semibold text-fg">{children}</div>
        </div>
    );
}

export default function OtFormDetail({ id, readOnly = false }: OtFormDetailProps) {
    const t = useTranslations("Attendance.OtFormDetail");
    const tCommon = useTranslations("Common");
    const locale = useLocale();
    const enumLabels = useEnumLabels();
    const { user } = useAuth();
    const router = useRouter();
    const [form, setForm] = useState<OtFormDto | null>(null);
    const [hasMySignature, setHasMySignature] = useState<boolean | null>(null);
    const [hasSecondaryPassword, setHasSecondaryPassword] = useState<boolean | null>(null);
    // Thresholds come from Admin-editable settings.
    const { setting } = useAttendanceSetting();

    const [actionOpen, setActionOpen] = useState<"approve" | "reject" | null>(null);
    const [comment, setComment] = useState("");
    const [secondaryPassword, setSecondaryPassword] = useState("");
    const [isSubmittingAction, setIsSubmittingAction] = useState(false);

    // BE blocks deleting Completed forms (accumulation already counted); hide the button instead of letting it 400.
    const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
    const [isPrintOpen, setIsPrintOpen] = useState(false);
    const [isUploadingScan, setIsUploadingScan] = useState(false);
    const [deleteReason, setDeleteReason] = useState("");
    const [isDeletingForm, setIsDeletingForm] = useState(false);

    // Approvers only; modal shared with EmployeeList.tsx.
    const [historyEmployee, setHistoryEmployee] = useState<OtFormEmployeeDto | null>(null);

    // No secondary password needed, same as the email channel (see RemoveOtFormEmployeeDto).
    const [removeTarget, setRemoveTarget] = useState<OtFormEmployeeDto | null>(null);
    const [removeReason, setRemoveReason] = useState("");
    const [isRemovingEmployee, setIsRemovingEmployee] = useState(false);

    const { isLoading, error, refetch: fetchForm } = useFetchEffect(
        () => OtFormApi.getOtFormById(id),
        [id],
        (data) => setForm(data),
        t("loadError"),
        undefined,
        "ot-form-detail"
    );

    const canApprove = hasPermission(user, "Attendance.OTForm.Approve");
    // Separate permission from canEdit (which is creator-only for group forms): the endpoint uses the
    // "current pending step candidate" rule for both form types, and BE is the real gate.
    const canRemoveEmployee = !readOnly && hasPermission(user, "Attendance.OTForm.RemoveEmployee");
    // Lowest pending StepOrder; null when Completed/Rejected or the chain is empty (auto-completed on create).
    const currentStep = form?.approvalSteps.find((s) => s.status === 0) ?? null;
    const showApprovalActions = !readOnly && canApprove && form?.status === 0 && currentStep !== null;
    const requireSignatureToApprove = currentStep?.requiresSignatureSnapshot ?? false;

    // Create + listed editor (the creator, or the last approved level on stepwise groups); old production-line forms are read-only.
    // Account names differ only in case between login ("YEV\x") and imported data ("yev\x").
    const myUserName = user?.userName.toLowerCase();
    const canEdit =
        !readOnly &&
        Boolean(form?.isEditable) &&
        !form?.isProductionForm &&
        hasPermission(user, "Attendance.OTForm.Create") && Boolean(form?.editorUserNames.some((n) => n.toLowerCase() === myUserName));

    const canResubmit =
        !readOnly &&
        !canEdit &&
        form?.resubmitKind != null &&
        (form.resubmitUserNames.some((n) => n.toLowerCase() === myUserName) || (form.resubmitKind === 2 && Boolean(user?.roles.includes("Admin"))));

    const isFormCreator = form?.createdByUserName.toLowerCase() === myUserName;
    const canUploadScan = !readOnly && isFormCreator && Boolean(form?.canUploadPaperScan);
    const canViewScan = isFormCreator || Boolean(user?.roles.includes("Admin"));

    const handleScanSelected = async (file: File) => {
        if (file.size > MAX_PAPER_SCAN_BYTES) {
            toast.error(t("paperScanTooLarge"));
            return;
        }
        setIsUploadingScan(true);
        try {
            await OtFormApi.uploadPaperScan(id, file);
            toast.success(t("paperScanUploaded"));
            await fetchForm();
        } catch (err) {
            console.error(err);
            toast.error(getApiErrorMessage(err, t("paperScanUploadError")));
        } finally {
            setIsUploadingScan(false);
        }
    };

    // Admin only; blocked once Completed (status=1, accumulation already counted).
    const canDelete = !readOnly && hasPermission(user, "Attendance.OTForm.Delete") && form?.status !== 1;

    // Distinct Line/Team/shift of active employees, summarized in the header of production forms.
    const productionSummary = useMemo(() => {
        if (!form?.isProductionForm) return null;
        const distinct = (values: (string | null)[]) => Array.from(new Set(values.filter((v): v is string => Boolean(v))));
        const activeEmployees = form.employees.filter((e) => !e.isRemoved);
        return {
            lines: distinct(activeEmployees.map((e) => e.blockCodeSnapshot)),
            teams: distinct(activeEmployees.map((e) => e.teamCodeSnapshot)),
            shiftTeams: distinct(activeEmployees.map((e) => e.shiftTeamCodeSnapshot)),
        };
    }, [form]);
    // Group forms snapshot Line/Team/Ca too, so a group spanning several pairs gets the same columns and filter.
    const linePairs = useMemo(
        () => summarizeLinePairs((form?.employees ?? []).filter((e) => !e.isRemoved).map(lineCodesOf), t("allLinePairs")),
        [form, t]
    );
    const [pairFilterInput, setPairFilter] = useState("");
    const pairFilter = effectivePairFilter(pairFilterInput, linePairs.filterOptions);

    const openAction = (type: "approve" | "reject") => {
        setComment("");
        setSecondaryPassword("");
        setActionOpen(type);
        if (type === "approve") {
            UserSignatureApi.getMySignature()
                .then((data) => setHasMySignature(Boolean(data)))
                .catch(() => setHasMySignature(false));
        }
        // The secondary password applies to both approve and reject.
        SecondaryPasswordApi.getMyStatus()
            .then((data) => setHasSecondaryPassword(data.isRegistered))
            .catch(() => setHasSecondaryPassword(false));
    };

    const closeAction = () => {
        if (isSubmittingAction) return;
        setActionOpen(null);
    };

    const handleApprove = async () => {
        if (requireSignatureToApprove && hasMySignature === false) {
            toast.error(t("approveSignatureMissingError"));
            return;
        }
        if (hasSecondaryPassword === false) {
            toast.error(t("secondaryPasswordMissingError"));
            return;
        }
        if (!secondaryPassword) {
            toast.error(t("secondaryPasswordRequiredError"));
            return;
        }
        setIsSubmittingAction(true);
        try {
            await OtFormApi.approveOtForm(id, { comment: comment.trim() || null, secondaryPassword });
            toast.success(t("approveSuccess"));
            setActionOpen(null);
            await fetchForm();
        } catch (err) {
            console.error(err);
            toast.error(getApiErrorMessage(err, t("approveError")));
        } finally {
            setIsSubmittingAction(false);
        }
    };

    const handleReject = async () => {
        if (!comment.trim()) {
            toast.error(t("rejectCommentRequiredError"));
            return;
        }
        if (hasSecondaryPassword === false) {
            toast.error(t("secondaryPasswordMissingError"));
            return;
        }
        if (!secondaryPassword) {
            toast.error(t("secondaryPasswordRequiredError"));
            return;
        }
        setIsSubmittingAction(true);
        try {
            await OtFormApi.rejectOtForm(id, { comment: comment.trim(), secondaryPassword });
            toast.success(t("rejectSuccess"));
            setActionOpen(null);
            await fetchForm();
        } catch (err) {
            console.error(err);
            toast.error(getApiErrorMessage(err, t("rejectError")));
        } finally {
            setIsSubmittingAction(false);
        }
    };

    const openRemove = (employee: OtFormEmployeeDto) => {
        setRemoveReason("");
        setRemoveTarget(employee);
    };

    const closeRemove = () => {
        if (isRemovingEmployee) return;
        setRemoveTarget(null);
    };

    const handleRemoveEmployee = async () => {
        if (!removeTarget) return;
        if (!removeReason.trim()) {
            toast.error(t("removeReasonRequiredError"));
            return;
        }
        setIsRemovingEmployee(true);
        try {
            const updated = await OtFormApi.removeOtFormEmployee(id, {
                employeeId: removeTarget.employeeId,
                reason: removeReason.trim(),
            });
            setForm(updated);
            toast.success(t(isFormCreator ? "removeFromFormSuccess" : "removeSuccess", { name: removeTarget.fullName }));
            setRemoveTarget(null);
        } catch (err) {
            console.error(err);
            toast.error(getApiErrorMessage(err, t("removeError")));
        } finally {
            setIsRemovingEmployee(false);
        }
    };

    // Label of one edit-log row; actionType follows enum OtFormEditActionType.
    const editLogFieldLabels: Record<string, string> = {
        StartTime: t("editLogFieldStartTime"),
        EndTime: t("editLogFieldEndTime"),
        DidEat: t("editLogFieldDidEat"),
        NoteVn: t("editLogFieldNoteVn"),
        NoteJp: t("editLogFieldNoteJp"),
        Date: t("editLogFieldDate"),
        FormStartTime: t("editLogFieldFormStartTime"),
        FormEndTime: t("editLogFieldFormEndTime"),
        Reason: t("editLogFieldReason"),
        SubReason: t("editLogFieldSubReason"),
        OtCase: t("editLogFieldOtCase"),
        MilkCount: t("editLogFieldMilkCount"),
        IsTransportation: t("editLogFieldTransportation"),
        IsUseCopyRoom: t("editLogFieldCopyRoom"),
        AnotherSuggestionVn: t("editLogFieldAnotherSuggestionVn"),
        AnotherSuggestionJp: t("editLogFieldAnotherSuggestionJp"),
    };
    const editLogActionLabel = (log: OtFormEditLogDto) => {
        if (log.actionType === 2) return t("editLogEmployeeAdded");
        if (log.actionType === 3) return t("editLogEmployeeRemoved");
        if (log.actionType === 5) return t("editLogResubmitted");
        return (log.fieldName && editLogFieldLabels[log.fieldName]) || log.fieldName || "";
    };

    const openDeleteModal = () => {
        setDeleteReason("");
        setIsDeleteModalOpen(true);
    };

    const closeDeleteModal = () => {
        if (isDeletingForm) return;
        setIsDeleteModalOpen(false);
    };

    const handleDeleteForm = async () => {
        if (!deleteReason.trim()) {
            toast.error(t("deleteReasonRequiredError"));
            return;
        }
        setIsDeletingForm(true);
        try {
            await OtFormApi.deleteOtForm(id, { reason: deleteReason.trim() });
            toast.success(t("deleteSuccess"));
            router.push({ pathname: "/ot/list" });
        } catch (err) {
            console.error(err);
            toast.error(getApiErrorMessage(err, t("deleteError")));
        } finally {
            setIsDeletingForm(false);
        }
    };

    if (isLoading) {
        return (
            <div className="space-y-4">
                <Skeleton className="h-7 w-56" />
                <div className="grid items-start gap-4 2xl:grid-cols-[minmax(0,22rem)_minmax(0,1fr)]">
                    <Skeleton className="h-64 w-full rounded-xl" />
                    <Skeleton className="h-96 w-full rounded-xl" />
                </div>
            </div>
        );
    }

    if (error || !form) {
        return <div className="rounded-lg border border-brand-line bg-brand-tint px-4 py-3 text-sm text-danger">{error}</div>;
    }

    const approvalStepViews = buildApprovalSteps(form);
    // Removed employees are excluded from totals but their rows stay visible as an audit trail.
    const activeEmployees = form.employees.filter((employee) => !employee.isRemoved);
    const totalWorkedHours = activeEmployees.reduce((sum, employee) => sum + employee.actualHours, 0);
    // Notes column only when at least one active employee has a note.
    const hasNotes = activeEmployees.some((employee) => Boolean(employee.noteVn || employee.noteJp));
    const { showLine: showLineCol, showTeam: showTeamCol, showShift: showShiftCol } = linePairs;
    const shownEmployees = pairFilter ? form.employees.filter((e) => linePairKey(lineCodesOf(e)) === pairFilter) : form.employees;
    // Columns after the employee cell (the "removed" row spans the rest).
    const removedColSpan =
        5 + Number(hasNotes) + Number(showLineCol) + Number(showTeamCol) + Number(showShiftCol) + Number(canRemoveEmployee);
    const mealCounts = mealCountsText(form.processPart, t);
    const removeLabel = isFormCreator ? t("removeFromFormButton") : t("removeEmployeeButton");
    const headerButtonClass =
        "inline-flex cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-lg border border-line bg-card px-3 py-1.5 text-xs font-semibold text-fg transition hover:bg-fill";
    const fieldLabelClass = "mb-1.5 block text-xs font-semibold uppercase tracking-[0.15em] text-fg-muted";
    const textareaClass =
        "w-full rounded-lg border border-line bg-card px-3 py-2 text-sm text-fg outline-none transition focus:border-brand focus:ring-2 focus:ring-brand-ring disabled:cursor-not-allowed disabled:bg-sunken";
    const hintClass = "rounded-lg border border-brand-line bg-brand-tint px-3 py-2 text-xs text-danger";

    return (
        <div className="space-y-4">
            <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
                <div>
                    <h1 className="text-xl font-semibold text-fg">{t("titleWithId", { id: form.id })}</h1>
                    <p className="mt-1 text-[15px] text-fg-muted">
                        <LocalizedName vn={form.departmentNameVn} jp={form.departmentNameJp} locale={locale} />
                        {form.groupNameVn && (
                            <>
                                {" — "}
                                <LocalizedName vn={form.groupNameVn} jp={form.groupNameJp} locale={locale} />
                            </>
                        )}
                    </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                    <span
                        className={`inline-flex w-fit items-center rounded-full px-3 py-1 text-xs font-semibold ${otFormStatusClasses[form.status] ?? otFormStatusClasses[0]}`}
                    >
                        {enumLabels.otFormStatus[form.status] ?? t("unknownStatus")}
                    </span>
                    {canEdit && (
                        <button
                            onClick={() => router.push({ pathname: "/ot/forms/edit", query: { id: String(form.id) } })}
                            title={t("editButton")}
                            aria-label={t("editButton")}
                            className={headerButtonClass}
                        >
                            <Pencil className="h-3.5 w-3.5" />
                            <span className="hidden sm:inline">{t("editButton")}</span>
                        </button>
                    )}
                    {canResubmit && (
                        <button
                            onClick={() => router.push({ pathname: "/ot/forms/edit", query: { id: String(form.id) } })}
                            title={
                                form.resubmitDeadline
                                    ? t("resubmitDeadline", { date: new Date(form.resubmitDeadline).toLocaleString("vi-VN") })
                                    : t("resubmitButton")
                            }
                            aria-label={t("resubmitButton")}
                            className={headerButtonClass}
                        >
                            <RotateCcw className="h-3.5 w-3.5" />
                            <span className="hidden sm:inline">{t("resubmitButton")}</span>
                        </button>
                    )}
                    <button onClick={() => setIsPrintOpen(true)} title={t("printButton")} aria-label={t("printButton")} className={headerButtonClass}>
                        <Printer className="h-3.5 w-3.5" />
                        <span className="hidden sm:inline">{t("printButton")}</span>
                    </button>
                    {canDelete && <IconButton icon={Trash2} label={t("deleteButton")} onClick={openDeleteModal} variant="danger" size="sm" />}
                </div>
            </div>

            {/* Two columns only at 2xl: below that the employee table (8-11 cols) needs the full width to avoid scrolling. */}
            <div className="grid items-start gap-4 2xl:grid-cols-[minmax(0,22rem)_minmax(0,1fr)]">
                <div className="grid items-start gap-4 lg:grid-cols-2 2xl:grid-cols-1">
                    <section className="space-y-3.5 rounded-xl border border-line bg-card p-5 shadow-sm">
                        <div className="grid grid-cols-2 gap-x-3 gap-y-3">
                            <InfoField label={t("timeLabel")} wide>
                                <span className="inline-flex flex-wrap items-center gap-x-1.5">
                                    {formatDate(form.date)}
                                    <span className="text-fg-subtle">·</span>
                                    <TimeRange start={formatTime(form.startTime)} end={formatTime(form.endTime)} hours={form.totalHour} />
                                </span>
                            </InfoField>
                            <InfoField label={t("otCaseLabel")}>
                                <OtCaseBadge code={form.otCaseCode} description={form.otCaseDescription} descriptionJp={form.otCaseDescriptionJp} />
                            </InfoField>
                            {productionSummary && (
                                <>
                                    <InfoField label={t("colBlockCode")}>{productionSummary.lines.join(", ") || "—"}</InfoField>
                                    <InfoField label={t("colTeamCode")}>{productionSummary.teams.join(", ") || "—"}</InfoField>
                                    <InfoField label={t("colShiftTeam")}>{productionSummary.shiftTeams.join(", ") || "—"}</InfoField>
                                </>
                            )}
                            <InfoField label={t("reasonLabel")} wide>
                                {bilingualText(form.reasonNameVn, form.reasonNameJp)}
                            </InfoField>
                            {form.subReason && (
                                <InfoField label={t("subReasonLabel")} wide>
                                    {form.subReason}
                                </InfoField>
                            )}
                        </div>

                        {/* Off items stay visible struck through; meal is on for every form, so only its non-zero counts show. */}
                        <div className="space-y-2 border-t border-line pt-3.5">
                            <h2 className="text-xs font-semibold uppercase tracking-[0.1em] text-fg-muted">{t("processPartTitle")}</h2>
                            <div className="flex flex-wrap items-center gap-1.5">
                                <ProcessPartTile
                                    icon={<Car size={12} />}
                                    label={t("transportationFieldLabel")}
                                    active={Boolean(form.processPart?.isTransportation)}
                                    activeLabel={t("yes")}
                                    inactiveLabel={t("no")}
                                />
                                <ProcessPartTile
                                    icon={<Printer size={12} />}
                                    label={t("copyRoomFieldLabel")}
                                    active={Boolean(form.processPart?.isUseCopyRoom)}
                                    activeLabel={t("yes")}
                                    inactiveLabel={t("no")}
                                />
                                {mealCounts && <span className="text-xs font-semibold text-fg">{mealCounts}</span>}
                            </div>
                            {form.processPart?.anotherSuggestionVn && (
                                <div className="flex items-start gap-2 rounded-lg border border-line bg-sunken px-3 py-2 text-xs text-fg-muted">
                                    <span role="img" title={t("anotherSuggestionFieldLabel")} aria-label={t("anotherSuggestionFieldLabel")} className="mt-0.5 shrink-0">
                                        <MessageCircle size={14} aria-hidden />
                                    </span>
                                    <span>{bilingualText(form.processPart.anotherSuggestionVn, form.processPart.anotherSuggestionJp)}</span>
                                </div>
                            )}
                        </div>
                    </section>

                    {(form.paperScan || canUploadScan) && (
                        <section className="rounded-xl border border-line bg-card p-5 shadow-sm">
                            <div className="mb-3 flex items-center justify-between gap-2">
                                <h2 className="text-xs font-semibold uppercase tracking-[0.1em] text-fg-muted">{t("paperScanTitle")}</h2>
                                {form.paperScan && (
                                    <Badge variant={PAPER_SCAN_BADGE[form.paperScan.status]}>
                                        {[t("paperScanPending"), t("paperScanApproved"), t("paperScanRejected")][form.paperScan.status]}
                                    </Badge>
                                )}
                            </div>
                            {form.paperScan && (
                                <div className="space-y-1 text-xs text-fg-muted">
                                    {canViewScan ? (
                                        <button
                                            type="button"
                                            onClick={() => openPaperScan(id, t("paperScanOpenError"))}
                                            className="inline-flex cursor-pointer items-center gap-1.5 break-all text-left font-semibold text-fg hover:text-brand"
                                        >
                                            <FileText className="h-3.5 w-3.5 shrink-0" />
                                            {form.paperScan.fileName}
                                        </button>
                                    ) : (
                                        <div className="break-all font-semibold text-fg">{form.paperScan.fileName}</div>
                                    )}
                                    {form.paperScan.reviewComment && (
                                        <div className="italic text-fg">
                                            {form.paperScan.reviewedByFullName}: &quot;{form.paperScan.reviewComment}&quot;
                                        </div>
                                    )}
                                </div>
                            )}
                            {canUploadScan && (
                                <label className={`mt-3 inline-flex items-center gap-2 rounded-lg border border-line bg-card px-3 py-1.5 text-xs font-semibold text-fg transition hover:bg-fill ${isUploadingScan ? "cursor-not-allowed opacity-50" : "cursor-pointer"}`}>
                                    <Upload className="h-3.5 w-3.5" />
                                    {form.paperScan ? t("paperScanReplace") : t("paperScanUpload")}
                                    <input
                                        type="file"
                                        accept=".pdf,.jpg,.jpeg,.png"
                                        className="sr-only"
                                        disabled={isUploadingScan}
                                        onChange={(event) => {
                                            const file = event.target.files?.[0];
                                            event.target.value = "";
                                            if (file) void handleScanSelected(file);
                                        }}
                                    />
                                </label>
                            )}
                        </section>
                    )}

                    <section className="rounded-xl border border-line bg-card p-5 shadow-sm">
                        <h2 className="mb-4 text-xs font-semibold uppercase tracking-[0.1em] text-fg-muted">{t("approvalProgressTitle")}</h2>
                        {form.approvalChainWarning && (
                            <div className="mb-4 rounded-lg border border-warn-line bg-warn-tint px-3 py-2 text-xs text-warn">
                                {form.approvalChainWarning}
                            </div>
                        )}
                        <ol>
                            {/* Steps at or below the creator's rank are dropped from the chain, so the creator heads the timeline to show who sent it up. */}
                            <li className="relative flex gap-3 pb-4 last:pb-0">
                                {approvalStepViews.length > 0 && <span className="absolute bottom-0 left-3.5 top-7 w-px bg-emerald-500" aria-hidden />}
                                <span className="relative z-10 flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-2 border-emerald-500 bg-emerald-500 text-white">
                                    <Check size={14} />
                                </span>
                                <div className="min-w-0 flex-1 space-y-0.5 pt-0.5">
                                    <div className="flex flex-wrap items-baseline justify-between gap-x-2">
                                        <span className="text-sm font-semibold text-fg">{t("createdByLabel")}</span>
                                        <span className="text-[11px] text-fg-subtle">{formatDateTime(form.createdAt)}</span>
                                    </div>
                                    <div className="text-xs text-fg-muted">
                                        {form.createdByFullName ?? form.createdByUserName}
                                    </div>
                                    {form.creatorSignatureImage && (
                                        // eslint-disable-next-line @next/next/no-img-element -- base64 data URI, next/image can't optimize it
                                        <img
                                            src={`data:image/png;base64,${form.creatorSignatureImage}`}
                                            alt={t("signatureAlt", { name: form.createdByFullName ?? form.createdByUserName })}
                                            className="mt-1 h-10 w-28 rounded border border-line bg-white object-contain"
                                        />
                                    )}
                                </div>
                            </li>
                            {approvalStepViews.map((view, index) => {
                                const history = view.history;
                                const isMuted = view.state === "upcoming" || view.state === "skipped";
                                return (
                                    <li key={view.step.id} className="relative flex gap-3 pb-4 last:pb-0">
                                        {index < approvalStepViews.length - 1 && (
                                            <span
                                                className={`absolute bottom-0 left-3.5 top-7 w-px ${view.state === "done" ? "bg-emerald-500" : "bg-line"}`}
                                                aria-hidden
                                            />
                                        )}
                                        {/* relative z-10: the connector line is absolute and would draw over the circle */}
                                        <span
                                            className={`relative z-10 flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-2 text-xs font-bold ${
                                                view.state === "done"
                                                    ? "border-emerald-500 bg-emerald-500 text-white"
                                                    : view.state === "rejected"
                                                    ? "border-danger bg-[#930006] text-white"
                                                    : view.state === "current"
                                                    ? "border-warn bg-warn-tint text-warn"
                                                    : "border-line bg-card text-fg-subtle"
                                            }`}
                                        >
                                            {view.state === "done" && <Check size={14} />}
                                            {view.state === "rejected" && <X size={14} />}
                                            {view.state === "current" && <Clock size={14} />}
                                            {isMuted && index + 1}
                                        </span>
                                        <div className="min-w-0 flex-1 space-y-0.5 pt-0.5">
                                            <div className="flex flex-wrap items-baseline justify-between gap-x-2">
                                                <span className={`text-sm font-semibold ${isMuted ? "text-fg-subtle" : "text-fg"}`}>
                                                    {view.step.jobTitleNameSnapshot}
                                                </span>
                                                {history && (
                                                    <span className="text-[11px] text-fg-subtle">{formatDateTime(history.actionAt)}</span>
                                                )}
                                            </div>
                                            {history ? (
                                                <>
                                                    <div className="text-xs text-fg-muted">
                                                        {history.approverFullName ?? history.approverUserName}
                                                        {history.onBehalfOfUserName &&
                                                            ` (${t("onBehalfOf", { name: history.onBehalfOfFullName ?? history.onBehalfOfUserName })})`}{" "}
                                                        · {history.isPaperApproval ? t("paperApprovalLabel") : enumLabels.approvalAction[history.action]}
                                                    </div>
                                                    {history.comment && (
                                                        <div className="text-xs italic text-fg">&quot;{history.comment}&quot;</div>
                                                    )}
                                                    {history.hasSignature && history.signatureImage && (
                                                        // eslint-disable-next-line @next/next/no-img-element -- base64 data URI, next/image can't optimize it
                                                        <img
                                                            src={`data:image/png;base64,${history.signatureImage}`}
                                                            alt={t("signatureAlt", { name: history.approverFullName ?? history.approverUserName })}
                                                            className="mt-1 h-10 w-28 rounded border border-line bg-white object-contain"
                                                        />
                                                    )}
                                                </>
                                            ) : view.state === "current" ? (
                                                <div
                                                    className="text-xs text-warn"
                                                    title={
                                                        view.step.candidates.length > 1
                                                            ? t("waitingCandidatesTooltip", {
                                                                  names: view.step.candidates.map((c) => c.fullName).join(", "),
                                                              })
                                                            : undefined
                                                    }
                                                >
                                                    {t("waitingShort")}
                                                </div>
                                            ) : view.state === "skipped" ? (
                                                <div className="text-xs text-fg-subtle">{t("skippedShort")}</div>
                                            ) : null}
                                            {/* Candidates snapshotted at creation; only for unprocessed steps (processed ones show the real approver). */}
                                            {!history && (view.state === "current" || view.state === "upcoming") && view.step.candidates.length > 0 && (
                                                <div className="flex flex-wrap gap-1 pt-1">
                                                    {view.step.candidates.slice(0, 3).map((candidate) => (
                                                        <span
                                                            key={candidate.employeeId}
                                                            className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full border px-2 py-0.5 text-[11px] font-medium ${
                                                                view.state === "current"
                                                                    ? "border-warn-line bg-warn-tint text-warn"
                                                                    : "border-line bg-sunken text-fg-muted"
                                                            }`}
                                                        >
                                                            <User size={10} />
                                                            {candidate.fullName}
                                                        </span>
                                                    ))}
                                                    {view.step.candidates.length > 3 && (
                                                        <span
                                                            title={view.step.candidates
                                                                .slice(3)
                                                                .map((candidate) => candidate.fullName)
                                                                .join(", ")}
                                                            className="inline-flex items-center rounded-full border border-line bg-card px-2 py-0.5 text-[11px] font-semibold text-fg-muted"
                                                        >
                                                            +{view.step.candidates.length - 3}
                                                        </span>
                                                    )}
                                                    {view.step.delegates.map((delegate) => (
                                                        <span
                                                            key={`${delegate.delegatorUserName}-${delegate.delegateFullName}`}
                                                            className="inline-flex items-center gap-1 whitespace-nowrap rounded-full border border-dashed border-[#c9ced3] dark:border-fg-faint bg-card px-2 py-0.5 text-[11px] font-medium text-fg-muted"
                                                        >
                                                            <User size={10} />
                                                            {delegate.delegateFullName} (
                                                            {t("onBehalfOf", {
                                                                name:
                                                                    view.step.candidates.find((c) => c.userName === delegate.delegatorUserName)?.fullName ??
                                                                    delegate.delegatorUserName,
                                                            })}
                                                            )
                                                        </span>
                                                    ))}
                                                </div>
                                            )}
                                        </div>
                                    </li>
                                );
                            })}
                        </ol>
                    </section>
                </div>

                {/* Right column: employees and edit log. */}
                <div className="min-w-0 space-y-6">
                    <section className="overflow-hidden rounded-xl border border-line bg-card shadow-sm">
                        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-sunken px-4 py-3">
                            <h2 className="text-xs font-semibold uppercase tracking-[0.1em] text-fg-muted">
                                {t("employeeListTitle", { count: form.numberOfEmployee })}
                            </h2>
                            {linePairs.filterOptions && (
                                <div className="ml-auto w-40">
                                    <StyledSelect
                                        options={linePairs.filterOptions}
                                        value={pairFilter}
                                        onChange={setPairFilter}
                                        ariaLabel={t("allLinePairs")}
                                        triggerClassName={`${fieldClassName} w-full pr-8`}
                                    />
                                </div>
                            )}
                            <span
                                title={t("totalWorkedHoursLabel")}
                                className="inline-flex items-center gap-1 rounded-full border border-line bg-card px-3 py-0.5 text-xs font-semibold tabular-nums text-fg"
                            >
                                <Clock className="h-3.5 w-3.5 text-fg-subtle" aria-hidden />
                                {formatHours(totalWorkedHours)}
                            </span>
                        </div>
                        {/* The list can be hundreds of rows: scroll inside the table with a sticky header instead of stretching the page. */}
                        <div className="relative max-h-[560px] overflow-auto">
                            <table className="min-w-full border-collapse text-left [&_td]:border-r [&_td]:border-[#eef1f3] dark:[&_td]:border-line-soft [&_td:last-child]:border-r-0 [&_th]:border-r [&_th]:border-line">
                                <thead className="sticky top-0 z-10">
                                    <tr className="border-b border-line bg-sunken text-xs font-semibold uppercase tracking-[0.1em] text-fg-muted">
                                        <th rowSpan={2} className="whitespace-nowrap px-3 py-2.5 align-bottom">{t("colEmployee")}</th>
                                        {showLineCol && <th rowSpan={2} className="whitespace-nowrap px-3 py-2.5 align-bottom">{t("colBlockCode")}</th>}
                                        {showTeamCol && <th rowSpan={2} className="whitespace-nowrap px-3 py-2.5 align-bottom">{t("colTeamCode")}</th>}
                                        {showShiftCol && <th rowSpan={2} className="whitespace-nowrap px-3 py-2.5 align-bottom">{t("colShiftTeam")}</th>}
                                        <th rowSpan={2} className="whitespace-nowrap px-3 py-2.5 align-bottom">{t("colTime")}</th>
                                        <th rowSpan={2} className="whitespace-nowrap px-3 py-2.5 text-center align-bottom">{t("colHours")}</th>
                                        <th colSpan={2} className="whitespace-nowrap border-b border-line px-3 py-1.5 text-center">{t("colAccumulation")}</th>
                                        <th rowSpan={2} className="whitespace-nowrap px-3 py-2.5 text-center align-bottom">{t("colMeal")}</th>
                                        {hasNotes && <th rowSpan={2} className="whitespace-nowrap px-3 py-2.5 align-bottom">{t("colNote")}</th>}
                                        {canRemoveEmployee && <th rowSpan={2} className="whitespace-nowrap px-3 py-2.5 align-bottom" />}
                                    </tr>
                                    <tr className="border-b border-line bg-sunken text-xs font-semibold uppercase tracking-[0.1em] text-fg-muted">
                                        <th className="whitespace-nowrap px-3 py-1.5 text-center">{t("colMonth")}</th>
                                        <th className="whitespace-nowrap px-3 py-1.5 text-center">{t("colYear")}</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {shownEmployees.map((employee) => {
                                        const employeeCell = (
                                            <>
                                                <span className="mr-2 tabular-nums text-fg-muted">{employee.employeeCode}</span>
                                                <span className="font-medium text-fg">{employee.fullName}</span>
                                            </>
                                        );
                                        // Removed: keep the row as an audit trail, dimmed and struck through, with the reason instead of the numbers.
                                        if (employee.isRemoved) {
                                            const level = stepNameByOrder(form, employee.removedAtLevel);
                                            return (
                                                <tr key={employee.employeeId} className="border-b border-line-soft bg-sunken opacity-60">
                                                    <td className="whitespace-nowrap px-3 py-2.5 text-sm line-through">{employeeCell}</td>
                                                    <td
                                                        colSpan={removedColSpan}
                                                        title={employee.removedAt ? formatDateTime(employee.removedAt) : undefined}
                                                        className="px-3 py-2.5 text-xs text-danger"
                                                    >
                                                        <span className="inline-flex items-center gap-1.5">
                                                            <UserX className="h-3.5 w-3.5 shrink-0" aria-hidden />
                                                            {t(employee.removeReason ? "removedInlineNote" : "removedInlineNoteNoReason", {
                                                                name: employee.removedByFullName ?? employee.removedByUserName ?? "",
                                                                level: level ? ` (${level})` : "",
                                                                reason: employee.removeReason ?? "",
                                                            })}
                                                        </span>
                                                    </td>
                                                </tr>
                                            );
                                        }
                                        const over = exceededLimits(employee, setting);
                                        const isOverLimit = over.month !== null || over.year !== null;
                                        return (
                                            <tr
                                                key={employee.employeeId}
                                                className={`border-b border-line-soft transition-colors ${
                                                    isOverLimit ? "bg-brand-tint hover:bg-[#ffe9e6] dark:hover:bg-brand-ring" : "bg-card even:bg-fill-alt hover:bg-hover"
                                                }`}
                                            >
                                                <td className="whitespace-nowrap px-3 py-2.5 text-sm">{employeeCell}</td>
                                                {showLineCol && <td className="whitespace-nowrap px-3 py-2.5 text-sm text-fg-muted">{employee.blockCodeSnapshot ?? "—"}</td>}
                                                {showTeamCol && <td className="whitespace-nowrap px-3 py-2.5 text-sm text-fg-muted">{employee.teamCodeSnapshot ?? "—"}</td>}
                                                {showShiftCol && <td className="whitespace-nowrap px-3 py-2.5 text-sm text-fg-muted">{employee.shiftTeamCodeSnapshot ?? "—"}</td>}
                                                <td className="whitespace-nowrap px-3 py-2.5 text-sm text-fg-muted">
                                                    <TimeRange start={formatTime(employee.startTime)} end={formatTime(employee.endTime)} />
                                                </td>
                                                <td className="px-3 py-2.5 text-center text-sm font-semibold tabular-nums text-fg">
                                                    {formatHours(employee.actualHours)}
                                                </td>
                                                <td className="whitespace-nowrap px-3 py-2.5 text-center text-sm">
                                                    <AccumulationHours
                                                        hours={employee.monthToDate}
                                                        overTitle={over.month !== null ? t("overMonthlyHint", { limit: over.month }) : undefined}
                                                    />
                                                </td>
                                                <td className="whitespace-nowrap px-3 py-2.5 text-center text-sm">
                                                    <span className="inline-flex items-center gap-1">
                                                        <AccumulationHours
                                                            hours={employee.yearToDate}
                                                            overTitle={over.year !== null ? t("overYearlyHint", { limit: over.year }) : undefined}
                                                        />
                                                        {canApprove && (
                                                            <button
                                                                type="button"
                                                                onClick={() => setHistoryEmployee(employee)}
                                                                title={t("viewAccumulationHistoryHint")}
                                                                aria-label={t("viewAccumulationHistoryHint")}
                                                                className="cursor-pointer rounded-full p-0.5 text-fg-subtle transition hover:bg-fill hover:text-fg"
                                                            >
                                                                <History className="h-3.5 w-3.5" />
                                                            </button>
                                                        )}
                                                    </span>
                                                </td>
                                                {/* Production-line forms always eat (DidEat true), so the "eats later" flag is office-only. */}
                                                <td className="whitespace-nowrap px-3 py-2.5 text-center text-sm">
                                                    <span className="inline-flex items-center justify-center gap-1.5">
                                                        <MealTicketTypeBadge type={employee.mealTicketType} t={t} />
                                                        {!form.isProductionForm && !employee.didEat && (
                                                            <IconFlag icon={Clock} tone="warning" label={t("didEatNoHint")} />
                                                        )}
                                                    </span>
                                                </td>
                                                {hasNotes && (
                                                    <td className="px-3 py-2.5 text-sm text-fg-muted">{bilingualText(employee.noteVn, employee.noteJp)}</td>
                                                )}
                                                {canRemoveEmployee && (
                                                    <td className="px-3 py-2.5 text-right">
                                                        {activeEmployees.length > 1 && (
                                                            <button
                                                                type="button"
                                                                onClick={() => openRemove(employee)}
                                                                title={removeLabel}
                                                                aria-label={removeLabel}
                                                                className="inline-flex cursor-pointer items-center justify-center rounded-lg border border-brand-line bg-card p-1.5 text-danger transition hover:bg-brand-tint"
                                                            >
                                                                <UserX className="h-3.5 w-3.5" />
                                                            </button>
                                                        )}
                                                    </td>
                                                )}
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>
                    </section>

                    {form.editLogs.length > 0 && (
                        <details className="group overflow-hidden rounded-xl border border-line bg-card shadow-sm">
                            <summary className="flex cursor-pointer list-none items-center justify-between gap-2 px-5 py-3 text-xs font-semibold uppercase tracking-[0.1em] text-fg-muted [&::-webkit-details-marker]:hidden">
                                <span>
                                    {t("editLogTitle")} ({form.editLogs.length})
                                </span>
                                <ChevronDown className="h-4 w-4 transition-transform group-open:rotate-180" />
                            </summary>
                            <div className="motion-safe:animate-pop-in overflow-x-auto border-t border-line px-5 py-3">
                                <table className="min-w-full border-collapse text-left">
                                    <thead>
                                        <tr className="border-b border-line text-xs font-semibold uppercase tracking-[0.1em] text-fg-muted">
                                            <th className="whitespace-nowrap px-3 py-2">{t("editLogColTime")}</th>
                                            <th className="whitespace-nowrap px-3 py-2">{t("editLogColActor")}</th>
                                            <th className="whitespace-nowrap px-3 py-2">{t("editLogColEmployee")}</th>
                                            <th className="whitespace-nowrap px-3 py-2">{t("editLogColAction")}</th>
                                            <th className="whitespace-nowrap px-3 py-2">{t("editLogColChange")}</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {form.editLogs.map((log, index) => (
                                            <tr key={index} className="border-b border-line-soft text-sm">
                                                <td className="whitespace-nowrap px-3 py-2 text-fg-muted">{formatDateTime(log.actionAt)}</td>
                                                <td className="px-3 py-2 text-fg">{log.actionByFullName ?? log.actionByUserName}</td>
                                                <td className="px-3 py-2 text-fg">{log.employeeCodeSnapshot ?? "-"}</td>
                                                <td className="px-3 py-2 text-fg-muted">{editLogActionLabel(log)}</td>
                                                <td className="px-3 py-2 text-fg">
                                                    {log.actionType === 5
                                                        ? log.newValue
                                                        : log.oldValue != null || log.newValue != null
                                                        ? t("editLogChangeValue", { oldValue: log.oldValue ?? "-", newValue: log.newValue ?? "-" })
                                                        : "-"}
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        </details>
                    )}
                </div>
            </div>

            {showApprovalActions && (
                <div className="sticky bottom-0 z-20 flex justify-end gap-3 border-t border-line bg-sunken/95 py-3 backdrop-blur">
                    <button
                        onClick={() => openAction("reject")}
                        className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-danger bg-card px-4 py-2 text-sm font-semibold text-danger transition hover:bg-brand-tint"
                    >
                        <X className="h-4 w-4" />
                        {t("rejectButton")}
                    </button>
                    <button
                        onClick={() => openAction("approve")}
                        className="inline-flex cursor-pointer items-center gap-2 rounded-lg bg-[#e3000f] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#b40009]"
                    >
                        <Check className="h-4 w-4" />
                        {t("approveButton")}
                    </button>
                </div>
            )}

            <FormDialog
                isOpen={actionOpen !== null}
                title={actionOpen === "approve" ? t("modalTitleApprove") : t("modalTitleReject")}
                danger={actionOpen === "reject"}
                onClose={closeAction}
                onSubmit={actionOpen === "approve" ? handleApprove : handleReject}
                loading={isSubmittingAction}
                submitLabel={
                    isSubmittingAction ? tCommon("processing") : actionOpen === "approve" ? t("confirmApprove") : t("confirmReject")
                }
                cancelLabel={tCommon("cancel")}
                maxWidthClassName="max-w-lg"
            >
                <label className="block">
                    <span className={fieldLabelClass}>
                        {actionOpen === "reject" ? (
                            <>
                                {t("reasonLabel")} <span className="text-danger">*</span>
                            </>
                        ) : (
                            t("commentLabel")
                        )}
                    </span>
                    <textarea
                        value={comment}
                        onChange={(event) => setComment(event.target.value)}
                        disabled={isSubmittingAction}
                        rows={3}
                        required={actionOpen === "reject"}
                        className={textareaClass}
                    />
                </label>

                <label className="block">
                    <span className={fieldLabelClass}>
                        {t("secondaryPasswordLabel")} <span className="text-danger">*</span>
                    </span>
                    <input
                        type="password"
                        value={secondaryPassword}
                        onChange={(event) => setSecondaryPassword(event.target.value)}
                        disabled={isSubmittingAction}
                        autoComplete="off"
                        className="w-full rounded-lg border border-line bg-card px-3 py-2 text-sm text-fg outline-none transition focus:border-brand focus:ring-2 focus:ring-brand-ring disabled:cursor-not-allowed disabled:bg-sunken"
                    />
                </label>

                {hasSecondaryPassword === false && (
                    <div className={hintClass}>
                        {t("secondaryPasswordMissingHint")}{" "}
                        <Link href="/ot/secondary-password" className="font-semibold underline hover:text-brand">
                            {t("setupLink")}
                        </Link>
                    </div>
                )}

                {actionOpen === "approve" && requireSignatureToApprove && hasMySignature === false && (
                    <div className={hintClass}>
                        {t("approveSignatureMissingHint")}{" "}
                        <Link href="/ot/signature" className="font-semibold underline hover:text-brand">
                            {t("setupLink")}
                        </Link>
                    </div>
                )}
            </FormDialog>

            {isPrintOpen &&
                createPortal(
                    <div id="ot-print-portal" className="fixed inset-0 z-50 flex justify-center bg-black/40 p-4 motion-safe:dialog-in">
                        {/* Print only the popup: hide the rest of the page and un-fix the overlay */}
                        <style>{`@media print{body>*:not(#ot-print-portal){display:none!important}#ot-print-portal,#ot-print-portal>div{position:static!important;display:block!important;overflow:visible!important;max-height:none!important;padding:0!important;background:none!important;box-shadow:none!important}}`}</style>
                        <div className="max-h-full w-full max-w-5xl overflow-y-auto rounded-xl bg-card shadow-xl">
                            <OtFormPrintView id={form.id} onClose={() => setIsPrintOpen(false)} />
                        </div>
                    </div>,
                    document.body
                )}

            <FormDialog
                isOpen={isDeleteModalOpen}
                title={t("deleteModalTitle", { id: form.id })}
                danger
                onClose={closeDeleteModal}
                onSubmit={handleDeleteForm}
                loading={isDeletingForm}
                submitLabel={isDeletingForm ? tCommon("processing") : t("confirmDelete")}
                cancelLabel={tCommon("cancel")}
                maxWidthClassName="max-w-lg"
            >
                <p className="text-sm text-fg-muted">{t("deleteModalDesc")}</p>
                <label className="block">
                    <span className={fieldLabelClass}>
                        {t("deleteReasonLabel")} <span className="text-danger">*</span>
                    </span>
                    <textarea
                        value={deleteReason}
                        onChange={(event) => setDeleteReason(event.target.value)}
                        disabled={isDeletingForm}
                        rows={3}
                        required
                        className={textareaClass}
                    />
                </label>
            </FormDialog>

            <FormDialog
                isOpen={removeTarget !== null}
                title={removeTarget ? t(isFormCreator ? "removeFromFormModalTitle" : "removeModalTitle", { name: removeTarget.fullName }) : ""}
                danger
                onClose={closeRemove}
                onSubmit={handleRemoveEmployee}
                loading={isRemovingEmployee}
                submitLabel={isRemovingEmployee ? tCommon("processing") : isFormCreator ? t("removeFromFormButton") : t("confirmRemove")}
                cancelLabel={tCommon("cancel")}
                maxWidthClassName="max-w-lg"
            >
                <p className="text-sm text-fg-muted" title={t("removeModalHint")}>
                    {t("removeModalDesc")}
                </p>
                <label className="block">
                    <span className={fieldLabelClass}>
                        {isFormCreator ? t("reasonLabel") : t("removeReasonLabel")} <span className="text-danger">*</span>
                    </span>
                    <textarea
                        value={removeReason}
                        onChange={(event) => setRemoveReason(event.target.value)}
                        disabled={isRemovingEmployee}
                        rows={3}
                        required
                        className={textareaClass}
                    />
                </label>
            </FormDialog>

            {historyEmployee && (
                <AccumulationHistoryModal
                    employeeId={historyEmployee.employeeId}
                    employeeLabel={`${historyEmployee.fullName} (${historyEmployee.employeeCode})`}
                    monthlyLimit={historyEmployee.customMonthlyOtHourLimit}
                    yearlyLimit={historyEmployee.customYearlyOtHourLimit}
                    onClose={() => setHistoryEmployee(null)}
                />
            )}
        </div>
    );
}
