"use client";

import { useState } from "react";
import type { ServerReview } from "@/components/admin/drafts/use-server-review";

/**
 * Whether the open review waits for a complete evidence choice. The review then stays open with no
 * preview, and a complete choice asks for the preview again. `closeReview` also clears the wait.
 */
export function useEvidenceHold(review: ServerReview) {
  const [held, setHeld] = useState(false);
  return {
    held,
    setHeld,
    /** True when a new evidence choice must ask for the preview again: one is shown, or the review waits. */
    asksAgain: !!review.readout || held,
    closeReview: () => {
      setHeld(false);
      review.close();
    },
  };
}
