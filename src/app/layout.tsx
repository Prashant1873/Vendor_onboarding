import "./globals.css";
import { themeStorageKey } from "@/lib/theme";
import type { Metadata } from "next";
import type { ReactNode } from "react";

export const metadata: Metadata = { title: "Talos — Vendor Onboarding" };

const restoreTheme = `try {
  if (localStorage.getItem(${JSON.stringify(themeStorageKey)}) === 'light') {
    document.documentElement.dataset.theme = 'light';
  }
} catch {}`;

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: restoreTheme }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
