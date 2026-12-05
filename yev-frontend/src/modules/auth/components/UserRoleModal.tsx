"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { KeyRound, Mail, Pencil, Plus, Printer, QrCode, RefreshCw, SquarePen, Tags, Trash2, UserPlus } from "lucide-react";
import { AuthApi } from "@/modules/auth/api/auth.api";
import { LoginQrApi } from "@/modules/auth/api/login-qr.api";
import { openLabelWindow, printLoginQrLabels } from "@/modules/auth/lib/loginQrLabelPrint";
import type { UserDto, RoleDto, LoginQrStatusDto } from "@/modules/auth/types/auth.dto";
import { toast } from "react-toastify";
import { useTranslations } from "next-intl";
import RoleSelectModal from "./RoleSelectModal";
import CreateUserDialog from "./CreateUserDialog";
import CreateLocalAccountDialog from "./CreateLocalAccountDialog";
import LocalAccountPrefixDialog from "./LocalAccountPrefixDialog";
import ResetLocalPasswordDialog from "./ResetLocalPasswordDialog";
import EditUserDialog from "./EditUserDialog";
import LoginQrDialog from "./LoginQrDialog";
import UserEmailDialog from "./UserEmailDialog";
import ConfirmDialog from "@/components/common/ConfirmDialog";
import { getApiErrorMessage } from "@/lib/apiError";
import { hasPermission } from "@/modules/auth/lib/permissions";
import { useAuth } from "@/modules/auth/context/AuthContext";
import { SearchableSelect } from "@/components/ui/SearchableSelect";
import { Pagination } from "@/components/ui/Pagination";
import { TableScroll } from "@/components/ui/TableScroll";
import { IconButton, ListToolbar, SearchField, TableStatusRows, theadRowClassName } from "@/components/ui/ListToolbar";
import { usePersistedState } from "@/modules/common/hooks/usePersistedState";

interface Props {
    isOpen: boolean;
    onClose?: () => void;
}

// The endpoint returns all users and is shared by other pickers, so paging stays client-side.
const PAGE_SIZE = 20;

const headerButtonClassName =
    "inline-flex cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-lg border border-line bg-card px-3 py-1.5 text-xs font-semibold text-fg transition hover:bg-fill";
const rowIconClassName =
    "inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-md transition hover:bg-fill disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent";

export default function UserRoleModal({ isOpen, onClose }: Props) {
    const { user: currentUser } = useAuth();
    const tLocal = useTranslations("LocalAccount");
    const tNav = useTranslations("Navigation");
    const [users, setUsers] = useState<UserDto[]>([]);
    const [roles, setRoles] = useState<RoleDto[]>([]);
    const [selectedRolesMap, setSelectedRolesMap] = useState<Record<number, number[]>>({});
    const [isLoading, setIsLoading] = useState(false);
    const [searchTerm, setSearchTerm] = useState("");
    const [roleFilter, setRoleFilter] = useState<number | "">("");
    const [openRoleModalUserId, setOpenRoleModalUserId] = useState<number | null>(null);
    const [isCreateUserOpen, setIsCreateUserOpen] = useState(false);
    const [editingUser, setEditingUser] = useState<UserDto | null>(null);
    const [savingUserId, setSavingUserId] = useState<number | null>(null);
    const [deletingUser, setDeletingUser] = useState<UserDto | null>(null);
    const [isDeletingUser, setIsDeletingUser] = useState(false);
    const [qrStatusByUser, setQrStatusByUser] = useState<Record<number, LoginQrStatusDto>>({});
    const [qrUser, setQrUser] = useState<UserDto | null>(null);
    const [emailUser, setEmailUser] = useState<UserDto | null>(null);
    const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set());
    const [isPrintConfirmOpen, setIsPrintConfirmOpen] = useState(false);
    const [isPrintingLabels, setIsPrintingLabels] = useState(false);
    const [isPrefixDialogOpen, setIsPrefixDialogOpen] = useState(false);
    const [isCreateLocalOpen, setIsCreateLocalOpen] = useState(false);
    const [resetPasswordUser, setResetPasswordUser] = useState<UserDto | null>(null);

    // One permission covers create/revoke/log of YEV Scan login QR codes.
    const canManageLoginQr = hasPermission(currentUser, "Identity.LoginQr.Manage");
    const canManageUserEmail = hasPermission(currentUser, "Identity.UserEmail.Manage");
    const canManageLocalAccount = hasPermission(currentUser, "Identity.LocalAccount.Manage");

    const fetchQrStatuses = useCallback(async () => {
        if (!canManageLoginQr) return;
        try {
            const active = await LoginQrApi.getActive();
            setQrStatusByUser(Object.fromEntries(active.map((item) => [item.userId, item])));
        } catch (error) {
            console.error("Lỗi tải trạng thái mã QR:", error);
        }
    }, [canManageLoginQr]);

    const fetchData = useCallback(async () => {
        setIsLoading(true);
        try {
            const [usersData, rolesData] = await Promise.all([
                AuthApi.getAllUsersWithRoles(roleFilter === "" ? undefined : roleFilter),
                AuthApi.getAllRoles(),
            ]);
            setUsers(usersData);
            setRoles(rolesData);

            const initialRoleMap: Record<number, number[]> = {};
            usersData.forEach((user: UserDto) => {
                const userRoleIds = rolesData
                    .filter((r: RoleDto) => user.roles.includes(r.roleName))
                    .map((r: RoleDto) => r.id);
                initialRoleMap[user.id] = userRoleIds;
            });
            setSelectedRolesMap(initialRoleMap);
            void fetchQrStatuses();
        } catch (error) {
            console.error("Lỗi tải dữ liệu:", error);
            toast.warn("Không thể tải dữ liệu. Vui lòng thử lại!");
        } finally {
            setIsLoading(false);
        }
    }, [roleFilter, fetchQrStatuses]);

    useEffect(() => {
        if (!isOpen) return;
        const timer = window.setTimeout(() => {
            void fetchData();
        }, 0);
        return () => window.clearTimeout(timer);
    }, [fetchData, isOpen]);

    const canUpdateUserRoles = hasPermission(currentUser, "Identity.User.UpdateRoles");
    const canCreateUser = hasPermission(currentUser, "Identity.User.Create");
    const canDeleteUser = hasPermission(currentUser, "Identity.User.Delete");
    // Display name only, never the Windows userName.
    const canUpdateFullName = hasPermission(currentUser, "Identity.User.UpdateFullName");

    const filteredUsers = useMemo(() => {
        const term = searchTerm.trim().toLowerCase();
        if (!term) return users;
        return users.filter((user) => {
            return (
                user.userName.toLowerCase().includes(term) ||
                user.fullName.toLowerCase().includes(term)
            );
        });
    }, [users, searchTerm]);

    const [pageIndex, setPageIndex] = useState(1);
    const [pageSize, setPageSize] = usePersistedState("page-size:admin/user-roles", PAGE_SIZE);
    // Reset to page 1 on filter change; snapshot compared during render instead of an effect.
    const filtersKey = `${searchTerm}|${roleFilter}`;
    const [prevFiltersKey, setPrevFiltersKey] = useState(filtersKey);
    if (prevFiltersKey !== filtersKey) {
        setPrevFiltersKey(filtersKey);
        setPageIndex(1);
    }

    const totalPages = Math.max(1, Math.ceil(filteredUsers.length / pageSize));
    const safePageIndex = Math.min(pageIndex, totalPages);
    const pageStart = (safePageIndex - 1) * pageSize;
    const paginatedUsers = filteredUsers.slice(pageStart, pageStart + pageSize);

    const allPageSelected = paginatedUsers.length > 0 && paginatedUsers.every((user) => selectedIds.has(user.id));
    const columnCount = canManageLoginQr ? 4 : 3;

    const handleCheckboxChange = (userId: number, roleId: number, isChecked: boolean) => {
        setSelectedRolesMap((prev) => {
            const currentRoles = prev[userId] || [];
            if (isChecked) {
                return { ...prev, [userId]: [...currentRoles, roleId] };
            }
            return { ...prev, [userId]: currentRoles.filter((id) => id !== roleId) };
        });
    };

    const handleSave = async (userId: number) => {
        setSavingUserId(userId);
        try {
            const roleIds = selectedRolesMap[userId] || [];
            await AuthApi.updateUserRoles({ userId, roleIds });
            toast.success("Cập nhật quyền thành công!");
            await fetchData();
            return true;
        } catch (err) {
            console.error(err);
            toast.error(getApiErrorMessage(err, "Cập nhật thất bại!"));
            return false;
        } finally {
            setSavingUserId(null);
        }
    };

    const handleSaveFromModal = async () => {
        if (openRoleModalUserId === null) return;

        const success = await handleSave(openRoleModalUserId);
        if (success) {
            setOpenRoleModalUserId(null);
        }
    };

    const toggleSelected = (userId: number) => {
        setSelectedIds((current) => {
            const next = new Set(current);
            if (next.has(userId)) next.delete(userId);
            else next.add(userId);
            return next;
        });
    };

    const togglePageSelected = (checked: boolean) => {
        setSelectedIds((current) => {
            const next = new Set(current);
            paginatedUsers.forEach((user) => (checked ? next.add(user.id) : next.delete(user.id)));
            return next;
        });
    };

    const handlePrintLabels = async () => {
        const printWindow = openLabelWindow();
        if (!printWindow) {
            setIsPrintConfirmOpen(false);
            return;
        }
        setIsPrintingLabels(true);
        try {
            const generated = await LoginQrApi.generateBatch(Array.from(selectedIds));
            await printLoginQrLabels(printWindow, generated);
            toast.success(`Đã tạo mã mới và in ${generated.length} tem QR đăng nhập.`);
            setSelectedIds(new Set());
            void fetchQrStatuses();
        } catch (err) {
            printWindow.close();
            toast.error(getApiErrorMessage(err, "In tem QR đăng nhập thất bại."));
        } finally {
            setIsPrintingLabels(false);
            setIsPrintConfirmOpen(false);
        }
    };

    const handleDeleteUser = async () => {
        if (!deletingUser) return;
        setIsDeletingUser(true);
        try {
            await AuthApi.deleteUser(deletingUser.id);
            toast.success("Xoá người dùng thành công!");
            setDeletingUser(null);
            await fetchData();
        } catch (err) {
            console.error(err);
            toast.error(getApiErrorMessage(err, "Xoá người dùng thất bại!"));
        } finally {
            setIsDeletingUser(false);
        }
    };

    if (!isOpen) return null;

    return (
        <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <h1 className="text-lg font-semibold text-fg">{tNav("adminUsers")}</h1>
                <div className="flex flex-wrap items-center gap-2">
                    <IconButton icon={RefreshCw} label="Làm mới" onClick={() => void fetchData()} disabled={isLoading} />
                    {canManageLoginQr && selectedIds.size > 0 && (
                        <button
                            type="button"
                            onClick={() => setIsPrintConfirmOpen(true)}
                            className="inline-flex cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-lg border border-brand-line bg-card px-3 py-1.5 text-xs font-semibold text-brand transition hover:bg-brand-tint"
                        >
                            <Printer className="h-3.5 w-3.5" /> In QR ({selectedIds.size})
                        </button>
                    )}
                    {canManageLocalAccount && (
                        <>
                            <button
                                type="button"
                                onClick={() => setIsPrefixDialogOpen(true)}
                                title={tLocal("prefixes")}
                                aria-label={tLocal("prefixes")}
                                className={headerButtonClassName}
                            >
                                <Tags className="h-3.5 w-3.5" />
                                <span className="hidden sm:inline">{tLocal("prefixes")}</span>
                            </button>
                            <button
                                type="button"
                                onClick={() => setIsCreateLocalOpen(true)}
                                title={tLocal("createButton")}
                                aria-label={tLocal("createButton")}
                                className={headerButtonClassName}
                            >
                                <UserPlus className="h-3.5 w-3.5" />
                                <span className="hidden sm:inline">{tLocal("createButton")}</span>
                            </button>
                        </>
                    )}
                    {canCreateUser && (
                        <button
                            type="button"
                            onClick={() => setIsCreateUserOpen(true)}
                            className="inline-flex cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-lg bg-[#e3000f] px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-[#b40009]"
                        >
                            <Plus className="h-3.5 w-3.5" /> Tạo user
                        </button>
                    )}
                    {onClose && (
                        <button type="button" onClick={onClose} className={headerButtonClassName}>
                            Đóng
                        </button>
                    )}
                </div>
            </div>

            <section className="rounded-xl border border-line bg-card shadow-sm">
                <ListToolbar>
                    <SearchField value={searchTerm} onChange={setSearchTerm} onEnter={() => {}} placeholder="Tài khoản hoặc tên" wide />
                    <div className="w-full sm:w-48">
                        <SearchableSelect
                            value={roleFilter}
                            onChange={setRoleFilter}
                            placeholder="Tất cả vai trò"
                            ariaLabel="Vai trò"
                            triggerClassName="h-9"
                            options={roles.map((role) => ({
                                value: role.id,
                                label: role.roleName,
                                searchText: role.roleName.toLowerCase(),
                            }))}
                        />
                    </div>
                </ListToolbar>

                <TableScroll className="relative">
                    <table className="min-w-full text-left text-sm">
                        <thead>
                            <tr className={theadRowClassName}>
                                {canManageLoginQr && (
                                    <th className="h-px w-10 p-0">
                                        <label className="flex h-full cursor-pointer items-center justify-center px-3 py-2.5">
                                            <input
                                                type="checkbox"
                                                checked={allPageSelected}
                                                onChange={(event) => togglePageSelected(event.target.checked)}
                                                aria-label="Chọn tất cả trên trang"
                                                className="h-4 w-4 cursor-pointer accent-[#e3000f]"
                                            />
                                        </label>
                                    </th>
                                )}
                                <th className="px-4 py-2.5">Người dùng</th>
                                <th className="px-4 py-2.5">Vai trò</th>
                                <th className="px-4 py-2.5 text-right">Thao tác</th>
                            </tr>
                        </thead>
                        <tbody>
                            <TableStatusRows
                                loading={isLoading}
                                empty={paginatedUsers.length === 0}
                                columns={columnCount}
                                emptyText="Không tìm thấy người dùng phù hợp"
                            />
                            {paginatedUsers.map((user) => {
                                const isSelf = currentUser?.userName === user.userName;
                                const isDisabled = isSelf || !canUpdateUserRoles;
                                const currentSelectedIds = selectedRolesMap[user.id] || [];

                                return (
                                    <tr key={user.id} className="border-b border-line-soft bg-card even:bg-fill-alt hover:bg-hover">
                                        {canManageLoginQr && (
                                            <td className="h-px p-0">
                                                <label className="flex h-full cursor-pointer items-center justify-center px-3 py-2.5">
                                                    <input
                                                        type="checkbox"
                                                        checked={selectedIds.has(user.id)}
                                                        onChange={() => toggleSelected(user.id)}
                                                        aria-label="Chọn để in QR"
                                                        className="h-4 w-4 cursor-pointer accent-[#e3000f]"
                                                    />
                                                </label>
                                            </td>
                                        )}
                                        <td className="px-4 py-2.5">
                                            <div className="flex items-center gap-3">
                                                <div
                                                    className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-semibold ${
                                                        isSelf ? "bg-[#e3000f] text-white" : "bg-fill-strong text-fg-muted"
                                                    }`}
                                                >
                                                    {(user.fullName || user.userName).charAt(0).toUpperCase()}
                                                </div>
                                                <div className="min-w-0">
                                                    <div className="flex items-center gap-2 whitespace-nowrap">
                                                        <span className="font-semibold text-fg">{user.fullName || user.userName}</span>
                                                        {isSelf && (
                                                            <span className="rounded-full border border-brand-line bg-brand-tint px-1.5 py-px text-[10px] font-semibold text-danger">
                                                                Bạn
                                                            </span>
                                                        )}
                                                    </div>
                                                    <div className="whitespace-nowrap text-xs text-fg-subtle">
                                                        {user.userName}
                                                        {user.email ? ` · ${user.email}` : ""}
                                                    </div>
                                                </div>
                                            </div>
                                        </td>
                                        <td className="px-4 py-2.5">
                                            <button
                                                type="button"
                                                onClick={() => setOpenRoleModalUserId(user.id)}
                                                disabled={isDisabled}
                                                title={isDisabled ? undefined : "Đổi vai trò"}
                                                className={`group -mx-2 flex min-w-40 items-center gap-2 rounded-lg px-2 py-1 text-left transition ${
                                                    isDisabled ? "cursor-default" : "cursor-pointer hover:bg-brand-tint"
                                                }`}
                                            >
                                                <span className="flex flex-1 flex-wrap gap-1.5">
                                                    {currentSelectedIds.length > 0 ? (
                                                        currentSelectedIds.map((roleId) => {
                                                            const role = roles.find((item) => item.id === roleId);
                                                            return role ? (
                                                                <span
                                                                    key={role.id}
                                                                    className={`whitespace-nowrap rounded-full border px-2 py-0.5 text-xs font-medium ${
                                                                        role.roleName === "Admin"
                                                                            ? "border-brand-line bg-brand-tint text-danger"
                                                                            : "border-line bg-card text-fg"
                                                                    }`}
                                                                >
                                                                    {role.roleName}
                                                                </span>
                                                            ) : null;
                                                        })
                                                    ) : (
                                                        <span className="text-xs text-fg-subtle">Chưa có vai trò</span>
                                                    )}
                                                </span>
                                                {!isDisabled && (
                                                    <SquarePen className="h-3.5 w-3.5 shrink-0 text-fg-subtle opacity-0 transition group-hover:text-brand group-hover:opacity-100 [@media(hover:none)]:opacity-100" />
                                                )}
                                            </button>
                                        </td>
                                        <td className="px-4 py-2.5">
                                            <div className="flex items-center justify-end gap-0.5">
                                                {canManageLocalAccount && user.isLocalAccount && (
                                                    <button
                                                        type="button"
                                                        onClick={() => setResetPasswordUser(user)}
                                                        title={tLocal("resetTitle")}
                                                        aria-label={tLocal("resetTitle")}
                                                        className={`${rowIconClassName} text-fg-muted hover:text-fg`}
                                                    >
                                                        <KeyRound className="h-4 w-4" />
                                                    </button>
                                                )}
                                                {canManageUserEmail && (
                                                    <button
                                                        type="button"
                                                        onClick={() => setEmailUser(user)}
                                                        title={user.email ? "Quản lý email" : "Quản lý email (chưa có email)"}
                                                        aria-label="Quản lý email"
                                                        className={`${rowIconClassName} ${user.email ? "text-fg-muted hover:text-fg" : "text-warn"}`}
                                                    >
                                                        <Mail className="h-4 w-4" />
                                                    </button>
                                                )}
                                                {canManageLoginQr && (
                                                    <button
                                                        type="button"
                                                        onClick={() => setQrUser(user)}
                                                        title={qrStatusByUser[user.id] ? "Quản lý mã QR đăng nhập (đang có mã)" : "Tạo mã QR đăng nhập"}
                                                        aria-label="Mã QR đăng nhập"
                                                        className={`${rowIconClassName} ${qrStatusByUser[user.id] ? "text-brand" : "text-fg-muted hover:text-fg"}`}
                                                    >
                                                        <QrCode className="h-4 w-4" />
                                                    </button>
                                                )}
                                                <button
                                                    type="button"
                                                    onClick={() => setEditingUser(user)}
                                                    disabled={!canUpdateFullName}
                                                    title="Sửa họ tên hiển thị"
                                                    aria-label="Sửa họ tên hiển thị"
                                                    className={`${rowIconClassName} text-fg-muted hover:text-fg`}
                                                >
                                                    <Pencil className="h-4 w-4" />
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => setDeletingUser(user)}
                                                    disabled={isSelf || !canDeleteUser}
                                                    title={isSelf ? "Không thể tự xoá chính mình" : "Xoá người dùng"}
                                                    aria-label="Xoá người dùng"
                                                    className={`${rowIconClassName} text-danger hover:bg-brand-tint`}
                                                >
                                                    <Trash2 className="h-4 w-4" />
                                                </button>
                                            </div>
                                        </td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                </TableScroll>

                {filteredUsers.length > Math.min(PAGE_SIZE, pageSize) && (
                    <Pagination
                        pageIndex={safePageIndex}
                        totalPages={totalPages}
                        onPageChange={setPageIndex}
                        pageSize={pageSize}
                        onPageSizeChange={(size) => {
                            setPageSize(size);
                            setPageIndex(1);
                        }}
                        summary={`Hiển thị ${pageStart + 1}–${pageStart + paginatedUsers.length} / ${filteredUsers.length} người dùng`}
                        compactSummary={`${filteredUsers.length} người dùng`}
                    />
                )}
            </section>

            {/* Role Select Modal */}
            {openRoleModalUserId !== null && (
                <RoleSelectModal
                    isOpen={true}
                    roles={roles}
                    selectedRoleIds={selectedRolesMap[openRoleModalUserId] || []}
                    onRoleChange={(roleId, isChecked) => handleCheckboxChange(openRoleModalUserId, roleId, isChecked)}
                    onClose={() => setOpenRoleModalUserId(null)}
                    onSave={handleSaveFromModal}
                    isSaving={savingUserId !== null}
                    disabled={currentUser?.userName === users.find((user) => user.id === openRoleModalUserId)?.userName || !canUpdateUserRoles}
                />
            )}

            <CreateUserDialog
                isOpen={isCreateUserOpen}
                roles={roles}
                onClose={() => setIsCreateUserOpen(false)}
                onCreated={() => {
                    setIsCreateUserOpen(false);
                    void fetchData();
                }}
            />

            {isPrefixDialogOpen && <LocalAccountPrefixDialog onClose={() => setIsPrefixDialogOpen(false)} />}

            {isCreateLocalOpen && (
                <CreateLocalAccountDialog
                    roles={roles}
                    onClose={() => setIsCreateLocalOpen(false)}
                    onCreated={() => {
                        setIsCreateLocalOpen(false);
                        void fetchData();
                    }}
                />
            )}

            {resetPasswordUser && (
                <ResetLocalPasswordDialog user={resetPasswordUser} onClose={() => setResetPasswordUser(null)} />
            )}

            <EditUserDialog
                isOpen={editingUser !== null}
                user={editingUser}
                onClose={() => setEditingUser(null)}
                onUpdated={() => {
                    setEditingUser(null);
                    void fetchData();
                }}
            />

            <LoginQrDialog
                isOpen={qrUser !== null}
                user={qrUser}
                status={qrUser ? (qrStatusByUser[qrUser.id] ?? null) : null}
                onClose={() => setQrUser(null)}
                onChanged={() => void fetchQrStatuses()}
            />

            <UserEmailDialog
                isOpen={emailUser !== null}
                user={emailUser}
                onClose={() => setEmailUser(null)}
                onChanged={() => void fetchData()}
            />

            <ConfirmDialog
                isOpen={isPrintConfirmOpen}
                title="In tem QR đăng nhập"
                message={
                    <>
                        Tạo mã QR mới và in tem cho <strong>{selectedIds.size}</strong> người? Mã QR cũ của họ sẽ bị thu hồi.
                    </>
                }
                approveLabel="In tem"
                deniedLabel="Huỷ"
                loading={isPrintingLabels}
                onApprove={handlePrintLabels}
                onDenied={() => {
                    if (!isPrintingLabels) setIsPrintConfirmOpen(false);
                }}
            />

            <ConfirmDialog
                isOpen={deletingUser !== null}
                title="Xoá người dùng"
                message={
                    <>
                        Bạn có chắc muốn xoá tài khoản{" "}
                        <strong>{deletingUser?.fullName || deletingUser?.userName}</strong> không? Hành động này không
                        thể hoàn tác.
                    </>
                }
                approveLabel="Xoá"
                deniedLabel="Huỷ"
                loading={isDeletingUser}
                onApprove={handleDeleteUser}
                onDenied={() => {
                    if (!isDeletingUser) setDeletingUser(null);
                }}
            />
        </div>
    );
}