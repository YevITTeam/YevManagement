"use client";

import type { ReactNode } from "react";
import { NextIntlClientProvider, useLocale, useMessages, useTimeZone } from "next-intl";
import en from "@/modules/file-access/messages/en.json";

// The module is English in every locale; overriding namespaces here also covers shared components that read Common.
export default function FileAccessIntl({ children }: { children: ReactNode }) {
  const messages = useMessages() as Record<string, Record<string, unknown>>;
  const merged = { ...messages };
  for (const [ns, values] of Object.entries(en)) merged[ns] = { ...messages[ns], ...values };

  return (
    <NextIntlClientProvider locale={useLocale()} timeZone={useTimeZone()} messages={merged}>
      {children}
    </NextIntlClientProvider>
  );
}
