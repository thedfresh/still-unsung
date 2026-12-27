import { adminHref } from "@/lib/record-links";
import type { LinkOutcomeName } from "./outcome";

/** The shape of the admin's broken-links list (HSA-657). The reads that fill it are in `src/lib/data/link-check/report.ts`. */

/** One record that holds a link, as the list shows it. */
export interface HolderView {
  label: string;
  /** The admin page of the record, or null when its kind has none. */
  href: string | null;
}

/** One broken link, as the admin list shows it. */
export interface BrokenLink {
  url: string;
  outcome: LinkOutcomeName;
  httpStatus: number | null;
  movedTo: string | null;
  failedRuns: number;
  firstFailedAt: Date | null;
  checkedAt: Date;
  holders: HolderView[];
}

export interface LinkReport {
  broken: BrokenLink[];
  /** The addresses with a stored result, and the time of the newest check; null before the first run. */
  checked: number;
  lastRunAt: Date | null;
}

/** The admin page type of each kind of record that can hold a link. */
const TYPE_OF_KIND: Record<string, string> = { SHOW: "Show", WORK: "Work", PERSON: "Person", BAND: "Band", PLACE: "Place", SOURCE: "Source", GUIDE_PAGE: "GuidePage" };
const KIND_WORDS: Record<string, string> = { SHOW: "Show", WORK: "Song", PERSON: "Person", BAND: "Band", PLACE: "Place", SOURCE: "Source", GUIDE_PAGE: "Guide page", RECORDING: "Recording" };

/** How the list shows a holder: its name when it has one, else its kind and ID. A recording is shown through its show. */
export function holderView(kind: string, entityId: number, name: string | undefined, showId: number | undefined): HolderView {
  if (kind === "RECORDING" && showId !== undefined) return { label: `A recording of show ${showId}`, href: adminHref("Show", showId) };
  const type = TYPE_OF_KIND[kind];
  return { label: name ?? `${KIND_WORDS[kind] ?? kind} ${entityId}`, href: type ? adminHref(type, entityId) : null };
}
