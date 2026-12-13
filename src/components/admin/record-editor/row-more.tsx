"use client";

import { createContext } from "react";

/** The row of a list in an editor card: at least 48 px high, its controls in one wrapping line. */
export const ROW_LINE = "flex min-h-12 flex-wrap items-end gap-x-3 gap-y-2";

/**
 * What the last save refusal said, as one string (empty when nothing is refused). The editor form
 * gives it; a list row (`ListRow`) that holds a refused field opens when it changes (HSA-449).
 */
export const SaveRefusal = createContext("");
