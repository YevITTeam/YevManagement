import PageFade from "@/components/PageFade";
import type { ReactNode } from "react";
import Sidebar from "./AdminSidebar";
import AdminAccessGuard from "./AdminAccessGuard";

export const metadata = {
  title: "Admin | YEV Management",
};

// No own height/overflow: [locale]/layout.tsx owns the app's only scroll container.
export default function AdminLayout({ children }: { children: ReactNode }) {
  return (
    <AdminAccessGuard>
      <div className="min-h-full bg-page text-fg">
        <Sidebar />

        <div
          className="min-h-full transition-[margin-left] duration-200 print:ml-0!"
          style={{ marginLeft: "var(--sidebar-w, 13.75rem)" }}
        >
          <div className="min-h-full bg-sunken px-4 pb-4 pt-3 md:px-5 md:pb-5 md:pt-3 lg:px-6 lg:pb-6 lg:pt-4">
            <PageFade>{children}</PageFade>
          </div>
        </div>
      </div>
    </AdminAccessGuard>
  );
}
