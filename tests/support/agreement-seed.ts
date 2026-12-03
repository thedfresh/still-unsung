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
 * - `late`: 1979-03-10, labelled "Late", made before the early show; a medley container (a
 *   segment of the medley work) holds the song and the other song.
 * - `fragment`: 1979-04-02; the song as a fragment only.
 * - `privateSegment`: 1979-05-05; the song in a private segment, the other song public, and the
 *   song again as a public segment inside a private container (private through its parent).
 * - `privateSet`: 1979-05-20; the other song in a public set, the song in a private second set.
 * - `canceled`: 1979-06-06; a canceled show with the song complete in its setlist.
 * - `canceledEmpty`: 1979-07-07; a canceled show with no setlist at all (the common real case).
 * - `afterGap`: 1979-08-08; the song complete after three counted shows without it, and the debut
 *   of the later song.
 *
 * The later song is first heard before its debut: as a fragment in `fragment`, then quoted (a
 * public "quotes" reference) by the other song in `privateSet`; it debuts in `afterGap`.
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
   * fragment, the private segment, the public song inside a private container, and the song in the
   * private set.
   */
  segments: {
    earlyFirst: number;
    earlyReprise: number;
    container: number;
    inContainer: number;
    fragment: number;
    private: number;
    inPrivateContainer: number;
    inPrivateSet: number;
    laterFragment: number;
    quoting: number;
  };
  /** The private set. */
  privateSet: number;
}

export async function seedAgreement(): Promise<AgreementFixture> {
  const tag = randomBytes(4).toString("hex");
  const workKindId = await songWorkKind();
  const setTypeId = await row("set_types", ["name", "displayName"], [`set ${tag}`, ""], false);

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
  const container = await late.segment({ workId: works.medley });
  const inContainer = await late.segment({ workId: works.song, parentId: container });
  await late.segment({ workId: works.other, parentId: container });

  const early = await show("early", { date: [1979, 3, 10], timeLabel: "Early" });
  const earlyFirst = await early.segment({ workId: works.song });
  await early.segment({ workId: works.other });
  const earlyReprise = await early.segment({ workId: works.song });

  const fragmentShow = await show("fragment", { date: [1979, 4, 2] });
  await fragmentShow.segment({ workId: works.other });
  const fragment = await fragmentShow.segment({ workId: works.song, extent: "FRAGMENT" });
  const laterFragment = await fragmentShow.segment({ workId: works.later, extent: "FRAGMENT" });

  const privateShow = await show("privateSegment", { date: [1979, 5, 5] });
  const privateSegment = await privateShow.segment({ workId: works.song, isPublic: false });
  await privateShow.segment({ workId: works.other });
  const privateContainer = await privateShow.segment({ workId: works.medley, isPublic: false });
  const inPrivateContainer = await privateShow.segment({ workId: works.song, parentId: privateContainer });

  const privateSetShow = await show("privateSet", { date: [1979, 5, 20] });
  const quoting = await privateSetShow.segment({ workId: works.other });
  const quotes = await listValue("reference_kinds", "name", "quotes", { ruleKey: "quotes" });
  const reference = await entity("REFERENCE");
  await row("references", ["id", "fromId", "toId", "referenceKindId"], [reference, quoting, works.later, quotes]);
  const privateSet = await addSet(privateSetShow.id, setTypeId, 2, false);
  const inPrivateSet = await addSegment(privateSet, "0001", { workId: works.song });

  const canceled = await show("canceled", { date: [1979, 6, 6], status: "CANCELED" });
  await canceled.segment({ workId: works.song });

  const canceledEmpty = await show("canceledEmpty", { date: [1979, 7, 7], status: "CANCELED", withSet: false });

  const afterGap = await show("afterGap", { date: [1979, 8, 8] });
  await afterGap.segment({ workId: works.song });
  await afterGap.segment({ workId: works.later });

  const yearOnly = await show("yearOnly", { date: [1979] });
  await yearOnly.segment({ workId: works.song });

  // Give the planner statistics on the new rows. Without them the old counting views run slowly on CI.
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
    segments: { earlyFirst, earlyReprise, container, inContainer, fragment, private: privateSegment, inPrivateContainer, inPrivateSet, laterFragment, quoting },
    privateSet,
  };
}
