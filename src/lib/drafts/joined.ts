import type { Change, Edit } from "@/lib/changes/draft-change";
import { versionKey, type LyricsDoc } from "@/lib/lyrics/draft";
import { lyricsChanges } from "@/lib/lyrics/draft-changes";
import { variantName } from "@/lib/lyrics/draft-variants";
import type { EvidenceChoice } from "@/lib/evidence-choice";
import type { Choice } from "@/lib/records/edit-types";
import { LYRIC_RECORD_GONE, rowPlaceWording, tickLeftOutWording } from "@/lib/data/wording/joined";
import { chosenEdits, numberSegments, type DraftDoc } from "@/lib/shows/draft";
import { buildChanges } from "@/lib/shows/draft-changes";
import { liveSets } from "@/lib/shows/draft-moves";
import type { ShowEditData } from "@/lib/shows/edit-types";
import { movedInDraft } from "@/lib/order/row-changes";

/**
 * One draft for a show and the lyric pages opened from it (HSA-373; lyrics design review,
 * question 1). A work's lyric page opened from a show row keeps its draft inside the show's draft,
 * under `lyrics[<work ID>]`, so one Review and save lists the show's and the work's changes and
 * saves them as one changeset. This neutral module composes the two drafts; `src/lib/shows/` and
 * `src/lib/lyrics/` never import each other. Pure: no database, no React.
 */

/** A work's lyric page draft, kept in a show's draft: the work's title, the base it read and the working copy. */
export interface JoinedLyrics {
  title: string;
  base: LyricsDoc;
  work: LyricsDoc;
  /** The kinds of evidence the lyric page read, to word a version's change in the show editor's review. */
  evidenceKinds: Choice[];
}

/** The key and `ref` that a lyric record of a work takes in the show's draft: `lyrics12:var-new3`. */
export const joinedKey = (workId: number, key: string): string => `lyrics${workId}:${key}`;
const JOINED_KEY = /^lyrics(\d+):/;
/** The work whose lyric part a joined key belongs to; null for a key of the show. */
const workOfKey = (key: string): string | null => JOINED_KEY.exec(key)?.[1] ?? null;

/** Every `{ ref }` value in edit fields, renamed into the show's draft. */
function joinedRefs(value: unknown, rename: (ref: string) => string): unknown {
  if (Array.isArray(value)) return value.map((v) => joinedRefs(v, rename));
  if (value === null || typeof value !== "object") return value;
  const entries = Object.entries(value);
  if (entries.length === 1 && entries[0][0] === "ref" && typeof entries[0][1] === "string") return { ref: rename(entries[0][1]) };
  return Object.fromEntries(entries.map(([field, v]) => [field, joinedRefs(v, rename)]));
}

/** The lyric part of a work in the show's draft; none when the lyric page made no draft there. */
export const lyricsPartOf = (doc: DraftDoc, workId: number): JoinedLyrics | undefined => partsOf(doc)[String(workId)];

/** The lyric parts of a show's draft. `DraftDoc.lyrics` is opaque to `src/lib/shows/`; this module owns its shape. */
const partsOf = (doc: DraftDoc): Record<string, JoinedLyrics> => (doc.lyrics ?? {}) as Record<string, JoinedLyrics>;

/**
 * The keys of the rows the user moved in a show's draft and its lyric parts (HSA-528): the show's
 * own lists against the show as read, and each lyric part's lists against its own base, under
 * joined keys. `countedChanges` counts and marks with them.
 */
export function movedInShowDraft(docs: { base: DraftDoc; work: DraftDoc }): Set<string> {
  const withoutLyrics = (doc: DraftDoc) => ({ ...doc, lyrics: undefined });
  const keys = new Set(movedInDraft(withoutLyrics(docs.base), withoutLyrics(docs.work)).keys());
  for (const [id, part] of Object.entries(partsOf(docs.work))) {
    for (const key of movedInDraft(part.base, part.work).keys()) keys.add(joinedKey(Number(id), key));
  }
  return keys;
}

/** The show's draft with the lyric part of a work set, or taken out when `part` is null. */
export function withLyricsPart(doc: DraftDoc, workId: number, part: JoinedLyrics | null): DraftDoc {
  const lyrics = { ...partsOf(doc) };
  if (part) lyrics[String(workId)] = part;
  else delete lyrics[String(workId)];
  return withParts(doc, lyrics);
}

/** The show's draft with these lyric parts; with none, it has no `lyrics` at all, as a draft before HSA-373. */
function withParts(doc: DraftDoc, lyrics: Record<string, JoinedLyrics>): DraftDoc {
  const rest: DraftDoc = { ...doc };
  delete rest.lyrics;
  return Object.keys(lyrics).length === 0 ? rest : { ...rest, lyrics };
}

/**
 * The changes of one work's lyric part, in the lyric page's order, renamed into the show's draft:
 * each key and `ref` takes the work's prefix, so two works and the show never share one. The
 * changes of one work save together: each needs the others, so the review ticks and unticks them
 * as one.
 */
export function joinedLyricChanges(workId: number, part: JoinedLyrics, referenceKinds: Choice[]): Change[] {
  const rename = (key: string) => joinedKey(workId, key);
  const changes = lyricsChanges(part.base, part.work, { evidenceKinds: part.evidenceKinds, referenceKinds });
  const keys = changes.map((change) => rename(change.key));
  return changes.map((change, i) => ({
    ...change,
    key: keys[i],
    title: `Lyrics of ${part.title}: ${change.title}`,
    edits: change.edits.map((edit): Edit => ({ ...edit, ...(edit.ref ? { ref: rename(edit.ref) } : {}), ...(edit.fields ? { fields: joinedRefs(edit.fields, rename) as Record<string, unknown> } : {}) })),
    needs: [...new Set([...change.needs.map(rename), ...keys.filter((key) => key !== keys[i])])],
  }));
}

/** A delete that a row's tick, passage covered or words version can hold up: it runs after the show's changes, so the row lets go first. */
const waitsForRows = (change: Change) => change.kind === "removed" && change.edits.some((edit) => edit.op === "delete" && ["Variant", "Version", "Passage"].includes(edit.type));

/**
 * Every change of the show's draft with its lyric parts, in the order the edits must run: the
 * lyric changes first, so a row can tick a variant declared in the same save; the show's changes
 * (`showChanges`, from `buildChanges`); then the lyric deletes of a variant, version or passage,
 * after the rows that let go of it. A show change that needs a lyric record the draft no longer
 * has carries a problem.
 */
export function joinedChanges(work: DraftDoc, showChanges: Change[], referenceKinds: Choice[]): Change[] {
  const lyric = Object.entries(partsOf(work)).flatMap(([id, part]) => joinedLyricChanges(Number(id), part, referenceKinds));
  const keys = new Set(lyric.map((change) => change.key));
  const show = showChanges.map((change) => (!change.error && change.needs.some((need) => workOfKey(need) !== null && !keys.has(need)) ? { ...change, error: LYRIC_RECORD_GONE } : change));
  return [...lyric.filter((change) => !waitsForRows(change)), ...show, ...lyric.filter(waitsForRows)];
}

/**
 * Every change of a show's draft with its lyric parts, from the show as the editor reads it: what
 * the show editor and a lyric page opened from a row both list and save.
 */
export function showDraftChanges(show: ShowEditData, docs: { base: DraftDoc; work: DraftDoc }): Change[] {
  const changes = buildChanges(docs.base, docs.work, show.setTypes, show.defaultWorkKindId, show.incompleteReasons, show.instruments, show.referenceKinds, show.lineupBands, show.linkSystems);
  return joinedChanges(docs.work, changes, show.referenceKinds);
}

/** Whether a change with a problem belongs to the show, not to a lyric part: the lyric page cannot fix it. */
export const showChangeBlocks = (changes: readonly Change[]): boolean => changes.some((change) => change.error && workOfKey(change.key) === null);

/** A variant declared in the show's draft, which a row of its words version can tick: its `ref` and name. */
export interface DraftVariant {
  ref: string;
  label: string;
}

/** The new variants of a stored words version in the lyric part of its work, which a row can tick before they save. */
export function draftVariantsOf(doc: DraftDoc, workId: number | null, versionId: number | null): DraftVariant[] {
  const part = workId === null ? undefined : lyricsPartOf(doc, workId);
  if (!part || versionId === null) return [];
  return part.work.variants.filter((v) => v.id === null && !v.removed && v.versionKey === versionKey(versionId)).map((v) => ({ ref: joinedKey(workId!, v.key), label: variantName(v) }));
}

/**
 * The edits and evidence of the ticked changes of a show's draft with its lyric parts, or the
 * reason they cannot be sent. A row's tick that names a ticked new variant must be ticked too:
 * saved alone, the variant leaves the row's tick without a record the draft can follow.
 */
export function chosenJoinedEdits(changes: Change[], keys: ReadonlySet<string>, choice: EvidenceChoice) {
  const left = changes.find((change) => !keys.has(change.key) && workOfKey(change.key) === null && change.needs.some((need) => workOfKey(need) !== null && keys.has(need)));
  if (left) return { error: `${left.title}: ${tickLeftOutWording()}` };
  return chosenEdits(changes, keys, choice);
}

/**
 * The show's draft after a save, with its lyric parts: a part whose changes saved goes (the page
 * reads the stored work again); a part that did not save stays. A row's tick of a variant that
 * saved without the tick has nothing to point at, so only that tick leaves the draft; the rest stays.
 */
export function rebaseLyricParts(next: { base: DraftDoc; work: DraftDoc } | null, before: DraftDoc, changes: Change[], ticked: ReadonlySet<string>): { base: DraftDoc; work: DraftDoc } | null {
  if (!next) return null;
  const saved = savedWorks(changes, ticked);
  const orphan = (tick: { variantRef?: string }) => !!tick.variantRef && saved.has(workOfKey(tick.variantRef) ?? "");
  const dropOrphans = (doc: DraftDoc): DraftDoc => ({
    ...doc,
    sets: doc.sets.map((set) => ({
      ...set,
      segments: set.segments.map((row) => (row.lyrics?.ticks.some(orphan) ? { ...row, lyrics: { ...row.lyrics, ticks: row.lyrics.ticks.filter((tick) => !orphan(tick)) } } : row)),
    })),
  });
  return { base: dropOrphans(next.base), work: withParts(dropOrphans(next.work), keptParts(before, saved)) };
}

/** The works whose lyric changes saved. */
const savedWorks = (changes: Change[], ticked: ReadonlySet<string>): Set<string> => new Set(changes.filter((change) => ticked.has(change.key)).flatMap((change) => workOfKey(change.key) ?? []));
/** The lyric parts of a draft that did not save. */
const keptParts = (doc: DraftDoc, saved: ReadonlySet<string>): Record<string, JoinedLyrics> => Object.fromEntries(Object.entries(partsOf(doc)).filter(([id]) => !saved.has(id)));

/**
 * The draft that starts again from the stored show, when the show's own rebase cannot follow the
 * save: the show's changes go, but a lyric part that did not save stays.
 */
export function resetKeepingLyricParts(stored: DraftDoc, before: DraftDoc, changes: Change[], ticked: ReadonlySet<string>): { base: DraftDoc; work: DraftDoc } {
  return { base: stored, work: withParts(stored, keptParts(before, savedWorks(changes, ticked))) };
}

/** Where a row is, for the lyric page's bar: "set 1, row 2". Null when the draft has no such row. */
export function rowPlaceWords(doc: DraftDoc, rowKey: string): string | null {
  const sets = liveSets(doc);
  const at = sets.findIndex((set) => set.segments.some((s) => s.key === rowKey && !s.removed));
  if (at < 0) return null;
  const number = numberSegments(sets[at].segments).get(rowKey)?.number;
  return number ? rowPlaceWording(at + 1, number) : null;
}

/** The key of a show row in an address: `seg-12`, or `seg-new3` for a row of the draft. */
export const ROW_KEY = /^seg-(new)?\d{1,12}$/;

/** The lyric page of a row's work, opened in the show's draft; with `declare`, it declares a variant of that words version. */
export function joinedLyricsHref(showId: number, rowKey: string, workId: number, declare?: { versionId: number | null }): string {
  const query = new URLSearchParams({ show: String(showId), row: rowKey });
  if (declare) {
    query.set("declare", "1");
    if (declare.versionId !== null) query.set("version", String(declare.versionId));
  }
  return `/admin/works/${workId}/lyrics?${query.toString()}`;
}

/** The show editor with a row opened: where the lyric page's bar goes back to. */
export const showRowHref = (showId: number, rowKey: string): string => `/admin/shows/${showId}?${new URLSearchParams({ row: rowKey }).toString()}`;
