import { randomBytes } from "node:crypto";
import { query } from "./auth-fixtures";
import { showTypeId } from "./show-builder";

/**
 * One invented show for the public page tests, written with plain SQL (Playwright cannot load the
 * Prisma client). It has fragments, a tease, a portion, a segue chain, a talk segment, a suite,
 * and private records of every kind the public layer must hide. Names carry a random suffix, so
 * parallel tests never collide. Synthetic data only.
 */
export interface PublicShowFixture {
  showId: number;
  slug: string;
  /** Text that must appear on the page (the Show view, at every address). */
  visible: string[];
  /** Text that must never appear in any HTML of the page. */
  secret: string[];
  /** Text that the Verbose view adds: it must appear at `?view=verbose`. */
  detailsVisible: string[];
  /** The public words as heard of a talk: the Stage talk section shows them. */
  talkWords: string;
  /** Text that the Sources view adds: it must appear at `?view=sources`. */
  sourcesVisible: string[];
  /** The passage codes in the data: no view may print them. */
  passageCodes: string[];
  workTitles: { alpha: string; beta: string; gamma: string; delta: string; tease: string };
  /** The invented people around Alpha: its guest singer (a lead vocal entry), its guest player and a guest of the whole show. */
  people: { singer: string; songGuest: string; showGuest: string; doubtGuest: string; member: string; instrument: string };
}

async function entity(kind: string, isPublic = true): Promise<number> {
  const rows = await query<{ id: number }>(
    `INSERT INTO entities (kind, "isPublic") VALUES ($1::"EntityKind", $2) RETURNING id`,
    [kind, isPublic],
  );
  return rows[0].id;
}

async function row(table: string, columns: string[], values: unknown[]): Promise<number> {
  const names = columns.map((c) => `"${c}"`).join(", ");
  const marks = values.map((_, i) => `$${i + 1}`).join(", ");
  return (await query<{ id: number }>(`INSERT INTO ${table} (${names}) VALUES (${marks}) RETURNING id`, values))[0].id;
}

async function note(body: string, isPublic: boolean, entityId: number): Promise<void> {
  const id = (await query<{ id: number }>(`INSERT INTO notes (body, "isPublic", "updatedAt") VALUES ($1, $2, now()) RETURNING id`, [body, isPublic]))[0].id;
  await query(`INSERT INTO note_attachments ("noteId", "entityId") VALUES ($1, $2)`, [id, entityId]);
}

interface SegmentInput {
  setId: number;
  key: string;
  workId?: number | null;
  joins?: "STOPS" | "RUNS_INTO";
  delivery?: string | null;
  extent?: string;
  portionNote?: string | null;
  summary?: string | null;
  wordsAsHeard?: string | null;
  isPublic?: boolean;
}

async function segment(input: SegmentInput): Promise<number> {
  const id = await entity("SEGMENT", input.isPublic ?? true);
  // Talk is flagged for the Complete view, as the migration flags all stored talk (item 216).
  await query(
    `INSERT INTO segments (id, "setId", "sortKey", "workId", "joinsNext", delivery, extent, "portionNote", summary, "wordsAsHeard", "onShowPage", "updatedAt")
     VALUES ($1, $2, $3, $4, $5::"Join", $6::"Delivery", $7::"Extent", $8, $9, $10, COALESCE($6::"Delivery" = 'SPOKEN', false), now())`,
    [
      id,
      input.setId,
      input.key,
      input.workId ?? null,
      input.joins ?? "STOPS",
      input.delivery ?? null,
      input.extent ?? "COMPLETE",
      input.portionNote ?? null,
      input.summary ?? null,
      input.wordsAsHeard ?? null,
    ],
  );
  return id;
}

export async function seedPublicShow(): Promise<PublicShowFixture> {
  const tag = randomBytes(4).toString("hex");
  const titles = {
    alpha: `Alpha ${tag}`,
    beta: `Beta ${tag}`,
    gamma: `Gamma ${tag}`,
    delta: `Delta ${tag}`,
    tease: `Tease ${tag}`,
  };
  const secret = {
    work: `PRIVATE-WORK-${tag}`,
    words: `WORDS-AS-HEARD-${tag}`,
    note: `PRIVATE-NOTE-${tag}`,
    excerpt: `CITATION-EXCERPT-${tag}`,
    legacy: `LEGACY-SECRET-${tag}`,
    talk: `PRIVATE-TALK-${tag}`,
    child: `PRIVATE-CHILD-${tag}`,
    set: `PRIVATE-SET-TITLE-${tag}`,
    recording: `PRIVATE-RECORDING-${tag}`,
    person: `PRIVATE-PERSON-${tag}`,
    group: `PRIVATE-GROUP-${tag}`,
    sourceKind: `PRIVATE-SOURCE-KIND-${tag}`,
    aboutSource: `PRIVATE-ABOUT-SOURCE-${tag}`,
    mention: `PRIVATE-MENTION-${tag}`,
  };
  const placeName = `Test Radio ${tag}`;
  const slug = `1980-11-14-test-${tag}`;
  const talkSummary = `A talk about the weather ${tag}.`;
  const showNote = `Public show note ${tag}`;
  const segmentNote = `Public segment note ${tag}`;
  const portion = `last verse only ${tag}`;
  const opener = `Test Opener ${tag}`;
  const billedAs = `Billed as Test Show ${tag}`;

  const workKindId = await row("work_kinds", ["name", "tickedByDefault"], [`kind ${tag}`, true]);
  const setTypeId = await row("set_types", ["name", "displayName"], [`first ${tag}`, `First set ${tag}`]);
  const encoreTypeId = await row("set_types", ["name", "displayName"], [`encore ${tag}`, `Encore ${tag}`]);
  const linkSystemId = await query<{ id: number }>(
    `INSERT INTO link_systems (name, purpose, "urlTemplate") VALUES ($1, 'LISTEN'::"LinkPurpose", 'https://example.test/details/{value}') RETURNING id`,
    [`Test Archive ${tag}`],
  ).then((rows) => rows[0].id);
  const recordingText = `SBD ${tag}`;
  const recordingTypeId = await row("recording_types", ["name"], [recordingText]);

  const work = async (title: string, isPublic = true) => {
    const id = await entity("WORK", isPublic);
    await row("works", ["id", "title", "workKindId", "updatedAt"], [id, title, workKindId, new Date()]);
    return id;
  };
  const [alpha, beta, gamma, delta, tease, hidden] = await Promise.all([
    work(titles.alpha),
    work(titles.beta),
    work(titles.gamma),
    work(titles.delta),
    work(titles.tease),
    work(secret.work, false),
  ]);

  const placeId = await entity("PLACE");
  await query(`INSERT INTO places (id, "updatedAt") VALUES ($1, now())`, [placeId]);
  const placeNameId = await entity("PLACE_NAME");
  await row("place_names", ["id", "placeId", "name", "position", "updatedAt"], [placeNameId, placeId, placeName, 1, new Date()]);
  const bandId = await entity("BAND");
  await row("bands", ["id", "name", "slug", "updatedAt"], [bandId, `Test Band ${tag}`, `test-band-${tag}`, new Date()]);
  const openerId = await entity("BAND");
  await row("bands", ["id", "name", "updatedAt"], [openerId, opener, new Date()]);

  const showId = await entity("SHOW");
  await query(
    `INSERT INTO shows (id, slug, "dateYear", "dateMonth", "dateDay", "placeId", "placeNameId", "bandId", "billedAs", "legacyData", "showTypeId", "updatedAt")
     VALUES ($1, $2, 1980, 11, 14, $3, $4, $5, $6, $7::jsonb, $8, now())`,
    [showId, slug, placeId, placeNameId, bandId, billedAs, JSON.stringify({ secret: secret.legacy }), await showTypeId()],
  );
  const billId = await entity("BILL_ENTRY");
  await row("bill_entries", ["id", "showId", "actBandId", "role", "position", "updatedAt"], [billId, showId, openerId, "OPENER", 1, new Date()]);
  await note(showNote, true, showId);
  await note(secret.note, false, showId);

  const setOne = await entity("SET");
  await row("sets", ["id", "showId", "position", "setTypeId", "updatedAt"], [setOne, showId, 1, setTypeId, new Date()]);
  const encore = await entity("SET");
  await row("sets", ["id", "showId", "position", "setTypeId", "updatedAt"], [encore, showId, 2, encoreTypeId, new Date()]);
  // A private set: its title and its segments must not appear.
  const hiddenSet = await entity("SET", false);
  await row("sets", ["id", "showId", "position", "setTypeId", "updatedAt"], [hiddenSet, showId, 3, setTypeId, new Date()]);
  await segment({ setId: hiddenSet, key: "a", workId: hidden, summary: secret.set });

  // Set one: Alpha > (private segment) > Beta (fragment, a tease), Gamma (partial), a talk, a suite.
  const alphaId = await segment({ setId: setOne, key: "a", workId: alpha, joins: "RUNS_INTO", wordsAsHeard: secret.words });
  await note(segmentNote, true, alphaId);
  await note(secret.note, false, alphaId);
  const sourceId = await entity("SOURCE");
  await row("sources", ["id", "key", "title", "updatedAt"], [sourceId, `key-${tag}`, `Test Notebook ${tag}`, new Date()]);
  await query(
    `INSERT INTO citations ("entityId", "sourceId", aspect, excerpt, "updatedAt") VALUES ($1, $2, 'SEGMENT_IDENTIFICATION'::"CitationAspect", $3, now())`,
    [alphaId, sourceId, secret.excerpt],
  );
  await segment({ setId: setOne, key: "b", workId: hidden, joins: "RUNS_INTO", isPublic: false });
  await segment({ setId: setOne, key: "c", workId: tease, extent: "FRAGMENT", joins: "STOPS" });
  await segment({ setId: setOne, key: "d", workId: gamma, extent: "PARTIAL", portionNote: portion, joins: "RUNS_INTO" });
  await segment({ setId: setOne, key: "e", workId: delta, delivery: "SUNG_A_CAPPELLA" });
  const talkId = await segment({ setId: setOne, key: "f", delivery: "SPOKEN", summary: talkSummary });
  await segment({ setId: setOne, key: "g", delivery: "SPOKEN", summary: secret.talk, isPublic: false });
  // A segment with a private work: the page shows no title for it.
  await segment({ setId: setOne, key: "h", workId: hidden });
  // A suite is a flat run of joined segments (item 148); one of its parts is private.
  await segment({ setId: setOne, key: "i", workId: beta, joins: "RUNS_INTO" });
  await segment({ setId: setOne, key: "j", workId: delta, joins: "RUNS_INTO" });
  await segment({ setId: setOne, key: "k", workId: gamma, isPublic: false, summary: secret.child });

  await segment({ setId: encore, key: "a", workId: beta });
  // A talk with public words as heard: the Show view's Stage talk section shows them in a span (HSA-377).
  const talkWords = `Public talk words ${tag}`;
  const wordsTalk = await segment({ setId: encore, key: "e", delivery: "SPOKEN", wordsAsHeard: talkWords });
  await query(`UPDATE segments SET "wordsPublic" = true WHERE id = $1`, [wordsTalk]);

  const recording = await entity("RECORDING");
  await row("recordings", ["id", "showId", "recordingTypeId", "lengthMinutes", "source", "updatedAt"], [recording, showId, recordingTypeId, 92, `Invented source ${tag}`, new Date()]);
  await query(`INSERT INTO external_ids ("entityId", "linkSystemId", value, "updatedAt") VALUES ($1, $2, $3, now())`, [recording, linkSystemId, `test-${tag}`]);
  const hiddenRecording = await entity("RECORDING", false);
  const hiddenTypeId = await row("recording_types", ["name"], [secret.recording]);
  await row("recordings", ["id", "showId", "recordingTypeId", "updatedAt"], [hiddenRecording, showId, hiddenTypeId, new Date()]);

  await query(
    `INSERT INTO citations ("entityId", "recordingId", "contributorId", aspect, "updatedAt") VALUES ($1, $2, $3, 'SHOW_SETLIST'::"CitationAspect", now())`,
    [showId, recording, await person(`Listener ${tag}`)],
  );
  const more = await seedAroundTheSetlist({ tag, secret, showId, bandId, alphaId, gamma });
  const forDetails = await seedDetails({ tag, workKindId, alpha, beta, delta, alphaId, talkId, encore });
  const forSources = await seedSources({ tag, showId, billId, alphaId, talkId, recording, encore, workKindId, parts: [gamma, delta, hidden] });

  return {
    detailsVisible: forDetails.visible,
    talkWords,
    sourcesVisible: forSources.visible,
    passageCodes: forDetails.codes,
    showId,
    slug,
    visible: [
      titles.alpha,
      titles.beta,
      titles.gamma,
      titles.delta,
      titles.tease,
      segmentNote,
      portion,
      talkSummary,
      showNote,
      placeName,
      opener,
      billedAs,
      recordingText,
      `${recordingText} recording, listened`,
      ...more.visible,
    ],
    secret: [...Object.values(secret), ...forDetails.secret, ...forSources.secret],
    workTitles: titles,
    people: more.people,
  };
}

interface DetailsInput {
  tag: string;
  workKindId: number;
  alpha: number;
  beta: number;
  delta: number;
  alphaId: number;
  talkId: number;
  encore: number;
}

/**
 * The records only the Details view shows: passages (two with code labels), a version that is not
 * the usual one, a variant, a lyric change, a motif, a scoped harmony, references from a song and
 * from the talk, and an improvised piece with a woven song. Each kind of private text has a twin
 * that must stay hidden: the usual version's wording, a rendition's words and words as heard.
 */
async function seedDetails(input: DetailsInput): Promise<{ visible: string[]; secret: string[]; codes: string[] }> {
  const { tag, alpha, alphaId } = input;
  const secret = {
    usualWording: `USUAL-VERSION-WORDING-${tag}`,
    renditionWords: `RENDITION-WORDS-${tag}`,
    stretchWords: `STRETCH-WORDS-AS-HEARD-${tag}`,
    refTarget: `PRIVATE-REFERENCE-TARGET-${tag}`,
    variant: `PRIVATE-VARIANT-${tag}`,
  };
  const passage = async (workId: number, label: string, role: string | null, kind = "FIXED") => {
    const id = await entity("PASSAGE");
    await query(
      `INSERT INTO passages (id, "workId", label, role, kind, "motifKey", "updatedAt") VALUES ($1, $2, $3, $4::"PassageRole", $5::"PassageKind", $6, now())`,
      [id, workId, label, role, kind, kind === "MOTIF" ? label : null],
    );
    return id;
  };
  const version = async (name: string, wordingPublic: boolean) => {
    const id = await entity("VERSION");
    await row("versions", ["id", "workId", "name", "wordingPublic", "updatedAt"], [id, alpha, name, wordingPublic, new Date()]);
    return id;
  };
  const versionPassage = async (versionId: number, position: number, passageId: number, wording: string) => {
    const id = await entity("VERSION_PASSAGE");
    await row("version_passages", ["id", "versionId", "position", "passageId", "wording", "updatedAt"], [id, versionId, position, passageId, wording, new Date()]);
  };
  const portion = async (segmentId: number, position: number, passageId: number) => {
    const id = await entity("PORTION_ENTRY");
    await row("portion_entries", ["id", "segmentId", "position", "passageId", "updatedAt"], [id, segmentId, position, passageId, new Date()]);
    return id;
  };
  const appearance = async (segmentId: number, passageId: number) => {
    const id = await entity("APPEARANCE");
    await row("appearances", ["id", "segmentId", "passageId"], [id, segmentId, passageId]);
  };
  const quotesKind = await row("reference_kinds", ["name"], [`quotes ${tag}`]);
  const mentionsKind = await row("reference_kinds", ["name"], [`mentions ${tag}`]);
  const refer = async (fromId: number, toId: number, kindId: number) => {
    const id = await entity("REFERENCE");
    await row(`"references"`, ["id", "fromId", "toId", "referenceKindId", "updatedAt"], [id, fromId, toId, kindId, new Date()]);
  };

  // Alpha: verse "V3" (named by the shown version's wording), chorus "CH", a verse with words.
  const v3 = await passage(alpha, "V3", "VERSE");
  const chorus = await passage(alpha, "CH", "CHORUS");
  const openingWords = `Down by the test river ${tag}`;
  const second = await passage(alpha, openingWords, "VERSE");
  const motif = `lantern ${tag}`;
  const lantern = await passage(alpha, motif, null, "MOTIF");
  const usual = await version(`Usual version ${tag}`, false);
  await versionPassage(usual, 1, v3, secret.usualWording);
  await query(`UPDATE works SET "displayVersionId" = $2 WHERE id = $1`, [alpha, usual]);
  const liveName = `Live version ${tag}`;
  const live = await version(liveName, true);
  const shownLine = `Shown first line ${tag}`;
  await versionPassage(live, 1, v3, `${shownLine}\nsecond line`);
  await query(`UPDATE segments SET "wordsVersionId" = $2 WHERE id = $1`, [alphaId, live]);

  await portion(alphaId, 1, v3);
  await portion(alphaId, 2, chorus);
  const changed = await portion(alphaId, 3, second);
  await portion(alphaId, 4, chorus);
  const description = `sings a new last line ${tag}`;
  const renditionId = await entity("RENDITION");
  await query(
    `INSERT INTO renditions (id, "segmentId", "passageId", "portionEntryId", change, description, wording, "updatedAt") VALUES ($1, $2, $3, $4, 'CHANGED'::"PassageChange", $5, $6, now())`,
    [renditionId, alphaId, second, changed, description, secret.renditionWords],
  );
  const variantName = `Long ending ${tag}`;
  const variant = async (name: string, isPublic: boolean) => {
    const id = await entity("VARIANT", isPublic);
    await row("variants", ["id", "versionId", "name", "updatedAt"], [id, live, name, new Date()]);
    const link = await entity("SEGMENT_VARIANT");
    await row("segment_variants", ["id", "segmentId", "variantId"], [link, alphaId, id]);
  };
  await variant(variantName, true);
  await variant(secret.variant, false);
  await appearance(alphaId, lantern);
  const harmony = `Harmony Singer ${tag}`;
  const vocalId = await entity("VOCAL_ENTRY");
  await row("vocal_entries", ["id", "segmentId", "personId", "role", "passageId", "updatedAt"], [vocalId, alphaId, await person(harmony), "HARMONY", chorus, new Date()]);
  await refer(alphaId, input.delta, quotesKind);
  await refer(alphaId, await person(secret.refTarget, false), mentionsKind);

  // The talk names a person.
  const named = `Named Person ${tag}`;
  await refer(input.talkId, await person(named), mentionsKind);

  // An improvised piece in the encore: a sung stretch, Beta woven through, a spoken stretch.
  const pieceTitle = `Freedom Piece ${tag}`;
  const pieceWork = await entity("WORK");
  await row("works", ["id", "title", "workKindId", "updatedAt"], [pieceWork, pieceTitle, input.workKindId, new Date()]);
  // One run of joined segments (item 148: no container), after the encore's first song.
  const stretchSummary = `He sings of leaving town ${tag}.`;
  const sung = await segment({ setId: input.encore, key: "b", workId: pieceWork, delivery: "SUNG", summary: stretchSummary, wordsAsHeard: secret.stretchWords, joins: "RUNS_INTO" });
  const blackbird = `blackbird ${tag}`;
  await appearance(sung, await passage(pieceWork, blackbird, null, "MOTIF"));
  const woven = await segment({ setId: input.encore, key: "c", workId: input.beta, extent: "PARTIAL", joins: "RUNS_INTO" });
  const betaOpening = `When the test tide comes ${tag}`;
  await portion(woven, 1, await passage(input.beta, betaOpening, "VERSE"));
  const spoken = await segment({ setId: input.encore, key: "d", workId: pieceWork, delivery: "SPOKEN" });
  const publicWords = `Public stretch words ${tag}`;
  await query(`UPDATE segments SET "wordsAsHeard" = $2, "wordsPublic" = true WHERE id = $1`, [spoken, publicWords]);
  const stretchName = `Stretch Person ${tag}`;
  await refer(spoken, await person(stretchName), mentionsKind);

  return {
    visible: [
      `words: ${liveName}`,
      shownLine,
      openingWords,
      description,
      variantName,
      motif,
      `${harmony}, harmony (chorus)`,
      `quotes ${tag} Delta ${tag}`,
      named,
      `Improvised, with Beta ${tag} woven through.`,
      stretchSummary,
      blackbird,
      betaOpening,
      publicWords,
      stretchName,
    ],
    secret: Object.values(secret),
    codes: ["V3", "CH"],
  };
}

interface SourcesInput {
  tag: string;
  showId: number;
  billId: number;
  alphaId: number;
  talkId: number;
  recording: number;
  encore: number;
  workKindId: number;
  /** The suite's parts: two public works and a private one. */
  parts: number[];
}

/**
 * The records only the Sources view shows: a citation's place and note, a taper, a bill row that
 * is possible with its flyer, who transcribed the talk, where a variant was first known from, and
 * a fixed suite that lists no parts. Private twins: a private contributor, and a citation whose
 * only source is private, with a place.
 */
async function seedSources(input: SourcesInput): Promise<{ visible: string[]; secret: string[] }> {
  const { tag, showId } = input;
  const secret = {
    contributor: `PRIVATE-CONTRIBUTOR-${tag}`,
    citedSource: `PRIVATE-CITED-SOURCE-${tag}`,
    citationPlace: `PRIVATE-CITATION-PLACE-${tag}`,
  };
  const cite = (c: { entityId: number; aspect: string; sourceId: number; contributorId?: number; place?: string }) =>
    query(
      `INSERT INTO citations ("entityId", aspect, "sourceId", "contributorId", place, "updatedAt") VALUES ($1, $2::"CitationAspect", $3, $4, $5, now())`,
      [c.entityId, c.aspect, c.sourceId, c.contributorId ?? null, c.place ?? null],
    );

  // The notebook citation on Alpha gets a place and a note.
  const place = `page 12 ${tag}`;
  const why = `Read from a faded page ${tag}`;
  await query(`UPDATE citations SET place = $2, note = $3 WHERE "entityId" = $1`, [input.alphaId, place, why]);
  const taper = `Test Taper ${tag}`;
  await query(`UPDATE recordings SET "taperId" = $2 WHERE id = $1`, [input.recording, await person(taper)]);

  // A possible bill row, cited to a flyer; the date reported by a private contributor.
  const flyerTitle = `Test Flyer ${tag}`;
  const flyer = await source(flyerTitle, true, `flyer ${tag}`);
  await query(`UPDATE bill_entries SET certainty = 'POSSIBLE'::"Certainty" WHERE id = $1`, [input.billId]);
  await cite({ entityId: input.billId, aspect: "SHOW_BILLING", sourceId: flyer });
  await cite({ entityId: showId, aspect: "SHOW_DATE", sourceId: flyer, contributorId: await person(secret.contributor, false) });
  // Only private evidence: the citation says nothing, not even its place.
  await cite({ entityId: showId, aspect: "SHOW_PLACE", sourceId: await source(secret.citedSource, false, null), place: secret.citationPlace });

  const transcriber = `Transcriber ${tag}`;
  await query(`UPDATE segments SET "transcribedById" = $2 WHERE id = $1`, [input.talkId, await person(transcriber)]);

  const variantFrom = `Variant Source ${tag}`;
  const variant = (await query<{ id: number }>(`UPDATE variants SET "firstKnownFromId" = $2 WHERE name = $1 RETURNING id`, [`Long ending ${tag}`, await person(variantFrom)]))[0].id;
  await cite({ entityId: variant, aspect: "VARIANT_FIRST_KNOWN_FROM", sourceId: flyer });

  // A fixed suite with no parts listed: the page shows the suite's public parts, not checked.
  const suiteWork = await entity("WORK");
  await row("works", ["id", "title", "workKindId", "suiteStructure", "updatedAt"], [suiteWork, `Moon Suite ${tag}`, input.workKindId, "FIXED", new Date()]);
  for (const [i, partWork] of input.parts.entries()) {
    const id = await entity("SUITE_PART");
    await row("suite_parts", ["id", "suiteWorkId", "partWorkId", "position", "updatedAt"], [id, suiteWork, partWork, i + 1, new Date()]);
  }
  await segment({ setId: input.encore, key: "f", workId: suiteWork });

  return {
    visible: [
      place,
      why,
      taper,
      flyerTitle,
      "This bill entry: possible, judged from the sources in this note.",
      "reported by a contributor",
      `Words transcribed by ${transcriber}.`,
      `first known from ${variantFrom}`,
      "Parts (inherited from the suite, not checked)",
      `listened by Listener ${tag}`,
    ],
    secret: Object.values(secret),
  };
}

async function person(name: string, isPublic = true): Promise<number> {
  const id = await entity("PERSON", isPublic);
  await row("people", ["id", "name", "key", "updatedAt"], [id, name, `${name.toLowerCase().replace(/\W+/g, "-")}-${id}`, new Date()]);
  return id;
}

async function lineup(columns: Record<string, unknown>, personId: number, instrumentId: number | null): Promise<number> {
  const id = await entity("LINEUP_ENTRY");
  const names = Object.keys(columns);
  await row("lineup_entries", ["id", "personId", "updatedAt", ...names], [id, personId, new Date(), ...Object.values(columns)]);
  if (instrumentId !== null) await query(`INSERT INTO lineup_instruments ("lineupEntryId", "instrumentId") VALUES ($1, $2)`, [id, instrumentId]);
  return id;
}

/** A source with a kind (made when named), public or private. */
async function source(title: string, isPublic: boolean, kind: string | null): Promise<number> {
  const kindId = kind ? await row("source_kinds", ["name"], [kind]) : null;
  const id = await entity("SOURCE", isPublic);
  await row("sources", ["id", "key", "title", "sourceKindId", "updatedAt"], [id, `key-${id}`, title, kindId, new Date()]);
  return id;
}

interface AroundInput {
  tag: string;
  secret: Record<string, string>;
  showId: number;
  bandId: number;
  alphaId: number;
  gamma: number;
}

/**
 * The records around the setlist: the lineup with a guest, a vocal entry, a tune, an event name,
 * evidence of each kind, a source written about the show and a note that mentions it. Each has a
 * private twin that must stay hidden.
 */
async function seedAroundTheSetlist(input: AroundInput): Promise<{ visible: string[]; people: PublicShowFixture["people"] }> {
  const { tag, secret, showId, bandId, alphaId } = input;
  const member = `Band Member ${tag}`;
  const guest = `Show Guest ${tag}`;
  const songGuest = `Song Guest ${tag}`;
  const doubtGuest = `Doubt Guest ${tag}`;
  const singer = `Guest Singer ${tag}`;
  const instrument = `zither ${tag}`;
  const instrumentId = await row("instruments", ["name", "displayName"], [instrument, instrument]);
  // A member from 1979 on, a member who left in 1975 (not on the date), a guest, a guest on one song.
  await lineup({ bandId, dateYear: 1979 }, await person(member), instrumentId);
  await lineup({ bandId, dateYear: 1970, dateEndYear: 1975 }, await person(`Former Member ${tag}`), null);
  await lineup({ showId }, await person(guest), null);
  await lineup({ showId, certainty: "POSSIBLE" }, await person(doubtGuest), instrumentId);
  await lineup({ showId }, await person(secret.person, false), null);
  await lineup({ segmentId: alphaId }, await person(songGuest), instrumentId);
  const vocalId = await entity("VOCAL_ENTRY");
  await row("vocal_entries", ["id", "segmentId", "personId", "updatedAt"], [vocalId, alphaId, await person(singer), new Date()]);
  await query(`UPDATE segments SET "cutAtStart" = true, "tuneFromWorkId" = $2 WHERE id = $1`, [alphaId, input.gamma]);

  // The show's event (item 147): its name with the show's year is shown. A private show's event
  // name stays hidden (set below).
  const kindId = await row("event_kinds", ["name"], [`fair ${tag}`]);
  const eventName = `Spring Fair ${tag}`;
  await query(`UPDATE shows SET "eventName" = $2, "eventKindId" = $3 WHERE id = $1`, [showId, eventName, kindId]);

  const posterKind = `poster ${tag}`;
  const cite = (sourceId: number) =>
    query(`INSERT INTO citations ("entityId", "sourceId", "updatedAt") VALUES ($1, $2, now())`, [showId, sourceId]);
  await cite(await source(`Poster ${tag}`, true, posterKind));
  await cite(await source(`Private poster ${tag}`, false, secret.sourceKind));

  const aboutTitle = `Book About The Show ${tag}`;
  const referenceKind = `main subject ${tag}`;
  const refKindId = await row("reference_kinds", ["name"], [referenceKind]);
  const refer = async (fromId: number) => {
    const id = await entity("REFERENCE");
    // "references" is a reserved word in SQL: the table name needs quotes.
    await row(`"references"`, ["id", "fromId", "toId", "referenceKindId", "updatedAt"], [id, fromId, showId, refKindId, new Date()]);
  };
  await refer(await source(aboutTitle, true, null));
  await refer(await source(secret.aboutSource, false, null));

  // Another public show whose public note links here; a private note that links here too.
  const otherId = await entity("SHOW");
  await query(`INSERT INTO shows (id, slug, "dateYear", "dateMonth", "dateDay", "showTypeId", "updatedAt") VALUES ($1, $2, 1981, 3, 2, $3, now())`, [otherId, `1981-03-02-${tag}`, await showTypeId()]);
  const linkNote = async (body: string, isPublic: boolean) => {
    const id = (await query<{ id: number }>(`INSERT INTO notes (body, "isPublic", "updatedAt") VALUES ($1, $2, now()) RETURNING id`, [body, isPublic]))[0].id;
    await query(`INSERT INTO note_attachments ("noteId", "entityId") VALUES ($1, $2)`, [id, otherId]);
    await query(`INSERT INTO backlinks ("fromNoteId", "toEntityId") VALUES ($1, $2)`, [id, showId]);
  };
  await linkNote(`See the 1980 show ${tag}`, true);
  const privateShow = await entity("SHOW", false);
  await query(`INSERT INTO shows (id, slug, "dateYear", "showTypeId", "eventName", "updatedAt") VALUES ($1, $2, 1982, $3, $4, now())`, [privateShow, secret.mention, await showTypeId(), secret.group]);
  const privateNote = (await query<{ id: number }>(`INSERT INTO notes (body, "isPublic", "updatedAt") VALUES ('x', true, now()) RETURNING id`))[0].id;
  await query(`INSERT INTO note_attachments ("noteId", "entityId") VALUES ($1, $2)`, [privateNote, privateShow]);
  await query(`INSERT INTO backlinks ("fromNoteId", "toEntityId") VALUES ($1, $2)`, [privateNote, showId]);

  return {
    visible: [member, instrument, guest, doubtGuest, songGuest, singer, `${eventName} 1980`, posterKind, aboutTitle, referenceKind, "March 2, 1981"],
    people: { singer, songGuest, showGuest: guest, doubtGuest, member, instrument },
  };
}
