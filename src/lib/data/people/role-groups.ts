import type { PrismaClient } from "@/generated/prisma/client";
import { bandShows, billShows, lineupShows, showTags, taperShows, type ListedShows } from "@/lib/data/counting";
import { showIndex } from "@/lib/data/order";
import { segmentLabel } from "@/lib/changes/labels";
import { sortByName } from "@/lib/order/names";
import { adminHref } from "@/lib/record-links";
import { BAND_GROUPS, PERSON_GROUPS, ROWS_SHOWN, roleGroups, type FoundGroup, type RoleGroup, type RoleGroupKey, type RoleRow } from "@/lib/people/role-groups";
import { entityRows, showLines, showRows } from "./role-rows";

/**
 * Where a person or a band appears, grouped by role (HSA-536), for the record's list card. A group
 * of shows lists every show, private ones too, so a curator can open each. Its count and years
 * come from the counting module, on the rules of the lists' Shows columns (`lineupShows`,
 * `bandShows`, `taperShows`, `billShows`); each row the count leaves out has a tag. A fixed number
 * of queries, none per row.
 */

/** A group of rows, cut at `ROWS_SHOWN`; `count` says how many count, `listed` how many there are. */
const group = (rows: RoleRow[], count = rows.length, years?: FoundGroup["years"]): FoundGroup => ({ count, listed: rows.length, rows: rows.slice(0, ROWS_SHOWN), years });

/** Every record that names this one: in its page text, in a note attached to it, in a guide page, or by a mention. Three queries. */
async function namedIn(db: PrismaClient, id: number): Promise<FoundGroup> {
  const [links, mentions] = await Promise.all([
    db.backlink.findMany({
      where: { toEntityId: id },
      orderBy: { id: "asc" },
      select: { id: true, fromEntityId: true, fromGuidePage: { select: { title: true } }, fromNote: { select: { attachments: { select: { entityId: true } } } } },
    }),
    db.reference.findMany({ where: { toId: id }, orderBy: { id: "asc" }, select: { fromId: true } }),
  ]);
  const ids = [
    ...links.flatMap((link) => (link.fromEntityId !== null ? [link.fromEntityId] : (link.fromNote?.attachments.map((one) => one.entityId) ?? []))),
    ...mentions.map((mention) => mention.fromId),
  ].filter((other) => other !== id);
  const records = await entityRows(db, ids, "named");
  const guides = links.flatMap((link) => (link.fromGuidePage ? [{ key: `guide-${link.id}`, label: link.fromGuidePage.title, detail: "Guide page", href: null }] : []));
  return group([...[...new Set(ids)].flatMap((one) => records.get(one) ?? []), ...guides]);
}

/**
 * A group of shows, oldest first: every show listed, each one the count leaves out tagged; the
 * count and the years of the first and last are of the counted shows.
 */
async function showGroup(db: PrismaClient, shows: ListedShows, key: string): Promise<FoundGroup> {
  const [lines, index, tags] = await Promise.all([showLines(db, shows.ids), showIndex(db), showTags(db, shows)]);
  return group(showRows(lines, key, tags), shows.counted.size, index.yearSpan(shows.counted));
}

/** Songs by title, each a link to the song: the person's credits, the works the person sings by default, the works written for a band. */
function songRows(works: ReadonlyArray<{ id: number; title: string; detail: string }>, key: string): RoleRow[] {
  return sortByName(works, (work) => work.title).map((work, at) => ({ key: `${key}-${work.id}-${at}`, label: work.title, detail: work.detail, href: adminHref("Work", work.id) }));
}

/** The person's links that no group of its own shows, as counts: "Stage talk delivered: 2". */
function otherRows(count: Record<string, number>): RoleRow[] {
  const words: Array<[string, string]> = [
    ["segmentsDelivered", "Stage talk delivered"],
    ["segmentsTranscribed", "Segments transcribed"],
    ["versionsFirst", "Versions first known from"],
    ["versionsChanged", "Versions changed by"],
    ["variantsFirst", "Variants first known from"],
    ["variantsOrigin", "Variants from"],
    ["renditionsFirst", "Renditions first known from"],
    ["renditionsOrigin", "Renditions from"],
    ["referencesSaid", "Mentions said by"],
  ];
  return words.flatMap(([field, label]) => ((count[field] ?? 0) > 0 ? [{ key: `other-${field}`, label, detail: String(count[field]), href: null }] : []));
}

function readPersonLinks(db: PrismaClient, id: number) {
  return db.person.findUnique({
    where: { id },
    select: {
      vocals: { select: { id: true, segment: { select: { delivery: true, summary: true, work: { select: { title: true } }, set: { select: { showId: true } } } } } },
      credits: { select: { id: true, kind: true, role: { select: { name: true } }, work: { select: { id: true, title: true } }, version: { select: { work: { select: { id: true, title: true } } } } } },
      defaultSinging: { select: { work: { select: { id: true, title: true } } } },
      sourceCreators: { select: { id: true, creatorType: true, source: { select: { id: true, title: true, key: true } } } },
      citationsContributed: { select: { source: { select: { id: true, title: true, key: true } } } },
      _count: { select: { segmentsDelivered: true, segmentsTranscribed: true, versionsFirst: true, versionsChanged: true, variantsFirst: true, variantsOrigin: true, renditionsFirst: true, renditionsOrigin: true, referencesSaid: true } },
    },
  });
}

/** What a person sang, one row per segment, oldest show first. */
async function sangGroup(db: PrismaClient, vocals: NonNullable<Awaited<ReturnType<typeof readPersonLinks>>>["vocals"]): Promise<FoundGroup> {
  const lines = await showLines(db, vocals.map((vocal) => vocal.segment.set.showId));
  const at = new Map(lines.map((line, position) => [line.id, { line, position }]));
  const rows = vocals
    .flatMap((vocal) => {
      const show = at.get(vocal.segment.set.showId);
      return show ? [{ show, vocal }] : [];
    })
    .sort((a, b) => a.show.position - b.show.position || a.vocal.id - b.vocal.id)
    .map(({ show, vocal }) => ({ key: `sang-${vocal.id}`, label: show.line.date, detail: segmentLabel(vocal.segment.work?.title ?? null, null, vocal.segment), href: adminHref("Show", show.line.id) }));
  return group(rows);
}

/** The citations a person contributed, one row per source, with how many. */
function citedGroup(citations: ReadonlyArray<{ source: { id: number; title: string | null; key: string } | null }>): FoundGroup {
  const bySource = new Map<number, { name: string; count: number }>();
  for (const { source } of citations) if (source) bySource.set(source.id, { name: source.title ?? source.key, count: (bySource.get(source.id)?.count ?? 0) + 1 });
  const rows = sortByName([...bySource], ([, one]) => one.name).map(([sourceId, one]) => ({ key: `cited-${sourceId}`, label: one.name, detail: `${one.count} ${one.count === 1 ? "citation" : "citations"}`, href: adminHref("Source", sourceId) }));
  return group(rows, citations.length);
}

/** The role groups of one person, in the list card's order; null when there is no such person. */
export async function personRoleGroups(db: PrismaClient, id: number): Promise<RoleGroup[] | null> {
  const [person, appearances, taped, billed, named] = await Promise.all([readPersonLinks(db, id), lineupShows(db, id), taperShows(db, id), billShows(db, { personId: id }), namedIn(db, id)]);
  if (!person) return null;
  const credits = person.credits.flatMap((credit) => {
    const work = credit.work ?? credit.version?.work;
    return work ? [{ id: work.id, title: work.title, detail: credit.kind === "ATTRIBUTED" ? `${credit.role.name}, attributed` : credit.role.name }] : [];
  });
  const [recorded, lineup, sang, bill] = await Promise.all([
    showGroup(db, taped, "recorded"),
    showGroup(db, appearances, "lineup"),
    sangGroup(db, person.vocals),
    showGroup(db, billed, "bill"),
  ]);
  const authored = sortByName(person.sourceCreators, (row) => row.source.title ?? row.source.key).map((row) => ({ key: `authored-${row.id}`, label: row.source.title ?? row.source.key, detail: row.creatorType.toLowerCase().replaceAll("_", " "), href: adminHref("Source", row.source.id) }));
  const other = otherRows(person._count);
  const found: Partial<Record<RoleGroupKey, FoundGroup>> = {
    recorded,
    lineup,
    named,
    credited: group(songRows(credits, "credited")),
    sang,
    bill,
    singer: group(songRows(person.defaultSinging.map(({ work }) => ({ ...work, detail: "" })), "singer")),
    authored: group(authored),
    cited: citedGroup(person.citationsContributed),
    other: group(other, other.reduce((sum, row) => sum + Number(row.detail), 0)),
  };
  return roleGroups(found, PERSON_GROUPS);
}

/** The role groups of one band: its shows first, oldest first, then where else it appears. Null when there is no such band. */
export async function bandRoleGroups(db: PrismaClient, id: number): Promise<RoleGroup[] | null> {
  const [band, own, billed, named] = await Promise.all([
    db.band.findUnique({ where: { id }, select: { worksFor: { select: { id: true, title: true } } } }),
    bandShows(db, id),
    billShows(db, { bandId: id }),
    namedIn(db, id),
  ]);
  if (!band) return null;
  const [shows, bill] = await Promise.all([showGroup(db, own, "shows"), showGroup(db, billed, "bill")]);
  return roleGroups({ shows, bill, named, writtenFor: group(songRows(band.worksFor.map((work) => ({ ...work, detail: "" })), "written")) }, BAND_GROUPS);
}
