"use client";

import { useLayoutEffect, useSyncExternalStore } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Moon, Sun } from "lucide-react";

// Same key as the pre-paint script in [locale]/layout.tsx.
const STORAGE_KEY = "yev-theme";
const EVENT = "yev-theme";

const subscribe = (onChange: () => void) => {
  window.addEventListener(EVENT, onChange);
  return () => window.removeEventListener(EVENT, onChange);
};
const isDark = () => document.documentElement.classList.contains("dark");

// Mirrors the pre-paint script: saved choice first, else the OS preference.
const preferDark = () => {
  let saved: string | null = null;
  try {
    saved = localStorage.getItem(STORAGE_KEY);
  } catch {}
  return saved === "dark" || (!saved && matchMedia("(prefers-color-scheme: dark)").matches);
};

export default function ThemeToggle() {
  const t = useTranslations("Header");
  const locale = useLocale();

  // A locale switch re-renders the root layout's <html> and React drops the `dark` class; re-apply before paint.
  useLayoutEffect(() => {
    document.documentElement.classList.toggle("dark", preferDark());
    window.dispatchEvent(new Event(EVENT));
  }, [locale]);
  // Server snapshot is light because the static HTML is rendered before the pre-paint script runs.
  const dark = useSyncExternalStore(subscribe, isDark, () => false);
  const label = dark ? t("themeLight") : t("themeDark");

  const toggle = () => {
    document.documentElement.classList.toggle("dark", !dark);
    try {
      localStorage.setItem(STORAGE_KEY, dark ? "light" : "dark");
    } catch {}
    window.dispatchEvent(new Event(EVENT));
  };

  return (
    <button
      type="button"
      onClick={toggle}
      title={label}
      aria-label={label}
      className="cursor-pointer rounded-lg border border-line bg-card p-1.5 text-fg-muted transition hover:text-brand"
    >
      {dark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
    </button>
  );
}
