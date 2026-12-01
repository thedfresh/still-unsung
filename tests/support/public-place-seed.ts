import { randomBytes } from "node:crypto";
import { query } from "./auth-fixtures";

/**
 * Invented places and shows for the place page tests (HSA-253), written with plain SQL so the
 * database tests and the browser tests share it. Names carry a random suffix, so parallel tests
 * never collide. Synthetic data only.
 *
 * The tree is country › region › city › two venues (a hall with two names, and a club), and a
 * private venue in the city. The shows, in date order:
 * - at the hall: 1977-01 and 1977-06 under the old name, 1979-03 under the new name, 1980-01 with
 *   no name of its own (it uses the latest name), 1981-01 spurious (not counted), 1982-01 a studio
 *   date (not counted), 1983-01 a private show (not counted);
 * - at the club: 1978-05;
 * - at the city itself: 1984-01;
 * - at the private venue: 1985-01 (counted for the city; the venue's name never shows).
 * So the hall counts 4, the club 1, the city 4 + 1 + 1 + 1 = 7, the region and the country 7.
 */
export interface PublicPlaceFixture {
  tag: string;
  slugs: { country: string; region: string; city: string; hall: string; club: string; hidden: string };
  names: { country: string; region: string; city: string; hallOld: string; hallNew: string; club: string };
  showSlugs: { hallOld1: string; hallOld2: string; hallNew: string; hallDefault: string; club: string; city: string };
  /** Text the hall's page must show. */
  visible: string[];
  /** Text that must never appear in any public read or page. */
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

/** A place with its names (oldest first). Returns the place ID and the name IDs. */
async function place(
  kindId: number,
  parentId: number | null,
  slug: string,
  names: string[],
  isPublic = true,
): Promise<{ id: number; nameIds: number[] }> {
  const id = await entity("PLACE", isPublic);
  await query(`INSERT INTO places (id, "placeKindId", "parentId", slug, "updatedAt") VALUES ($1, $2, $3, $4, now())`, [id, kindId, parentId, slug]);
  const nameIds: number[] = [];
  for (const [i, name] of names.entries()) {
    const nameId = await entity("PLACE_NAME", isPublic);
    await query(`INSERT INTO place_names (id, "placeId", name, position, "updatedAt") VALUES ($1, $2, $3, $4, now())`, [nameId, id, name, i + 1]);
    nameIds.push(nameId);
  }
  return { id, nameIds };
}

async function show(
  slug: string,
  year: number,
  month: number,
  at: { placeId: number; placeNameId?: number | null },
  over: { isPublic?: boolean; status?: string; showTypeId?: number } = {},
): Promise<void> {
  const id = await entity("SHOW", over.isPublic ?? true);
  await query(
    `INSERT INTO shows (id, slug, "dateYear", "dateMonth", "dateDay", "placeId", "placeNameId", status, "showTypeId", "updatedAt")
     VALUES ($1, $2, $3, $4, 1, $5, $6, $7::"ShowStatus", $8, now())`,
    [id, slug, year, month, at.placeId, at.placeNameId ?? null, over.status ?? "TOOK_PLACE", over.showTypeId ?? null],
  );
}

export async function seedPublicPlaces(): Promise<PublicPlaceFixture> {
  const tag = randomBytes(4).toString("hex");
  const kinds = {
    country: await listValue("place_kinds", "name", "country"),
    region: await listValue("place_kinds", "name", "region"),
    city: await listValue("place_kinds", "name", "city"),
    hall: await listValue("place_kinds", "name", "hall"),
  };
  const studio = await listValue("show_types", "name", `studio ${tag}`, { includeInStats: false });
  const names = {
    country: `Testland ${tag}`,
    region: `North Region ${tag}`,
    city: `Test City ${tag}`,
    hallOld: `The Old Hall ${tag}`,
    hallNew: `Grand Hall ${tag}`,
    club: `The Basement Club ${tag}`,
  };
  const slugs = {
    country: `testland-${tag}`,
    region: `north-region-${tag}`,
    city: `test-city-${tag}`,
    hall: `grand-hall-${tag}`,
    club: `basement-club-${tag}`,
    hidden: `private-venue-${tag}`,
  };
  const secret = { venue: `PRIVATE-VENUE-${tag}`, note: `PRIVATE-PLACE-NOTE-${tag}`, nameNote: `PRIVATE-NAME-NOTE-${tag}`, source: `PRIVATE-PLACE-SOURCE-${tag}` };

  const country = await place(kinds.country, null, slugs.country, [names.country]);
  const region = await place(kinds.region, country.id, slugs.region, [names.region]);
  const city = await place(kinds.city, region.id, slugs.city, [names.city]);
  const hall = await place(kinds.hall, city.id, slugs.hall, [names.hallOld, names.hallNew]);
  const club = await place(kinds.hall, city.id, slugs.club, [names.club]);
  const hidden = await place(kinds.hall, city.id, slugs.hidden, [secret.venue], false);

  const showSlugs = {
    hallOld1: `1977-01-01-place-test-${tag}`,
    hallOld2: `1977-06-01-place-test-${tag}`,
    hallNew: `1979-03-01-place-test-${tag}`,
    hallDefault: `1980-01-01-place-test-${tag}`,
    club: `1978-05-01-place-test-${tag}`,
    city: `1984-01-01-place-test-${tag}`,
  };
  await show(showSlugs.hallOld1, 1977, 1, { placeId: hall.id, placeNameId: hall.nameIds[0] });
  await show(showSlugs.hallOld2, 1977, 6, { placeId: hall.id, placeNameId: hall.nameIds[0] });
  await show(showSlugs.hallNew, 1979, 3, { placeId: hall.id, placeNameId: hall.nameIds[1] });
  await show(showSlugs.hallDefault, 1980, 1, { placeId: hall.id });
  await show(`1981-01-01-place-spurious-${tag}`, 1981, 1, { placeId: hall.id }, { status: "SPURIOUS" });
  await show(`1982-01-01-place-studio-${tag}`, 1982, 1, { placeId: hall.id }, { showTypeId: studio });
  await show(`1983-01-01-place-private-${tag}`, 1983, 1, { placeId: hall.id }, { isPublic: false });
  await show(showSlugs.club, 1978, 5, { placeId: club.id });
  await show(showSlugs.city, 1984, 1, { placeId: city.id });
  await show(`1985-01-01-place-hidden-${tag}`, 1985, 1, { placeId: hidden.id, placeNameId: hidden.nameIds[0] });

  // Notes on the name (the reason for the change) and on the place; written about; an outside link.
  await note(`The hall was sold in 1978 ${tag}`, true, hall.nameIds[1]);
  await note(secret.nameNote, false, hall.nameIds[1]);
  await note(`Public place note ${tag}`, true, hall.id);
  await note(secret.note, false, hall.id);
  const sourceKind = await listValue("source_kinds", "name", "book");
  const sourceId = await entity("SOURCE");
  await query(`INSERT INTO sources (id, key, title, "sourceKindId", "dateYear", "updatedAt") VALUES ($1, $2, $3, $4, 1990, now())`, [sourceId, `key-${sourceId}`, `Hall History ${tag}`, sourceKind]);
  const hiddenSourceId = await entity("SOURCE", false);
  await query(`INSERT INTO sources (id, key, title, "sourceKindId", "dateYear", "updatedAt") VALUES ($1, $2, $3, $4, 1990, now())`, [hiddenSourceId, `key-${hiddenSourceId}`, secret.source, sourceKind]);
  const about = await listValue("reference_kinds", "name", `main subject ${tag}`);
  for (const from of [sourceId, hiddenSourceId]) {
    await query(`INSERT INTO "references" (id, "fromId", "toId", "referenceKindId", "updatedAt") VALUES ($1, $2, $3, $4, now())`, [await entity("REFERENCE"), from, hall.id, about]);
  }
  const linkSystem = await listValue("link_systems", "name", `Place Wiki ${tag}`, { purpose: "IDENTIFY", urlTemplate: "https://example.test/place/{value}" });
  await query(`INSERT INTO external_ids ("entityId", "linkSystemId", value, "updatedAt") VALUES ($1, $2, $3, now())`, [hall.id, linkSystem, `hall-${tag}`]);

  return {
    tag,
    slugs,
    names,
    showSlugs,
    visible: [names.hallOld, names.hallNew, `The hall was sold in 1978 ${tag}`, `Public place note ${tag}`, `Hall History ${tag}`, names.city, names.region, names.country],
    secret: Object.values(secret),
  };
}
