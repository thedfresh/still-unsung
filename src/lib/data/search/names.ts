import { Prisma, type PrismaClient } from "@/generated/prisma/client";
import { nameSortSql } from "@/lib/data/order";
import { mainNameSql } from "./place-name";
import { bandPageSql, personPageSql, visibleSql, type Viewer } from "@/lib/data/visibility";
import { workTitleWithWriters, type TitleCredit } from "@/lib/data/labels";
import { foldName } from "@/lib/fold-name";
import { HUNTER_KEY } from "@/lib/people/hunter";
import { foldSql } from "./fold";

/**
 * The one name-matching rule. A name matches when the folded text (no case,
 * accents, "&" or punctuation) is inside the folded name. Readers and editors use this function;
 * only what each may see and which names count differ:
 *
 * - `viewer`: the public sees public records only, through their parents (`visibleSql`); the
 *   admin sees every record.
 * - `scope` (which names count):
 *   - `shown`: a work's title and the other names it shows on its page; a person's name; a band's
 *     name and display name; a place's names. The public show list's filters use it, so a match
 *     never tells which work a hidden name belongs to (item 142).
 *   - `all`: also every other name of a work and a person, and a work's match spellings. A reader
 *     is never shown a spelling: a hit shows the record's own label.
 *   - `editor`: also a work's variant names (the setlist's title field).
 */

export type NameKind = "work" | "person" | "band" | "place" | "event" | "source" | "subject";
export type NameScope = "shown" | "all" | "editor";
/** Which name of the record matched. Never shown for a `spelling`. */
export type NameVia = "name" | "other" | "spelling" | "variant";

export interface NameHit {
  kind: NameKind;
  id: number;
  /**
   * The record's own name: a work's title, a place's main name the viewer may see (item 194). A work whose title another
   * work shares adds the words its slug adds, or its kind (`workTitleWithWriters`): a hit is a pick from a list.
   */
  label: string;
  slug: string | null;
  /** The name that matched, and which kind of name it is. */
  matched: string;
  via: NameVia;
  /** 0: the whole name; 1: the start of the name; 2: inside the name. */
  rank: 0 | 1 | 2;
  /** True when the text is one whole name that a public page shows (the names of scope `shown`), whichever name `matched` holds. */
  whole: boolean;
}

export interface NameQuery {
  text: string;
  kinds: readonly NameKind[];
  viewer: Viewer;
  scope: NameScope;
  limit: number;
  /** `best` puts a whole-name match first, then the start of a name; `name` is the one name sort only. */
  order?: "best" | "name";
  /**
   * For the public viewer: find only a person or a band with a page (`personPageSql`, `bandPageSql`,
   * HSA-633), as a reader's search does. A filter by name leaves it off: it still matches one with no page, with no slug.
   */
  pagesOnly?: boolean;
}

/** A row of the match query: the hit, and for a work what its title rule reads. */
type FoundRow = Omit<NameHit, "matched"> & { name: string; shared: boolean | null; traditional: boolean | null; workKind: string | null; credits: (TitleCredit & { isHunter: boolean })[] | null };

/** The name rows of every kind asked for: `kind, id, label, slug, name, via, shown` (`shown`: a public page shows the name). Table names here are fixed words. */
function nameRows(kinds: readonly NameKind[], viewer: Viewer, scope: NameScope): Prisma.Sql[] {
  // The first row of a UNION names the columns. It is empty, so every other row may leave them unnamed.
  const rows: Prisma.Sql[] = [
    Prisma.sql`SELECT NULL::text AS kind, NULL::int AS id, NULL::text AS label, NULL::text AS slug, NULL::text AS name, NULL::text AS via, NULL::boolean AS shown WHERE FALSE`,
  ];
  const wider = scope !== "shown";
  if (kinds.includes("work")) {
    const visible = visibleSql("work", "w.id", viewer);
    rows.push(Prisma.sql`SELECT 'work' AS kind, w.id, w.title AS label, w.slug, w.title AS name, 'name' AS via, TRUE AS shown FROM works w WHERE ${visible}`);
    const others = wider ? Prisma.sql`w."otherNames"` : Prisma.sql`w."shownOtherNames"`;
    rows.push(Prisma.sql`SELECT 'work', w.id, w.title, w.slug, o, 'other', o = ANY(w."shownOtherNames") FROM works w CROSS JOIN LATERAL unnest(${others}) AS o WHERE ${visible}`);
    if (wider) rows.push(Prisma.sql`SELECT 'work', w.id, w.title, w.slug, o, 'spelling', FALSE FROM works w CROSS JOIN LATERAL unnest(w."matchSpellings") AS o WHERE ${visible}`);
    if (scope === "editor") {
      rows.push(Prisma.sql`SELECT 'work', w.id, w.title, w.slug, va.name, 'variant', FALSE FROM variants va JOIN versions v ON v.id = va."versionId" JOIN works w ON w.id = v."workId" WHERE ${visible}`);
    }
  }
  if (kinds.includes("person")) {
    const visible = visibleSql("person", "t.id", viewer);
    rows.push(Prisma.sql`SELECT 'person', t.id, t.name, t.slug, t.name, 'name', TRUE FROM people t WHERE ${visible}`);
    if (wider) rows.push(Prisma.sql`SELECT 'person', t.id, t.name, t.slug, o, 'other', FALSE FROM people t CROSS JOIN LATERAL unnest(t."otherNames") AS o WHERE ${visible}`);
  }
  if (kinds.includes("band")) {
    const visible = visibleSql("band", "t.id", viewer);
    rows.push(Prisma.sql`SELECT 'band', t.id, t.name, t.slug, t.name, 'name', TRUE FROM bands t WHERE ${visible}`);
    rows.push(Prisma.sql`SELECT 'band', t.id, t.name, t.slug, t."displayName", 'name', TRUE FROM bands t WHERE t."displayName" IS NOT NULL AND ${visible}`);
  }
  if (kinds.includes("place")) {
    // The label is the main name the viewer may see (item 194); any visible name matches.
    rows.push(Prisma.sql`SELECT 'place', p.id, ${mainNameSql("p", viewer)}, p.slug, pn.name, 'name', TRUE FROM place_names pn JOIN places p ON p.id = pn."placeId" WHERE ${visibleSql("placeName", "pn.id", viewer)}`);
  }
  if (kinds.includes("event")) {
    // An event is a name on its shows (item 147), with no record of its own: one hit for each
    // name that a show the viewer may see holds. Its ID is the first such show's, only to tell
    // the hits apart; its shows are picked by the name.
    rows.push(Prisma.sql`SELECT 'event', min(s.id), s."eventName", NULL::text, s."eventName", 'name', TRUE FROM shows s WHERE s."eventName" IS NOT NULL AND ${visibleSql("show", "s.id", viewer)} GROUP BY s."eventName"`);
  }
  // Sources and subjects have no public page yet: only the admin and the agent look for them.
  if (viewer === "admin" && kinds.includes("source")) {
    rows.push(Prisma.sql`SELECT 'source', t.id, t.title, NULL::text, t.title, 'name', TRUE FROM sources t`);
    if (wider) rows.push(Prisma.sql`SELECT 'source', t.id, t.title, NULL::text, o, 'other', FALSE FROM sources t CROSS JOIN LATERAL unnest(t."otherNames") AS o`);
  }
  if (viewer === "admin" && kinds.includes("subject")) {
    rows.push(Prisma.sql`SELECT 'subject', t.id, t.name, t.slug, t.name, 'name', TRUE FROM subjects t`);
    if (wider) rows.push(Prisma.sql`SELECT 'subject', t.id, t.name, t.slug, o, 'other', FALSE FROM subjects t CROSS JOIN LATERAL unnest(t."otherNames") AS o`);
  }
  return rows;
}

/**
 * The records whose name holds the text: one query, one hit for each record (the best of its
 * names), the first `limit` in the order asked for. It reads names only, never a whole-archive
 * pass of shows, plays or counts. Text that folds to nothing matches no record.
 */
export async function matchNames(db: PrismaClient, query: NameQuery): Promise<NameHit[]> {
  const rows = nameRows(query.kinds, query.viewer, query.scope);
  if (rows.length === 1) return [];
  const text = foldName(query.text);
  // Text that folds to nothing ("?", "&", non-Latin letters) names no record.
  if (text === "") return [];
  const starts = `${text}%`;
  const inside = `%${text}%`;
  const orderOf = (alias: string) => {
    const a = Prisma.raw(alias);
    const tail = Prisma.sql`${nameSortSql(Prisma.sql`${a}.label`)}, ${a}.label, ${a}.kind, ${a}.id`;
    return query.order === "name" ? tail : Prisma.sql`${a}.rank, ${tail}`;
  };
  // The title rule reads the shared titles and the credits of the hits in this one query: no query per row.
  // The titles that two works share are read once, not once for each hit: a short text matches some hundreds of songs.
  const sharedTitle = Prisma.sql`${foldSql(Prisma.sql`t.label`)} IN (SELECT ${foldSql(Prisma.sql`o.title`)} FROM works o WHERE ${visibleSql("work", "o.id", query.viewer)} GROUP BY 1 HAVING count(*) > 1)`;
  const writing = Prisma.sql`(SELECT coalesce(json_agg(json_build_object('role', r.name, 'kind', c.kind, 'name', p.name, 'lastName', p."lastName", 'isHunter', p.key = ${HUNTER_KEY}) ORDER BY c.position, c.id), '[]'::json)
    FROM credits c JOIN credit_roles r ON r.id = c."roleId" JOIN people p ON p.id = c."personId"
    WHERE c."workId" = t.id AND c."passageId" IS NULL AND c."versionId" IS NULL AND ${visibleSql("credit", "c.id", query.viewer)} AND ${visibleSql("person", "p.id", query.viewer)})`;
  // A reader's search finds only a person or a band with a page (HSA-633). The test runs on the records whose name matched, not on every one.
  const hasPage = (alias: string) => Prisma.sql`CASE ${Prisma.raw(alias)}.kind WHEN 'person' THEN ${personPageSql(`${alias}.id`)} WHEN 'band' THEN ${bandPageSql(`${alias}.id`)} ELSE TRUE END`;
  const pagesOnly = query.viewer === "public" && query.pagesOnly === true;
  const withPage = pagesOnly ? Prisma.sql`WHERE ${hasPage("d")}` : Prisma.empty;
  // Without that filter, a public hit of a person or a band with no page has no slug, so no reader's link leads to a page that does not exist.
  const slug = query.viewer === "public" && !pagesOnly ? Prisma.sql`CASE WHEN ${hasPage("t")} THEN t.slug END` : Prisma.sql`t.slug`;
  const found = await db.$queryRaw<FoundRow[]>(Prisma.sql`
    SELECT t.kind, t.id, t.label, ${slug} AS slug, t.name, t.via, t.rank, t.whole,
      CASE WHEN t.kind = 'work' THEN ${sharedTitle} END AS shared,
      CASE WHEN t.kind = 'work' THEN (SELECT w.traditional FROM works w WHERE w.id = t.id) END AS traditional,
      CASE WHEN t.kind = 'work' THEN (SELECT k.name FROM works w JOIN work_kinds k ON k.id = w."workKindId" WHERE w.id = t.id) END AS "workKind",
      CASE WHEN t.kind = 'work' THEN ${writing} END AS credits
    FROM (
      SELECT d.kind, d.id, d.label, d.slug, d.name, d.via, d.rank, d.whole
      FROM (
        SELECT DISTINCT ON (m.kind, m.id) m.kind, m.id, m.label, m.slug, m.name, m.via, m.rank, m.whole
        FROM (
          SELECT n.kind, n.id, n.label, n.slug, n.name, n.via,
            CASE WHEN x.f = ${text} THEN 0 WHEN x.f LIKE ${starts} THEN 1 ELSE 2 END AS rank,
            bool_or(n.shown AND x.f = ${text}) OVER (PARTITION BY n.kind, n.id) AS whole
          FROM (${Prisma.join(rows, " UNION ALL ")}) n
          CROSS JOIN LATERAL (SELECT ${foldSql(Prisma.sql`n.name`)} AS f) x
          WHERE x.f LIKE ${inside} AND n.label IS NOT NULL
        ) m
        ORDER BY m.kind, m.id, m.rank, (m.via = 'spelling')
      ) d
      ${withPage}
      ORDER BY ${orderOf("d")}
      LIMIT ${query.limit}
    ) t
    ORDER BY ${orderOf("t")}`);
  return found.map(({ name, shared, traditional, workKind, credits, ...hit }) => ({
    ...hit,
    label: hit.kind === "work" ? workTitleWithWriters({ title: hit.label, kind: workKind ?? "", traditional: traditional === true, credits: credits ?? [] }, shared === true) : hit.label,
    matched: name,
    rank: Number(hit.rank) as NameHit["rank"],
  }));
}
