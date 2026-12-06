import { HINT_LISTS, bulk, uniqueKey, writeReferences, type Ctx } from "./context.ts";
import { creditFullName } from "./name-fixes.ts";
import {
  SUITES,
  dateOf,
  isDroppedTag,
  isReviewCredit,
  isUnknownSong,
  matchedText,
  noteHints,
  normalizeName,
  num,
  parseTraditional,
  slugify,
  splitMarkedCredit,
  str,
  SETTLED_HINTS,
  capitalizeTitle,
  suiteForTag,
  vocalRoleOf,
  type TraditionalCredit,
} from "./rules.ts";

// Step 3 (plan section 4: Song, Tag): works, then credits, default singers and suites.

type RoleName = "words" | "music" | "arrangement";

// The old `arrangement` field holds version labels ("Lloyd Price version"), not credits (item 121).
const CREDIT_FIELDS: Array<{ field: string; roles: RoleName[] }> = [
  { field: "lyrics_by", roles: ["words"] },
  { field: "music_by", roles: ["music"] },
  { field: "song_by", roles: ["words", "music"] },
];

/**
 * Review list 02 (user, 2026-11-29; item 90): a song the old data flags as uncertain is confirmed
 * when the user gave it a credit, and otherwise its title is a working title.
 */
function workingTitle(ctx: Ctx, row: Record<string, unknown>): boolean {
  return bool01(row, "is_uncertain") && CREDIT_FIELDS.every(({ field }) => !creditText(ctx, row, field));
}

/** The credit text of an old song field. Text the user gave for the song (reviewed list) replaces it. */
function creditText(ctx: Ctx, row: Record<string, unknown>, field: string): string | null {
  const given = ctx.settings.nameFixes.creditTexts.get(Number(row.id));
  return given ? (given[field as "song_by"] ?? null) : str(row, field);
}

export async function importWorks(ctx: Ctx): Promise<void> {
  const allSongs = await ctx.read("songs");
  // Item 121: "Unknown Song" and "Unknown Instrumental" get no work and no placeholder work. Their
  // performances become segments with no work.
  const songs = allSongs.filter((row) => {
    const title = str(row, "title") ?? "";
    if (!isUnknownSong(title)) return true;
    ctx.unknownSongs.set(Number(row.id), title);
    ctx.tally.drop("songs", row.id, "unknown-song-or-instrumental: no work, no placeholder (item 121)");
    return false;
  }).filter((row) => {
    // HSA-330: a song the reviewed list drops makes no work. Its segments need SegmentFix.work.
    const why = ctx.settings.nameFixes.droppedSongs.get(Number(row.id));
    if (why === undefined) return true;
    ctx.droppedSongs.set(Number(row.id), why);
    ctx.tally.drop("songs", row.id, "dropped-song (reviewed list)");
    ctx.line("Songs not imported (reviewed list)", `songs:${row.id}: ${why}`);
    return false;
  });
  const songKind = ctx.list.workKind.get("song") as number;
  const usedSlugs = new Set<string>();
  const traditional = traditionalSongs(ctx, songs);
  const ids = await bulk(ctx, "WORK", songs, async (batch) => {
    await ctx.db.work.createMany({
      data: batch.map(({ item, id }) => {
        // A title the user changed (reviewed list): the new title and slug; the old names stay.
        const renamed = ctx.settings.nameFixes.workTitles.get(Number(item.id));
        const slug = renamed?.slug ?? str(item, "slug");
        const keep = slug !== null && !usedSlugs.has(slug) ? slug : null;
        if (keep) usedSlugs.add(keep);
        const alternate = str(item, "alternate_title");
        const old = renamed ? renamed.otherNames.filter((n) => n !== renamed.title) : alternate ? [alternate] : [];
        // HSA-330: names the reviewed list adds; the old ones stay.
        const added = (ctx.settings.nameFixes.workOtherNames.get(Number(item.id)) ?? []).filter((n) => !old.includes(n));
        const names = [...old, ...new Set(added)];
        return {
          id,
          title: capitalizeTitle(renamed?.title ?? str(item, "title") ?? `Song ${item.id}`),
          otherNames: names,
          workKindId: songKind,
          titleStatus: workingTitle(ctx, item) ? ("WORKING_TITLE" as const) : ("KNOWN" as const),
          traditional: traditional.has(Number(item.id)),
          slug: keep,
          legacyId: `songs:${item.id}`,
        };
      }),
    });
  }, () => true, (row) => dateOf(row, "created_at"));
  songs.forEach((row, index) => {
    const id = Number(row.id);
    const workId = ids[index];
    ctx.workBySong.set(id, workId);
    ctx.tally.mapped("songs", id);
    ctx.note(workId, str(row, "public_notes"), true, `songs:${id}:publicNotes`);
    ctx.note(workId, str(row, "private_notes"), false, `songs:${id}:privateNotes`);
    // HSA-330: a note the reviewed list adds to the work.
    const given = ctx.settings.nameFixes.workNotes.get(id);
    if (given) ctx.note(workId, given.body, given.isPublic, `name-fixes:work:${id}`);
    // The review lists also read song notes ("From X's album" sits in them).
    for (const [source, text] of [["publicNotes", str(row, "public_notes")], ["privateNotes", str(row, "private_notes")]] as const) {
      if (!text) continue;
      for (const hint of noteHints(text)) {
        if (hint === "from-album") ctx.line("Album notes kept as notes (review list 21, by rule)", `songs:${id}`);
        if (hint === "bill" || SETTLED_HINTS.has(hint)) continue;
        ctx.propose(HINT_LISTS[hint], { workId, legacyId: `songs:${id}`, proposal: "check this note", source, matchedText: matchedText(text, hint), text });
      }
    }
    const slug = str(row, "slug");
    if (slug) {
      ctx.addresses.push({ path: `/song/${slug}`, entityId: workId, slug });
      ctx.songTitleBySlug.set(slug, str(row, "title") ?? `Song ${id}`);
    }

    // Item 99: the original artist stays as a public note. Review list 12 is settled by rule
    // (user, 2026-11-29): every note stays as it is; links and originals come later, song by song.
    const artist = str(row, "original_artist");
    if (artist) {
      ctx.note(workId, `Best-known version: ${artist}`, true, `songs:${id}:originalArtist`);
      ctx.line("Best-known version notes kept (review list 12, by rule)", `songs:${id} (work ${workId})`);
    }
    // Item 121 (12): the old arrangement text is a version label, never a credit or a person.
    const label = str(row, "arrangement");
    if (label) {
      ctx.line("Version labels from songs.arrangement (no credit, no person)", `songs:${id} (work ${workId}): "${label}"`);
      ctx.fieldDrop("songs.arrangement: listed as a version label, no credit made (item 121)");
    }
    if (bool01(row, "is_uncertain")) {
      const status = workingTitle(ctx, row) ? "working title" : "credited, so confirmed";
      ctx.line("Uncertain songs (review list 02, by rule)", `songs:${id} (work ${workId}): ${status}`);
    }
    if (num(row, "parent_song_id") !== null) {
      const parent = ctx.workBySong.get(Number(row.parent_song_id));
      ctx.propose("05-variant-songs", { workId, legacyId: `songs:${id}`, parentLegacyId: `songs:${row.parent_song_id}`, parentWorkId: parent ?? null });
    }
    if (bool01(row, "is_instrumental")) {
      ctx.propose("11-instrumental-works", { workId, legacyId: `songs:${id}` });
    }
    if (bool01(row, "in_box_of_rain")) {
      ctx.line("Songs marked as in A Box of Rain (wait for the book import)", `work ${workId} (songs:${id})`);
    }
  });
  // A parent song may come later in the id order: fill the missing parent ids.
  for (const entry of ctx.proposals.get("05-variant-songs") ?? []) {
    if (entry.parentWorkId === null) {
      const oldId = Number(String(entry.parentLegacyId).split(":")[1]);
      entry.parentWorkId = ctx.workBySong.get(oldId) ?? null;
    }
  }

  await importCredits(ctx, songs);
  await importOutsideWorks(ctx);
  await importNewWorks(ctx);
  // Public notes for people that the user's credit texts make (reviewed list), such as a pseudonym.
  for (const [name, body] of ctx.settings.nameFixes.personNotes) {
    const personId = ctx.personByName.get(normalizeName(name));
    if (personId === undefined) continue;
    ctx.useFix("PERSON_NOTES", name);
    ctx.note(personId, body, true, `name-fixes:${slugify(name)}`);
  }
  await importSingers(ctx);
  await importSuites(ctx, songs);
}

function bool01(row: Record<string, unknown>, key: string): boolean {
  return row[key] === true || row[key] === 1 || row[key] === "t";
}

/** The old songs whose credit text says "Traditional" (item 121). They get the marker. */
function traditionalSongs(ctx: Ctx, songs: Array<Record<string, unknown>>): Set<number> {
  const out = new Set<number>();
  for (const row of songs) {
    for (const { field } of CREDIT_FIELDS) {
      const text = creditText(ctx, row, field);
      if (text && parseTraditional(text)) out.add(Number(row.id));
    }
  }
  return out;
}

/**
 * Arrangers the old credit text names by surname (item 121). Each is a full-name person the
 * archive has or makes once: a surname-only person would be a duplicate.
 */
const KNOWN_ARRANGERS = new Map([
  ["guard", "Dave Guard"],
  ["white", "Josh White"],
  ["albin", "Peter Albin"],
  ["melton", "Barry Melton"],
  ["sebastian", "John Sebastian"],
  ["garcia", "Jerry Garcia"],
]);

/** The name forms (normalized) that always mean the seeded Robert Hunter in a credit. */
const HUNTER_FORMS = new Set(["robert hunter", "hunter", "bob hunter", "robert c hunter", "robert c. hunter"]);

/**
 * The person the archive already has for a written name, or undefined. The one match by name:
 * another spelling from the reviewed list first, then Robert Hunter's name forms, then the name.
 */
export function knownPerson(ctx: Ctx, written: string, legacyId: string): { personId: number | undefined; name: string; ambiguous: boolean } {
  // Another spelling of a person the archive has (reviewed list): use that person's name.
  const same = ctx.settings.nameFixes.samePerson.get(normalizeName(written));
  if (same !== undefined) ctx.line("Credit names that are another spelling of a person (reviewed list)", `${legacyId}: "${written}" is "${same}"`);
  const name = same ?? written;
  const normalized = normalizeName(name);
  // Robert Hunter's usual name forms are the seeded person, never a new one.
  if (HUNTER_FORMS.has(normalized)) return { personId: ctx.fixedPerson.hunter, name, ambiguous: false };
  return { personId: ctx.personByName.get(normalized), name, ambiguous: ctx.ambiguousNames.has(normalized) };
}

/** A person for a name in credit text: an existing one with that name, or a new one. */
export async function personForName(ctx: Ctx, written: string, legacyId: string): Promise<number> {
  const { personId: found, name, ambiguous } = knownPerson(ctx, written, legacyId);
  if (ambiguous) ctx.line("Credit names that more than one person holds (first match used)", `${legacyId}: "${name}"`);
  if (found !== undefined) return found;
  const normalized = normalizeName(name);
  const [entity] = await ctx.db.entity.createManyAndReturn({ data: [{ kind: "PERSON" }], select: { id: true } });
  await ctx.db.person.create({
    data: { id: entity.id, key: uniqueKey(ctx, slugify(name)), name, legacyId },
  });
  ctx.personByName.set(normalized, entity.id);
  ctx.line("People made from text", `person ${entity.id} from ${legacyId}`);
  // Another name with "Hunter" in it may still be him: propose it, never merge it.
  if (normalized.split(" ").includes("hunter")) {
    ctx.propose("06-person-merges", { personIds: `${ctx.fixedPerson.hunter},${entity.id}`, legacyIds: `robert-hunter,${legacyId}`, name, reason: "near-match of Robert Hunter" });
  }
  return entity.id;
}

/** One name in a credit, with the roles it gets. */
interface CreditName {
  workId: number;
  name: string;
  roles: RoleName[];
  legacyId: string;
  position: number;
  /** A "?" in the old text marks the name as uncertain (review list 08). */
  possible: boolean;
}

const isSurnameOnly = (name: string): boolean => {
  const normalized = normalizeName(name);
  return !normalized.includes(" ") && !HUNTER_FORMS.has(normalized);
};

async function importCredits(ctx: Ctx, songs: Array<Record<string, unknown>>): Promise<void> {
  const names: CreditName[] = [];
  for (const row of songs) {
    const oldId = Number(row.id);
    const workId = ctx.workBySong.get(oldId) as number;
    for (const { field, roles } of CREDIT_FIELDS) {
      const text = creditText(ctx, row, field);
      if (!text) continue;
      const legacyId = `songs:${oldId}:${camel(field)}`;
      // Item 121: odd credits go on the review list, with no credit.
      if (isReviewCredit(text)) {
        ctx.line("Credit text left for review (no credit made)", `songs:${oldId} ${field}: "${text}"`);
        ctx.propose("08-credit-splits", { workId, legacyId: `songs:${oldId}`, field, text, reason: "left for review (item 121)" });
        continue;
      }
      const trad: TraditionalCredit | null = parseTraditional(text);
      const parts: Array<{ name: string; roles: RoleName[]; possible?: boolean }> | null = trad
        ? [
            ...trad.authors.map((name) => ({ name, roles })),
            ...trad.arrangers.map((name) => ({ name, roles: ["arrangement"] as RoleName[] })),
          ]
        : (splitMarkedCredit(text) ?? []).map(({ name, possible }) => ({ name, roles, possible }));
      if (!trad && parts.length === 0) {
        // Safe default: keep the text as a public note and list it for review (item 98).
        ctx.note(workId, `Credit (${field.replace("_", " ")}): ${text}`, true, legacyId);
        ctx.propose("08-credit-splits", { workId, legacyId: `songs:${oldId}`, field, text });
        continue;
      }
      if (trad && parts.length > 0) ctx.line("Traditional songs with a credit besides the marker", `songs:${oldId} ${field}: "${text}"`);
      parts.forEach((part, position) => names.push({ workId, name: part.name, roles: part.roles, legacyId, position, possible: part.possible ?? false }));
      if (parts.some((part) => part.possible)) ctx.line("Credits marked uncertain with \"?\" (possible; review list 08)", `songs:${oldId} ${field}`);
    }
  }

  // Item 20: first the full names, so a surname-only name finds its person whatever the song order.
  const personFor = new Map<CreditName, number>();
  for (const entry of names.filter((n) => !isSurnameOnly(n.name))) personFor.set(entry, await personForName(ctx, entry.name, entry.legacyId));
  // A one-word name matches a person whose full name has that word after the first (a surname, or
  // a nickname such as "Pigpen" inside a quoted name). Never the first name: "Barry" in "Spector,
  // Barry, Greenwich" is Jeff Barry, not Barry Melton (HSA-173). Only people with a full name count.
  const byWord = new Map<string, Set<number>>();
  for (const [name, personId] of ctx.personByName) {
    const words = name.split(" ");
    if (words.length < 2) continue;
    for (const word of new Set(words.slice(1).map((w) => w.replace(/[^a-z0-9]/g, "")).filter(Boolean))) {
      byWord.set(word, (byWord.get(word) ?? new Set<number>()).add(personId));
    }
  }
  for (const entry of names.filter((n) => isSurnameOnly(n.name))) {
    const word = normalizeName(entry.name).replace(/[^a-z0-9]/g, "");
    // A full name the user gave for this song (reviewed list), or a known arranger: the old text
    // names only the surname.
    const alias = creditFullName(ctx.settings.nameFixes, entry.legacyId, word) ?? (entry.roles.includes("arrangement") ? KNOWN_ARRANGERS.get(word) : undefined);
    if (alias !== undefined) {
      personFor.set(entry, await personForName(ctx, alias, entry.legacyId));
      ctx.line("Surname-only credit names resolved to a full-name person", `${entry.legacyId}: "${entry.name}" is "${alias}"`);
      continue;
    }
    const matches = [...(byWord.get(word) ?? [])].sort((a, b) => a - b);
    if (matches.length === 1) {
      // Exactly one person has the word. With several (McDonald: Country Joe, Kathi, Joe; or Dave
      // and David Freiberg) the import never guesses (HSA-173): the user names the person in
      // the reviewed list, and until then the name stays as written, on the person-merge list.
      personFor.set(entry, matches[0]);
      ctx.line("Surname-only credit names resolved to a full-name person", `${entry.legacyId}: "${entry.name}" is person ${matches[0]}`);
    } else {
      ctx.line(
        "Surname-only credit names not resolved (kept as written; person-merge list)",
        `${entry.legacyId}: "${entry.name}" ${matches.length === 0 ? "matches no full-name person" : `matches ${matches.length} people`}`,
      );
      const personId = await personForName(ctx, entry.name, entry.legacyId);
      personFor.set(entry, personId);
      ctx.propose("06-person-merges", {
        personIds: [personId, ...matches].join(","),
        legacyIds: entry.legacyId,
        name: entry.name,
        reason: matches.length === 0 ? "surname-only name: no full-name person found" : "surname-only name: several different people share the word",
      });
    }
  }

  const pending: Array<{ workId: number; personId: number; roleId: number; legacyId: string; position: number; possible: boolean }> = [];
  for (const entry of names) {
    for (const role of entry.roles) {
      pending.push({
        workId: entry.workId,
        personId: personFor.get(entry) as number,
        roleId: ctx.list.creditRole.get(role) as number,
        legacyId: entry.legacyId,
        position: entry.position,
        possible: entry.possible,
      });
    }
  }
  await bulk(ctx, "CREDIT", pending, async (batch) => {
    await ctx.db.credit.createMany({
      data: batch.map(({ item, id }) => ({
        id,
        workId: item.workId,
        personId: item.personId,
        roleId: item.roleId,
        kind: "ATTRIBUTED" as const,
        certainty: item.possible ? ("POSSIBLE" as const) : ("CONFIRMED" as const),
        position: item.position,
        legacyId: item.legacyId,
      })),
    });
  });
}

function camel(field: string): string {
  return field.replace(/_([a-z])/g, (_, c: string) => c.toUpperCase());
}

/**
 * Default singers (items 33, 121): no band scope, leads only. A singer the old data does not know
 * ("Unknown") is dropped: a default of "not known" says nothing.
 */
async function importSingers(ctx: Ctx): Promise<void> {
  const songs = (await ctx.read("songs")).filter((row) => ctx.workBySong.has(Number(row.id)));
  const vocalists = await ctx.read("song_vocalists");
  const seen = new Set<string>();
  const wanted: Array<{ workId: number; personId: number; legacyId: string }> = [];
  /** "added", "unknown" (no person) or "no-song". */
  const add = (songId: number | null, musicianId: number | null, legacyId: string): "added" | "unknown" | "no-song" => {
    const workId = songId === null ? undefined : ctx.workBySong.get(songId);
    if (workId === undefined) return "no-song";
    const personId = musicianId === null ? null : ctx.personByMusician.get(musicianId);
    if (personId === null || personId === undefined) return "unknown";
    const key = `${workId}:${personId}`;
    if (!seen.has(key)) {
      seen.add(key);
      wanted.push({ workId, personId, legacyId });
    }
    return "added";
  };
  for (const row of songs) {
    const lead = num(row, "lead_vocals_id");
    if (lead !== null && add(Number(row.id), lead, `songs:${row.id}:leadVocals`) === "unknown") {
      ctx.fieldDrop("songs.lead_vocals_id: unknown default singer dropped (item 121)");
    }
  }
  for (const row of vocalists) {
    // Item 33: only lead singers become default singers. Other rows are listed, not guessed.
    const role = vocalRoleOf(str(row, "vocal_role"));
    if (role !== "LEAD") {
      const reason = role === "UNKNOWN" ? "the vocal role text names no single role" : "not a lead singer: only leads become default singers (item 33)";
      ctx.tally.notMapped("song_vocalists", row.id, reason);
      ctx.line(role === "UNKNOWN" ? "Unknown vocal role text" : "Song vocalists that are not leads", `song_vocalists:${row.id}: "${str(row, "vocal_role") ?? ""}"`);
      continue;
    }
    const outcome = add(num(row, "song_id"), num(row, "musician_id"), `song_vocalists:${row.id}`);
    if (outcome === "added") ctx.tally.mapped("song_vocalists", row.id);
    else if (outcome === "unknown") ctx.tally.drop("song_vocalists", row.id, "unknown-default-singer-dropped (item 121)");
    else if (ctx.unknownSongs.has(num(row, "song_id") ?? -1)) ctx.tally.drop("song_vocalists", row.id, "its song is unknown and has no work (item 121)");
    else if (ctx.droppedSongs.has(num(row, "song_id") ?? -1)) ctx.tally.drop("song_vocalists", row.id, "its song is dropped (reviewed list)");
    else ctx.tally.notMapped("song_vocalists", row.id, "song was not migrated");
  }
  // HSA-330: default singers the reviewed list adds, deduped with the old ones.
  for (const [songId, names] of ctx.settings.nameFixes.workSingers) {
    const workId = ctx.workBySong.get(songId);
    if (workId === undefined) continue;
    ctx.useFix("WORK_SINGERS", songId);
    for (const [index, name] of names.entries()) {
      const legacyId = `songs:${songId}:singer:${index + 1}`;
      const personId = await personForName(ctx, name, legacyId);
      const key = `${workId}:${personId}`;
      if (seen.has(key)) continue;
      seen.add(key);
      wanted.push({ workId, personId, legacyId });
      ctx.line("Default singers added (reviewed list)", `${legacyId}: person ${personId}`);
    }
  }
  await bulk(ctx, "WORK_SINGER", wanted, async (batch) => {
    await ctx.db.workSinger.createMany({
      data: batch.map(({ item, id }) => ({ id, workId: item.workId, personId: item.personId, legacyId: item.legacyId })),
    });
  });
}

/** Items 35, 121: suite tags become "part of" references to a suite work. */
async function importSuites(ctx: Ctx, songs: Array<Record<string, unknown>>): Promise<void> {
  const tags = await ctx.read("tags");
  const songTags = await ctx.read("song_tags");
  const suiteWork = new Map<string, number>();
  const workKind = ctx.list.workKind.get("suite") as number;
  const tagById = new Map(tags.map((row) => [Number(row.id), str(row, "name") ?? ""]));
  const titleBySong = new Map(songs.map((row) => [Number(row.id), str(row, "title") ?? `Song ${row.id}`]));

  // The first old tag that names a suite is the legacy id of the suite work.
  const needed = new Map<string, number>();
  for (const row of songTags) {
    const suite = suiteForTag(tagById.get(Number(row.tag_id)) ?? "");
    if (suite && !needed.has(suite.match)) needed.set(suite.match, Number(row.tag_id));
  }
  const listed = ctx.settings.nameFixes.suiteParts;
  for (const title of listed.keys()) {
    if (!SUITES.some((suite) => suite.title === title)) throw new Error(`SUITE_PARTS: "${title}" is not a suite the import knows`);
  }
  for (const suite of SUITES.filter((s) => needed.has(s.match) || listed.has(s.title))) {
    const [entity] = await ctx.db.entity.createManyAndReturn({ data: [{ kind: "WORK" }], select: { id: true } });
    const legacyId = needed.has(suite.match) ? `tags:${needed.get(suite.match)}` : `suite-parts:${slugify(suite.title)}`;
    await ctx.db.work.create({
      data: { id: entity.id, title: suite.title, workKindId: workKind, suiteStructure: suite.structure, legacyId },
    });
    suiteWork.set(suite.match, entity.id);
    ctx.suiteWorkByTitle.set(suite.title, entity.id);
    ctx.line("Suites made by the script", `work ${entity.id} (${suite.structure})`);
  }

  const links: Array<{ fromWork: number; toWork: number; legacyId: string }> = [];
  const partsOf = new Map<string, Array<{ workId: number; title: string }>>();
  for (const row of songTags) {
    const tagName = tagById.get(Number(row.tag_id)) ?? "";
    const suite = suiteForTag(tagName);
    const fromWork = ctx.workBySong.get(Number(row.song_id));
    if (suite && fromWork !== undefined) {
      links.push({ fromWork, toWork: suiteWork.get(suite.match) as number, legacyId: `song_tags:${row.id}` });
      partsOf.set(suite.match, [...(partsOf.get(suite.match) ?? []), { workId: fromWork, title: titleBySong.get(Number(row.song_id)) ?? "" }]);
      ctx.tally.mapped("song_tags", row.id);
    } else if (suite && ctx.unknownSongs.has(Number(row.song_id))) {
      ctx.tally.drop("song_tags", row.id, "its song is unknown and has no work (item 121)");
    } else if (suite && ctx.droppedSongs.has(Number(row.song_id))) {
      ctx.tally.drop("song_tags", row.id, "its song is dropped (reviewed list)");
    } else if (isDroppedTag(tagName)) {
      ctx.tally.drop("song_tags", row.id, "dylan-and-beatles-tags-are-derived-from-credits (item 35)");
    } else {
      ctx.tally.notMapped("song_tags", row.id, "tag is not a suite tag and has no rule");
    }
  }
  // A song with the suite's own title ("Amagamalin Street") is its title song, so a part of it,
  // even when no tag says so. The link is made and listed for the user to check.
  for (const suite of SUITES) {
    const suiteId = suiteWork.get(suite.match);
    if (suiteId === undefined) continue;
    for (const row of songs) {
      const workId = ctx.workBySong.get(Number(row.id));
      if (workId === undefined || normalizeName(str(row, "title") ?? "") !== normalizeName(suite.title)) continue;
      if ((partsOf.get(suite.match) ?? []).some((part) => part.workId === workId)) continue;
      links.push({ fromWork: workId, toWork: suiteId, legacyId: `songs:${row.id}:titleSongOfSuite` });
      partsOf.set(suite.match, [...(partsOf.get(suite.match) ?? []), { workId, title: titleBySong.get(Number(row.id)) ?? "" }]);
      ctx.line("Title songs linked as a part of their suite (check)", `songs:${row.id} "${suite.title}" is a part of work ${suiteId}`);
    }
  }
  // Review list 09: the reviewed list gives a suite's parts in canonical order. A part no tag
  // names becomes a part too; a tagged part missing from the list is listed for the user.
  const positions: Array<{ suiteWorkId: number; partWorkId: number; position: number }> = [];
  for (const suite of SUITES) {
    const suiteId = suiteWork.get(suite.match);
    const entries = listed.get(suite.title);
    if (suiteId === undefined || entries === undefined) continue;
    const parts = partsOf.get(suite.match) ?? [];
    const ordered = entries.map((entry) => {
      const workId = typeof entry === "number" ? ctx.workBySong.get(entry) : ctx.workByNewKey.get(entry);
      if (workId === undefined) throw new Error(`SUITE_PARTS ${suite.title}: part ${entry} has no work`);
      return { entry, workId };
    });
    for (const { entry, workId } of ordered) {
      if (parts.some((part) => part.workId === workId)) continue;
      const legacyId = typeof entry === "number" ? `songs:${entry}:suitePart` : `new-works:${entry}:suitePart`;
      links.push({ fromWork: workId, toWork: suiteId, legacyId });
      ctx.line("Suite parts no old tag named (reviewed list, review list 09)", `${legacyId} is a part of work ${suiteId}`);
    }
    for (const part of parts) {
      if (!ordered.some((o) => o.workId === part.workId)) ctx.line("Tagged suite parts missing from the reviewed part list (check)", `work ${part.workId} in ${suite.title}`);
    }
    // Item 35: only a fixed suite has a canonical structure. A variable suite's order is its album's track order (item 121).
    if (suite.structure === "FIXED") ordered.forEach(({ workId }, index) => positions.push({ suiteWorkId: suiteId, partWorkId: workId, position: index + 1 }));
    ctx.line("Suite parts in order (reviewed list, review list 09)", `${suite.title} (work ${suiteId}): ${ordered.length} part(s)${suite.structure === "FIXED" ? ", positions set" : ", order from its album"}`);
  }
  // Part positions: no order is known yet. A fixed suite, or a concept album, needs its parts in
  // order, so the user gets the list (item 121).
  for (const suite of SUITES) {
    const workId = suiteWork.get(suite.match);
    if (workId === undefined || listed.has(suite.title) || !(suite.structure === "FIXED" || suite.album)) continue;
    const parts = partsOf.get(suite.match) ?? [];
    ctx.propose("09-suite-parts", {
      workId,
      suite: suite.title,
      parts: parts.map((part) => part.title).join(" | "),
      partWorkIds: parts.map((part) => part.workId).join(","),
    });
    ctx.line("Suite parts with no known order", `${suite.title} (work ${workId}): ${parts.length} part(s)`);
  }
  await bulk(ctx, "SUITE_PART", positions, async (batch) => {
    await ctx.db.suitePart.createMany({ data: batch.map(({ item, id }) => ({ id, ...item })) });
  });
  await writeReferences(ctx, links.map((link) => ({ fromId: link.fromWork, toId: link.toWork, kind: "part of", saidById: ctx.fixedPerson.curator, legacyId: link.legacyId })));

  const used = new Set(songTags.map((row) => Number(row.tag_id)));
  for (const row of tags) {
    const name = str(row, "name") ?? "";
    if (suiteForTag(name)) ctx.tally.mapped("tags", row.id);
    else if (isDroppedTag(name)) ctx.tally.drop("tags", row.id, "dylan-and-beatles-tags-are-derived-from-credits (item 35)");
    else if (!used.has(Number(row.id))) ctx.tally.drop("tags", row.id, "unused-tag-dropped (item 35)");
    else ctx.tally.notMapped("tags", row.id, "used tag with no rule");
  }
}

/**
 * Hunter works the old data has no song for, such as suite parts with no performance found yet
 * (reviewed list, review list 09). Each credit is confirmed.
 */
async function importNewWorks(ctx: Ctx): Promise<void> {
  const entries = [...ctx.settings.nameFixes.newWorks];
  const ids = await bulk(ctx, "WORK", entries, async (batch) => {
    await ctx.db.work.createMany({
      data: batch.map(({ item: [key, work], id }) => ({
        id,
        title: capitalizeTitle(work.title),
        workKindId: ctx.list.workKind.get("song") as number,
        legacyId: `new-works:${key}`,
      })),
    });
  });
  const credits: Array<{ workId: number; personId: number; roleId: number; position: number; legacyId: string }> = [];
  for (const [index, [key, work]] of entries.entries()) {
    ctx.workByNewKey.set(key, ids[index]);
    ctx.useFix("NEW_WORKS", key);
    ctx.line("Works with no old song, from the reviewed list", `new-works:${key} (work ${ids[index]})`);
    for (const [role, names] of [["words", work.words], ["music", work.music ?? []]] as const) {
      for (const [position, name] of names.entries()) {
        const legacyId = `new-works:${key}:${role}`;
        credits.push({ workId: ids[index], personId: await personForName(ctx, name, legacyId), roleId: ctx.list.creditRole.get(role) as number, position, legacyId });
      }
    }
  }
  await bulk(ctx, "CREDIT", credits, async (batch) => {
    await ctx.db.credit.createMany({ data: batch.map(({ item, id }) => ({ id, ...item, kind: "ATTRIBUTED" as const, certainty: "CONFIRMED" as const })) });
  });
}

/**
 * Works by others that stage talk performs or quotes (reviewed list, review list 03). The old data
 * has no song for them. Each gets its words credit as written, or the "traditional" marker (item 121).
 */
async function importOutsideWorks(ctx: Ctx): Promise<void> {
  const entries = [...ctx.settings.nameFixes.outsideWorks];
  const ids = await bulk(ctx, "WORK", entries, async (batch) => {
    await ctx.db.work.createMany({
      data: batch.map(({ item: [key, work], id }) => ({
        id,
        title: capitalizeTitle(work.title),
        workKindId: ctx.list.workKind.get(work.kind) as number,
        traditional: work.traditional ?? false,
        legacyId: `outside-works:${key}`,
      })),
    });
  });
  const credits: Array<{ workId: number; personId: number; position: number; legacyId: string }> = [];
  for (const [index, [key, work]] of entries.entries()) {
    ctx.workByOutsideKey.set(key, ids[index]);
    ctx.useFix("OUTSIDE_WORKS", key);
    ctx.line("Works by others from the reviewed list", `outside-works:${key} (work ${ids[index]})`);
    // `authors` (HSA-330): one credit and one person for each name, in order.
    const writers = work.authors?.length ? work.authors : work.author ? [work.author] : [];
    for (const [position, name] of writers.entries()) {
      credits.push({ workId: ids[index], personId: await personForName(ctx, name, `outside-works:${key}`), position, legacyId: `outside-works:${key}:words` });
    }
  }
  await bulk(ctx, "CREDIT", credits, async (batch) => {
    await ctx.db.credit.createMany({
      data: batch.map(({ item, id }) => ({ id, ...item, roleId: ctx.list.creditRole.get("words") as number, kind: "ATTRIBUTED" as const })),
    });
  });
}
