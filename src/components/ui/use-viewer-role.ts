"use client";

import { useEffect, useState } from "react";

/**
 * The one question of a page to `/api/viewer` (HSA-619): every part that needs the role shares
 * it, so a page sends at most one request. It is kept by the page's path: on Next.js a link that
 * moves to another page in the same document asks again, so a sign-out is never missed.
 */
let asked: { path: string; role: Promise<string | null> } | null = null;

/**
 * The role of whoever looks at this page, from `/api/viewer` (never a 401, so a browser behind
 * staging's password keeps it): null for a signed-out reader, and when the request fails.
 */
export function viewerRole(): Promise<string | null> {
  const path = window.location.pathname;
  if (asked?.path !== path) {
    const role = fetch("/api/viewer", { cache: "no-store", credentials: "same-origin" })
      .then(async (response) => (response.ok ? ((await response.json()) as { role: string | null }).role : null))
      .catch(() => null);
    asked = { path, role };
  }
  return asked.role;
}

/**
 * The role of whoever looks at a public page (`viewerRole`). It is null until the answer arrives,
 * as in the server's HTML. The page itself never reads the session, so the same HTML goes to everyone.
 */
export function useViewerRole(): string | null {
  const [role, setRole] = useState<string | null>(null);

  useEffect(() => {
    let current = true;
    void viewerRole().then((answer) => {
      if (current) setRole(answer);
    });
    return () => {
      current = false;
    };
  }, []);

  return role;
}
