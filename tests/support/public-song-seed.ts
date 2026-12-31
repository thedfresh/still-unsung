import { randomBytes } from "node:crypto";
import { query } from "./auth-fixtures";
import { addNote, addSegment, addSet, entity, listValue, row, showTypeId } from "./show-builder";

/**
 * Invented works and shows for the song page tests (HSA-252), written with plain SQL so the
 * database tests and the browser tests share it. Names carry a random suffix, so parallel tests
 * never collide. Synthetic data only.
 *
 * The main song is played at seven shows, in date order:
 * 1. complete, with a reprise: counted (the first time);
 * 2. not played (the opener is): a counted show of the gap;
 * 3. a fragment only: not counted for the song; the show counts for the gap (the opener is complete);
 * 4. partial: counted (the last time), with a gap of 2;
 * 5. in a soundcheck only: not counted;
 * 6. a private show: not counted;
 * 7. a recording played on air: not counted.
 */
export interface PublicSongFixture {
  tag: string;
  slugs: { main: string; opener: string; suite: string; never: string; part: string };
  titles: { main: string; opener: string; closer: string; never: string; suite: string; part: string; sometimes: string };
  showSlugs: string[];
  /** The main song's segment at the first show: the performance links to it. */
  firstSegmentId: number;
  /** Text the main song's page must show. The versions are in the read, not on the page (HSA-664). */
  visible: string[];
  /** Text that must never appear in any public read or page. */
  secret: string[];
}

async function named(kind: "PERSON" | "SOURCE", name: string, isPublic = true, extra: { kindId?: number } = {}): Promise<number> {
  const id = await entity(kind, isPublic);
  if (kind === "PERSON") await row("people", ["id", "name", "key"], [id, name, `person-${id}`]);
  else await row("sources", ["id", "key", "title", "sourceKindId", "dateYear"], [id, `key-${id}`, name, extra.kindId ?? null, 1974]);
  return id;
}

interface Lists {
  workKindId: number;
  mainSet: number;
  soundcheck: number;
}

async function work(lists: Lists, title: string, slug: string | null, over: { isPublic?: boolean; other?: string[]; shown?: string[]; match?: string[]; suite?: boolean } = {}) {
  const id = await entity("WORK", over.isPublic ?? true);
  await row(
    "works",
    ["id", "title", "slug", "workKindId", "otherNames", "shownOtherNames", "matchSpellings", "suiteStructure"],
    [id, title, slug, lists.workKindId, over.other ?? [], over.shown ?? [], over.match ?? [], over.suite ? "FIXED" : null],
  );
  return id;
}

async function show(lists: Lists, slug: string, month: number, songs: { workId: number; extent?: string; delivery?: string; soundcheck?: boolean; isPublic?: boolean }[], over: { isPublic?: boolean; place?: string } = {}) {
  const showId = await entity("SHOW", over.isPublic ?? true);
  await row("shows", ["id", "slug", "dateYear", "dateMonth", "dateDay", "showTypeId"], [showId, slug, 1978, month, 1, await showTypeId()]);
  const sets = new Map<number, number>();
  const ids: number[] = [];
  for (const [i, song] of songs.entries()) {
    const typeId = song.soundcheck ? lists.soundcheck : lists.mainSet;
    if (!sets.has(typeId)) sets.set(typeId, await addSet(showId, typeId, sets.size + 1));
    ids.push(await addSegment(sets.get(typeId)!, String.fromCharCode(97 + i), song));
  }
  return ids;
}

export async function seedPublicSongs(): Promise<PublicSongFixture> {
  const tag = randomBytes(4).toString("hex");
  const lists: Lists = {
    workKindId: await row("work_kinds", ["name", "tickedByDefault"], [`song ${tag}`, true], false),
    mainSet: await row("set_types", ["name", "displayName"], [`set ${tag}`, ""], false),
    soundcheck: await row("set_types", ["name", "displayName", "includeInStats"], [`soundcheck ${tag}`, "Soundcheck", false], false),
  };
  const t = {
    main: `Main Song ${tag}`,
    opener: `Opener Song ${tag}`,
    closer: `Closer Song ${tag}`,
    never: `Never Song ${tag}`,
    suite: `The Suite ${tag}`,
    part: `Part Two ${tag}`,
    sometimes: `Sometimes Part ${tag}`,
  };
  const secret = {
    match: `MATCH-SPELLING-${tag}`,
    hiddenOther: `HIDDEN-OTHER-NAME-${tag}`,
    work: `PRIVATE-WORK-${tag}`,
    wording: `VERSION-WORDING-${tag}`,
    variantWording: `VARIANT-WORDING-${tag}`,
    version: `PRIVATE-VERSION-${tag}`,
    person: `PRIVATE-PERSON-${tag}`,
    note: `PRIVATE-NOTE-${tag}`,
    source: `PRIVATE-SOURCE-${tag}`,
    passage: `PASSAGE-LABEL-${tag}`,
  };
  const slugs = { main: `main-song-${tag}`, opener: `opener-song-${tag}`, suite: `the-suite-${tag}`, never: `never-song-${tag}`, part: `part-two-${tag}` };
  const shown = `Shown Name ${tag}`;
  const main = await work(lists, t.main, slugs.main, { other: [shown, secret.hiddenOther], shown: [shown], match: [secret.match] });
  const opener = await work(lists, t.opener, slugs.opener);
  const closer = await work(lists, t.closer, null);
  const hidden = await work(lists, secret.work, `private-${tag}`, { isPublic: false });
  await work(lists, t.never, slugs.never);
  const suite = await work(lists, t.suite, slugs.suite, { suite: true });
  const part = await work(lists, t.part, slugs.part);
  const sometimes = await work(lists, t.sometimes, null);

  const showSlugs = [1, 2, 3, 4, 5, 6, 7].map((n) => `1978-0${n}-01-song-test-${tag}`);
  const [, , , firstSegmentId] = await show(lists, showSlugs[0], 1, [
    { workId: opener },
    { workId: hidden },
    { workId: hidden, isPublic: false },
    { workId: main },
    { workId: main },
    { workId: closer },
  ]);
  await show(lists, showSlugs[1], 2, [{ workId: opener }]);
  await show(lists, showSlugs[2], 3, [{ workId: opener }, { workId: main, extent: "FRAGMENT" }]);
  await show(lists, showSlugs[3], 4, [{ workId: main, extent: "PARTIAL" }, { workId: opener }]);
  await show(lists, showSlugs[4], 5, [{ workId: main, soundcheck: true }, { workId: opener }]);
  await show(lists, showSlugs[5], 6, [{ workId: main }], { isPublic: false });
  await show(lists, showSlugs[6], 7, [{ workId: main, delivery: "RECORDING_PLAYED" }]);

  // Credits: attributed words and music; the printed credit differs; a private person's credit hides.
  const words = await listValue("credit_roles", "name", `words ${tag}`);
  const music = await listValue("credit_roles", "name", `music ${tag}`);
  const writer = await named("PERSON", `Writer ${tag}`);
  const player = await named("PERSON", `Player ${tag}`);
  const credit = async (personId: number, roleId: number, kind: string, certainty = "CONFIRMED") =>
    row("credits", ["id", "workId", "personId", "roleId", "kind", "certainty"], [await entity("CREDIT"), main, personId, roleId, kind, certainty]);
  await credit(writer, words, "ATTRIBUTED");
  await credit(player, music, "ATTRIBUTED", "PROBABLE");
  await credit(writer, words, "AS_CREDITED");
  await credit(player, words, "AS_CREDITED");
  await credit(await named("PERSON", secret.person, false), music, "ATTRIBUTED");
  await row("work_singers", ["id", "workId", "personId"], [await entity("WORK_SINGER"), main, await named("PERSON", `Singer ${tag}`)]);
  await addNote(`Public song note ${tag}`, true, main);
  await addNote(secret.note, false, main);

  // A version with private wording and a variant; a private version.
  const versionId = await entity("VERSION");
  await row("versions", ["id", "workId", "name", "versionOf", "wordingPublic"], [versionId, main, `Studio Version ${tag}`, "WORDS", false]);
  await query(`UPDATE works SET "displayVersionId" = $1 WHERE id = $2`, [versionId, main]);
  const passageId = await entity("PASSAGE");
  await row("passages", ["id", "workId", "label"], [passageId, main, secret.passage]);
  await row("version_passages", ["id", "versionId", "position", "passageId", "wording"], [await entity("VERSION_PASSAGE"), versionId, 1, passageId, secret.wording]);
  const variantId = await entity("VARIANT");
  await row("variants", ["id", "versionId", "name"], [variantId, versionId, `Late Variant ${tag}`]);
  await row("variant_passages", ["id", "variantId", "passageId", "change", "wording"], [await entity("VARIANT_PASSAGE"), variantId, passageId, "CHANGED", secret.variantWording]);
  await row("versions", ["id", "workId", "name"], [await entity("VERSION", false), main, secret.version]);

  // The album it is on, a private source, a book that writes about it, an outside link.
  const albumKind = await listValue("source_kinds", "name", "album");
  const album = await named("SOURCE", `Test Album ${tag}`, true, { kindId: albumKind });
  await row("source_works", ["id", "sourceId", "workId", "versionId", "place"], [await entity("SOURCE_WORK"), album, main, versionId, "track 3"]);
  const hiddenSource = await named("SOURCE", secret.source, false, { kindId: albumKind });
  await row("source_works", ["id", "sourceId", "workId"], [await entity("SOURCE_WORK"), hiddenSource, main]);
  const book = await named("SOURCE", `Test Book ${tag}`);
  const about = await listValue("reference_kinds", "name", `about ${tag}`);
  await row("references", ["id", "fromId", "toId", "referenceKindId"], [await entity("REFERENCE"), book, main, about]);
  const linkSystem = await listValue("link_systems", "name", `Test Wiki ${tag}`, { purpose: "IDENTIFY", urlTemplate: "https://example.test/wiki/{value}" });
  await query(`INSERT INTO external_ids ("entityId", "linkSystemId", value, "updatedAt") VALUES ($1, $2, $3, now())`, [main, linkSystem, `main-${tag}`]);
  // A page to read the words on (purpose READ, like Whitegum): shown under the title.
  const lyricsSystem = await listValue("link_systems", "name", `Lyrics Site ${tag}`, { purpose: "READ", urlTemplate: "https://lyrics.example.test/{value}" });
  await query(`INSERT INTO external_ids ("entityId", "linkSystemId", value, "updatedAt") VALUES ($1, $2, $3, now())`, [main, lyricsSystem, `main-${tag}`]);

  // The suite: an official order (the main song, part two) and a work also part of it at times.
  await row("suite_parts", ["id", "suiteWorkId", "partWorkId", "position"], [await entity("SUITE_PART"), suite, main, 1]);
  await row("suite_parts", ["id", "suiteWorkId", "partWorkId", "position"], [await entity("SUITE_PART"), suite, part, 2]);
  await query(`INSERT INTO reference_kinds (name, "ruleKey") VALUES ('part of', 'part-of') ON CONFLICT DO NOTHING`);
  const partOf = (await query<{ id: number }>(`SELECT id FROM reference_kinds WHERE "ruleKey" = 'part-of'`))[0].id;
  await row("references", ["id", "fromId", "toId", "referenceKindId"], [await entity("REFERENCE"), sometimes, suite, partOf]);

  return {
    tag,
    slugs,
    titles: t,
    showSlugs,
    firstSegmentId,
    visible: [t.main, shown, `Writer ${tag}`, `Player ${tag}`, `Singer ${tag}`, `Public song note ${tag}`, `Test Album ${tag}`, `Test Book ${tag}`, t.opener, t.closer, t.suite],
    secret: Object.values(secret),
  };
}

/** A song with many rows (HSA-677): its page has the key facts, the two tabs and the filter row. */
export interface ManyRowsSong {
  slug: string;
  title: string;
  /** Its seven shows, one a month of 1990, in date order: played at 1, 2, 4 and 7; a fragment at 3; a quote inside another song at 5; at 6 a play and a fragment. */
  showSlugs: string[];
  /** The band of shows 1 to 4, and the place of shows 3 to 6, as the pickers name them. */
  band: string;
  place: string;
}

/** Seed a song played at five shows, a fragment at one more and a quote at another. */
export async function seedSongWithManyRows(tag: string): Promise<ManyRowsSong> {
  const lists: Lists = { workKindId: await listValue("work_kinds", "name", `song ${tag}`, { tickedByDefault: true }), mainSet: await listValue("set_types", "name", `set ${tag}`, { displayName: "" }), soundcheck: 0 };
  const title = `Many Song ${tag}`;
  const slug = `many-song-${tag}`;
  const many = await work(lists, title, slug);
  const host = await work(lists, `Host Song ${tag}`, `host-song-${tag}`);
  const showSlugs = [1, 2, 3, 4, 5, 6, 7].map((n) => `1990-0${n}-01-many-${tag}`);
  const songs = [[{ workId: many }], [{ workId: many }], [{ workId: host }, { workId: many, extent: "FRAGMENT" }], [{ workId: many }], [{ workId: host }], [{ workId: many, extent: "FRAGMENT" }, { workId: many }], [{ workId: many }]];
  const segments: number[][] = [];
  for (const [i, played] of songs.entries()) segments.push(await show(lists, showSlugs[i], i + 1, played));
  await query(`UPDATE shows SET "dateYear" = 1990 WHERE slug = ANY($1)`, [showSlugs]);
  const quotes = await listValue("reference_kinds", "name", "quotes", { ruleKey: "quotes" });
  await row("references", ["id", "fromId", "toId", "referenceKindId"], [await entity("REFERENCE"), segments[4][0], many, quotes]);
  const band = `many-band-${tag}`;
  const bandId = await entity("BAND");
  await row("bands", ["id", "name", "slug"], [bandId, `Many Band ${tag}`, band]);
  await query(`UPDATE shows SET "bandId" = $1 WHERE slug = ANY($2)`, [bandId, showSlugs.slice(0, 4)]);
  const place = `many-hall-${tag}`;
  const placeId = await entity("PLACE");
  await row("places", ["id", "placeKindId", "slug"], [placeId, await listValue("place_kinds", "name", "hall"), place]);
  await row("place_names", ["id", "placeId", "name", "position"], [await entity("PLACE_NAME"), placeId, `Many Hall ${tag}`, 1]);
  await query(`UPDATE shows SET "placeId" = $1 WHERE slug = ANY($2)`, [placeId, showSlugs.slice(2, 6)]);
  return { slug, title, showSlugs, band: `band:${band}`, place };
}
