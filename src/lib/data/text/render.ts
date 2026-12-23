import type { PrismaClient } from "@/generated/prisma/client";
import { getPrisma } from "@/lib/db";
import { pathFor } from "@/lib/data/addresses";
import { orderedShowIds } from "@/lib/data/order/show-order";
import { PUBLIC_MAIN_PLACE_NAME, mainNameOf } from "@/lib/data/places/main-name";
import { allOf, visibleWhere } from "@/lib/data/visibility/where";
import { bandPageWhere } from "@/lib/data/visibility/band-page";
import { personPageWhere } from "@/lib/data/visibility/person-page";
import { dateWords } from "@/lib/data/wording";
import { kindOfPrefix, parseShowDate } from "@/lib/wikilinks";
import { replaceWikilinks, wikilinksOf, type Resolution, type Wikilink } from "./rewrite";

const PARTIAL_DATE = /^(\d{4})(?:-(\d{2}))?$/;

/**
 * The public show a date link names, and the date in words. A full date names the first show of
 * the date, or the first early or late one. A partial date names a show only when exactly one
 * show matches. Null: the text is no date. `id` null: no show, or several for a partial date.
 * The `[[` suggestions ask it too, so they only offer a link that names the show offered.
 */
export async function showNamedBy(db: PrismaClient, date: string): Promise<{ id: number | null; label: string } | null> {
  const full = parseShowDate(date);
  const partial = PARTIAL_DATE.exec(date.trim());
  if (!full && !partial) return null;
  const year = full ? full.year : Number(partial![1]);
  const month = full ? full.month : partial![2] ? Number(partial![2]) : null;
  const day = full ? full.day : null;
  const label = dateWords(year, month, day) ?? date;
  const where = {
    dateYear: year,
    ...(month !== null ? { dateMonth: month } : {}),
    ...(day !== null ? { dateDay: day } : {}),
    ...(full?.label ? { timeLabel: { equals: full.label, mode: "insensitive" as const } } : {}),
  };
  const ids = await orderedShowIds(db, allOf(visibleWhere("show"), where));
  if (ids.length === 0 || (!full && ids.length > 1)) return { id: null, label };
  return { id: ids[0], label };
}

/** The show a date names, as a resolution. Public shows only. */
async function showOf(db: PrismaClient, date: string): Promise<Resolution | null> {
  const named = await showNamedBy(db, date);
  if (!named) return null;
  if (named.id === null) return { label: named.label, path: null };
  const show = await db.show.findUnique({ where: { id: named.id }, select: { slug: true } });
  return { label: named.label, path: pathFor("Show", show?.slug) };
}

async function placeOf(db: PrismaClient, name: string): Promise<Resolution | null> {
  const found = await db.placeName.findFirst({
    where: allOf(visibleWhere("placeName"), { name: { equals: name, mode: "insensitive" } }),
    orderBy: { position: "desc" },
    select: { place: { select: { id: true, slug: true, ...PUBLIC_MAIN_PLACE_NAME } } },
  });
  if (!found) return null;
  // The link reads as the place's main public name (item 194), whichever of its names it typed.
  return { label: mainNameOf(found.place) ?? name, path: pathFor("Place", found.place.slug) };
}

/**
 * The answer for one link, read from public records only. It switches on the kind of record the
 * type names (`PREFIX_KIND`), never on a prefix. Null: unknown type or no public record.
 */
async function answerFor(db: PrismaClient, link: Wikilink): Promise<Resolution | null> {
  const same = { equals: link.target, mode: "insensitive" as const };
  // A link with no prefix is a date.
  const kind = link.prefix === null ? "show" : kindOfPrefix(link.prefix);
  switch (kind) {
    case "show": {
      if (link.prefix === null) return showOf(db, link.target);
      // A segment or old performance link: "date/Song title".
      const [date] = link.target.split("/");
      const shown = await showOf(db, date.trim());
      const song = link.target.slice(date.length + 1).trim();
      return shown && { path: shown.path, label: song ? `${song} (${shown.label})` : shown.label };
    }
    case "work": {
      const work = await db.work.findFirst({ where: allOf(visibleWhere("work"), { title: same }), orderBy: { id: "asc" }, select: { title: true, slug: true } });
      return work && { label: work.title, path: pathFor("Work", work.slug) };
    }
    case "band": {
      // Only a band with a page is a link, as for a person below.
      const band = await db.band.findFirst({ where: allOf(bandPageWhere(), { name: same }), orderBy: { id: "asc" }, select: { name: true, slug: true } });
      return band && { label: band.name, path: pathFor("Band", band.slug) };
    }
    case "person": {
      // Only a person with a page is a link (HSA-633); a taper's name stays the author's words.
      const person = await db.person.findFirst({ where: allOf(personPageWhere(), { name: same }), orderBy: { id: "asc" }, select: { name: true, slug: true } });
      return person && { label: person.name, path: pathFor("Person", person.slug) };
    }
    case "place":
      return placeOf(db, link.target);
    // An album and a book are source kinds. A source has no public address yet (`pathFor` gives null), so its title shows as plain words.
    case "source": {
      const source = await db.source.findFirst({ where: allOf(visibleWhere("source"), { title: same }), orderBy: { id: "asc" }, select: { title: true, slug: true } });
      return source && { label: source.title, path: pathFor("Source", source.slug) };
    }
    case "guide": {
      const page = await db.guidePage.findFirst({ where: allOf(visibleWhere("guidePage"), { slug: link.target.toLowerCase() }), select: { title: true, slug: true } });
      return page && { label: page.title, path: pathFor("GuidePage", page.slug) };
    }
    default:
      return null;
  }
}

/**
 * The answer for each wikilink of a text, by the `[[…]]` as written. A target that is private,
 * missing or of an unknown type has the author's words as its label and no path.
 */
export async function resolveLinks(markdown: string, db: PrismaClient = getPrisma()): Promise<Map<string, Resolution>> {
  const out = new Map<string, Resolution>();
  for (const link of wikilinksOf(markdown)) {
    if (out.has(link.raw)) continue;
    out.set(link.raw, (await answerFor(db, link)) ?? { label: link.text ?? link.target, path: null });
  }
  return out;
}

/**
 * The wikilinks of a text that name no record the public page can link (HSA-505), as written, each
 * once, in text order. The editor lists them before a save. It asks the same `answerFor` as the
 * public page: an unknown type, a missing or private record, and a date with no show or with
 * several (a partial date) all count. A source has no public address yet, so a found source does not.
 */
export async function unmatchedLinks(markdown: string, db: PrismaClient = getPrisma()): Promise<string[]> {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const link of wikilinksOf(markdown)) {
    if (seen.has(link.raw)) continue;
    seen.add(link.raw);
    const answer = await answerFor(db, link);
    const source = link.prefix !== null && kindOfPrefix(link.prefix) === "source";
    if (!answer || (answer.path === null && !source)) out.push(link.raw);
  }
  return out;
}

/**
 * Markdown with each wikilink resolved for a public reader. A public record
 * becomes a link to its address today. A private, missing or unknown target becomes plain
 * words: never a dead link, never the record's own name. Other Markdown is unchanged.
 */
export async function renderText(markdown: string, db: PrismaClient = getPrisma()): Promise<string> {
  if (!markdown.includes("[[")) return markdown;
  const answers = await resolveLinks(markdown, db);
  return replaceWikilinks(markdown, (link) => answers.get(link.raw) ?? null);
}
