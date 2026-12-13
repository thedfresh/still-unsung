import type { PrismaClient } from "@/generated/prisma/client";
import { getPrisma } from "@/lib/db";
import { searchPicker, type PickerKind } from "@/lib/data/picker";
import { parseDate, showResults } from "@/lib/data/search";
import { showNamedBy } from "./render";
import { LINK_KIND_WORDS, wikilinkOf, type LinkKind, type LinkSuggestion } from "@/lib/records/wikilink-text";

/** The most suggestions of the list: a few of each kind. */
const PER_KIND = 5;

const two = (n: number) => String(n).padStart(2, "0");

/** A date as a wikilink writes it: `1978-10-14`, `1978-10` or `1978`. */
function isoOf(year: number, month: number | null, day: number | null): string {
  return month === null ? String(year) : day === null ? `${year}-${two(month)}` : `${year}-${two(month)}-${two(day)}`;
}

/** Early and late: the only time labels a date link reads (`parseShowDate`). */
const LINK_LABEL = /^(early|late)$/i;

type ShowDate = { id: number; dateYear: number | null; dateMonth: number | null; dateDay: number | null; timeLabel: string | null };

/**
 * The date link that names exactly this show on the public page, or null. The first show of a
 * date takes the bare date; another show of the date takes its early or late label. A partial
 * date links only when it is the one show of its year or month. The resolver (`showNamedBy`)
 * checks each form. So a show with no such form is left out: a third show of a date, a second
 * show with no early or late label, or `[[1978]]` when 1978 has several shows.
 */
async function showLink(db: PrismaClient, row: ShowDate): Promise<string | null> {
  if (row.dateYear === null) return null;
  const iso = isoOf(row.dateYear, row.dateMonth, row.dateDay);
  const label = row.timeLabel?.trim() ?? "";
  const full = row.dateMonth !== null && row.dateDay !== null;
  // The bare date comes first: a show alone on its date needs no label.
  const forms = full && LINK_LABEL.test(label) ? [iso, `${iso} ${label.toLowerCase()}`] : [iso];
  for (const form of forms) {
    if ((await showNamedBy(db, form))?.id === row.id) return wikilinkOf("show", form);
  }
  return null;
}

const NAME_KINDS: { kind: Exclude<LinkKind, "show">; picker: PickerKind }[] = [
  { kind: "work", picker: "work" },
  { kind: "person", picker: "person" },
  { kind: "place", picker: "place" },
];

/**
 * The records a `[[` can name for the typed words (HSA-505): shows by date and place when the
 * words are a date (each show of the date that a link can name), else works, people and places by name. Each carries the wikilink the public
 * resolver reads (`wikilinkOf`). A work's link takes its plain title, never the label with its
 * writers, because the resolver matches the title. The admin sees every record; a private
 * record still links, and the check before the save says the public page shows it as plain words.
 */
export async function linkSuggestions(q: string, db: PrismaClient = getPrisma()): Promise<LinkSuggestion[]> {
  const text = q.trim();
  if (text === "") return [];
  const date = parseDate(text);
  if (date) {
    const shows = await showResults(db, { date });
    const rows = await db.show.findMany({ where: { id: { in: shows.map((show) => show.id) } }, select: { id: true, dateYear: true, dateMonth: true, dateDay: true, timeLabel: true } });
    const byId = new Map(rows.map((row) => [row.id, row]));
    const out: LinkSuggestion[] = [];
    for (const show of shows) {
      const row = byId.get(show.id);
      if (!row) continue;
      const link = await showLink(db, row);
      // A show no date link can name is left out: see `showLink`.
      if (!link) continue;
      out.push({ key: `show-${show.id}`, kind: "show", label: show.label, detail: LINK_KIND_WORDS.show, link });
      if (out.length === PER_KIND * 2) break;
    }
    return out;
  }
  const groups = await Promise.all(
    NAME_KINDS.map(async ({ kind, picker }) => {
      const found = (await searchPicker(picker, text, db)).slice(0, PER_KIND);
      const titles = kind === "work" ? new Map((await db.work.findMany({ where: { id: { in: found.map((c) => c.id) } }, select: { id: true, title: true } })).map((w) => [w.id, w.title])) : null;
      return found.flatMap((choice): LinkSuggestion[] => {
        const link = wikilinkOf(kind, titles?.get(choice.id) ?? choice.label);
        return link ? [{ key: `${kind}-${choice.id}`, kind, label: choice.label, detail: choice.hint ? `${LINK_KIND_WORDS[kind]}. ${choice.hint}` : LINK_KIND_WORDS[kind], link }] : [];
      });
    }),
  );
  return groups.flat();
}
