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
  /** The addresses that the check does not ask for, because the site's robots rules forbid it. */
  skipped: number;
  lastRunAt: Date | null;
}

/** The admin page type of each kind of record that can hold a link. */
const TYPE_OF_KIND: Record<string, string> = { SHOW: "Show", WORK: "Work", PERSON: "Person", BAND: "Band", PLACE: "Place", SOURCE: "Source", GUIDE_PAGE: "GuidePage" };
const KIND_WORDS: Record<string, string> = { SHOW: "Show", WORK: "Song", PERSON: "Person", BAND: "Band", PLACE: "Place", SOURCE: "Source", GUIDE_PAGE: "Guide page", RECORDING: "Recording" };

/** The kinds of record that belong to a show: a note on one of them is shown through its show. */
export const KINDS_OF_A_SHOW: readonly string[] = ["SHOW", "SET", "SEGMENT", "RECORDING"];

/** A show in the admin list: by its date and label, never by its number ("Show 1980-11-14 (Late)"). */
export function showHolderName(dateText: string, timeLabel: string | null): string {
  return `Show ${dateText}${timeLabel ? ` (${timeLabel})` : ""}`;
}

/**
 * How the list shows a holder: its name when it has one, else its kind and ID. A show, and a set, a
 * segment or a recording of it, is one holder: the show, with its link and its date label.
 */
export function holderView(kind: string, entityId: number, name: string | undefined, show?: { id: number; name: string }): HolderView {
  if (KINDS_OF_A_SHOW.includes(kind) && show) return { label: show.name, href: adminHref("Show", show.id) };
  const type = TYPE_OF_KIND[kind];
  return { label: name ?? `${KIND_WORDS[kind] ?? kind} ${entityId}`, href: type ? adminHref(type, entityId) : null };
}

/** The holders of a link with no repeat: a note on a segment and a note on its show are one show. */
export function uniqueHolders(holders: HolderView[]): HolderView[] {
  const seen = new Set<string>();
  return holders.filter((holder) => {
    const key = `${holder.href ?? ""}|${holder.label}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}
