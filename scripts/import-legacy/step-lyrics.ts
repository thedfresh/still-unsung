import { bulk, type Ctx } from "./context.ts";
import { lyricsLookupProblems, type LyricsFile } from "./lyrics-file.ts";
import { knownPerson } from "./step-works.ts";
import { passageLabelKey } from "../../src/lib/lyrics/labels.ts";

// HSA-396: step 3b, right after the works. The book versions of the words, their passages and
// places, from the private file IMPORT_LYRICS_FILE (`lyrics-file.ts`). Each record is made like the
// other steps make theirs: an entity row first, then the record with the same ID. A mistake in
// the file stops the run; nothing is skipped. No report line quotes a wording.

const SECTION = "Lyric texts (IMPORT_LYRICS_FILE)";

/** The legacy ID of a record the file makes: its place in the file, never a title. */
const fileId = (...parts: Array<string | number>) => `lyrics-file:${parts.join(":")}`;

export async function importLyrics(ctx: Ctx): Promise<void> {
  const file = ctx.settings.lyrics ?? null;
  if (file === null) {
    ctx.line(SECTION, "Nothing imported: IMPORT_LYRICS_FILE is not set.");
    return;
  }
  const workIds = await worksByLegacyId(ctx);
  const sources = await ctx.db.source.findMany({ select: { key: true, zoteroKey: true } });
  // Each written name is resolved once: the credits reuse the ID (one report line per spelling).
  const personIds = new Map<string, number | "ambiguous" | undefined>();
  const problems = lyricsLookupProblems(file, {
    work: (legacyId) => workIds.get(legacyId),
    person: (name) => {
      if (!personIds.has(name)) {
        const known = knownPerson(ctx, name, "lyrics-file");
        personIds.set(name, known.ambiguous ? "ambiguous" : known.personId);
      }
      return personIds.get(name);
    },
    creditRole: (name) => ctx.list.creditRole.get(name),
    sourceTaken: (key, zoteroKey) => sources.some((source) => source.key === key || (zoteroKey !== undefined && source.zoteroKey === zoteroKey)),
  });
  if (problems.length > 0) throw new Error(`IMPORT_LYRICS_FILE does not match the archive:\n- ${problems.join("\n- ")}`);

  const sourceIds = await importSources(ctx, file);
  const workOf = await importWorks(ctx, file, workIds, personIds);

  // Passages: a fixed passage for each, on its work.
  const passages = file.works.flatMap((work, w) => work.passages.map((passage, p) => ({ workId: workOf[w], w, p, passage })));
  const passageIds = await bulk(ctx, "PASSAGE", passages, async (batch) => {
    await ctx.db.passage.createMany({
      data: batch.map(({ item, id }) => ({ id, workId: item.workId, kind: "FIXED" as const, label: item.passage.label, role: item.passage.role })),
    });
  });
  const passageOf = new Map<string, number>();
  passages.forEach(({ w, p, passage }, index) => {
    passageOf.set(`${w}:${passageLabelKey(passage.label)}`, passageIds[index]);
    ctx.note(passageIds[index], passage.note ?? null, false, fileId("works", w + 1, "passages", p + 1));
  });

  // Versions: words taken from a book, at a page. The wording stays private (`wordingPublic`).
  const versions = file.works.flatMap((work, w) => work.versions.map((version, v) => ({ workId: workOf[w], w, v, version })));
  const versionIds = await bulk(ctx, "VERSION", versions, async (batch) => {
    await ctx.db.version.createMany({
      data: batch.map(({ item, id }) => ({
        id,
        workId: item.workId,
        versionOf: "WORDS" as const,
        name: item.version.name,
        wordsFrom: "BOOK" as const,
        wordsSourceId: sourceIds.get(item.version.source) as number,
        wordsPlace: item.version.page ?? null,
        wordingReviewed: item.version.reviewed,
        wordingPublic: false,
        legacyId: fileId("works", item.w + 1, "versions", item.v + 1),
      })),
    });
  });

  // Places: positions 1, 2 … each starts a stanza. A null wording repeats the passage's words.
  const places = versions.flatMap(({ w, version }, index) =>
    version.places.map((place, p) => ({ versionId: versionIds[index], position: p + 1, passageId: passageOf.get(`${w}:${passageLabelKey(place.passage)}`) as number, wording: place.wording })),
  );
  await bulk(ctx, "VERSION_PASSAGE", places, async (batch) => {
    await ctx.db.versionPassage.createMany({ data: batch.map(({ item, id }) => ({ id, ...item, startsStanza: true })) });
  });

  // The default version is the one the work shows. Notes: a place's note goes on its version.
  for (const [index, { workId, w, v, version }] of versions.entries()) {
    const versionId = versionIds[index];
    if (version.default) await ctx.db.work.update({ where: { id: workId }, data: { displayVersionId: versionId } });
    ctx.note(versionId, version.note ?? null, false, fileId("works", w + 1, "versions", v + 1));
    version.places.forEach((place, p) => ctx.note(versionId, place.note ?? null, false, fileId("works", w + 1, "versions", v + 1, "places", p + 1)));
  }

  const created = file.works.filter(({ work }) => "new" in work).length;
  ctx.line(SECTION, `Works matched: ${file.works.length - created}`);
  ctx.line(SECTION, `Works created: ${created}`);
  ctx.line(SECTION, `Versions: ${versions.length}`);
  ctx.line(SECTION, `Passages: ${passages.length}`);
  ctx.line(SECTION, `Places: ${places.length}`);
}

/** Every work with a legacy ID, by that ID. */
async function worksByLegacyId(ctx: Ctx): Promise<Map<string, number>> {
  const works = await ctx.db.work.findMany({ where: { legacyId: { not: null } }, select: { id: true, legacyId: true } });
  return new Map(works.map((work) => [work.legacyId as string, work.id]));
}

/** Each book of the file becomes a source, of the kind "book". Returns the source ID by key. */
async function importSources(ctx: Ctx, file: LyricsFile): Promise<Map<string, number>> {
  const sourceKindId = ctx.list.sourceKind.get("book") ?? null;
  const rows = file.sources.map((source) => ({ key: source.key, title: source.title, dateYear: source.year, zoteroKey: source.zoteroKey ?? null, sourceKindId }));
  const ids = await bulk(ctx, "SOURCE", rows, (batch) => ctx.db.source.createMany({ data: batch.map(({ item, id }) => ({ id, ...item })) }));
  return new Map(file.sources.map((source, index) => [source.key, ids[index]]));
}

/** The work of each entry, in file order: the matched one, or a new song work with its credits. */
async function importWorks(ctx: Ctx, file: LyricsFile, workIds: Map<string, number>, personIds: Map<string, number | "ambiguous" | undefined>): Promise<number[]> {
  const fresh = file.works.flatMap(({ work }, w) => ("new" in work ? [{ w, work: work.new }] : []));
  const freshIds = await bulk(ctx, "WORK", fresh, async (batch) => {
    await ctx.db.work.createMany({
      data: batch.map(({ item, id }) => ({ id, title: item.work.title, workKindId: ctx.list.workKind.get("song") as number, legacyId: fileId("works", item.w + 1) })),
    });
  });
  const madeFor = new Map(fresh.map(({ w }, index) => [w, freshIds[index]]));
  // Each person and role was checked before anything was written. The position counts within a role.
  const credits = fresh.flatMap(({ w, work }) =>
    work.credits.map((credit, n) => ({
      workId: madeFor.get(w) as number,
      personId: personIds.get(credit.person) as number,
      roleId: ctx.list.creditRole.get(credit.role) as number,
      position: work.credits.slice(0, n).filter((other) => other.role === credit.role).length,
      legacyId: fileId("works", w + 1, "credits", n + 1),
    })),
  );
  await bulk(ctx, "CREDIT", credits, async (batch) => {
    await ctx.db.credit.createMany({ data: batch.map(({ item, id }) => ({ id, ...item, kind: "ATTRIBUTED" as const, certainty: "CONFIRMED" as const })) });
  });
  return file.works.map(({ work, note }, w) => {
    const workId = "legacyId" in work ? (workIds.get(work.legacyId) as number) : (madeFor.get(w) as number);
    ctx.note(workId, note ?? null, false, fileId("works", w + 1));
    if ("new" in work) ctx.note(workId, work.new.note ?? null, false, fileId("works", w + 1, "new"));
    return workId;
  });
}
