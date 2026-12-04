"use client";

import { useEffect, useState } from "react";
import { adminHref } from "@/lib/record-links";

/**
 * The "Edit" link of a public page (architecture 6.4). The page never reads the session, so the
 * same HTML goes to everyone and this piece renders nothing. After load it asks `/api/viewer`
 * (never a 401, so a browser behind staging's password keeps it), and only an admin sees the
 * link to the record's editor. Signed out, it stays empty.
 */
export function EditLink({ type, id }: { type: string; id: number }) {
  const [isAdmin, setIsAdmin] = useState(false);

  useEffect(() => {
    let current = true;
    fetch("/api/viewer", { cache: "no-store", credentials: "same-origin" })
      .then(async (response) => (response.ok ? ((await response.json()) as { role: string | null }) : null))
      .then((me) => {
        if (current && me?.role === "ADMIN") setIsAdmin(true);
      })
      .catch(() => {});
    return () => {
      current = false;
    };
  }, []);

  const href = adminHref(type, id);
  if (!isAdmin || !href) return null;
  return (
    <a
      href={href}
      className="inline-flex min-h-6 items-center rounded-control border border-band-border px-3 py-1 text-small font-medium text-band-ink hover:bg-paper"
    >
      Edit
    </a>
  );
}
