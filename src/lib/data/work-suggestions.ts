import type { PrismaClient } from "@/generated/prisma/client";
import { variantNames } from "@/lib/data/picker";
import { matchNames } from "@/lib/data/search/names";
import { getPrisma } from "@/lib/db";
import { foldName } from "@/lib/fold-name";

/** One suggestion for a setlist row: a work, with the name that matched and its default delivery. */
export interface WorkSuggestion {
  id: number;
  /** The plain title: the setlist row keeps it. */
  label: string;
  /** The title as the list of matches shows it: with the writers when another work shares the title. */
  listLabel: string;
  /** A short line: the other name or variant that matched, or the variants. */
  hint: string | null;
  /** True when the typed text is exactly the work's title, an other name or a variant name. */
  exact: boolean;
  /** The work's default delivery, for the row's chips. Null when the work has none. */
  defaultDelivery: string | null;
}

/** The most suggestions for one row. */
export const SUGGESTION_LIMIT = 6;
const VARIANT_LIMIT = 4;

/**
 * The works for the title field of a setlist row. The match is the search module's (`matchNames`,
 * scope `editor`: the title, the other names, the match spellings and the variant names; no case,
 * accents, "&" or punctuation). Order: exact, then starts-with, then contains, then the title in
 * the one name sort; at most six. The caller has already checked the sign-in.
 */
export async function searchWorkSuggestions(q: string, db: PrismaClient = getPrisma()): Promise<WorkSuggestion[]> {
  if (foldName(q) === "") return [];
  const hits = await matchNames(db, { text: q, kinds: ["work"], viewer: "admin", scope: "editor", limit: SUGGESTION_LIMIT });
  const works = await db.work.findMany({
    where: { id: { in: hits.map((hit) => hit.id) } },
    select: { id: true, title: true, defaultDelivery: true, versions: { select: { variants: { select: { name: true } } } } },
  });
  const byId = new Map(works.map((work) => [work.id, work]));
  return hits.flatMap((hit) => {
    const work = byId.get(hit.id);
    if (!work) return [];
    const variants = variantNames(work.versions);
    const shown = `${variants.slice(0, VARIANT_LIMIT).join(", ")}${variants.length > VARIANT_LIMIT ? ", …" : ""}`;
    const variantHint = variants.length > 0 ? `Variants: ${shown}` : null;
    // A match spelling is private: the suggestion shows the title, never the spelling (item 142).
    const hint = hit.via === "spelling" ? variantHint : hit.matched !== work.title ? `Also called: ${hit.matched}` : variantHint;
    return [{ id: work.id, label: work.title, listLabel: hit.label, hint, exact: hit.rank === 0, defaultDelivery: work.defaultDelivery }];
  });
}
