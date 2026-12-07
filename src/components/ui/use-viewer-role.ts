"use client";

import { useEffect, useState } from "react";

/**
 * The role of whoever looks at a public page, from `/api/viewer` (never a 401, so a browser behind
 * staging's password keeps it). It is null for a signed-out reader and until the answer arrives.
 * The page itself never reads the session (architecture 6.4), so the same HTML goes to everyone.
 */
export function useViewerRole(): string | null {
  const [role, setRole] = useState<string | null>(null);

  useEffect(() => {
    let current = true;
    fetch("/api/viewer", { cache: "no-store", credentials: "same-origin" })
      .then(async (response) => (response.ok ? ((await response.json()) as { role: string | null }) : null))
      .then((me) => {
        if (current && me) setRole(me.role);
      })
      .catch(() => {});
    return () => {
      current = false;
    };
  }, []);

  return role;
}
