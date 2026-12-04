import { randomBytes } from "node:crypto";
import { query } from "./auth-fixtures";
import { addSegment, addSet, addShow, entity, listValue, row, songWorkKind, type ShowSpec, type SongSpec } from "./show-builder";

/**
 * The agreement fixture (docs/CONVENTIONS.md, "Guardrails"): one invented archive with the hard
 * cases that the pages have counted differently. tests/db/agreement.test.ts asserts that every
 * surface (song page, show list filter, show page, admin) gives the same answer on it.
 * Names carry a random suffix. Synthetic data only.
 *
 * The song is in every show below, in the show order (the IDs run against it: see the seed):
 * - `yearOnly`: a show dated 1979 only; the song complete.
 * - `early`: 1979-03-10, labelled "Early", with no order on the date; the song complete, and a
 *   reprise of it later in the set.
 * - `late`: 1979-03-10, labelled "Late", made before the early show; the song and the other
 *   song. (There are no containers, item 148: the rule ignores a segment's parent.)
 * - `fragment`: 1979-04-02; the song as a fragment only.
 * - `privateSegment`: 1979-05-05; the song in a private segment, and the other song public.
 * - `privateSet`: 1979-05-20; the other song in a public set, the song in a private second set.
 * - `canceled`: 1979-06-06; a canceled show with the song complete in its setlist.
 * - `canceledEmpty`: 1979-07-07; a canceled show with no setlist at all (the common real case).
 * - `afterGap`: 1979-08-08; the song complete after three counted shows without it, and the debut
 *   of the later song.
 *
 * The later song is first heard before its debut: as a fragment in `fragment`, then quoted (a
 * public "quotes" reference) by the other song in `privateSet`; it debuts in `afterGap`.
 *
 * The places: a country › a city › a venue, all public. `early` and `canceled` are at the venue,
 * `fragment` at the city itself. So the admin, which counts every show, gives the venue 2 and the
 * city and the country 3; the public pages, which count the counted shows, give 1 and 2.
 */
export type AgreementCase = "yearOnly" | "early" | "late" | "fragment" | "privateSegment" | "privateSet" | "canceled" | "canceledEmpty" | "afterGap";

export interface AgreementFixture {
  tag: string;
  works: { song: number; other: number; medley: number; later: number };
  workSlugs: { song: string; other: string; medley: string; later: string };
  shows: Record<AgreementCase, number>;
  showSlugs: Record<AgreementCase, string>;
  /**
   * Segments by role: the song's first and reprise segments, the container and its child, the
   * fragment, the private segment, and the song in the private set.
   */
  segments: {
    earlyFirst: number;
    earlyReprise: number;
    lateSong: number;
    fragment: number;
    private: number;
    inPrivateSet: number;
    laterFragment: number;
    quoting: number;
  };
  /** The private set. */
  privateSet: number;
  /** The place tree, by ID, and the slug of the city. */
  places: { country: number; city: number; venue: number };
  citySlug: string;
}

/** A public place with one public name. */
async function addPlace(kind: string, parentId: number | null, name: string, slug: string): Promise<number> {
  const id = await entity("PLACE");
  await row("places", ["id", "placeKindId", "parentId", "slug"], [id, await listValue("place_kinds", "name", kind), parentId, slug]);
  await row("place_names", ["id", "placeId", "name", "position"], [await entity("PLACE_NAME"), id, name, 1]);
  return id;
}

export async function seedAgreement(): Promise<AgreementFixture> {
  const tag = randomBytes(4).toString("hex");
  const workKindId = await songWorkKind();
  const setTypeId = await row("set_types", ["name", "displayName"], [`set ${tag}`, ""], false);

  const citySlug = `agreement-city-${tag}`;
  const country = await addPlace("country", null, `Agreement Country ${tag}`, `agreement-country-${tag}`);
  const city = await addPlace("city", country, `Agreement City ${tag}`, citySlug);
  const venue = await addPlace("hall", city, `Agreement Hall ${tag}`, `agreement-hall-${tag}`);

  const workSlugs = { song: `agreement-song-${tag}`, other: `agreement-other-${tag}`, medley: `agreement-medley-${tag}`, later: `agreement-later-${tag}` };
  const work = async (title: string, slug: string) => {
    const id = await entity("WORK");
    await row("works", ["id", "title", "slug", "workKindId"], [id, title, slug, workKindId]);
    return id;
  };
  const works = {
    song: await work(`Agreement Song ${tag}`, workSlugs.song),
    other: await work(`Other Song ${tag}`, workSlugs.other),
    medley: await work(`Agreement Medley ${tag}`, workSlugs.medley),
    later: await work(`Agreement Later ${tag}`, workSlugs.later),
  };

  // A show, with a setlist only when `withSet` is true. Segments take sort keys in call order.
  const show = async (key: AgreementCase, spec: Omit<ShowSpec, "slug" | "year" | "month" | "day"> & { date: [number, number?, number?]; withSet?: boolean }) => {
    const [year, month = null, day = null] = spec.date;
    const slug = `${[year, month, day].filter((n) => n !== null).map((n) => String(n).padStart(2, "0")).join("-")}-${key.toLowerCase()}-${tag}`;
    const id = await addShow({ ...spec, slug, year, month, day });
    const setId = spec.withSet === false ? null : await addSet(id, setTypeId);
    let sortKey = 0;
    const segment = async (s: SongSpec) => {
      sortKey += 1;
      return addSegment(setId!, String(sortKey).padStart(4, "0"), s);
    };
    return { id, slug, segment };
  };

  // The late show is made before the early show, and the year-only show last, so their IDs run
  // against the show order: only the order rule (the labels, the partial date) puts them right.
  const late = await show("late", { date: [1979, 3, 10], timeLabel: "Late" });
  const lateSong = await late.segment({ workId: works.song });
  await late.segment({ workId: works.other });

  const early = await show("early", { date: [1979, 3, 10], timeLabel: "Early", placeId: venue });
  const earlyFirst = await early.segment({ workId: works.song });
  await early.segment({ workId: works.other });
  const earlyReprise = await early.segment({ workId: works.song });

  const fragmentShow = await show("fragment", { date: [1979, 4, 2], placeId: city });
  await fragmentShow.segment({ workId: works.other });
  const fragment = await fragmentShow.segment({ workId: works.song, extent: "FRAGMENT" });
  const laterFragment = await fragmentShow.segment({ workId: works.later, extent: "FRAGMENT" });

  const privateShow = await show("privateSegment", { date: [1979, 5, 5] });
  const privateSegment = await privateShow.segment({ workId: works.song, isPublic: false });
  await privateShow.segment({ workId: works.other });

  const privateSetShow = await show("privateSet", { date: [1979, 5, 20] });
  const quoting = await privateSetShow.segment({ workId: works.other });
  const quotes = await listValue("reference_kinds", "name", "quotes", { ruleKey: "quotes" });
  const reference = await entity("REFERENCE");
  await row("references", ["id", "fromId", "toId", "referenceKindId"], [reference, quoting, works.later, quotes]);
  const privateSet = await addSet(privateSetShow.id, setTypeId, 2, false);
  const inPrivateSet = await addSegment(privateSet, "0001", { workId: works.song });

  const canceled = await show("canceled", { date: [1979, 6, 6], status: "CANCELED", placeId: venue });
  await canceled.segment({ workId: works.song });

  const canceledEmpty = await show("canceledEmpty", { date: [1979, 7, 7], status: "CANCELED", withSet: false });

  const afterGap = await show("afterGap", { date: [1979, 8, 8] });
  await afterGap.segment({ workId: works.song });
  await afterGap.segment({ workId: works.later });

  const yearOnly = await show("yearOnly", { date: [1979] });
  await yearOnly.segment({ workId: works.song });

  // Give the planner statistics on the new rows, as a real archive has.
  await query("ANALYZE");

  const all = { yearOnly, early, late, fragment: fragmentShow, privateSegment: privateShow, privateSet: privateSetShow, canceled, canceledEmpty, afterGap };
  const pick = <T>(f: (s: (typeof all)[AgreementCase]) => T) =>
    Object.fromEntries(Object.entries(all).map(([k, v]) => [k, f(v)])) as Record<AgreementCase, T>;

  return {
    tag,
    works,
    workSlugs,
    shows: pick((s) => s.id),
    showSlugs: pick((s) => s.slug),
    segments: { earlyFirst, earlyReprise, lateSong, fragment, private: privateSegment, inPrivateSet, laterFragment, quoting },
    privateSet,
    places: { country, city, venue },
    citySlug,
  };
}
