import type { Delivery, Extent } from "@/generated/prisma/enums";
import { HINT_LISTS, bulk, type Ctx } from "./context.ts";
import { peekFix, type AddedSegment } from "./name-fixes.ts";
import { stageTalkSegments, type StageTalkSegment } from "./stage-talk.ts";
import { SETTLED_HINTS, bool, dateOf, footnoteKinds, matchedText, noteHints, num, sortKeys, str, type Row } from "./rules.ts";

// Step 4, second half (plan section 4: Performance, ShowBanter): every performance becomes a
// segment; every banter row becomes a spoken segment next to its performance (item 37).

const CHECK_NOTE = "check this note";
const TEST_RULE = "test-show-2099-12-20";

type Item =
  | { kind: "performance"; row: Row; setOld: number; sortKey: string }
  | { kind: "banter"; row: Row; setOld: number; sortKey: string; part: StageTalkSegment }
  | { kind: "added"; row: Row; setOld: number; sortKey: string; added: AddedSegment; legacyId: string };

/** An item before its sort key is given (Omit applied to each kind, so the union stays). */
type Unsorted<T = Item> = T extends Item ? Omit<T, "sortKey"> : never;

export interface SoloSegment {
  segmentId: number;
  setOld: number;
  oldId: number;
}

/**
 * Review list 04 (user, 2026-11-29): a public note that only says which part was done ("Last verse
 * only") is the segment's portion, unchanged, and the segment is partial (item 22).
 */
function portionOf(ctx: Ctx, row: Row): string | null {
  const text = str(row, "public_notes");
  if (!text) return null;
  // A note the reviewed list marks as the portion ("Instrumental verse and chorus").
  if (ctx.settings.nameFixes.segmentFixes.get(Number(row.id))?.noteIsPortion) return text;
  const kinds = footnoteKinds(text);
  return kinds.length === 1 && kinds[0] === "portion" ? text : null;
}

/** HSA-328: the reviewed list drops this old note field of the performance, the whole field. */
function dropsNote(ctx: Ctx, row: Row, field: "public" | "private"): boolean {
  const drop = ctx.settings.nameFixes.segmentFixes.get(Number(row.id))?.dropNote;
  return drop === field || drop === "both";
}

/** HSA-328: the work the reviewed list gives the performance. Stops the import when it was not migrated. */
function fixedWorkOf(ctx: Ctx, row: Row): number | undefined {
  const fix = ctx.settings.nameFixes.segmentFixes.get(Number(row.id))?.work;
  if (fix === undefined) return undefined;
  const workId = fix.song !== undefined ? ctx.workBySong.get(fix.song) : ctx.workByOutsideKey.get(fix.work as string);
  if (workId === undefined) throw new Error(`SEGMENT_FIXES ${row.id}: its work was not migrated`);
  return workId;
}

function wasAborted(row: Row): boolean {
  return /\b(abort|abandon)\w*/i.test(`${str(row, "public_notes") ?? ""} ${str(row, "private_notes") ?? ""}`);
}

function extentOf(row: Row): Extent {
  if (bool(row, "is_aborted")) return "ABORTED";
  // HSA-107 (user, 2026-11-30): the old data had no aborted switch, so a partial performance whose
  // note says it was aborted or abandoned is aborted.
  if (bool(row, "is_partial") && wasAborted(row)) return "ABORTED";
  if (bool(row, "is_partial")) return "PARTIAL";
  // Review list 16 (user, 2026-11-29): a musical fragment is a fragment too.
  if (bool(row, "is_lyrical_fragment") || bool(row, "is_musical_fragment")) return "FRAGMENT";
  return "COMPLETE";
}

export async function importSegments(ctx: Ctx): Promise<SoloSegment[]> {
  const performances = await ctx.read("performances");
  const banters = await ctx.read("show_banter");
  const songs = new Map((await ctx.read("songs")).map((row) => [Number(row.id), row]));

  const bySet = new Map<number, Row[]>();
  for (const row of performances) {
    const id = Number(row.id);
    const setOld = Number(row.set_id);
    if (ctx.testSets.has(setOld)) {
      ctx.testPerformances.add(id);
      ctx.tally.drop("performances", id, TEST_RULE);
    } else if (!ctx.setBySet.has(setOld) || !(peekFix(ctx.settings.nameFixes.segmentFixes, Number(row.id))?.work !== undefined || ctx.workBySong.has(Number(row.song_id)) || ctx.unknownSongs.has(Number(row.song_id)))) {
      ctx.tally.notMapped("performances", id, ctx.setBySet.has(setOld) ? "its song was not migrated" : "its set was not migrated");
    } else {
      bySet.set(setOld, [...(bySet.get(setOld) ?? []), row]);
    }
  }
  const banterByPerformance = new Map<number, Row[]>();
  for (const row of banters) {
    const performanceId = Number(row.performance_id);
    if (ctx.testPerformances.has(performanceId)) {
      ctx.tally.drop("show_banter", row.id, TEST_RULE);
      continue;
    }
    banterByPerformance.set(performanceId, [...(banterByPerformance.get(performanceId) ?? []), row]);
  }

  // Review list 03: a stage-talk row can become several segments (item 111), so it is expanded
  // here, before the sort keys are given.
  const stageTalk = ctx.settings.nameFixes.stageTalk;
  const items: Item[] = [];
  for (const [setOld, rows] of bySet) {
    const ordered = [...rows].sort((a, b) => (num(a, "performance_order") ?? 0) - (num(b, "performance_order") ?? 0) || Number(a.id) - Number(b.id));
    const sequence: Unsorted[] = [];
    const pushBanter = (banter: Row) => {
      const id = Number(banter.id);
      for (const part of stageTalkSegments(id, str(banter, "banter_text") ?? "", stageTalk.get(id))) {
        sequence.push({ kind: "banter", row: banter, setOld, part });
      }
    };
    for (const row of ordered) {
      const around = banterByPerformance.get(Number(row.id)) ?? [];
      // Review list 18: segments the reviewed list adds next to this performance, such as a tease.
      const added = ctx.settings.nameFixes.addedSegments.get(Number(row.id)) ?? [];
      const pushAdded = (where: "before" | "after") =>
        added.forEach((segment, index) => {
          if (segment.where === where) sequence.push({ kind: "added", row, setOld, added: segment, legacyId: `performances:${row.id}:added:${index + 1}` });
        });
      pushAdded("before");
      for (const banter of around.filter((b) => bool(b, "is_before_song"))) pushBanter(banter);
      sequence.push({ kind: "performance", row, setOld });
      for (const banter of around.filter((b) => !bool(b, "is_before_song"))) pushBanter(banter);
      pushAdded("after");
    }
    const keys = sortKeys(sequence.length);
    sequence.forEach((entry, index) => items.push({ ...entry, sortKey: keys[index] } as Item));
  }
  const handled = new Set(items.filter((i) => i.kind === "banter").map((i) => Number(i.row.id)));
  for (const row of banters) {
    if (!handled.has(Number(row.id)) && !ctx.testPerformances.has(Number(row.performance_id))) {
      ctx.tally.notMapped("show_banter", row.id, "its performance was not migrated");
    }
  }

  const solo: SoloSegment[] = [];
  const references: Array<{ segmentId: number; toId: number | undefined; kind: string; target: string; legacyId: string }> = [];
  const ids = await bulk(
    ctx,
    "SEGMENT",
    items,
    async (batch) => {
      await ctx.db.segment.createMany({
        data: batch.map(({ item, id }) => segmentData(ctx, item, id, songs)),
      });
    },
    () => true,
    (item) => dateOf(item.row, "created_at"),
  );

  items.forEach((item, index) => {
    const segmentId = ids[index];
    const oldId = Number(item.row.id);
    if (item.kind === "added") {
      ctx.line("Segments added from notes (reviewed list, review list 18)", `${item.legacyId}: ${item.added.song !== undefined ? `songs:${item.added.song}` : `outside-works:${item.added.work}`}, ${item.added.where}`);
      ctx.note(segmentId, item.added.publicNote ?? null, true, `${item.legacyId}:publicNote`);
      return;
    }
    if (item.kind === "banter") {
      const { part } = item;
      if (part.piece?.publicNote) ctx.note(segmentId, part.piece.publicNote, true, `${part.legacyId}:publicNote`);
      const song = part.piece?.alludesTo;
      if (song !== undefined) {
        references.push({ segmentId, toId: ctx.workBySong.get(song), kind: "alludes to", target: `songs:${song}`, legacyId: `${part.legacyId}:alludesTo` });
      }
      const quoted = part.piece?.quotes;
      if (quoted !== undefined) {
        references.push({ segmentId, toId: ctx.workByOutsideKey.get(quoted), kind: "quotes", target: `outside-works:${quoted}`, legacyId: `${part.legacyId}:quotes` });
      }
      if (part.index > 0) return;
      // The row's own notes and its review-list row go with its first segment.
      ctx.segmentByBanter.set(oldId, segmentId);
      ctx.tally.mapped("show_banter", oldId);
      ctx.note(segmentId, str(item.row, "public_notes"), true, `show_banter:${oldId}:publicNotes`);
      ctx.note(segmentId, str(item.row, "private_notes"), false, `show_banter:${oldId}:privateNotes`);
      const fix = stageTalk.get(oldId);
      if (fix) {
        const said = fix.summary ? "summary" : fix.pieces ? `${fix.pieces.length} segments` : "words as heard";
        ctx.line("Stage talk from review list 03 (reviewed list)", `show_banter:${oldId}: ${said}`);
        return;
      }
      ctx.propose("03-banter-summaries", {
        segmentId,
        legacyId: `show_banter:${oldId}`,
        oldIsVerbatim: bool(item.row, "is_verbatim"),
        length: (str(item.row, "banter_text") ?? "").length,
        proposal: "check whether this text is a summary or the words as heard",
        text: str(item.row, "banter_text"),
      });
      return;
    }
    ctx.segmentByPerformance.set(oldId, segmentId);
    ctx.tally.mapped("performances", oldId);
    afterPerformance(ctx, item.row, segmentId);
    if (bool(item.row, "is_solo_hunter")) solo.push({ segmentId, setOld: item.setOld, oldId });
  });

  // References from stage talk to the work it alludes to or quotes (review list 03).
  const known = references.filter((r) => {
    if (r.toId !== undefined) return true;
    ctx.line("Stage-talk references to works not migrated", `${r.legacyId}: ${r.target}`);
    return false;
  });
  await bulk(ctx, "REFERENCE", known, async (batch) => {
    await ctx.db.reference.createMany({
      data: batch.map(({ item, id }) => ({
        id,
        fromId: item.segmentId,
        toId: item.toId as number,
        referenceKindId: ctx.list.referenceKind.get(item.kind) as number,
        legacyId: item.legacyId,
      })),
    });
  });

  // A segment that runs into a next one that does not exist (end of its set).
  const lastOfSet = new Map<number, number>();
  items.forEach((item, index) => lastOfSet.set(item.setOld, index));
  for (const index of lastOfSet.values()) {
    const item = items[index];
    if (item.kind === "performance" && bool(item.row, "segues_into")) {
      ctx.line("Segments that run into nothing", `performances:${item.row.id}: last in its set`);
    }
  }
  return solo;
}

function segmentData(ctx: Ctx, item: Item, id: number, songs: Map<number, Row>) {
  const setId = ctx.setBySet.get(item.setOld) as number;
  if (item.kind === "banter") return stageTalkData(ctx, item.part, id, setId, item.sortKey);
  if (item.kind === "added") return addedData(ctx, item.added, item.legacyId, id, setId, item.sortKey, bool(item.row, "segues_into"));
  const row = item.row;
  const song = songs.get(Number(row.song_id));
  const unknownTitle = ctx.unknownSongs.get(Number(row.song_id));
  const played =
    bool(row, "is_instrumental") ||
    (song ? bool(song, "is_instrumental") : false) ||
    (unknownTitle !== undefined && /instrumental/i.test(unknownTitle));
  // Only the performance's own flag counts (item 105). An uncertain song stays a work (list 02).
  const uncertain = bool(row, "is_uncertain");
  const fix = ctx.settings.nameFixes.segmentFixes.get(Number(row.id));
  // The extent comes from the original note, also when the reviewed list drops it (HSA-328).
  const portion = portionOf(ctx, row);
  const extent = portion !== null && extentOf(row) === "COMPLETE" ? ("PARTIAL" as const) : extentOf(row);
  return {
    id,
    setId,
    sortKey: item.sortKey,
    // A segment added after this one with `joined` takes this one's join; this one runs into it.
    joinsNext:
      bool(row, "segues_into") || (ctx.settings.nameFixes.addedSegments.get(Number(row.id)) ?? []).some((a) => a.where === "after" && a.joined)
        ? ("RUNS_INTO" as const)
        : ("STOPS" as const),
    delivery: played ? ("PLAYED" as Delivery) : null,
    // Item 121: an unknown song or instrumental has no work.
    // HSA-328: the reviewed list can name another work for the segment.
    workId: fixedWorkOf(ctx, row) ?? ctx.workBySong.get(Number(row.song_id)) ?? null,
    workCertainty: uncertain ? ("POSSIBLE" as const) : ("CONFIRMED" as const),
    // HSA-328: a reviewed extent replaces the one the old flags give.
    extent: (fix?.extent ?? extent) as Extent,
    portionNote: dropsNote(ctx, row, "public") ? null : portion,
    cutAtStart: bool(row, "is_truncated_start"),
    cutAtEnd: bool(row, "is_truncated_end"),
    hasGaps: bool(row, "has_cuts"),
    legacyId: `performances:${row.id}`,
  };
}

/** A segment added from a note (review list 18): a fragment of a song or of another's work (item 64 a). */
function addedData(ctx: Ctx, added: AddedSegment, legacyId: string, id: number, setId: number, sortKey: string, anchorRunsOn: boolean) {
  const workId = added.song !== undefined ? ctx.workBySong.get(added.song) : ctx.workByOutsideKey.get(added.work as string);
  if (workId === undefined) throw new Error(`ADDED_SEGMENTS ${legacyId}: its work was not migrated`);
  const by = added.by === undefined ? null : (ctx.personByMusician.get(added.by) ?? null);
  if (added.by !== undefined && by === null) throw new Error(`ADDED_SEGMENTS ${legacyId}: musician ${added.by} is not a person`);
  return {
    id,
    setId,
    sortKey,
    delivery: (added.delivery ?? null) as Delivery | null,
    workId,
    extent: (added.extent ?? "FRAGMENT") as Extent,
    joinsNext: (added.joined && (added.where === "before" || anchorRunsOn) ? "RUNS_INTO" : "STOPS") as "RUNS_INTO" | "STOPS",
    playedCertainty: added.playedCertainty ?? ("CONFIRMED" as const),
    deliveredById: by,
    legacyId,
  };
}

function stageTalkData(ctx: Ctx, part: StageTalkSegment, id: number, setId: number, sortKey: string) {
  const piece = part.piece;
  if (piece?.song !== undefined) {
    // A song played as a fragment, such as a tease (item 64 a): a segment of that work.
    if (!ctx.workBySong.has(piece.song)) ctx.line("Stage-talk fragments of songs not migrated", `${part.legacyId}: songs:${piece.song}`);
    return { id, setId, sortKey, delivery: "PLAYED" as Delivery, workId: ctx.workBySong.get(piece.song) ?? null, extent: "FRAGMENT" as Extent, legacyId: part.legacyId };
  }
  const speaker = piece?.speaker;
  const person = speaker === "audience" ? ctx.fixedPerson.audience : speaker ? ctx.personByMusician.get(speaker.musician) ?? null : ctx.fixedPerson.hunter;
  if (person === null) ctx.line("Stage-talk speakers that are not people", `${part.legacyId}: musicians:${typeof speaker === "object" ? speaker.musician : "?"}`);
  // A piece of another's work, recited or sung by the speaker (item 73): a segment of that work.
  const workId = piece?.work === undefined ? null : (ctx.workByOutsideKey.get(piece.work) ?? null);
  return {
    id,
    setId,
    sortKey,
    delivery: (piece?.sung ? "SUNG" : "SPOKEN") as Delivery,
    workId,
    extent: (piece?.work === undefined ? "COMPLETE" : (piece.extent ?? "FRAGMENT")) as Extent,
    // Item 128: the old text, unchanged, in the summary or the words as heard. With no fix the
    // safe default is the words as heard, and review list 03 asks which it is.
    summary: part.summary,
    wordsAsHeard: part.words,
    // Items 111, 114: stage talk is public by default, and Hunter is the speaker by default.
    wordsPublic: part.words !== null,
    deliveredById: person,
    deliveredByCertainty: typeof speaker === "object" ? speaker.certainty : ("CONFIRMED" as const),
    cutAtStart: piece?.cutAtStart ?? false,
    legacyId: part.legacyId,
  };
}

function afterPerformance(ctx: Ctx, row: Row, segmentId: number): void {
  const oldId = Number(row.id);
  const flags = ["is_aborted", "is_partial", "is_lyrical_fragment"].filter((flag) => bool(row, flag));
  if (flags.length > 1) ctx.line("Performances with several extent flags", `performances:${oldId}: ${flags.join(", ")}; the first rule won`);
  if (bool(row, "is_partial") && !bool(row, "is_aborted") && wasAborted(row)) ctx.line("Partial performances made aborted: the note says so (HSA-107, by rule)", `performances:${oldId}`);
  if (bool(row, "is_medley")) ctx.fieldDrop("performances.is_medley: derived from the joins (plan, Performance)");
  // Review list 16 is settled by rule (user, 2026-11-29): the segment is a fragment, sung and
  // played as the work usually is; only an exception noted in the reviewed list changes that.
  if (bool(row, "is_musical_fragment")) ctx.line("Musical fragments made fragments (review list 16, by rule)", `performances:${oldId}`);
  if (bool(row, "is_uncertain")) {
    ctx.propose("15-old-uncertain-flags", { segmentId, legacyId: `performances:${oldId}`, flag: "isUncertain", migratedTo: "workCertainty POSSIBLE" });
  }
  const lyrical = str(row, "lyrical_variation");
  if (lyrical) {
    ctx.note(segmentId, `Lyrical variation: ${lyrical}`, true, `performances:${oldId}:lyricalVariation`);
    ctx.line("Lyrical variations kept as notes", `performances:${oldId}`);
  }
  for (const [field, camel, isPublic] of [
    ["public_notes", "publicNotes", true],
    ["public_notes_expanded", "publicNotesExpanded", true],
    ["private_notes", "privateNotes", false],
  ] as const) {
    const text = str(row, field);
    if (!text) continue;
    // HSA-328: the reviewed list drops the whole old field: no note and no review-list row.
    if ((field === "public_notes" && dropsNote(ctx, row, "public")) || (field === "private_notes" && dropsNote(ctx, row, "private"))) {
      ctx.line("Segment notes dropped (reviewed list)", `performances:${oldId}:${camel}`);
      continue;
    }
    if (field === "public_notes" && portionOf(ctx, row) !== null) {
      ctx.line("Portion notes made the segment's portion (review list 04, by rule)", `performances:${oldId}`);
      continue;
    }
    // HSA-328: the reviewed list can publish the old private note.
    const published = isPublic || (field === "private_notes" && ctx.settings.nameFixes.segmentFixes.get(oldId)?.notePublic === true);
    ctx.note(segmentId, text, published, `performances:${oldId}:${camel}`);
    const kinds = footnoteKinds(text);
    if (kinds.length > 0) {
      ctx.propose("04-typed-footnotes", {
        segmentId,
        legacyId: `performances:${oldId}`,
        proposal: CHECK_NOTE,
        source: camel,
        kinds: kinds.join(","),
        matchedText: kinds.map((kind) => matchedText(text, kind)).join(" | "),
        text,
      });
    }
    for (const hint of noteHints(text)) {
      // The bill list is for shows; a performance note never names the bill.
      if (hint !== "bill" && !SETTLED_HINTS.has(hint)) {
        ctx.propose(HINT_LISTS[hint], { segmentId, legacyId: `performances:${oldId}`, proposal: CHECK_NOTE, source: camel, matchedText: matchedText(text, hint), text });
      }
    }
  }
}
