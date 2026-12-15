import type { PrismaClient } from "@/generated/prisma/client";
import { chosenPlaceName } from "@/lib/data/labels";
import { MAIN_PLACE_NAME, mainNameOf } from "@/lib/data/places/main-name";
import { SHOW_ROW_SELECT } from "@/lib/data/shows/show-rows";
import { shortDate } from "@/lib/data/wording";
import { adminHref } from "@/lib/record-links";
import type { RoleRow } from "@/lib/people/role-groups";

/**
 * The rows of the role groups (HSA-536) that are not shows: any record that names a person or a
 * band, as its name and kind. The show rows are in `src/lib/data/shows/show-rows.ts`. One query.
 */

/** The word for a record's kind in a row: "Song", "Show", "Segment". */
const KIND_WORDS: Record<string, { word: string; type?: string }> = {
  SHOW: { word: "Show", type: "Show" },
  WORK: { word: "Song", type: "Work" },
  PERSON: { word: "Person", type: "Person" },
  BAND: { word: "Band", type: "Band" },
  PLACE: { word: "Place", type: "Place" },
  SOURCE: { word: "Source", type: "Source" },
};

const kindWord = (kind: string) => KIND_WORDS[kind]?.word ?? `${kind.charAt(0)}${kind.slice(1).toLowerCase().replaceAll("_", " ")}`;

/**
 * The records, by their `entities` ID, each as a row: its name and kind, and a link to its admin
 * page when its kind has one. A part of a record (a segment, a credit) reads as its kind alone. One query.
 */
export async function entityRows(db: PrismaClient, ids: Iterable<number>, key: string): Promise<Map<number, RoleRow>> {
  const unique = [...new Set(ids)];
  if (unique.length === 0) return new Map();
  const rows = await db.entity.findMany({
    where: { id: { in: unique } },
    select: {
      id: true,
      kind: true,
      show: { select: SHOW_ROW_SELECT },
      work: { select: { title: true } },
      person: { select: { name: true } },
      band: { select: { name: true } },
      place: { select: MAIN_PLACE_NAME },
      source: { select: { title: true, key: true } },
    },
  });
  return new Map(
    rows.map((row) => {
      const show = row.show ? `${shortDate(row.show)}, ${chosenPlaceName(row.show) ?? "place not known"}` : null;
      const name = show ?? row.work?.title ?? row.person?.name ?? row.band?.name ?? mainNameOf(row.place) ?? row.source?.title ?? row.source?.key ?? `A ${kindWord(row.kind).toLowerCase()}`;
      const type = KIND_WORDS[row.kind]?.type;
      return [row.id, { key: `${key}-${row.id}`, label: name, detail: kindWord(row.kind), href: type ? adminHref(type, row.id) : null }] as const;
    }),
  );
}
