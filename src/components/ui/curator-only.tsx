"use client";

import type { ReactNode } from "react";
import { useViewerRole } from "./use-viewer-role";

/**
 * Shows its children to a signed-in curator only (HSA-419). The page renders nothing here on the
 * server, so the same HTML goes to everyone and the page stays cacheable. After load the piece
 * asks `/api/viewer`, which reports the role from the same `getCurrentUser` the admin uses. Hold
 * only a link or a label here, never data: the children travel in the page's payload.
 */
export function CuratorOnly({ children }: { children: ReactNode }) {
  return useViewerRole() === "ADMIN" ? <>{children}</> : null;
}
