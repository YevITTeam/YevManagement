"use client";

import { useEffect } from "react";

const DIALOG_CLASS = "motion-safe:dialog-in";
const DIALOG_SELECTOR = ".motion-safe\\:dialog-in";

// Dialogs unmount instantly, so a static clone of the removed one fades out in its place; dialogs are `fixed inset-0`, so body level lines up.
// ponytail: the clone is a plain DOM snapshot (canvases blank, textareas show their initial text) for 0.15s; use real exit states if that ever shows.
export default function DialogExitFade() {
  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const observer = new MutationObserver((records) => {
      for (const record of records) {
        for (const node of record.removedNodes) {
          if (!(node instanceof HTMLElement)) continue;
          const dialog = node.matches(DIALOG_SELECTOR) ? node : node.querySelector<HTMLElement>(DIALOG_SELECTOR);
          if (!dialog || dialog.classList.contains("hidden")) continue;

          const ghost = dialog.cloneNode(true) as HTMLElement;
          ghost.classList.remove(DIALOG_CLASS);
          ghost.inert = true;
          ghost.setAttribute("aria-hidden", "true");
          ghost.style.pointerEvents = "none";
          document.body.appendChild(ghost);

          const timing = { duration: 150, easing: "ease-in", fill: "forwards" } as const;
          for (const child of ghost.children) {
            if (!child.classList.contains("fixed")) child.animate([{ transform: "none" }, { transform: "translateY(8px) scale(0.97)" }], timing);
          }
          ghost.animate([{ opacity: 1 }, { opacity: 0 }], timing).finished.finally(() => ghost.remove());
        }
      }
    });

    observer.observe(document.body, { childList: true, subtree: true });
    return () => observer.disconnect();
  }, []);

  return null;
}
