import { bulk, newEntities, uniqueKey, type Ctx } from "./context.ts";
import { membershipDates } from "./name-fixes.ts";
import { bool, countryOf, dateOf, isFestivalName, isUnknownName, isUnknownVenue, normalizeName, num, slugify, str, type Row } from "./rules.ts";

// Steps 2: people, bands and places (plan section 4: Musician and Contributor, Band and
// BandMusician, Venue).

interface NewPerson {
  legacyId: string;
  name: string;
  firstName: string | null;
  lastName: string | null;
  slug: string | null;
  email: string | null;
  oldId: number;
  table: "musicians";
  isPublic: boolean;
  createdAt: Date | null;
}

async function writePeople(ctx: Ctx, people: NewPerson[], usedSlugs: Set<string>) {
  const rows = people.map((person) => {
    const key = uniqueKey(ctx, slugify(person.name));
    const slug = person.slug !== null && !usedSlugs.has(person.slug) ? person.slug : null;
    if (person.slug !== null && slug === null) {
      ctx.line("Person slugs", `${person.table}:${person.oldId} kept no slug: the old slug was already taken`);
    }
    if (slug !== null) usedSlugs.add(slug);
    if (key !== slugify(person.name)) ctx.line("Person key suffixes", `${person.table}:${person.oldId} got the key suffix of "${key.slice(slugify(person.name).length)}"`);
    return { person, key, slug };
  });
  const ids = await bulk(ctx, "PERSON", rows, async (batch) => {
    await ctx.db.person.createMany({
      data: batch.map(({ item, id }) => ({
        id,
        key: item.key,
        name: item.person.name,
        firstName: item.person.firstName,
        lastName: item.person.lastName,
        email: item.person.email,
        slug: item.slug,
        legacyId: item.person.legacyId,
      })),
    });
  }, () => true, (row) => row.person.createdAt);
  return ids;
}

export async function importPeople(ctx: Ctx): Promise<void> {
  const usedSlugs = new Set<string>();
  const musicians = await ctx.read("musicians");
  const toMake: NewPerson[] = [];
  for (const row of musicians) {
    const id = Number(row.id);
    const name = str(row, "name") ?? `Musician ${id}`;
    if (isUnknownName(name)) {
      // Item 33: an "Unknown" singer or player is no person: the entry has no person.
      ctx.personByMusician.set(id, null);
      ctx.tally.drop("musicians", id, "unknown-musician-becomes-no-person (item 33)");
      continue;
    }
    const normalized = normalizeName(name);
    if (normalized === "robert hunter" || normalized === "audience") {
      const fixed = normalized === "audience" ? ctx.fixedPerson.audience : ctx.fixedPerson.hunter;
      ctx.personByMusician.set(id, fixed);
      await ctx.db.person.update({ where: { id: fixed }, data: { legacyId: `musicians:${id}` } });
      ctx.tally.mapped("musicians", id);
      ctx.line("Musicians that are fixed people", `musicians:${id} is the fixed person ${normalized === "audience" ? "Audience" : "Robert Hunter"}`);
      continue;
    }
    // A one-name musician the user named in full (reviewed list).
    const full = ctx.settings.nameFixes.musicianFullNames.get(id);
    if (full) ctx.line("One-name musicians given their full name (reviewed list)", `musicians:${id}: "${name}" is "${full.name}"`);
    toMake.push({
      legacyId: `musicians:${id}`,
      name: full?.name ?? name,
      firstName: full?.firstName ?? str(row, "first_name"),
      lastName: full?.lastName ?? str(row, "last_name"),
      slug: str(row, "slug"),
      email: null,
      oldId: id,
      table: "musicians",
      isPublic: true,
      createdAt: dateOf(row, "created_at"),
    });
  }
  const musicianIds = await writePeople(ctx, toMake, usedSlugs);
  toMake.forEach((person, index) => {
    ctx.personByMusician.set(person.oldId, musicianIds[index]);
    if (!ctx.personByName.has(normalizeName(person.name))) ctx.personByName.set(normalizeName(person.name), musicianIds[index]);
    else ctx.ambiguousNames.add(normalizeName(person.name));
    ctx.tally.mapped("musicians", person.oldId);
    // Item 121 (13): only the seeded person is Robert Hunter. Another musician with "Hunter" in the
    // name may still be him: propose it, never merge it.
    if (normalizeName(person.name).split(" ").includes("hunter")) {
      ctx.propose("06-person-merges", {
        personIds: `${ctx.fixedPerson.hunter},${musicianIds[index]}`,
        legacyIds: `robert-hunter,${person.legacyId}`,
        name: person.name,
        reason: "near-match of Robert Hunter",
      });
    }
  });
  const musicianRows = new Map(musicians.map((row) => [Number(row.id), row]));
  for (const [oldId, personId] of ctx.personByMusician) {
    const row = musicianRows.get(oldId);
    if (personId === null || !row) continue;
    ctx.note(personId, str(row, "public_notes"), true, `musicians:${oldId}:publicNotes`);
    ctx.note(personId, str(row, "private_notes"), false, `musicians:${oldId}:privateNotes`);
    const slug = str(row, "slug");
    if (slug) ctx.addresses.push({ path: `/musician/${slug}`, entityId: personId, slug });
  }

  // Item 120: the import makes no contributor records. A contributor's name stays in the archive
  // of each show it credited (`legacyData`); the old row, with its email, stays in the backup.
  for (const row of await ctx.read("contributors")) {
    ctx.tally.drop("contributors", row.id, "no-contributor-records: names stay in the show archive (item 120)");
  }

  await importDefaultInstruments(ctx, musicians);
}

async function importDefaultInstruments(ctx: Ctx, musicians: Row[]): Promise<void> {
  const pairs = new Set<string>();
  const data: Array<{ personId: number; instrumentId: number }> = [];
  const add = (musicianId: number | null, instrumentId: number | null) => {
    if (musicianId === null || instrumentId === null) return;
    const personId = ctx.personByMusician.get(musicianId);
    const mapped = ctx.instrumentByInstrument.get(instrumentId);
    if (!personId || mapped === undefined) return;
    const key = `${personId}:${mapped}`;
    if (pairs.has(key)) return;
    pairs.add(key);
    data.push({ personId, instrumentId: mapped });
  };
  for (const row of musicians) add(Number(row.id), num(row, "default_instrument_id"));
  const defaults = await ctx.read("musician_default_instruments");
  for (const row of defaults) {
    add(num(row, "musician_id"), num(row, "instrument_id"));
    ctx.tally.mapped("musician_default_instruments", row.id);
  }
  await ctx.db.personInstrument.createMany({ data });
}

export async function importBands(ctx: Ctx): Promise<void> {
  const bands = await ctx.read("bands");
  const ids = await bulk(ctx, "BAND", bands, async (batch) => {
    await ctx.db.band.createMany({
      data: batch.map(({ item, id }) => {
        // HSA-297: the reviewed list can set a band's display name. Its slug then follows the
        // display name (the slug step makes it); the old slug stays as an old address.
        const fixed = ctx.settings.nameFixes.bandNames.get(Number(item.id));
        return {
          id,
          name: str(item, "name") ?? `Band ${item.id}`,
          displayName: fixed?.displayName ?? str(item, "display_name"),
          isHunterBand: item.is_hunter_band === undefined ? true : bool(item, "is_hunter_band"),
          slug: fixed ? null : str(item, "slug"),
          legacyId: `bands:${item.id}`,
        };
      }),
    });
  }, () => true, (row) => dateOf(row, "created_at"));
  bands.forEach((row, index) => {
    ctx.bandByBand.set(Number(row.id), ids[index]);
    ctx.tally.mapped("bands", row.id);
    ctx.note(ids[index], str(row, "public_notes"), true, `bands:${row.id}:publicNotes`);
    ctx.note(ids[index], str(row, "private_notes"), false, `bands:${row.id}:privateNotes`);
    const slug = str(row, "slug");
    if (slug) ctx.addresses.push({ path: `/band/${slug}`, entityId: ids[index], slug });
    // HSA-297: a band whose slug follows a new display name keeps its earlier address on this site too.
    if (slug && ctx.settings.nameFixes.bandNames.has(Number(row.id))) ctx.addresses.push({ path: `/bands/${slug}`, entityId: ids[index], slug: null });
  });

  // Band members: a lineup entry at band level, with the dates of joining and leaving.
  const members = await ctx.read("band_musicians");
  const memberInstruments = await ctx.read("band_musician_instruments");
  const usable = members.filter((row) => {
    const personId = ctx.personByMusician.get(num(row, "musician_id") ?? -1);
    const bandId = ctx.bandByBand.get(num(row, "band_id") ?? -1);
    if (!personId || !bandId) {
      ctx.tally.notMapped("band_musicians", row.id, personId === null ? "member is the unknown musician" : "band or musician missing");
      return false;
    }
    return true;
  });
  const lineupIds = await bulk(ctx, "LINEUP_ENTRY", usable, async (batch) => {
    await ctx.db.lineupEntry.createMany({
      data: batch.map(({ item, id }) => {
        const { joined: start, left: end } = membershipDates(ctx.settings.nameFixes, item);
        return {
          id,
          bandId: ctx.bandByBand.get(Number(item.band_id)) as number,
          personId: ctx.personByMusician.get(Number(item.musician_id)) as number,
          dateYear: start.year,
          dateMonth: start.month,
          dateDay: start.day,
          dateEndYear: end.year,
          dateEndMonth: end.month,
          dateEndDay: end.day,
          legacyId: `band_musicians:${item.id}`,
        };
      }),
    });
  }, () => true, (row) => dateOf(row, "created_at"));
  usable.forEach((row, index) => {
    ctx.lineupByBandMusician.set(Number(row.id), lineupIds[index]);
    ctx.tally.mapped("band_musicians", row.id);
    ctx.note(lineupIds[index], str(row, "public_notes"), true, `band_musicians:${row.id}:publicNotes`);
    ctx.note(lineupIds[index], str(row, "private_notes"), false, `band_musicians:${row.id}:privateNotes`);
  });
  await writeInstruments(ctx, memberInstruments, "band_musician_id", ctx.lineupByBandMusician, "band_musician_instruments");
}

/** Write LineupInstrument rows from an old "…_instruments" table. Unique pairs only. */
export async function writeInstruments(
  ctx: Ctx,
  rows: Row[],
  ownerField: string,
  owners: Map<number, number>,
  table: string,
  extra: Array<{ lineupEntryId: number; instrumentId: number }> = [],
): Promise<void> {
  const seen = new Set<string>();
  const data: Array<{ lineupEntryId: number; instrumentId: number }> = [];
  const add = (lineupEntryId: number | undefined, instrumentId: number | undefined) => {
    if (lineupEntryId === undefined || instrumentId === undefined) return false;
    const key = `${lineupEntryId}:${instrumentId}`;
    if (seen.has(key)) return true;
    seen.add(key);
    data.push({ lineupEntryId, instrumentId });
    return true;
  };
  for (const row of rows) {
    const ok = add(owners.get(Number(row[ownerField])), ctx.instrumentByInstrument.get(Number(row.instrument_id)));
    if (ok) ctx.tally.mapped(table, row.id);
    else ctx.tally.notMapped(table, row.id, "entry or instrument was not migrated");
  }
  for (const item of extra) add(item.lineupEntryId, item.instrumentId);
  await ctx.db.lineupInstrument.createMany({ data });
}

// ---------------------------------------------------------------------------------------------
// Places (item 36)

interface PlaceInput {
  kind: string | null;
  name: string;
  parentId: number | null;
  slug: string | null;
  legacyId: string;
  createdAt?: Date | null;
}

async function makePlace(ctx: Ctx, input: PlaceInput, isPublic = true): Promise<{ placeId: number; nameId: number }> {
  const [placeId, nameId] = await newEntities(ctx.db, "PLACE", [isPublic]).then(async ([place]) => {
    const [name] = await newEntities(ctx.db, "PLACE_NAME", [isPublic]);
    return [place, name];
  });
  await ctx.db.place.create({
    data: {
      id: placeId,
      placeKindId: input.kind === null ? null : (ctx.list.placeKind.get(input.kind) ?? null),
      parentId: input.parentId,
      slug: input.slug,
      legacyId: input.legacyId,
    },
  });
  await ctx.db.placeName.create({
    data: { id: nameId, placeId, name: input.name, position: 1, legacyId: input.legacyId },
  });
  ctx.stamp("PLACE", placeId, input.createdAt ?? null);
  ctx.stamp("PLACE_NAME", nameId, input.createdAt ?? null);
  return { placeId, nameId };
}

/** HSA-63: the kind of a place made from a venue's context, from its name; null when unclear. */
export function contextKind(name: string): "campus" | "park" | null {
  if (/\bpark\b/i.test(name)) return "park";
  if (/\b(university|college|campus|suny|uc|umass|state)\b/i.test(name)) return "campus";
  return null;
}

export async function importPlaces(ctx: Ctx): Promise<void> {
  const venues = await ctx.read("venues");
  // HSA-63 (user, 2026-11-30): a venue no show uses was corrected later on the old site; it is not
  // imported, and neither are the towns only it named.
  const usedVenues = new Set((await ctx.read("events")).map((row) => num(row, "venue_id")));
  const shared = new Map<string, number>();
  const usedSlugs = new Set<string>();
  // HSA-297: a place made from text has one name, its latest. A show placed there takes it too.
  const nameOfPlace = new Map<number, number>();

  // HSA-412: the names each place made here has, and the position of its next name.
  const namesOfPlace = new Map<number, { names: Set<string>; next: number }>();
  const addOtherNames = async (placeId: number, otherNames: readonly string[], legacyId: string) => {
    const known = namesOfPlace.get(placeId);
    if (!known) return;
    // Other names of a place from the reviewed list follow its name, in order. A place another
    // venue made first gets the ones it lacks, so the result does not hang on the venue order.
    for (const other of otherNames) {
      if (known.names.has(normalizeName(other))) continue;
      const [otherId] = await newEntities(ctx.db, "PLACE_NAME", [true]);
      await ctx.db.placeName.create({ data: { id: otherId!, placeId, name: other, position: known.next, legacyId } });
      ctx.stamp("PLACE_NAME", otherId!, null);
      known.names.add(normalizeName(other));
      known.next += 1;
    }
  };

  const ensure = async (kind: string | null, name: string, parentId: number | null, legacyId: string, otherNames: readonly string[] = []) => {
    const key = `${kind}|${parentId ?? 0}|${normalizeName(name)}`;
    const found = shared.get(key);
    if (found !== undefined) {
      await addOtherNames(found, otherNames, legacyId);
      return found;
    }
    const made = await makePlace(ctx, { kind, name, parentId, slug: null, legacyId });
    shared.set(key, made.placeId);
    nameOfPlace.set(made.placeId, made.nameId);
    namesOfPlace.set(made.placeId, { names: new Set([normalizeName(name)]), next: 2 });
    await addOtherNames(made.placeId, otherNames, legacyId);
    ctx.line("Places made from text", `place ${made.placeId} (${kind ?? "no kind"}) from ${legacyId}`);
    return made.placeId;
  };

  for (const row of venues) {
    const id = Number(row.id);
    if (!usedVenues.has(id) && !isUnknownVenue(str(row, "name") ?? "")) {
      ctx.tally.drop("venues", id, "venue-with-no-shows (HSA-63)");
      ctx.line("Venues with no shows, not imported (HSA-63, by rule)", `venues:${id}`);
      continue;
    }
    let parent: number | null = null;
    const region = str(row, "state_province");
    // Item 121: the United States sits above the US states, also where the old row has no country.
    const country = countryOf(str(row, "country"), region);
    // HSA-412: the reviewed list can give a venue its right name, town and chain of parents.
    const venueFix = ctx.settings.nameFixes.venueFixes.get(id);
    const city = venueFix?.city ?? str(row, "city");
    let context = str(row, "context");
    let venueName = venueFix?.name ?? str(row, "name") ?? `Venue ${id}`;
    if (country) parent = await ensure("country", country, parent, `venues:${id}:country`);
    if (region) parent = await ensure("region", region, parent, `venues:${id}:stateProvince`);
    if (city) parent = await ensure("city", city, parent, `venues:${id}:city`);
    for (const [index, fixed] of (venueFix?.parents ?? []).entries()) {
      parent = await ensure(fixed.kind, fixed.name, parent, `venues:${id}:parent${index + 1}`, fixed.otherNames);
    }

    // Item 121: a show at "Unknown Venue" or "Unknown Studio Location" sits at its town. No venue
    // place is made. A row with no town at all leaves its shows with no place.
    if (isUnknownVenue(venueName)) {
      if (parent !== null) ctx.placeByVenue.set(id, { placeId: parent, nameId: nameOfPlace.get(parent) ?? null });
      const unknownSlug = str(row, "slug");
      if (unknownSlug && parent !== null) ctx.addresses.push({ path: `/venue/${unknownSlug}`, entityId: parent, slug: unknownSlug });
      ctx.tally.drop("venues", id, "unknown-venue: its shows sit at their town (item 121)");
      ctx.line("Unknown venues", `venues:${id}: ${parent === null ? "no town in the old row: its shows have no place" : `shows sit at place ${parent}`}`);
      if (str(row, "public_notes") || str(row, "private_notes")) ctx.line("Unknown venues", `venues:${id}: its notes are not migrated (no venue place to hold them)`);
      continue;
    }

    // A context that names a festival becomes the event name of the shows there, kind festival
    // (set with the shows; items 21, 121, 147). The old row may have the name and context reversed: then the context
    // is the venue. Any other context (a campus, a park, a hotel) becomes a parent place: campus
    // or park by its name (HSA-63), otherwise no kind, which the curator sets (plan section 4, Venue).
    let festival: string | null = null;
    if (context !== null && isFestivalName(context)) festival = context;
    else if (context !== null && isFestivalName(venueName)) {
      festival = venueName;
      venueName = context;
      context = null;
      ctx.line("Venues with the name and context reversed (swapped by the script)", `venues:${id}`);
    }
    if (festival) ctx.festivalByVenue.set(id, festival);
    else if (context && !venueFix?.parents?.length) {
      // HSA-63 (user, 2026-11-30): a place made from a context stands alone, so the reviewed list
      // can give it its full name ("SUNY" at Oswego is "SUNY Oswego"); two contexts given one name
      // in one town become one place. Its kind follows its name: a campus or a park.
      const name = ctx.settings.nameFixes.contextPlaces.get(`${context}|${city ?? ""}`) ?? context;
      parent = await ensure(contextKind(name), name, parent, `venues:${id}:context`);
    }
    const isFestival = festival !== null;
    const slug = str(row, "slug");
    const venueSlug = slug !== null && !usedSlugs.has(slug) ? slug : null;
    if (venueSlug) usedSlugs.add(venueSlug);
    const made = await makePlace(ctx, {
      kind: "venue",
      name: venueName,
      parentId: parent,
      slug: venueSlug,
      legacyId: `venues:${id}`,
      createdAt: dateOf(row, "created_at"),
    });
    ctx.placeByVenue.set(id, made);
    ctx.tally.mapped("venues", id);
    ctx.note(made.placeId, str(row, "public_notes"), true, `venues:${id}:publicNotes`);
    ctx.note(made.placeId, str(row, "private_notes"), false, `venues:${id}:privateNotes`);
    if (slug) ctx.addresses.push({ path: `/venue/${slug}`, entityId: made.placeId, slug });
    if (context && !isFestival) {
      ctx.line("Venue contexts", venueFix?.parents?.length ? `venues:${id} has a context: replaced by the reviewed parents (VENUE_FIXES)` : `venues:${id} has a context: made a parent place`);
    }
    if (isFestival) ctx.line("Festival venue contexts", `venues:${id}: its context becomes the event name of its shows (festival)`);
  }
}
