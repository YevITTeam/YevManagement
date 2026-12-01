"use client";

import { useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { toast } from "react-toastify";
import { Check, FileText, RefreshCw, Undo2 } from "lucide-react";

import { EmptyState } from "@/components/common/EmptyState";
import FormDialog from "@/components/common/FormDialog";
import { TableSkeletonRows } from "@/components/common/TableSkeletonRows";
import { RequiredMark } from "@/components/ui/RequiredMark";
import { IconButton } from "@/components/ui/ListToolbar";
import { Tabs } from "@/components/ui/Tabs";
import { getApiErrorMessage } from "@/lib/apiError";
import { OtFormApi } from "@/modules/attendance/api/ot-form.api";
import { TimeRange } from "@/modules/attendance/components/ot-form/TimeRange";
import { openPaperScan } from "@/modules/attendance/lib/paperScan";
import type { OtFormPaperScanListItemDto } from "@/modules/attendance/types/ot-form.dto";
import { useFetchEffect } from "@/modules/common/hooks/useFetchEffect";
import { localeName } from "@/modules/attendance/lib/bilingual";
import { Link } from "@/navigation";

type StatusKey = "0" | "1" | "2";

const inputClassName =
    "w-full rounded-lg border border-line bg-card px-3 py-2 text-sm text-fg outline-none transition focus:border-brand focus:ring-2 focus:ring-brand-ring";
const labelClassName = "mb-1.5 block text-xs font-semibold uppercase tracking-[0.1em] text-fg-muted";
const smallButtonClassName = "inline-flex cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-semibold transition";

const pad = (n: number) => String(n).padStart(2, "0");
// Short dd/MM HH:mm for table cells; the full timestamp goes in the title.
function shortDateTime(value: string) {
    const date = new Date(value);
    return `${pad(date.getDate())}/${pad(date.getMonth() + 1)} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export default function PaperScanReviewPage() {
    const t = useTranslations("Attendance.PaperScan");
    const tCommon = useTranslations("Common");
    const locale = useLocale();
    const [status, setStatus] = useState<StatusKey>("0");
    const [items, setItems] = useState<OtFormPaperScanListItemDto[]>([]);
    const [review, setReview] = useState<{ formId: number; approve: boolean } | null>(null);
    const [comment, setComment] = useState("");
    const [password, setPassword] = useState("");
    const [isSubmitting, setIsSubmitting] = useState(false);

    const { isLoading, error, refetch } = useFetchEffect(() => OtFormApi.getPaperScans(Number(status)), [status], setItems, t("loadError"));

    const isPending = status === "0";
    const columnCount = 7;

    const openReview = (formId: number, approve: boolean) => {
        setComment("");
        setPassword("");
        setReview({ formId, approve });
    };

    const submitReview = async () => {
        if (!review) return;
        if (!comment.trim()) {
            toast.error(t("reasonRequired"));
            return;
        }
        if (!password) {
            toast.error(t("passwordRequired"));
            return;
        }
        setIsSubmitting(true);
        try {
            const body = { comment: comment.trim(), secondaryPassword: password };
            await (review.approve ? OtFormApi.approvePaperScan(review.formId, body) : OtFormApi.rejectPaperScan(review.formId, body));
            toast.success(review.approve ? t("approveSuccess") : t("rejectSuccess"));
            setReview(null);
            await refetch();
        } catch (err) {
            console.error(err);
            toast.error(getApiErrorMessage(err, t("reviewError")));
        } finally {
            setIsSubmitting(false);
        }
    };

    return (
        <div className="space-y-3">
            <h1 className="text-lg font-semibold text-fg">{t("title")}</h1>

            <section className="rounded-xl border border-line bg-card shadow-sm">
                <div className="flex items-center gap-2 border-b border-line px-4 py-2.5">
                    <div className="min-w-0 flex-1 overflow-x-auto">
                        <Tabs<StatusKey>
                        tabs={[
                            { key: "0", label: t("statusPending") },
                            { key: "1", label: t("statusApproved") },
                            { key: "2", label: t("statusRejected") },
                        ]}
                        activeKey={status}
                        onChange={setStatus}
                        />
                    </div>
                    <IconButton icon={RefreshCw} label={tCommon("refresh")} onClick={() => void refetch()} disabled={isLoading} />
                </div>

                {error && <div className="border-b border-brand-line bg-brand-tint px-4 py-2 text-sm text-danger">{error}</div>}

                <div className="overflow-x-auto">
                    <table className="min-w-full text-left text-sm">
                        <thead className="bg-sunken text-xs font-semibold uppercase tracking-[0.06em] text-fg-muted">
                            <tr>
                                <th className="px-4 py-2.5">{t("colForm")}</th>
                                <th className="px-4 py-2.5">{t("colTime")}</th>
                                <th className="px-4 py-2.5">{t("colUnit")}</th>
                                <th className="px-4 py-2.5">{t("colCase")}</th>
                                <th className="px-4 py-2.5">{t("colSender")}</th>
                                <th className="px-4 py-2.5">{t("colFile")}</th>
                                <th className="px-4 py-2.5" aria-label={isPending ? t("approve") : undefined}>
                                    {isPending ? null : t("colResult")}
                                </th>
                            </tr>
                        </thead>
                        <tbody>
                            {isLoading ? (
                                <TableSkeletonRows rows={5} columns={columnCount} />
                            ) : items.length === 0 ? (
                                <tr>
                                    <td colSpan={columnCount}>
                                        <EmptyState icon={FileText} title={t("empty")} />
                                    </td>
                                </tr>
                            ) : (
                                items.map((item) => (
                                    <tr key={item.otFormId} className="border-b border-line-soft bg-card even:bg-fill-alt hover:bg-hover">
                                        <td className="px-4 py-2.5 font-semibold text-fg">
                                            <Link href={{ pathname: "/ot/forms", query: { id: String(item.otFormId) } }} prefetch={false} className="hover:text-brand">
                                                #{item.otFormId}
                                            </Link>
                                        </td>
                                        <td className="whitespace-nowrap px-4 py-2.5 text-fg">
                                            <div>{new Date(item.date).toLocaleDateString(locale)}</div>
                                            <div className="text-xs text-fg-muted">
                                                <TimeRange start={item.startTime.slice(0, 5)} end={item.endTime.slice(0, 5)} />
                                            </div>
                                        </td>
                                        <td className="px-4 py-2.5 leading-5 text-fg">
                                            <div title={localeName(locale, item.departmentNameVn, item.departmentNameJp)[1]}>
                                                {localeName(locale, item.departmentNameVn, item.departmentNameJp)[0]}
                                            </div>
                                            {item.groupNameVn && (
                                                <div className="text-xs text-fg-muted" title={localeName(locale, item.groupNameVn, item.groupNameJp)[1]}>
                                                    {localeName(locale, item.groupNameVn, item.groupNameJp)[0]}
                                                </div>
                                            )}
                                        </td>
                                        <td className="px-4 py-2.5 text-fg-muted">{item.otCaseCode}</td>
                                        <td className="whitespace-nowrap px-4 py-2.5 text-fg">
                                            <div>{item.uploadedByFullName ?? item.uploadedByUserName}</div>
                                            <div className="text-xs text-fg-muted" title={new Date(item.uploadedAt).toLocaleString(locale)}>
                                                {shortDateTime(item.uploadedAt)}
                                            </div>
                                        </td>
                                        <td className="px-4 py-2.5">
                                            <IconButton
                                                icon={FileText}
                                                label={t("viewFile")}
                                                title={item.fileName}
                                                onClick={() => openPaperScan(item.otFormId, t("openError"))}
                                                size="sm"
                                            />
                                        </td>
                                        <td className="px-4 py-2.5">
                                            {isPending ? (
                                                <div className="flex gap-2">
                                                    <button type="button" onClick={() => openReview(item.otFormId, true)} className={`${smallButtonClassName} bg-[#e3000f] text-white hover:bg-[#b40009]`}>
                                                        <Check className="h-3.5 w-3.5" />
                                                        {t("approve")}
                                                    </button>
                                                    <button type="button" onClick={() => openReview(item.otFormId, false)} className={`${smallButtonClassName} border border-line bg-card text-danger hover:bg-fill`}>
                                                        <Undo2 className="h-3.5 w-3.5" />
                                                        {t("reject")}
                                                    </button>
                                                </div>
                                            ) : (
                                                <div className="min-w-48 leading-5">
                                                    <div className="text-fg">{item.reviewComment}</div>
                                                    <div className="text-xs text-fg-muted" title={item.reviewedAt ? new Date(item.reviewedAt).toLocaleString(locale) : undefined}>
                                                        {item.reviewedByFullName}
                                                        {item.reviewedAt && ` · ${shortDateTime(item.reviewedAt)}`}
                                                    </div>
                                                </div>
                                            )}
                                        </td>
                                    </tr>
                                ))
                            )}
                        </tbody>
                    </table>
                </div>
            </section>

            <FormDialog
                isOpen={review !== null}
                title={review ? (review.approve ? t("approveTitle", { id: review.formId }) : t("rejectTitle", { id: review.formId })) : ""}
                onClose={() => setReview(null)}
                onSubmit={() => void submitReview()}
                loading={isSubmitting}
                submitLabel={review?.approve ? t("approve") : t("reject")}
                cancelLabel={t("cancel")}
                maxWidthClassName="max-w-md"
            >
                <label className="block">
                    <span className={labelClassName}>{t("fieldReason")}<RequiredMark /></span>
                    <textarea value={comment} onChange={(event) => setComment(event.target.value)} maxLength={500} rows={3} disabled={isSubmitting} className={inputClassName} />
                </label>
                <label className="block">
                    <span className={labelClassName}>{t("fieldPassword")}<RequiredMark /></span>
                    <input type="password" value={password} onChange={(event) => setPassword(event.target.value)} disabled={isSubmitting} autoComplete="off" className={inputClassName} />
                </label>
            </FormDialog>
        </div>
    );
}
