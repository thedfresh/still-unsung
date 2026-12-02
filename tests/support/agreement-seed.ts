import { randomBytes } from "node:crypto";
import { query } from "./auth-fixtures";
import { entity, row } from "./public-song-seed";

/**
 * The agreement fixture (docs/CONVENTIONS.md, "Guardrails"): one invented archive with the hard
 * cases that the pages have counted differently. tests/db/agreement.test.ts asserts that every
 * surface (song page, show list filter, show page, admin) gives the same answer on it.
 * Names carry a random suffix. Synthetic data only.
 *
 * The song is in every show below, in date order:
 * - `yearOnly`: a show dated 1979 only; the song complete.
 * - `early`: 1979-03-10, the early show; the song complete, and a reprise of it later in the set.
 * - `late`: 1979-03-10, the late show; a medley container (a segment of the medley work) holds
 *   the song and the other song.
 * - `fragment`: 1979-04-02; the song as a fragment only.
 * - `privateSegment`: 1979-05-05; the song in a private segment, the other song public.
 * - `canceled`: 1979-06-06; a canceled show with the song complete in its setlist.
 */
export type AgreementCase = "yearOnly" | "early" | "late" | "fragment" | "privateSegment" | "canceled";

export interface AgreementFixture {
  tag: string;
  works: { song: number; other: number; medley: number };
  workSlugs: { song: string; other: string; medley: string };
  shows: Record<AgreementCase, number>;
  showSlugs: Record<AgreementCase, string>;
  /** Segments by role: the song's first and reprise segments, the container and its child. */
  segments: { earlyFirst: number; earlyReprise: number; container: number; inContainer: number; fragment: number; private: number };
}

interface ShowSpec {
  date: [number, number?, number?];
  orderOnDate?: number;
  timeLabel?: string;
  status?: "TOOK_PLACE" | "CANCELED";
}

interface SegmentSpec {
  workId: number;
  extent?: "COMPLETE" | "PARTIAL" | "FRAGMENT";
  isPublic?: boolean;
  parentId?: number;
}

export async function seedAgreement(): Promise<AgreementFixture> {
  const tag = randomBytes(4).toString("hex");
  const workKindId = await row("work_kinds", ["name", "tickedByDefault"], [`song ${tag}`, true], false);
  const setTypeId = await row("set_types", ["name", "displayName"], [`set ${tag}`, ""], false);

  const workSlugs = { song: `agreement-song-${tag}`, other: `agreement-other-${tag}`, medley: `agreement-medley-${tag}` };
  const work = async (title: string, slug: string) => {
    const id = await entity("WORK");
    await row("works", ["id", "title", "slug", "workKindId"], [id, title, slug, workKindId]);
    return id;
  };
  const works = {
    song: await work(`Agreement Song ${tag}`, workSlugs.song),
    other: await work(`Other Song ${tag}`, workSlugs.other),
    medley: await work(`Agreement Medley ${tag}`, workSlugs.medley),
  };

  let sortKey = 0;
  const show = async (key: AgreementCase, spec: ShowSpec) => {
    const id = await entity("SHOW");
    const [year, month = null, day = null] = spec.date;
    const slug = `${[year, month, day].filter((n) => n !== null).map((n) => String(n).padStart(2, "0")).join("-")}-${key.toLowerCase()}-${tag}`;
    await row(
      "shows",
      ["id", "slug", "dateYear", "dateMonth", "dateDay", "orderOnDate", "timeLabel", "status"],
      [id, slug, year, month, day, spec.orderOnDate ?? null, spec.timeLabel ?? null, spec.status ?? "TOOK_PLACE"],
    );
    const setId = await entity("SET");
    await row("sets", ["id", "showId", "position", "setTypeId"], [setId, id, 1, setTypeId]);
    const segment = async (s: SegmentSpec) => {
      const segmentId = await entity("SEGMENT", s.isPublic ?? true);
      sortKey += 1;
      await query(
        `INSERT INTO segments (id, "setId", "parentId", "sortKey", "workId", extent, "updatedAt") VALUES ($1, $2, $3, $4, $5, $6::"Extent", now())`,
        [segmentId, setId, s.parentId ?? null, String(sortKey).padStart(4, "0"), s.workId, s.extent ?? "COMPLETE"],
      );
      return segmentId;
    };
    return { id, slug, segment };
  };

  const yearOnly = await show("yearOnly", { date: [1979] });
  await yearOnly.segment({ workId: works.song });

  const early = await show("early", { date: [1979, 3, 10], orderOnDate: 1, timeLabel: "Early" });
  const earlyFirst = await early.segment({ workId: works.song });
  await early.segment({ workId: works.other });
  const earlyReprise = await early.segment({ workId: works.song });

  const late = await show("late", { date: [1979, 3, 10], orderOnDate: 2, timeLabel: "Late" });
  const container = await late.segment({ workId: works.medley });
  const inContainer = await late.segment({ workId: works.song, parentId: container });
  await late.segment({ workId: works.other, parentId: container });

  const fragmentShow = await show("fragment", { date: [1979, 4, 2] });
  await fragmentShow.segment({ workId: works.other });
  const fragment = await fragmentShow.segment({ workId: works.song, extent: "FRAGMENT" });

  const privateShow = await show("privateSegment", { date: [1979, 5, 5] });
  const privateSegment = await privateShow.segment({ workId: works.song, isPublic: false });
  await privateShow.segment({ workId: works.other });

  const canceled = await show("canceled", { date: [1979, 6, 6], status: "CANCELED" });
  await canceled.segment({ workId: works.song });

  const all = { yearOnly, early, late, fragment: fragmentShow, privateSegment: privateShow, canceled };
  const pick = <T>(f: (s: (typeof all)[AgreementCase]) => T) =>
    Object.fromEntries(Object.entries(all).map(([k, v]) => [k, f(v)])) as Record<AgreementCase, T>;

  return {
    tag,
    works,
    workSlugs,
    shows: pick((s) => s.id),
    showSlugs: pick((s) => s.slug),
    segments: { earlyFirst, earlyReprise, container, inContainer, fragment, private: privateSegment },
  };
}
