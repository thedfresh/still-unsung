import { Prisma, type PrismaClient } from "@/generated/prisma/client";
import { nameSortSql } from "@/lib/data/order";
import { visibleSql, type Viewer } from "@/lib/data/visibility";
import { foldName } from "@/lib/fold-name";
import { foldSql } from "./fold";

/**
 * The one name-matching rule (architecture 2.16). A name matches when the folded text (no case,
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
  /** The record's own name: a work's title, a place's latest public name. */
  label: string;
  slug: string | null;
  /** The name that matched, and which kind of name it is. */
  matched: string;
  via: NameVia;
  /** 0: the whole name; 1: the start of the name; 2: inside the name. */
  rank: 0 | 1 | 2;
}

export interface NameQuery {
  text: string;
  kinds: readonly NameKind[];
  viewer: Viewer;
  scope: NameScope;
  limit: number;
  /** `best` puts a whole-name match first, then the start of a name; `name` is the one name sort only. */
  order?: "best" | "name";
}

/** The name rows of every kind asked for: `kind, id, label, slug, name, via`. Table names here are fixed words. */
function nameRows(kinds: readonly NameKind[], viewer: Viewer, scope: NameScope): Prisma.Sql[] {
  // The first row of a UNION names the columns. It is empty, so every other row may leave them unnamed.
  const rows: Prisma.Sql[] = [
    Prisma.sql`SELECT NULL::text AS kind, NULL::int AS id, NULL::text AS label, NULL::text AS slug, NULL::text AS name, NULL::text AS via WHERE FALSE`,
  ];
  const wider = scope !== "shown";
  if (kinds.includes("work")) {
    const visible = visibleSql("work", "w.id", viewer);
    rows.push(Prisma.sql`SELECT 'work' AS kind, w.id, w.title AS label, w.slug, w.title AS name, 'name' AS via FROM works w WHERE ${visible}`);
    const others = wider ? Prisma.sql`w."otherNames"` : Prisma.sql`w."shownOtherNames"`;
    rows.push(Prisma.sql`SELECT 'work', w.id, w.title, w.slug, o, 'other' FROM works w CROSS JOIN LATERAL unnest(${others}) AS o WHERE ${visible}`);
    if (wider) rows.push(Prisma.sql`SELECT 'work', w.id, w.title, w.slug, o, 'spelling' FROM works w CROSS JOIN LATERAL unnest(w."matchSpellings") AS o WHERE ${visible}`);
    if (scope === "editor") {
      rows.push(Prisma.sql`SELECT 'work', w.id, w.title, w.slug, va.name, 'variant' FROM variants va JOIN versions v ON v.id = va."versionId" JOIN works w ON w.id = v."workId" WHERE ${visible}`);
    }
  }
  if (kinds.includes("person")) {
    const visible = visibleSql("person", "t.id", viewer);
    rows.push(Prisma.sql`SELECT 'person', t.id, t.name, t.slug, t.name, 'name' FROM people t WHERE ${visible}`);
    if (wider) rows.push(Prisma.sql`SELECT 'person', t.id, t.name, t.slug, o, 'other' FROM people t CROSS JOIN LATERAL unnest(t."otherNames") AS o WHERE ${visible}`);
  }
  if (kinds.includes("band")) {
    const visible = visibleSql("band", "t.id", viewer);
    rows.push(Prisma.sql`SELECT 'band', t.id, t.name, t.slug, t.name, 'name' FROM bands t WHERE ${visible}`);
    rows.push(Prisma.sql`SELECT 'band', t.id, t.name, t.slug, t."displayName", 'name' FROM bands t WHERE t."displayName" IS NOT NULL AND ${visible}`);
  }
  if (kinds.includes("place")) {
    // The label is the latest public name; any public name matches.
    const latest = Prisma.sql`(SELECT l.name FROM place_names l WHERE l."placeId" = p.id AND ${visibleSql("placeName", "l.id", viewer)} ORDER BY l.position DESC LIMIT 1)`;
    rows.push(Prisma.sql`SELECT 'place', p.id, ${latest}, p.slug, pn.name, 'name' FROM place_names pn JOIN places p ON p.id = pn."placeId" WHERE ${visibleSql("placeName", "pn.id", viewer)}`);
  }
  if (kinds.includes("event")) {
    rows.push(Prisma.sql`SELECT 'event', g.id, g.name, g.slug, g.name, 'name' FROM show_groups g WHERE ${visibleSql("showGroup", "g.id", viewer)}`);
  }
  // Sources and subjects have no public page yet: only the admin and the agent look for them.
  if (viewer === "admin" && kinds.includes("source")) {
    rows.push(Prisma.sql`SELECT 'source', t.id, t.title, NULL::text, t.title, 'name' FROM sources t`);
    if (wider) rows.push(Prisma.sql`SELECT 'source', t.id, t.title, NULL::text, o, 'other' FROM sources t CROSS JOIN LATERAL unnest(t."otherNames") AS o`);
  }
  if (viewer === "admin" && kinds.includes("subject")) {
    rows.push(Prisma.sql`SELECT 'subject', t.id, t.name, t.slug, t.name, 'name' FROM subjects t`);
    if (wider) rows.push(Prisma.sql`SELECT 'subject', t.id, t.name, t.slug, o, 'other' FROM subjects t CROSS JOIN LATERAL unnest(t."otherNames") AS o`);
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
  const order =
    query.order === "name"
      ? Prisma.sql`${nameSortSql(Prisma.sql`d.label`)}, d.label, d.kind, d.id`
      : Prisma.sql`d.rank, ${nameSortSql(Prisma.sql`d.label`)}, d.label, d.kind, d.id`;
  const found = await db.$queryRaw<(Omit<NameHit, "matched"> & { name: string })[]>(Prisma.sql`
    SELECT d.kind, d.id, d.label, d.slug, d.name, d.via, d.rank
    FROM (
      SELECT DISTINCT ON (m.kind, m.id) m.kind, m.id, m.label, m.slug, m.name, m.via, m.rank
      FROM (
        SELECT n.kind, n.id, n.label, n.slug, n.name, n.via,
          CASE WHEN x.f = ${text} THEN 0 WHEN x.f LIKE ${starts} THEN 1 ELSE 2 END AS rank
        FROM (${Prisma.join(rows, " UNION ALL ")}) n
        CROSS JOIN LATERAL (SELECT ${foldSql(Prisma.sql`n.name`)} AS f) x
        WHERE x.f LIKE ${inside} AND n.label IS NOT NULL
      ) m
      ORDER BY m.kind, m.id, m.rank, (m.via = 'spelling')
    ) d
    ORDER BY ${order}
    LIMIT ${query.limit}`);
  return found.map(({ name, ...hit }) => ({ ...hit, matched: name, rank: Number(hit.rank) as NameHit["rank"] }));
}
