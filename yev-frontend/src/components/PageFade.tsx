"use client";

import { useLayoutEffect, useRef, type ReactNode } from "react";
import { usePathname } from "@/navigation";

// Layouts persist across navigations, so the pathname key is what replays the fade.
// Opacity only: a transform would re-anchor fixed dialogs and skew TableScroll's viewport measurement.
export default function PageFade({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  return (
    <div key={pathname} className="motion-safe:animate-page-in">
      {children}
    </div>
  );
}

// Fades <main> when moving between top-level sections (home, login, a module…); within a module PageFade takes over.
// Animates the element instead of wrapping it, since a wrapper would break the min-h-full chain and sticky bars.
export function SectionFade() {
  const section = usePathname().split("/")[1] ?? "";
  const previous = useRef(section);

  useLayoutEffect(() => {
    if (previous.current === section) return;
    previous.current = section;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    document.querySelector("main")?.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 200, easing: "ease-out" });
  }, [section]);

  return null;
}
