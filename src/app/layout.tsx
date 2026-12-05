import type { Metadata } from "next";
import { SITE_DESCRIPTION, SITE_NAME } from "@/lib/site-config";
import { displayFont } from "./display-font";
import "./globals.css";

export const metadata: Metadata = {
  title: SITE_NAME,
  description: SITE_DESCRIPTION,
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`h-full antialiased ${displayFont.variable}`}>
      <head>
        {/* The manifest is linked here, not through `metadata`, so it is fetched with credentials:
            without them a site behind a password (staging) answers 401 and the browser asks again. */}
        <link rel="manifest" href="/site.webmanifest" crossOrigin="use-credentials" />
      </head>
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
