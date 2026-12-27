import { query } from "./auth-fixtures";
import { GUIDE_SLUG, LEAK_MARK, planArchive, rankedShows, type ArchivePlan } from "./archive-plan";
import { listValue, showTypeId, songWorkKind } from "./show-builder";

/**
 * Write the realistic generated archive (`archive-plan.ts`) with plain bulk SQL: a few dozen
 * statements, not tens of thousands. Seed it once per run, then it runs `ANALYZE`, so the planner
 * has the statistics a real archive would have (HSA-289). Synthetic data only.
 */

/** Make entity rows in bulk. Returns the new IDs in the order of `flags`. */
async function entities(kind: string, flags: boolean[]): Promise<number[]> {
  if (flags.length === 0) return [];
  const rows = await query<{ id: number }>(
    `INSERT INTO entities (kind, "isPublic") SELECT $1::"EntityKind", f FROM unnest($2::boolean[]) WITH ORDINALITY AS t(f, n) ORDER BY n RETURNING id`,
    [kind, flags],
  );
  return rows.map((r) => r.id).sort((a, b) => a - b);
}

/** Insert rows in bulk: `columns` maps a column to its Postgres type; `rows` holds one array per column. */
async function insert(table: string, columns: Record<string, string>, rows: Record<string, unknown>[], stamp = true): Promise<void> {
  if (rows.length === 0) return;
  const names = Object.keys(columns);
  const arrays = names.map((name) => rows.map((row) => row[name] ?? null));
  const casts = names.map((name, i) => `$${i + 1}::${columns[name]}[]`).join(", ");
  const target = [...names.map((n) => `"${n}"`), ...(stamp ? ['"updatedAt"'] : [])].join(", ");
  await query(`INSERT INTO ${table} (${target}) SELECT *${stamp ? ", now()" : ""} FROM unnest(${casts})`, arrays);
}

/** Every citation has a working note and an excerpt: both are private, whatever its source. */
const CITATION_COLUMNS = { entityId: "int", sourceId: "int", aspect: '"CitationAspect"', note: "text", excerpt: "text" };
const PRIVATE_CITATION_TEXT = { note: `${LEAK_MARK} citation note`, excerpt: `${LEAK_MARK} citation excerpt` };

/**
 * The private kinds the plan's lists do not hold (HSA-319): a private source, a private guide page,
 * and a version whose wording is not public. A public guide page links each private record, with
 * the author's own words as the label: a public page shows those words and no link.
 */
async function seedPrivateItems(plan: ArchivePlan, ids: { shows: number[]; works: number[]; sets: number[]; segments: number[] }): Promise<void> {
  // A private source, cited by every public show beside the public one.
  const [sourceId] = await entities("SOURCE", [false]);
  await insert("sources", { id: "int", key: "text", title: "text", slug: "text" }, [{ id: sourceId, key: `${LEAK_MARK}-private-source`, title: "Zzleak Private Source", slug: `${LEAK_MARK}-private-source` }]);
  const citing = plan.shows.flatMap((show, i) => (show.isPublic ? [ids.shows[i]] : []));
  await insert("citations", CITATION_COLUMNS, citing.map((entityId) => ({ entityId, sourceId, aspect: "SHOW_SETLIST", ...PRIVATE_CITATION_TEXT })));

  // A private guide page, and a public one that links the private records.
  const venue = plan.places.findIndex((p) => !p.isPublic && p.kind === "hall");
  const work = plan.works.findIndex((w) => !w.isPublic);
  const body = [
    `A [[venue:${plan.places[venue].name}|house concert]], a [[song:${plan.works[work].title}|lost song]],`,
    `a [[source:Zzleak Private Source|notebook]] and [[guide:${LEAK_MARK}-guide-draft|a draft]].`,
  ].join(" ");
  const [draftId, guideId] = await entities("GUIDE_PAGE", [false, true]);
  await insert("guide_pages", { id: "int", slug: "text", title: "text", body: "text" }, [
    { id: draftId, slug: `${LEAK_MARK}-guide-draft`, title: "Zzleak Guide Draft", body: `${LEAK_MARK} guide body` },
    { id: guideId, slug: GUIDE_SLUG, title: "Invented guide", body },
  ]);

  // Rights-limited words: a version of a public work, with its wording not public, sung on the largest show.
  const [biggest] = rankedShows(plan)[0];
  const segment = plan.segments.findIndex(
    (s) => plan.sets[s.set].show === biggest && plan.sets[s.set].isPublic && s.isPublic && s.work !== null && plan.works[s.work].isPublic && s.delivery === null,
  );
  const workId = ids.works[plan.segments[segment].work!];
  const [versionId, passageId, versionPassageId, portionId] = [
    ...(await entities("VERSION", [true])),
    ...(await entities("PASSAGE", [true])),
    ...(await entities("VERSION_PASSAGE", [true])),
    ...(await entities("PORTION_ENTRY", [true])),
  ];
  await insert("versions", { id: "int", workId: "int", name: "text" }, [{ id: versionId, workId, name: "As sung" }]);
  await insert("passages", { id: "int", workId: "int", label: "text" }, [{ id: passageId, workId, label: "verse 1" }]);
  await insert("version_passages", { id: "int", versionId: "int", position: "int", passageId: "int", wording: "text" }, [
    { id: versionPassageId, versionId, position: 1, passageId, wording: `${LEAK_MARK} wording of the verse` },
  ]);
  await query(`UPDATE segments SET "wordsVersionId" = $1 WHERE id = $2`, [versionId, ids.segments[segment]]);
  await insert("portion_entries", { id: "int", segmentId: "int", position: "int", passageId: "int" }, [{ id: portionId, segmentId: ids.segments[segment], position: 1, passageId }]);

  // Words as heard with no flag, on the same show, which the leak test draws in each view: of the
  // song above, and of stage talk marked for the show page.
  await query(`UPDATE segments SET "wordsAsHeard" = $1 WHERE id = $2`, [`${LEAK_MARK} words sung`, ids.segments[segment]]);
  const [talkId] = await entities("SEGMENT", [true]);
  await insert("segments", { id: "int", setId: "int", sortKey: "text", delivery: '"Delivery"', wordsAsHeard: "text", summary: "text", onShowPage: "boolean" }, [
    { id: talkId, setId: ids.sets[plan.segments[segment].set], sortKey: "zz", delivery: "SPOKEN", wordsAsHeard: `${LEAK_MARK} words spoken`, summary: "Invented talk to the audience.", onShowPage: true },
  ]);
}

export interface RealisticArchive {
  plan: ArchivePlan;
  /** The IDs written, parallel to each list of the plan. */
  ids: { shows: number[]; works: number[]; people: number[]; bands: number[]; places: number[]; sets: number[]; segments: number[] };
}

export async function seedRealisticArchive(): Promise<RealisticArchive> {
  const plan = planArchive();
  const workKindId = await songWorkKind();
  const setTypes = {
    set: await listValue("set_types", "name", "set", { displayName: "Set", includeInStats: true }),
    soundcheck: await listValue("set_types", "name", "soundcheck", { displayName: "Soundcheck", includeInStats: false }),
  };
  const placeKinds: Record<string, number> = {};
  for (const kind of ["country", "region", "city", "hall"]) placeKinds[kind] = await listValue("place_kinds", "name", kind);

  const placeIds = await entities("PLACE", plan.places.map((p) => p.isPublic));
  // A parent comes before its children in the plan, and one statement checks the keys at its end.
  await insert("places", { id: "int", slug: "text", parentId: "int", placeKindId: "int" }, plan.places.map((p, i) => ({
    id: placeIds[i], slug: p.slug, parentId: p.parent === null ? null : placeIds[p.parent], placeKindId: placeKinds[p.kind],
  })));
  const nameIds = await entities("PLACE_NAME", plan.places.map((p) => p.isPublic));
  await insert("place_names", { id: "int", placeId: "int", name: "text", position: "int" }, plan.places.map((p, i) => ({
    id: nameIds[i], placeId: placeIds[i], name: p.name, position: 1,
  })));

  const bandIds = await entities("BAND", plan.bands.map((b) => b.isPublic));
  await insert("bands", { id: "int", name: "text", slug: "text", isHunterBand: "boolean" }, plan.bands.map((b, i) => ({ id: bandIds[i], name: b.name, slug: b.slug, isHunterBand: b.isHunterBand })));

  const personIds = await entities("PERSON", plan.people.map((p) => p.isPublic));
  await insert("people", { id: "int", name: "text", key: "text", slug: "text", email: "text" }, plan.people.map((p, i) => ({
    id: personIds[i], name: p.name, key: `${p.slug}-${personIds[i]}`, slug: p.slug, email: p.email,
  })));

  const workIds = await entities("WORK", plan.works.map((w) => w.isPublic));
  await insert("works", { id: "int", title: "text", slug: "text", workKindId: "int" }, plan.works.map((w, i) => ({
    id: workIds[i], title: w.title, slug: w.slug, workKindId,
  })));
  // The private match spellings are one array each, so they cannot go through the bulk insert.
  await query(`UPDATE works SET "matchSpellings" = ARRAY[$1::text || ' spelling ' || id::text] WHERE id = ANY($2::int[])`, [LEAK_MARK, workIds]);

  const memberIds = await entities("LINEUP_ENTRY", plan.members.map(() => true));
  await insert("lineup_entries", { id: "int", bandId: "int", personId: "int" }, plan.members.map((m, i) => ({ id: memberIds[i], bandId: bandIds[m.band], personId: personIds[m.person] })));

  const showIds = await entities("SHOW", plan.shows.map((s) => s.isPublic));
  const typeId = await showTypeId();
  await insert(
    "shows",
    { id: "int", slug: "text", dateYear: "int", dateMonth: "int", dateDay: "int", orderOnDate: "int", status: '"ShowStatus"', dateCertainty: '"Certainty"', placeId: "int", bandId: "int", legacyData: "jsonb", showTypeId: "int" },
    plan.shows.map((s, i) => ({
      id: showIds[i], slug: s.slug, dateYear: s.year, dateMonth: s.month, dateDay: s.day, orderOnDate: s.orderOnDate, status: s.status, dateCertainty: s.dateCertainty,
      placeId: s.place === null ? null : placeIds[s.place], bandId: bandIds[s.band], legacyData: JSON.stringify({ note: s.legacy }), showTypeId: typeId,
    })),
  );

  const setIds = await entities("SET", plan.sets.map((s) => s.isPublic));
  await insert("sets", { id: "int", showId: "int", position: "int", setTypeId: "int" }, plan.sets.map((s, i) => ({ id: setIds[i], showId: showIds[s.show], position: s.position, setTypeId: setTypes[s.kind] })));

  const segmentIds = await entities("SEGMENT", plan.segments.map((s) => s.isPublic));
  await insert(
    "segments",
    { id: "int", setId: "int", sortKey: "text", workId: "int", extent: '"Extent"', joinsNext: '"Join"', delivery: '"Delivery"', wordsAsHeard: "text" },
    plan.segments.map((s, i) => ({
      id: segmentIds[i], setId: setIds[s.set], sortKey: s.sortKey, workId: s.work === null ? null : workIds[s.work],
      extent: s.extent, joinsNext: s.joins ? "RUNS_INTO" : "STOPS", delivery: s.delivery, wordsAsHeard: s.wordsAsHeard,
    })),
  );

  const noteIds = await query<{ id: number }>(
    `INSERT INTO notes (body, "isPublic", "updatedAt") SELECT b, p, now() FROM unnest($1::text[], $2::boolean[]) WITH ORDINALITY AS t(b, p, n) ORDER BY n RETURNING id`,
    [plan.notes.map((n) => n.body), plan.notes.map((n) => n.isPublic)],
  );
  const sortedNotes = noteIds.map((r) => r.id).sort((a, b) => a - b);
  await insert("note_attachments", { noteId: "int", entityId: "int" }, plan.notes.map((n, i) => ({ noteId: sortedNotes[i], entityId: showIds[n.show] })), false);

  // One public source whose private extracted text carries the leak mark, cited by every public
  // show: the Sources view loads it, so the leak test finds the text by value (item 150).
  const [sourceId] = await entities("SOURCE", [true]);
  await insert("sources", { id: "int", key: "text", title: "text", extractedText: "text" }, [{ id: sourceId, key: "invented-notebook", title: "Invented notebook", extractedText: `${LEAK_MARK} stored text of the notebook` }]);
  const citing = plan.shows.flatMap((show, i) => (show.isPublic ? [showIds[i]] : []));
  await insert("citations", CITATION_COLUMNS, citing.map((entityId) => ({ entityId, sourceId, aspect: "SHOW_SETLIST", ...PRIVATE_CITATION_TEXT })));

  await seedPrivateItems(plan, { shows: showIds, works: workIds, sets: setIds, segments: segmentIds });

  // The planner needs statistics on the new rows, or a view can pick a slow plan (the CI speed check).
  await query("ANALYZE");
  return { plan, ids: { shows: showIds, works: workIds, people: personIds, bands: bandIds, places: placeIds, sets: setIds, segments: segmentIds } };
}
