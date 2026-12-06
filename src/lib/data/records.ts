import { isReadable, modelInfo } from "@/lib/content-access";
import { getPrisma } from "@/lib/db";
import { foldName } from "@/lib/fold-name";
import { matchNames, type NameHit, type NameKind } from "@/lib/data/search/names";
import { AppError } from "@/lib/errors";
import { withType, type Row } from "@/lib/changes/labels";
import { describeChangeEvidence, EVIDENCE_INCLUDE } from "@/lib/data/changes/list";
import { delegateOf, labelRow, toJson } from "@/lib/data/changes/rows";
import { showPartsForAgent } from "@/lib/data/shows/agent-parts";

const NAME_FIELDS = ["name", "title", "displayName", "label", "slug", "value", "body", "key", "zoteroKey", "legacyId"];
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
 * work title, so the agent can read the setlist. A set is a flat list (item 148). The bill, the
 * lineup entries, the vocal entries, the mentions and a segment's lyric records (passages
 * covered, variant ticks, renditions) come from the show editor's read (`showPartsForAgent`):
 * each set and segment gets its own, by ID.
 */
async function readShowParts(showId: number): Promise<Row> {
  const db = getPrisma();
  const [sets, parts] = await Promise.all([
    db.set.findMany({
      where: { showId },
      orderBy: [{ position: "asc" }, { id: "asc" }],
      include: { segments: { orderBy: [{ sortKey: "asc" }, { id: "asc" }], include: { work: { select: { title: true } } } } },
    }),
    showPartsForAgent(showId, db),
  ]);
  const setParts = new Map((parts?.sets ?? []).map((set) => [set.id, set]));
  const segmentParts = new Map((parts?.sets ?? []).flatMap((set) => set.segments.map((segment) => [segment.id, segment] as const)));
  return {
    bill: parts?.bill ?? [],
    lineup: parts?.lineup ?? [],
    mentions: parts?.mentions ?? [],
    sets: sets.map(({ segments, ...set }) => ({
      ...set,
      lineup: setParts.get(set.id)?.lineup ?? [],
      mentions: setParts.get(set.id)?.mentions ?? [],
      segments: segments.map(({ work, ...segment }) => {
        const own = segmentParts.get(segment.id);
        return {
          ...segment,
          workTitle: work?.title ?? null,
          lineup: own?.lineup ?? [],
          vocals: own?.vocals ?? [],
          mentions: own?.mentions ?? [],
          portion: own?.portion ?? [],
          variants: own?.variants ?? [],
          renditions: own?.renditions ?? [],
        };
      }),
    })),
  };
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
  const { entity, ...rest } = row as Row & { entity?: Row & { isPublic: boolean; pageText: string | null } };
  const label = withType(type, await labelRow(db, type, toJson(rest)));
  const whereThisCameFrom = await readProvenance(type, row.id as number);
  if (!entity) return toJson({ label, ...rest, whereThisCameFrom });
  const showParts = type === "Show" ? await readShowParts(row.id as number) : {};
  const { citations, notes, externalIds, isPublic, pageText } = entity as Row & { isPublic: boolean; pageText: string | null };
  return toJson({ label, ...rest, isPublic, pageText: pageText ?? null, ...showParts, attachments: { citations, notes, externalIds }, whereThisCameFrom });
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

/** The record types whose names the search module matches, and the kind of each there. */
const NAME_KIND: Record<string, NameKind> = { Work: "work", Person: "person", Band: "band", Place: "place", Source: "source", Subject: "subject" };
/** The fields the name rule covers for those types: the generic field match skips them. */
const NAME_RULE_FIELDS = ["name", "title", "displayName"];

/** The records of a type whose name holds the text, on the one name rule (admin view: every name, spellings too). */
async function nameHits(type: string, text: string): Promise<Map<number, NameHit>> {
  const kind = NAME_KIND[type];
  if (!kind || foldName(text) === "") return new Map();
  const hits = await matchNames(getPrisma(), { text, kinds: [kind], viewer: "admin", scope: "all", limit: 200, order: "name" });
  return new Map(hits.map((hit) => [hit.id, hit]));
}

/** How a name hit matched, in the words the agent reads. */
function nameReason(type: string, hit: NameHit): string {
  if (hit.via === "other") return `other name: ${hit.matched}`;
  if (hit.via === "spelling") return `match spelling: ${hit.matched}`;
  return type === "Work" || type === "Source" ? "title" : type === "Place" ? "place name" : "name";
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

/** The IDs of the places with a name that holds the text, or a slug that does (for the show's place filter). */
async function placeIds(text: string): Promise<number[]> {
  const bySlug = await getPrisma().place.findMany({ where: { slug: { contains: text, mode: "insensitive" } }, select: { id: true }, take: 200 });
  return [...new Set([...(await nameHits("Place", text)).keys(), ...bySlug.map((p) => p.id)])];
}

/** Whether a field is matched by the generic field test: not a name, when the name rule covers the type. */
function isFieldMatched(type: string, name: string): boolean {
  return NAME_FIELDS.includes(name) && !(type in NAME_KIND && NAME_RULE_FIELDS.includes(name));
}

async function buildWhere(input: SearchInput, names: Map<number, NameHit>): Promise<Record<string, unknown>> {
  const info = modelInfo(input.type);
  const and: Record<string, unknown>[] = [];
  if (input.query) {
    const text = input.query;
    const or: Record<string, unknown>[] = Object.keys(info.fields)
      .filter((name) => isFieldMatched(input.type, name) && info.fields[name].type === "String")
      .map((name) => ({ [name]: EXACT_FIELDS.includes(name) ? { equals: text, mode: "insensitive" } : { contains: text, mode: "insensitive" } }));
    // A record is found by its names on the one name rule: other names, and for a work its match spellings (item 142).
    if (input.type in NAME_KIND) or.push({ id: { in: [...names.keys()] } });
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
function matchReasons(type: string, row: Record<string, unknown>, text: string, external: Map<number, string[]>, names: Map<number, NameHit>): string[] {
  const needle = text.toLowerCase();
  const reasons: string[] = [];
  const named = names.get(row.id as number);
  if (named) reasons.push(nameReason(type, named));
  if (needle) {
    for (const name of Object.keys(modelInfo(type).fields)) {
      const value = row[name];
      if (isFieldMatched(type, name) && typeof value === "string" && fieldMatches(name, value.toLowerCase(), needle)) {
        reasons.push(FIELD_LABELS[name] ?? name);
      }
    }
    for (const value of external.get(row.id as number) ?? []) reasons.push(`external ID: ${value}`);
  }
  if (reasons.length === 0) reasons.push("date or place filter");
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
  const names = await nameHits(input.type, input.query ?? "");
  const rows = await delegateOf(db, input.type).findMany({
    where: await buildWhere(input, names),
    orderBy: { id: "asc" },
    take: Math.min(Math.max(input.limit ?? 10, 1), MAX_RESULTS),
  });
  const hits: SearchHit[] = [];
  for (const row of rows) {
    // A work found by name carries the title of the search module when it adds the writers (another work shares the title).
    const hitTitle = input.type === "Work" && typeof row.id === "number" ? names.get(row.id)?.label : undefined;
    const named = hitTitle !== undefined && hitTitle !== row.title ? `Work "${hitTitle}"` : undefined;
    hits.push({
      id: typeof row.id === "number" ? row.id : null,
      rev: typeof row.rev === "number" ? row.rev : null,
      label: withType(input.type, named ?? (await labelRow(db, input.type, toJson(row)))),
      legacyId: typeof row.legacyId === "string" ? row.legacyId : null,
      matchedBy: matchReasons(input.type, row, input.query ?? "", external, names),
    });
  }
  return hits;
}

/**
 * `find_work` and `find_source` (architecture 3.5, item 42): the search of one type with a typed
 * text, reported as one, several or none. A work's hit carries the writers when another work shares
 * the title; a source is found by title, other name, key or Zotero key (whole). It adds no match
 * rule: `searchRecords` runs the search module's name rule.
 */
export async function findRecord(type: "Work" | "Source", query: string, limit?: number): Promise<SearchReport> {
  return reportSearch(await searchRecords({ type, query, limit }));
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
