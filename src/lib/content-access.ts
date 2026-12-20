import contentModel from "@/lib/content-model.json";
import type { ContentModel, ModelInfo } from "@/lib/content-model-types";
import { AGENT_READ_ONLY_FIELDS } from "@/lib/visibility/private-fields";

/** The Prisma schema as plain data (generated: `npm run db:content-model`). */
export const MODEL = contentModel as unknown as ContentModel;

/**
 * Tables the editing tools never write: users and sign-in, changesets, editors' drafts, and the
 * shared record ID table (the server creates its rows itself). Backlinks and addresses are derived
 * or routing data. The source-of-truth marker is set only by a script.
 */
export const NEVER_WRITTEN_TYPES = [
  "Entity",
  "User",
  "Account",
  "Session",
  "VerificationToken",
  "Authenticator",
  "AgentToken",
  "Changeset",
  "ChangesetItem",
  "Draft",
  "Backlink",
  "Address",
  "SourceOfTruthMarker",
] as const;

/**
 * The content tables an agent may create and change. Every model must be in this list, in
 * `NEVER_WRITTEN_TYPES` or in `LIST_TABLES`: a test fails for a model in none, so a new table is
 * never agent-writable by default.
 */
export const AGENT_WRITABLE_TYPES = [
  "Show",
  "Set",
  "Segment",
  "PortionEntry",
  "SegmentVariant",
  "VocalEntry",
  "LineupEntry",
  "LineupInstrument",
  "BillEntry",
  "Recording",
  "ShowTapeWant",
  "Place",
  "PlaceName",
  "Period",
  "Band",
  "Person",
  "PersonInstrument",
  "Work",
  "WorkSinger",
  "Credit",
  "SuitePart",
  "Passage",
  "Version",
  "VersionBasis",
  "VersionPassage",
  "Variant",
  "VariantPassage",
  "Rendition",
  "Appearance",
  "Subject",
  "Source",
  "SourceCreator",
  "SourceWork",
  "Reference",
  "Citation",
  "Note",
  "NoteAttachment",
  "GuidePage",
  "ExternalId",
] as const;

const WRITABLE = new Set<string>(AGENT_WRITABLE_TYPES);

/** The editable lists (data-model item 91). The curator adds their values in the admin. */
export const LIST_TABLES = [
  "WorkKind",
  "SetType",
  "ShowType",
  "EventKind",
  "CreditRole",
  "ReferenceKind",
  "LinkSystem",
  "RecordingType",
  "Instrument",
  "PlaceKind",
  "SourceKind",
  "SubjectKind",
  "IncompleteReason",
  "EvidenceKind",
] as const;

const LISTS = new Set<string>(LIST_TABLES);

/** Columns the server owns. The agent never sets them. */
export const SYSTEM_FIELDS = new Set(["id", "rev", "createdAt", "updatedAt", "legacyId", "previewToken"]);

/**
 * Fields the agent never sets, per type: the schema's `AGENT-READ-ONLY` marks (HSA-269). A
 * Source's Zotero cache (`zoteroData`, `syncedAt`) belongs to the Zotero sync. The key is not
 * on the list: the admin or an agent sets it through a preview (items 108, 184). A Show's `legacyData` is the private archive of the old site (item 120): only the
 * import writes it. The tools refuse them on create and update.
 */
export const AGENT_FORBIDDEN_FIELDS = AGENT_READ_ONLY_FIELDS;

/** Types that count as setlist information for the public mark (data-model item 20). */
const PUBLIC_BY_DEFAULT = new Set(["Show", "Set", "Segment", "Recording"]);

export function isKnownType(type: string): boolean {
  return Object.hasOwn(MODEL.models, type);
}

export function isList(type: string): boolean {
  return LISTS.has(type);
}

export type EditOp = "create" | "update" | "delete";

/**
 * Why the tools refuse an edit of a type, or null when the agent may make it. The agent may
 * create a value in an editable list (item 116), but never change or delete one. The admin
 * (`path` ADMIN) may do all three: it is how the curator maintains the lists.
 */
export function writeRefusal(type: string, op: EditOp = "create", path: "MCP" | "ADMIN" = "MCP"): string | null {
  if (!isKnownType(type)) return `${type} is not a record type.`;
  if (LISTS.has(type)) {
    return op === "create" || path === "ADMIN" ? null : `${type} is an editable list. Ask the user to change list values in the admin.`;
  }
  if (!WRITABLE.has(type)) return `${type} cannot be changed with this tool.`;
  return null;
}

/** Types the agent may read: everything it may write, plus the lists. */
export function isReadable(type: string): boolean {
  return isKnownType(type) && "id" in modelInfo(type).fields && (LISTS.has(type) || WRITABLE.has(type));
}

export function modelInfo(type: string): ModelInfo {
  return MODEL.models[type];
}

/** The model that a stored table name belongs to; null for an unknown table. */
export function typeOfTable(table: string): string | null {
  return Object.keys(MODEL.models).find((type) => MODEL.models[type].table === table) ?? null;
}

/** A model whose rows can change after they exist (it has a version number). */
export function isUpdatable(type: string): boolean {
  return "rev" in modelInfo(type).fields;
}

/**
 * Rows with no version number that an update may still change: a source's creators (HSA-511). A
 * move of a creator changes its position in place, so its ID and the change history stay. An
 * update of one names no rev.
 */
const CHANGED_WITHOUT_REV = new Set(["SourceCreator"]);

/** A model an `update` edit may name: one with a version number, or a row in `CHANGED_WITHOUT_REV`. */
export function isChangeable(type: string): boolean {
  return isUpdatable(type) || CHANGED_WITHOUT_REV.has(type);
}

export function defaultPublicMark(types: Iterable<string>): boolean {
  for (const type of types) if (PUBLIC_BY_DEFAULT.has(type)) return true;
  return false;
}

/** Types the agent may create: the content types and the editable lists. */
export function writableTypes(): string[] {
  return Object.keys(MODEL.models).filter((type) => writeRefusal(type) === null);
}

export function readableTypes(): string[] {
  return Object.keys(MODEL.models).filter(isReadable);
}

/**
 * True when the model's public setting lives in its `entities` row. A model with its own
 * `isPublic` column (a note) keeps the setting there, as a plain field.
 */
export function usesEntityPublicFlag(type: string): boolean {
  const info = modelInfo(type);
  return info.entityKind !== null && !("isPublic" in info.fields);
}
