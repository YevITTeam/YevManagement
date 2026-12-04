"use client";

import { useEffect, type ReactNode } from "react";
import { usePathname, useRouter } from "@/navigation";
import { useAuth } from "@/modules/auth/context/AuthContext";

const CHANGE_PASSWORD_PATH = "/doi-mat-khau";

const isLoginPath = (pathname: string) => pathname === "/login" || pathname.startsWith("/login/");

// Email-link routes authenticate via the URL token (BE [AllowAnonymous]); forcing SPA login here would defeat email approval.
const PUBLIC_CONFIRM_PATHS = [
    "/xac-nhan-don",
    "/xac-nhan-chu-ky",
    "/xac-nhan-don-tong",
    "/xac-nhan-mat-khau-cap-2",
    "/xac-nhan-chu-ky-quy-trinh",
    "/xac-nhan-don-quy-trinh",
    // User guides must open before login (how to find the login UserId).
    "/huong-dan",
];

const isPublicConfirmPath = (pathname: string) =>
    PUBLIC_CONFIRM_PATHS.some((p) => pathname === p || pathname.startsWith(`${p}/`));

// Site-wide login gate (module guards handle permissions); `?redirect=` lets LoginForm return the user afterwards.
export default function AuthGuard({ children }: { children: ReactNode }) {
    const router = useRouter();
    const pathname = usePathname() || "";
    const { user, isLoading } = useAuth();
    const onLoginPage = isLoginPath(pathname);
    const onPublicConfirmPage = isPublicConfirmPath(pathname);
    // Home is open to guests (external links only); internal cards are filtered by the user's permissions.
    const onHomePage = pathname === "/";
    // ponytail: UI-only gate, a hand-made API call can skip it; enforce in BE if the admin-set password becomes a real risk.
    const mustChangePassword =
        !!user?.mustChangePassword && pathname !== CHANGE_PASSWORD_PATH && !pathname.startsWith(`${CHANGE_PASSWORD_PATH}/`);

    useEffect(() => {
        if (onPublicConfirmPage) return;
        if (isLoading) return;
        if (!user && !onLoginPage && !onHomePage) {
            const redirectTarget = pathname || "/";
            router.replace(`/login?redirect=${encodeURIComponent(redirectTarget)}`);
        } else if (user && onLoginPage) {
            router.replace("/");
        } else if (mustChangePassword) {
            router.replace(CHANGE_PASSWORD_PATH);
        }
    }, [isLoading, user, onLoginPage, onPublicConfirmPage, onHomePage, mustChangePassword, pathname, router]);

    // Don't wait for auth: these pages must work in any session state.
    if (onPublicConfirmPage) {
        return <>{children}</>;
    }

    if (isLoading || (!user && !onLoginPage && !onHomePage) || (user && onLoginPage) || mustChangePassword) {
        return (
            <div className="flex min-h-full items-center justify-center bg-sunken text-sm text-fg-muted">
                Đang tải...
            </div>
        );
    }

    return <>{children}</>;
}
