import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense, type ReactNode } from "react";
import { PublicText } from "@/components/ui/public-text";
import { LONG_NAME, TypeBadge, WholeName } from "@/components/ui/recording-parts";
import { PAGE_COLUMN, SMALL_LINK, viewTabClass } from "@/components/ui/styles";
import { showRowCells } from "@/components/ui/show/show-rows";
import { bandThemeClass } from "@/lib/band-theme";
import { getPublicGuidePage } from "@/lib/data/guide-pages";
import type { PublicRecording } from "@/lib/data/public/show-types";
import { readTapesWanted, type TapeWantedRow } from "@/lib/data/public/tapes-wanted";
import { OUTSIDE_LINK_NOTE, tapedByText } from "@/lib/data/wording/show-page";
import {
  NO_PUBLIC_LINK,
  TAPES_DECADES_LABEL,
  TAPES_DESCRIPTION,
  TAPES_KNOWN_HEADING,
  TAPES_NONE,
  TAPES_TITLE,
  TAPES_VIEW_LABELS,
  TAPES_VIEW_LINES,
  decadeWords,
  tapesRecordingCount,
  tapesSetlistWords,
  tapesShowCount,
  tapesTabCountEnd,
} from "@/lib/data/wording/tapes-wanted";
import { OUTSIDE_LINK } from "@/lib/outside-link";
import { pageMetadata } from "@/lib/seo/page-metadata";
import { periodPath, yearPeriod } from "@/lib/shows/period";
import { DEFAULT_TAPES_VIEW, TAPES_VIEWS, TAPES_WANTED_GUIDE, tapesViewHref, type TapesView } from "@/lib/shows/tapes-wanted";
import { SITE_NAME } from "@/lib/site-config";

// "Hunter on tape" (HSA-666), as one module that both servers draw: the Next.js route
// (`src/app/(public)/tapes/page.tsx`) and the plain public server (`text-routes.tsx`).

/** The page's metadata. The Recordings and the setlist view are indexed; "No setlist or recording" is a bare list of dates, followed but not indexed. */
export async function tapesMetadata(view: TapesView): Promise<Metadata> {
  const title = view === DEFAULT_TAPES_VIEW ? TAPES_TITLE : `${TAPES_TITLE}: ${TAPES_VIEW_LABELS[view]}`;
  return pageMetadata({ title: `${title} – ${SITE_NAME}`, description: TAPES_DESCRIPTION, path: tapesViewHref(view), index: view !== "none" });
}

/** The title and the introduction: the body of the guide page `tapes-wanted`, read as About reads `about`. The title is fixed (plan log, 2026-12-29). */
async function TapesIntro() {
  await connection(); // The page reads at request time: the build has no database.
  const page = await getPublicGuidePage(TAPES_WANTED_GUIDE);
  return (
    <>
      <h1 className="font-display text-title font-semibold text-ink">{TAPES_TITLE}</h1>
      {page && page.body.trim() !== "" ? <PublicText source={page.body} /> : null}
    </>
  );
}

/** One recording under its show: the type pill, each link by its whole name, then the taper. A plain function: the view draws every recording (conventions, section 8). */
function recordingLine(recording: PublicRecording): ReactNode {
  return (
    <li key={recording.id}>
      <TypeBadge type={recording.type} href={recording.links[0]?.url} />
      {recording.links.length === 0 ? <span className="text-muted">{NO_PUBLIC_LINK}</span> : null}
      {recording.links.map((link) => (
        <a key={link.url} href={link.url} {...OUTSIDE_LINK} data-long={link.label.length > LONG_NAME ? "" : undefined}>
          <WholeName name={link.label} />
          <span className="sr-only"> {OUTSIDE_LINK_NOTE}</span>
        </a>
      ))}
      {recording.taper ? <span>{tapedByText(recording.taper)}</span> : null}
    </li>
  );
}

/** The count cell of a row: its recordings in the Recordings view, else its setlist, as the link to the show. */
function rowCount(row: TapeWantedRow, view: TapesView): ReactNode {
  if (view === "recordings") return tapesRecordingCount(row.recordings.length);
  const songs = tapesSetlistWords(row.hasSetlist, row.songs);
  if (!row.hasSetlist || !row.href) return songs;
  return (
    <Link href={row.href} prefetch={false} className={SMALL_LINK}>
      {songs}
      <span className="sr-only">{`: the setlist of ${row.date ?? "Date not known"}`}</span>
    </Link>
  );
}

/** One show: the shared show row, its count, then its recordings in line with the place, or its note (about a missing tape, so not in the Recordings view). A plain function: the view draws every row. */
function tapeRow(row: TapeWantedRow, view: TapesView): ReactNode {
  return (
    <li key={row.id} className={`${row.theme} show-row`}>
      {showRowCells(row)}
      <span className="row-marks">{rowCount(row, view)}</span>
      {row.recordings.length > 0 && <ul className="row-recordings">{row.recordings.map(recordingLine)}</ul>}
      {row.note && view !== "recordings" && (
        <div className="row-note">
          <PublicText source={row.note} />
        </div>
      )}
    </li>
  );
}

/** The rows by year, in the show order; the shows with no known year come last. */
function byYear(rows: readonly TapeWantedRow[]): [number | null, TapeWantedRow[]][] {
  const groups = new Map<number | null, TapeWantedRow[]>();
  for (const row of rows) groups.set(row.year, [...(groups.get(row.year) ?? []), row]);
  const unknown = groups.get(null);
  groups.delete(null);
  return [...groups, ...(unknown ? [[null, unknown] as [null, TapeWantedRow[]]] : [])];
}

/** The decade of a year: 1978 is in the 1970s. */
const decadeOf = (year: number): number => year - (year % 10);

/** The anchor of a decade's first year on the page: `#d1970`. */
const decadeId = (decade: number): string => `d${decade}`;

/** The tabs of the three views, each a plain link to its own address with its count. */
function ViewTabs({ view, counts }: { view: TapesView; counts: Record<TapesView, number> }) {
  return (
    <nav aria-label="Views of the page" className="flex flex-wrap items-end gap-x-6 border-b border-line">
      {TAPES_VIEWS.map((one) => (
        <a key={one} href={tapesViewHref(one)} aria-current={one === view ? "page" : undefined} className={viewTabClass(one === view)}>
          {TAPES_VIEW_LABELS[one]} <span className="font-normal text-muted tabular-nums">{counts[one]}</span>
          <span className="sr-only">{tapesTabCountEnd(counts[one])}</span>
        </a>
      ))}
    </nav>
  );
}

/** The links to each decade of the view, above its years. Nothing with fewer than two decades. */
function DecadeLinks({ decades }: { decades: number[] }) {
  if (decades.length < 2) return null;
  return (
    <nav aria-label={TAPES_DECADES_LABEL} className="flex flex-wrap gap-x-4 gap-y-1 text-small">
      {decades.map((decade) => (
        <a key={decade} href={`#${decadeId(decade)}`} className={SMALL_LINK}>
          {decadeWords(decade)}
        </a>
      ))}
    </nav>
  );
}

/** "Tapes we know exist" (HSA-646): the shows the curator marked, first in the setlist view, in the show order. No heading when it is empty. */
function KnownSection({ rows }: { rows: readonly TapeWantedRow[] }) {
  if (rows.length === 0) return null;
  return (
    <section className="flex flex-col gap-2" aria-labelledby="tapes-known">
      <h2 id="tapes-known" className="flex flex-wrap items-baseline gap-x-3 font-display text-section font-semibold text-ink">
        {TAPES_KNOWN_HEADING}
        <span className="font-sans text-small font-normal text-muted tabular-nums">{tapesShowCount(rows.length)}</span>
      </h2>
      <ol className="show-rows rounded-card border border-line bg-paper">{rows.map((row) => tapeRow(row, "setlist"))}</ol>
    </section>
  );
}

/** One view: the tabs, its line, the decades, "Tapes we know exist" in the setlist view, then one section per year, its heading the link to the year page with the year's count. */
async function TapesViewBody({ of }: { of: TapesView | Promise<TapesView> }) {
  await connection();
  const view = await of;
  const { rows: all, counts } = await readTapesWanted(view);
  const rows = all.filter((row) => row.section === "list");
  const years = byYear(rows);
  const decades = [...new Set(years.flatMap(([year]) => (year === null ? [] : [decadeOf(year)])))];
  const firstOfDecade = new Set(decades.map((decade) => years.find(([year]) => year !== null && decadeOf(year) === decade)![0]));
  return (
    <>
      <ViewTabs view={view} counts={counts} />
      <p className="text-body">{TAPES_VIEW_LINES[view]}</p>
      <KnownSection rows={all.filter((row) => row.section === "known")} />
      <DecadeLinks decades={decades} />
      {all.length === 0 && <p className="text-body">{TAPES_NONE}</p>}
      {years.map(([year, group]) => (
        <section
          key={year ?? "unknown"}
          id={year !== null && firstOfDecade.has(year) ? decadeId(decadeOf(year)) : undefined}
          className="flex scroll-mt-4 flex-col gap-2"
          aria-label={year === null ? "Year not known" : String(year)}
        >
          <h2 className="flex flex-wrap items-baseline gap-x-3 font-display text-section font-semibold text-ink tabular-nums">
            {year === null ? (
              "Year not known"
            ) : (
              <Link href={periodPath(yearPeriod(year))} prefetch={false} className="card-link">
                {year}
              </Link>
            )}
            <span className="font-sans text-small font-normal text-muted">{tapesShowCount(group.length)}</span>
          </h2>
          <ol className="show-rows rounded-card border border-line bg-paper">{group.map((row) => tapeRow(row, view))}</ol>
        </section>
      ))}
    </>
  );
}

/**
 * "Hunter on tape": the title, the introduction, the tabs of the three views with their counts,
 * and the view's shows by year. Next.js gives the view as a promise of its query, read inside the Suspense.
 */
export function TapesArticle({ view }: { view: TapesView | Promise<TapesView> }) {
  return (
    <article className={`${bandThemeClass({ slug: "robert-hunter" })} ${PAGE_COLUMN} flex flex-col gap-4 py-6 *:max-w-4xl`}>
      <Suspense fallback={<h1 className="font-display text-title font-semibold text-ink">{TAPES_TITLE}</h1>}>
        <TapesIntro />
      </Suspense>
      <Suspense fallback={<p>Loading…</p>}>
        <TapesViewBody of={view} />
      </Suspense>
    </article>
  );
}
