import { isReadable, modelInfo } from "@/lib/content-access";
import { getPrisma } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { withType, type Row } from "@/lib/changes/labels";
import { describeChangeEvidence, EVIDENCE_INCLUDE } from "@/lib/data/changes/list";
import { delegateOf, labelRow, toJson } from "@/lib/data/changes/rows";

const NAME_FIELDS = ["name", "title", "displayName", "label", "slug", "value", "body", "key", "zoteroKey", "legacyId"];
/** The text-list columns that hold other names. A work also has private match spellings. */
const LIST_NAME_FIELDS = ["otherNames", "matchSpellings"];
/** IDs and keys match the whole text, ignoring case: `events:12` must not find `events:120`. */
const EXACT_FIELDS = ["key", "zoteroKey", "legacyId"];
const MAX_RESULTS = 25;

function fieldMatches(name: string, value: string, needle: string): boolean {
  return EXACT_FIELDS.includes(name) ? value === needle : value.includes(needle);
}

function assertReadable(type: string): void {
  if (!isReadable(type)) throw new AppError("invalid_input", undefined, { type: [`${type} is not a record type you can read.`] });
}

/**
 * The sets of a show in order, and the segments of each set in order. A segment carries its
 * work title, so the agent can read the setlist. Nested segments come after their parent.
 */
async function readSetlist(showId: number): Promise<Row[]> {
  const db = getPrisma();
  const sets = await db.set.findMany({
    where: { showId },
    orderBy: [{ position: "asc" }, { id: "asc" }],
    include: { segments: { orderBy: [{ sortKey: "asc" }, { id: "asc" }], include: { work: { select: { title: true } } } } },
  });
  return sets.map(({ segments, ...set }) => ({
    ...set,
    segments: segments.map(({ work, ...segment }) => ({ ...segment, workTitle: work?.title ?? null })),
  }));
}

/** The most changesets "where this came from" lists for one record. */
const MAX_PROVENANCE = 20;

/**
 * The evidence of the applied changesets that created or changed a record, newest first. Changeset
 * items hold the table name and record ID as plain values, so this is a lookup by both.
 */
async function readProvenance(type: string, id: number): Promise<Row[]> {
  const items = await getPrisma().changesetItem.findMany({
    where: { tableName: modelInfo(type).table, recordId: id, changeset: { status: "APPLIED" } },
    orderBy: [{ changeset: { appliedAt: "desc" } }, { changesetId: "desc" }],
    take: MAX_PROVENANCE,
    select: {
      action: true,
      changeset: { include: { user: { select: { email: true } }, ...EVIDENCE_INCLUDE } },
    },
  });
  return items.map(({ action, changeset }) => ({
    changesetId: changeset.id,
    date: changeset.appliedAt?.toISOString() ?? null,
    user: changeset.user.email,
    action: action === "CREATE" ? "created" : action === "DELETE" ? "deleted" : "changed",
    evidence: describeChangeEvidence(changeset),
  }));
}

/**
 * One record by ID or by legacy ID, with everything the agent may edit: private fields too. A
 * shared record comes with its citations, notes and external IDs. Every record comes with
 * the evidence of the changes that made and changed it (`whereThisCameFrom`, data-model item 109).
 */
export async function getRecord(type: string, key: { id?: number; legacyId?: string }): Promise<Row> {
  assertReadable(type);
  const info = modelInfo(type);
  const where: Record<string, unknown> = {};
  if (key.id !== undefined) where.id = key.id;
  else if (key.legacyId !== undefined && "legacyId" in info.fields) where.legacyId = key.legacyId;
  else throw new AppError("invalid_input", undefined, { id: ["Give an id, or a legacyId for a type that has one."] });
  const include = info.entityKind
    ? {
        entity: {
          include: {
            citations: true,
            notes: { include: { note: true } },
            externalIds: true,
          },
        },
      }
    : undefined;
  const db = getPrisma();
  const row = await delegateOf(db, type).findFirst({ where, ...(include ? { include } : {}) });
  if (!row) throw new AppError("not_found");
  const { entity, ...rest } = row as Row & { entity?: Row & { isPublic: boolean } };
  const label = withType(type, await labelRow(db, type, toJson(rest)));
  const whereThisCameFrom = await readProvenance(type, row.id as number);
  if (!entity) return toJson({ label, ...rest, whereThisCameFrom });
  const sets = type === "Show" ? await readSetlist(row.id as number) : undefined;
  const { citations, notes, externalIds, isPublic } = entity as Row & { isPublic: boolean };
  return toJson({ label, ...rest, isPublic, ...(sets ? { sets } : {}), attachments: { citations, notes, externalIds }, whereThisCameFrom });
}

export interface SearchInput {
  type: string;
  query?: string;
  /** For a show: `1978`, `1978-05` or `1978-05-23`. */
  date?: string;
  /** For a show: part of a place name. */
  place?: string;
  limit?: number;
}

export interface SearchHit {
  id: number | null;
  rev: number | null;
  label: string;
  legacyId: string | null;
  /** How the hit matched the query: a title, an other name, an external ID or an old ID. */
  matchedBy: string[];
}

export interface SearchReport {
  found: "one" | "several" | "none";
  /** What the agent does next. Empty when one record matched. */
  note: string;
  hits: SearchHit[];
}

const FIELD_LABELS: Record<string, string> = {
  name: "name",
  title: "title",
  displayName: "name",
  label: "name",
  slug: "slug",
  value: "value",
  body: "text",
  key: "key",
  zoteroKey: "Zotero key",
  legacyId: "old ID",
};

/** The IDs of rows with an other name (or a match spelling) that contains the text. */
async function idsByListName(type: string, text: string): Promise<number[]> {
  const info = modelInfo(type);
  const columns = LIST_NAME_FIELDS.filter((name) => info.fields[name]?.list);
  if (columns.length === 0) return [];
  const pattern = `%${text.replace(/[\\%_]/g, "\\$&")}%`;
  // The table and the columns come from the generated content model, never from the caller.
  const joined = columns.map((c) => `t."${c}"`).join(" || ");
  const rows = await getPrisma().$queryRawUnsafe<{ id: number }[]>(
    `SELECT t.id FROM "${info.table}" t WHERE EXISTS (SELECT 1 FROM unnest(${joined}) AS o WHERE o ILIKE $1) LIMIT 200`,
    pattern,
  );
  return rows.map((row) => row.id);
}

/** External IDs (Live Music Archive identifier, YouTube ID, Zotero key) that contain the text. */
async function externalIdsByValue(text: string): Promise<Map<number, string[]>> {
  const rows = await getPrisma().externalId.findMany({
    where: { value: { contains: text, mode: "insensitive" } },
    select: { entityId: true, value: true, linkSystem: { select: { name: true } } },
    take: 200,
  });
  const byEntity = new Map<number, string[]>();
  for (const row of rows) byEntity.set(row.entityId, [...(byEntity.get(row.entityId) ?? []), `${row.linkSystem.name} ${row.value}`]);
  return byEntity;
}

async function placeIds(text: string): Promise<number[]> {
  const db = getPrisma();
  const byName = await db.placeName.findMany({ where: { name: { contains: text, mode: "insensitive" } }, select: { placeId: true }, take: 200 });
  const bySlug = await db.place.findMany({ where: { slug: { contains: text, mode: "insensitive" } }, select: { id: true }, take: 200 });
  return [...new Set([...byName.map((p) => p.placeId), ...bySlug.map((p) => p.id)])];
}

async function buildWhere(input: SearchInput): Promise<Record<string, unknown>> {
  const info = modelInfo(input.type);
  const and: Record<string, unknown>[] = [];
  if (input.query) {
    const text = input.query;
    const or: Record<string, unknown>[] = Object.keys(info.fields)
      .filter((name) => NAME_FIELDS.includes(name) && info.fields[name].type === "String")
      .map((name) => ({ [name]: EXACT_FIELDS.includes(name) ? { equals: text, mode: "insensitive" } : { contains: text, mode: "insensitive" } }));
    if (input.type === "Place") or.push({ id: { in: await placeIds(text) } });
    // A record is also found by its other names and, for a work, its match spellings (item 142).
    const byListName = await idsByListName(input.type, text);
    if (byListName.length > 0) or.push({ id: { in: byListName } });
    // An external ID belongs to the record's shared ID (item 42).
    if (info.entityKind) {
      const byExternalId = [...(await externalIdsByValue(text)).keys()];
      if (byExternalId.length > 0) or.push({ id: { in: byExternalId } });
    }
    if (or.length === 0) throw new AppError("invalid_input", undefined, { query: [`${input.type} has no name or title to search.`] });
    and.push({ OR: or });
  }
  if (input.date) {
    const match = /^(\d{4})(?:-(\d{2})(?:-(\d{2}))?)?$/.exec(input.date);
    if (!match || input.type !== "Show") throw new AppError("invalid_input", undefined, { date: ["Use a date like 1978, 1978-05 or 1978-05-23, with type Show."] });
    and.push({ dateYear: Number(match[1]), ...(match[2] ? { dateMonth: Number(match[2]) } : {}), ...(match[3] ? { dateDay: Number(match[3]) } : {}) });
  }
  if (input.place) {
    if (input.type !== "Show") throw new AppError("invalid_input", undefined, { place: ["The place filter works with type Show."] });
    and.push({ placeId: { in: await placeIds(input.place) } });
  }
  return and.length > 0 ? { AND: and } : {};
}

/** How a row matched the query text: each field that holds it, and each external ID that does. */
function matchReasons(type: string, row: Record<string, unknown>, text: string, external: Map<number, string[]>): string[] {
  const needle = text.toLowerCase();
  const reasons: string[] = [];
  if (needle) {
    for (const name of Object.keys(modelInfo(type).fields)) {
      const value = row[name];
      if (NAME_FIELDS.includes(name) && typeof value === "string" && fieldMatches(name, value.toLowerCase(), needle)) {
        reasons.push(FIELD_LABELS[name] ?? name);
      }
      if (LIST_NAME_FIELDS.includes(name) && Array.isArray(value)) {
        const label = name === "otherNames" ? "other name" : "match spelling";
        for (const item of value) if (typeof item === "string" && item.toLowerCase().includes(needle)) reasons.push(`${label}: ${item}`);
      }
    }
    for (const value of external.get(row.id as number) ?? []) reasons.push(`external ID: ${value}`);
  }
  if (reasons.length === 0) reasons.push(type === "Place" && needle ? "place name" : "date or place filter");
  return reasons;
}

/** Find records by name, title, other name, external ID, old ID, date or place. It returns short hits; read one for the detail. */
export async function searchRecords(input: SearchInput): Promise<SearchHit[]> {
  assertReadable(input.type);
  if (!input.query && !input.date && !input.place) {
    throw new AppError("invalid_input", undefined, { query: ["Give a query, a date or a place."] });
  }
  const db = getPrisma();
  const external = input.query && modelInfo(input.type).entityKind ? await externalIdsByValue(input.query) : new Map<number, string[]>();
  const rows = await delegateOf(db, input.type).findMany({
    where: await buildWhere(input),
    orderBy: { id: "asc" },
    take: Math.min(Math.max(input.limit ?? 10, 1), MAX_RESULTS),
  });
  const hits: SearchHit[] = [];
  for (const row of rows) {
    hits.push({
      id: typeof row.id === "number" ? row.id : null,
      rev: typeof row.rev === "number" ? row.rev : null,
      label: withType(input.type, await labelRow(db, input.type, toJson(row))),
      legacyId: typeof row.legacyId === "string" ? row.legacyId : null,
      matchedBy: matchReasons(input.type, row, input.query ?? "", external),
    });
  }
  return hits;
}

/** The hits with a plain statement of "one", "several" or "none", for the agent (item 42). */
export function reportSearch(hits: SearchHit[]): SearchReport {
  if (hits.length === 0) {
    return { found: "none", note: "No record found. Stop and ask the user before you create one: the record may exist under another name.", hits };
  }
  if (hits.length > 1) {
    return { found: "several", note: "Several records found. Stop and ask the user which one they mean. Do not pick one.", hits };
  }
  return { found: "one", note: "", hits };
}
