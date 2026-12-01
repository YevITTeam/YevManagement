"use client";
import { forwardRef, useEffect, useImperativeHandle, useState } from "react";
import { toast } from "react-toastify";

import { SoftwareGroupApi } from "@/modules/pc-management/api/software-group.api";
import type { SoftwareGroupDto } from "@/modules/pc-management/types/software-group.dto";
import { getApiErrorMessage } from "@/lib/apiError";
import SoftwareGroupForm, { type SoftwareGroupFormValues } from "./SoftwareGroupForm";
import ConfirmDialog from "@/components/common/ConfirmDialog";
import type { ListHandle, ListToolbarProps } from "../list-toolbar";
import { useFetchEffect } from "@/modules/common/hooks/useFetchEffect";
import { Pencil, Trash2 } from "lucide-react";

const PAGE_SIZE = 10;

const SoftwareGroupList = forwardRef<ListHandle, ListToolbarProps>(function SoftwareGroupList({ onLoadingChange }, ref) {
    const [groups, setGroups] = useState<SoftwareGroupDto[]>([]);

    const [keyword, setKeyword] = useState("");
    const [appliedKeyword, setAppliedKeyword] = useState("");

    const [pageIndex, setPageIndex] = useState(1);
    const [totalCount, setTotalCount] = useState(0);
    const [totalPages, setTotalPages] = useState(1);
    const [hasNextPage, setHasNextPage] = useState(false);
    const [hasPreviousPage, setHasPreviousPage] = useState(false);

    const [formOpen, setFormOpen] = useState(false);
    const [formMode, setFormMode] = useState<"create" | "edit">("create");
    const [editingGroup, setEditingGroup] = useState<SoftwareGroupDto | null>(null);
    const [isSaving, setIsSaving] = useState(false);

    const [deletingGroup, setDeletingGroup] = useState<SoftwareGroupDto | null>(null);
    const [isDeleting, setIsDeleting] = useState(false);

    const { isLoading, error, refetch: fetchGroups } = useFetchEffect(
        () => SoftwareGroupApi.getSoftwareGroupPageNation({ pageIndex, pageSize: PAGE_SIZE, keyword: appliedKeyword || undefined }),
        [pageIndex, appliedKeyword],
        (result) => {
            setGroups(result.data);
            setTotalCount(result.totalCount);
            setTotalPages(result.totalPages);
            setHasNextPage(result.hasNextPage);
            setHasPreviousPage(result.hasPreviousPage);
        },
        "Không thể tải danh sách nhóm phần mềm.",
        (message) => toast.error(message),
        "software-groups"
    );

    useEffect(() => {
        onLoadingChange?.(isLoading);
    }, [isLoading, onLoadingChange]);

    useImperativeHandle(ref, () => ({
        refresh: fetchGroups,
        openCreate: openCreateForm,
    }));

    const handleSearch = () => {
        setPageIndex(1);
        setAppliedKeyword(keyword.trim());
    };

    const openCreateForm = () => {
        setFormMode("create");
        setEditingGroup(null);
        setFormOpen(true);
    };

    const openEditForm = (group: SoftwareGroupDto) => {
        setFormMode("edit");
        setEditingGroup(group);
        setFormOpen(true);
    };

    const closeForm = () => {
        if (isSaving) return;
        setFormOpen(false);
        setEditingGroup(null);
    };

    const handleSubmitForm = async (values: SoftwareGroupFormValues) => {
        setIsSaving(true);
        try {
            if (formMode === "create") {
                await SoftwareGroupApi.createSoftwareGroup(values);
                toast.success("Tạo nhóm phần mềm thành công");
            } else if (editingGroup) {
                await SoftwareGroupApi.updateSoftwareGroup(editingGroup.id, values);
                toast.success("Cập nhật nhóm phần mềm thành công");
            }
            setFormOpen(false);
            setEditingGroup(null);
            await fetchGroups();
        } catch (err) {
            console.error(err);
            toast.error(getApiErrorMessage(err, formMode === "create" ? "Tạo nhóm phần mềm thất bại" : "Cập nhật nhóm phần mềm thất bại"));
        } finally {
            setIsSaving(false);
        }
    };

    const handleDelete = async () => {
        if (!deletingGroup) return;
        setIsDeleting(true);
        try {
            await SoftwareGroupApi.deleteSoftwareGroup(deletingGroup.id);
            toast.success("Xoá nhóm phần mềm thành công");
            setDeletingGroup(null);
            await fetchGroups();
        } catch (err) {
            console.error(err);
            toast.error(getApiErrorMessage(err, "Xoá nhóm phần mềm thất bại"));
        } finally {
            setIsDeleting(false);
        }
    };

    return (
        <div className="space-y-4">
            <section className="overflow-hidden rounded-xl border border-line bg-card shadow-sm">
                <div className="flex flex-col gap-3 border-b border-line bg-sunken p-4 md:flex-row md:items-center md:justify-between">
                    <div className="flex gap-2">
                        <input
                            value={keyword}
                            onChange={(event) => setKeyword(event.target.value)}
                            onKeyDown={(event) => event.key === "Enter" && handleSearch()}
                            placeholder="Tìm theo mã hoặc tên nhóm phần mềm..."
                            className="h-9 w-64 rounded-lg border border-line bg-card px-3 text-sm text-fg outline-none transition focus:border-brand focus:ring-2 focus:ring-brand-ring"
                        />
                        <button
                            onClick={handleSearch}
                            disabled={isLoading}
                            className="cursor-pointer h-9 rounded-lg border border-line bg-card px-4 text-sm font-semibold text-fg transition hover:bg-fill disabled:opacity-50"
                        >
                            Tìm kiếm
                        </button>
                    </div>
                    <div className="text-sm text-fg-muted">
                        {isLoading ? "Đang tải dữ liệu..." : `Hiển thị ${groups.length} / ${totalCount} bản ghi`}
                    </div>
                </div>

                {error && (
                    <div className="border-b border-brand-line bg-brand-tint px-4 py-3 text-sm text-danger">{error}</div>
                )}

                <div className="overflow-x-auto">
                    <table className="min-w-full border-collapse text-left">
                        <thead>
                            <tr className="border-b border-line bg-sunken text-xs font-semibold uppercase tracking-[0.06em] text-fg-muted">
                                <th className="px-3 py-2">ID</th>
                                <th className="px-3 py-2">Mã nhóm</th>
                                <th className="px-3 py-2">Tên nhóm</th>
                                <th className="px-3 py-2 text-right">Thao tác</th>
                            </tr>
                        </thead>
                        <tbody>
                            {!isLoading && groups.length === 0 && (
                                <tr>
                                    <td colSpan={4} className="px-6 py-8 text-center text-sm text-fg-muted">
                                        Không có dữ liệu nhóm phần mềm.
                                    </td>
                                </tr>
                            )}
                            {groups.map((group) => (
                                <tr key={group.id} className="border-b border-line-soft bg-card transition-colors even:bg-fill-alt hover:bg-hover">
                                    <td className="px-3 py-2 text-sm font-semibold text-fg">{group.id}</td>
                                    <td className="px-3 py-2 text-sm text-fg">{group.groupCode}</td>
                                    <td className="px-3 py-2 text-sm text-fg-muted">{group.groupName}</td>
                                    <td className="px-3 py-2 text-right text-sm">
                                        <div className="inline-flex items-center gap-1.5">
                                            <button
                                                onClick={() => openEditForm(group)}
                                                className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-md border transition disabled:cursor-not-allowed disabled:opacity-40 border-line text-fg-muted hover:bg-fill hover:text-fg"
                                                title="Sửa"
                                                aria-label="Sửa"
                                            >
                                                <Pencil className="h-3.5 w-3.5" />
                                            </button>
                                            <button
                                                onClick={() => setDeletingGroup(group)}
                                                className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-md border transition disabled:cursor-not-allowed disabled:opacity-40 border-brand-line text-danger hover:bg-brand-tint"
                                                title="Xoá"
                                                aria-label="Xoá"
                                            >
                                                <Trash2 className="h-3.5 w-3.5" />
                                            </button>
                                        </div>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>

                <div className="flex items-center justify-between border-t border-line p-4">
                    <button
                        className="cursor-pointer text-sm text-fg-muted disabled:opacity-50"
                        disabled={!hasPreviousPage || isLoading}
                        onClick={() => setPageIndex((current) => Math.max(1, current - 1))}
                    >
                        Trang trước
                    </button>
                    <div className="flex h-8 items-center px-3 text-sm font-semibold text-fg">
                        Trang {pageIndex} / {totalPages}
                    </div>
                    <button
                        className="cursor-pointer text-sm text-fg-muted disabled:opacity-50"
                        disabled={!hasNextPage || isLoading}
                        onClick={() => setPageIndex((current) => current + 1)}
                    >
                        Trang sau
                    </button>
                </div>
            </section>

            <SoftwareGroupForm
                isOpen={formOpen}
                mode={formMode}
                initial={editingGroup}
                loading={isSaving}
                onClose={closeForm}
                onSubmit={handleSubmitForm}
            />

            <ConfirmDialog
                isOpen={deletingGroup !== null}
                title="Xoá nhóm phần mềm"
                message={
                    <>
                        Bạn có chắc muốn xoá nhóm phần mềm <strong>{deletingGroup?.groupName}</strong> không? Hành động này
                        không thể hoàn tác.
                    </>
                }
                approveLabel="Xoá"
                deniedLabel="Huỷ"
                loading={isDeleting}
                onApprove={handleDelete}
                onDenied={() => {
                    if (!isDeleting) setDeletingGroup(null);
                }}
            />
        </div>
    );
});

export default SoftwareGroupList;
