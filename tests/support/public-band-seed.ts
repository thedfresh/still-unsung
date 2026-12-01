import { randomBytes } from "node:crypto";
import { query } from "./auth-fixtures";

/**
 * Invented bands, people and shows for the band and people page tests (HSA-254), written with
 * plain SQL so the database tests and the browser tests share it. Names carry a random suffix, so
 * parallel tests never collide. Synthetic data only.
 *
 * Band A is one of Hunter's own bands; band B is a band he sat in with; a third band is private.
 * Shows of band A, in date order:
 * - 1977-03 (counted; Jane sings a song there), 1978-05 (counted; Gus is a guest with a flute),
 *   1978-09 (counted; Jane is marked absent), 1979-01 (counted; after Jane's dates);
 * - 1977-06 spurious and 1977-08 private (not counted).
 * Band B has the show 1977-07, with one set played by band A: it counts for both bands.
 * So band A counts 4 + 1 = 5 shows and band B counts 1. Jane is a member of band A from 1977 to
 * 1978, so she played 2 shows (1977-03 and 1978-05), both as a member. Gus played 1, as a guest.
 */
export interface PublicBandFixture {
  tag: string;
  slugs: { bandA: string; bandB: string; hiddenBand: string; jane: string; gus: string; tim: string; hiddenPerson: string; song: string };
  names: { bandA: string; bandB: string; jane: string; gus: string; tim: string; song: string };
  showSlugs: { first: string; guest: string; absent: string; late: string; sitIn: string };
  /** Text that must appear on the pages. */
  visible: string[];
  /** Text that must never appear in any public read or page (an email, a private name, a private note). */
  secret: string[];
}

async function entity(kind: string, isPublic = true): Promise<number> {
  return (await query<{ id: number }>(`INSERT INTO entities (kind, "isPublic") VALUES ($1::"EntityKind", $2) RETURNING id`, [kind, isPublic]))[0].id;
}

async function listValue(table: string, key: string, value: string, extra: Record<string, unknown> = {}): Promise<number> {
  const columns = [key, ...Object.keys(extra)];
  const values = [value, ...Object.values(extra)];
  const marks = values.map((_, i) => `$${i + 1}`).join(", ");
  await query(`INSERT INTO ${table} (${columns.map((c) => `"${c}"`).join(", ")}) VALUES (${marks}) ON CONFLICT DO NOTHING`, values);
  return (await query<{ id: number }>(`SELECT id FROM ${table} WHERE "${key}" = $1`, [value]))[0].id;
}

async function note(body: string, isPublic: boolean, entityId: number): Promise<void> {
  const id = (await query<{ id: number }>(`INSERT INTO notes (body, "isPublic", "updatedAt") VALUES ($1, $2, now()) RETURNING id`, [body, isPublic]))[0].id;
  await query(`INSERT INTO note_attachments ("noteId", "entityId") VALUES ($1, $2)`, [id, entityId]);
}

async function band(name: string, slug: string, isHunterBand: boolean, isPublic = true): Promise<number> {
  const id = await entity("BAND", isPublic);
  await query(`INSERT INTO bands (id, name, slug, "isHunterBand", "updatedAt") VALUES ($1, $2, $3, $4, now())`, [id, name, slug, isHunterBand]);
  return id;
}

async function person(name: string, slug: string, over: { isPublic?: boolean; email?: string; first?: string; last?: string } = {}): Promise<number> {
  const id = await entity("PERSON", over.isPublic ?? true);
  await query(
    `INSERT INTO people (id, name, "firstName", "lastName", key, email, slug, "updatedAt") VALUES ($1, $2, $3, $4, $5, $6, $7, now())`,
    [id, name, over.first ?? null, over.last ?? null, `${slug}-${id}`, over.email ?? null, slug],
  );
  return id;
}

async function show(slug: string, year: number, month: number, bandId: number, over: { isPublic?: boolean; status?: string } = {}): Promise<number> {
  const id = await entity("SHOW", over.isPublic ?? true);
  await query(
    `INSERT INTO shows (id, slug, "dateYear", "dateMonth", "dateDay", "bandId", status, "updatedAt") VALUES ($1, $2, $3, $4, 1, $5, $6::"ShowStatus", now())`,
    [id, slug, year, month, bandId, over.status ?? "TOOK_PLACE"],
  );
  return id;
}

async function set(showId: number, setTypeId: number, bandId: number | null = null): Promise<number> {
  const id = await entity("SET");
  await query(`INSERT INTO sets (id, "showId", position, "setTypeId", "bandId", "updatedAt") VALUES ($1, $2, 1, $3, $4, now())`, [id, showId, setTypeId, bandId]);
  return id;
}

async function lineup(personId: number, columns: Record<string, unknown>, instrumentId: number | null = null): Promise<void> {
  const id = await entity("LINEUP_ENTRY");
  const names = Object.keys(columns);
  const marks = names.map((_, i) => `$${i + 3}`).join(", ");
  await query(`INSERT INTO lineup_entries (id, "personId", "updatedAt"${names.map((n) => `, "${n}"`).join("")}) VALUES ($1, $2, now()${marks ? `, ${marks}` : ""})`, [
    id,
    personId,
    ...Object.values(columns),
  ]);
  if (instrumentId !== null) await query(`INSERT INTO lineup_instruments ("lineupEntryId", "instrumentId") VALUES ($1, $2)`, [id, instrumentId]);
}

export async function seedPublicBands(): Promise<PublicBandFixture> {
  const tag = randomBytes(4).toString("hex");
  const names = {
    bandA: `Test Roadband ${tag}`,
    bandB: `Test Visitors ${tag}`,
    jane: `Jane Roe ${tag}`,
    gus: `Gus Guest ${tag}`,
    tim: `Tim Taper ${tag}`,
    song: `Test Ballad ${tag}`,
  };
  const slugs = {
    bandA: `test-roadband-${tag}`,
    bandB: `test-visitors-${tag}`,
    hiddenBand: `hidden-band-${tag}`,
    jane: `jane-roe-${tag}`,
    gus: `gus-guest-${tag}`,
    tim: `tim-taper-${tag}`,
    hiddenPerson: `hidden-person-${tag}`,
    song: `test-ballad-${tag}`,
  };
  const secret = {
    email: `jane-${tag}@example.test`,
    person: `PRIVATE-PERSON-${tag}`,
    band: `PRIVATE-BAND-${tag}`,
    bandNote: `PRIVATE-BAND-NOTE-${tag}`,
    personNote: `PRIVATE-PERSON-NOTE-${tag}`,
    source: `PRIVATE-BAND-SOURCE-${tag}`,
  };
  const showSlugs = {
    first: `1977-03-01-band-test-${tag}`,
    guest: `1978-05-01-band-test-${tag}`,
    absent: `1978-09-01-band-test-${tag}`,
    late: `1979-01-01-band-test-${tag}`,
    sitIn: `1977-07-01-band-test-${tag}`,
  };

  const setType = await listValue("set_types", "name", `band set ${tag}`, { displayName: "Set" });
  const guitar = await listValue("instruments", "name", `guitar-${tag}`, { displayName: `guitar ${tag}` });
  const flute = await listValue("instruments", "name", `flute-${tag}`, { displayName: `flute ${tag}` });
  const bandA = await band(names.bandA, slugs.bandA, true);
  const bandB = await band(names.bandB, slugs.bandB, false);
  await band(secret.band, slugs.hiddenBand, true, false);

  const jane = await person(names.jane, slugs.jane, { email: secret.email, first: "Jane", last: `Roe${tag}` });
  const gus = await person(names.gus, slugs.gus);
  await person(names.tim, slugs.tim);
  const hidden = await person(secret.person, slugs.hiddenPerson, { isPublic: false });

  // Jane: a member of band A from 1977 to 1978, on guitar, singing. A private person is a member too.
  await lineup(jane, { bandId: bandA, dateYear: 1977, dateEndYear: 1978, sings: true }, guitar);
  await lineup(hidden, { bandId: bandA, dateYear: 1977 });

  const first = await show(showSlugs.first, 1977, 3, bandA);
  const guest = await show(showSlugs.guest, 1978, 5, bandA);
  const absent = await show(showSlugs.absent, 1978, 9, bandA);
  await show(showSlugs.late, 1979, 1, bandA);
  await show(`1977-06-01-band-spurious-${tag}`, 1977, 6, bandA, { status: "SPURIOUS" });
  await show(`1977-08-01-band-private-${tag}`, 1977, 8, bandA, { isPublic: false });
  const sitIn = await show(showSlugs.sitIn, 1977, 7, bandB);
  await set(sitIn, setType, bandA);
  await lineup(gus, { showId: guest }, flute);
  await lineup(jane, { showId: absent, absent: true });

  // A song written for band A, credited to Jane, and sung by her at the first show.
  const workKind = await listValue("work_kinds", "name", `ballad ${tag}`);
  const song = await entity("WORK");
  await query(`INSERT INTO works (id, title, slug, "workKindId", "writtenForBandId", "updatedAt") VALUES ($1, $2, $3, $4, $5, now())`, [song, names.song, slugs.song, workKind, bandA]);
  const role = await listValue("credit_roles", "name", `words ${tag}`);
  const credit = await entity("CREDIT");
  await query(`INSERT INTO credits (id, "workId", "personId", "roleId", kind, "updatedAt") VALUES ($1, $2, $3, $4, 'AS_CREDITED', now())`, [credit, song, jane, role]);
  const firstSet = await set(first, setType);
  const segment = await entity("SEGMENT");
  await query(`INSERT INTO segments (id, "setId", "sortKey", "workId", "updatedAt") VALUES ($1, $2, 'a', $3, now())`, [segment, firstSet, song]);
  const vocal = await entity("VOCAL_ENTRY");
  await query(`INSERT INTO vocal_entries (id, "segmentId", "personId", role, "updatedAt") VALUES ($1, $2, $3, 'LEAD', now())`, [vocal, segment, jane]);

  // Notes, a source that writes about the band, and an outside link.
  await note(`Public band note ${tag}`, true, bandA);
  await note(secret.bandNote, false, bandA);
  await note(`Public person note ${tag}`, true, jane);
  await note(secret.personNote, false, jane);
  const sourceKind = await listValue("source_kinds", "name", "book");
  const about = await listValue("reference_kinds", "name", `main subject ${tag}`);
  const sourceId = await entity("SOURCE");
  await query(`INSERT INTO sources (id, key, title, "sourceKindId", "dateYear", "updatedAt") VALUES ($1, $2, $3, $4, 1990, now())`, [sourceId, `key-${sourceId}`, `Band History ${tag}`, sourceKind]);
  const hiddenSourceId = await entity("SOURCE", false);
  await query(`INSERT INTO sources (id, key, title, "sourceKindId", "dateYear", "updatedAt") VALUES ($1, $2, $3, $4, 1990, now())`, [hiddenSourceId, `key-${hiddenSourceId}`, secret.source, sourceKind]);
  for (const from of [sourceId, hiddenSourceId]) {
    await query(`INSERT INTO "references" (id, "fromId", "toId", "referenceKindId", "updatedAt") VALUES ($1, $2, $3, $4, now())`, [await entity("REFERENCE"), from, bandA, about]);
  }
  const linkSystem = await listValue("link_systems", "name", `Band Wiki ${tag}`, { purpose: "IDENTIFY", urlTemplate: "https://example.test/band/{value}" });
  await query(`INSERT INTO external_ids ("entityId", "linkSystemId", value, "updatedAt") VALUES ($1, $2, $3, now())`, [bandA, linkSystem, `band-${tag}`]);

  return {
    tag,
    slugs,
    names,
    showSlugs,
    visible: [names.bandA, names.jane, `guitar ${tag}`, `Public band note ${tag}`, `Band History ${tag}`, names.song],
    secret: Object.values(secret),
  };
}
