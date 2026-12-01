import PageFade from "@/components/PageFade";
import type { ReactNode } from "react";
import Sidebar from "./WorkflowManagerSidebar";
import WorkflowAccessGuard from "./WorkflowAccessGuard";

export const metadata = {
  title: "Workflow Manager | YEV Management",
};

// No own height/overflow: [locale]/layout.tsx owns the app's only scroll container.
export default function WorkflowManagerLayout({ children }: { children: ReactNode }) {
  return (
    <WorkflowAccessGuard>
      <div className="min-h-full bg-page text-fg">
        <Sidebar />

        <div
          className="min-h-full transition-[margin-left] duration-200 print:ml-0!"
          style={{ marginLeft: "var(--sidebar-w, 13.75rem)" }}
        >
          <div className="min-h-full bg-sunken px-3 pb-4 pt-3 md:px-4 lg:px-5 print:p-0">
            <PageFade>{children}</PageFade>
          </div>
        </div>
      </div>
    </WorkflowAccessGuard>
  );
}
