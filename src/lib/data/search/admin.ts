import { getPrisma } from "@/lib/db";
import type { PrismaClient } from "@/generated/prisma/client";
import { adminHref } from "@/lib/record-links";
import { parseDate } from "./dates";
import { matchNames, type NameKind } from "./names";
import { showResults } from "./shows";

/** The kinds the admin top bar's search finds by name, in the order of its groups, with each one's record type and heading. */
const ADMIN_NAME_KINDS: ReadonlyArray<{ kind: NameKind; type: string; heading: string }> = [
  { kind: "work", type: "Work", heading: "Songs" },
  { kind: "person", type: "Person", heading: "People" },
  { kind: "band", type: "Band", heading: "Bands" },
  { kind: "place", type: "Place", heading: "Places" },
  { kind: "source", type: "Source", heading: "Sources" },
];

/** The most records of one kind under the box. */
export const ADMIN_SEARCH_PER_KIND = 5;
/** The most shows of a typed date under the box. */
export const ADMIN_SEARCH_SHOWS = 20;

/** One record under the admin search box: its label, a short second line, and its admin page. */
export interface AdminSearchItem {
  label: string;
  detail: string | null;
  href: string;
}

/** The records of one kind, under its heading ("Shows", "Songs"). */
export interface AdminSearchGroup {
  heading: string;
  items: AdminSearchItem[];
}

/**
 * The search of the admin top bar (HSA-526). A typed date finds every show of that date, private
 * ones too. Any other text finds songs, people, bands, places and sources by any of their names
 * (`matchNames`, as the admin sees them), the best few of each kind. Each match opens its admin
 * page. Groups with no match are left out; an empty list means nothing matched.
 */
export async function adminSearch(text: string, db: PrismaClient = getPrisma()): Promise<AdminSearchGroup[]> {
  if (text.trim() === "") return [];
  const date = parseDate(text);
  if (date) {
    const shows = await showResults(db, { date }, { viewer: "admin", limit: ADMIN_SEARCH_SHOWS });
    const items = shows.map((show) => ({ label: show.label, detail: show.band, href: adminHref("Show", show.id)! }));
    return items.length > 0 ? [{ heading: "Shows", items }] : [];
  }
  // The limit applies to each kind, so a short text cannot fill the list with one kind.
  const perKind = await Promise.all(
    ADMIN_NAME_KINDS.map(({ kind }) => matchNames(db, { text, kinds: [kind], viewer: "admin", scope: "all", limit: ADMIN_SEARCH_PER_KIND })),
  );
  return ADMIN_NAME_KINDS.flatMap(({ type, heading }, at) => {
    const items = perKind[at].map((hit) => ({ label: hit.label, detail: hit.via === "other" ? `Also: ${hit.matched}` : null, href: adminHref(type, hit.id)! }));
    return items.length > 0 ? [{ heading, items }] : [];
  });
}
