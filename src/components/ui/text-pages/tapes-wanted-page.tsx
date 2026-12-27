import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense, type ReactNode } from "react";
import { PublicText } from "@/components/ui/public-text";
import { SMALL_LINK } from "@/components/ui/styles";
import { showRowCells } from "@/components/ui/show/show-rows";
import { bandThemeClass } from "@/lib/band-theme";
import { getPublicGuidePage } from "@/lib/data/guide-pages";
import { readTapesWanted, type TapeWantedRow } from "@/lib/data/public/tapes-wanted";
import { TAPES_KNOWN_HEADING, TAPES_NONE, TAPES_WANTED_DESCRIPTION, TAPES_WANTED_TITLE, tapesCountWords, tapesKnownCountWords, tapesSetlistWords, tapesToggleWords } from "@/lib/data/wording/tapes-wanted";
import { pageMetadata } from "@/lib/seo/page-metadata";
import { periodPath, yearPeriod } from "@/lib/shows/period";
import { TAPES_WANTED_GUIDE, tapesListHref, type TapesList } from "@/lib/shows/tapes-wanted";
import { SITE_NAME } from "@/lib/site-config";

// "Tapes we're looking for" (HSA-627), as one module that both servers draw: the Next.js route
// (`src/app/(public)/tapes-wanted/page.tsx`) and the plain public server (`text-routes.tsx`).

/** The page's metadata. The default list is indexed; the toggle's list is a filtered view, followed but not indexed. */
export async function tapesWantedMetadata(list: TapesList): Promise<Metadata> {
  return pageMetadata({ title: `${TAPES_WANTED_TITLE} – ${SITE_NAME}`, description: TAPES_WANTED_DESCRIPTION, path: tapesListHref(list), index: list === "setlist" });
}

/** The title and the introduction: the guide page `tapes-wanted`, read as About reads `about`. With no public guide page, only the fixed title. */
async function TapesIntro() {
  await connection(); // The page reads at request time: the build has no database.
  const page = await getPublicGuidePage(TAPES_WANTED_GUIDE);
  return (
    <>
      <h1 className="font-display text-title font-semibold text-ink">{page?.title || TAPES_WANTED_TITLE}</h1>
      {page && page.body.trim() !== "" ? <PublicText source={page.body} /> : null}
    </>
  );
}

/** One show: the date (the link to the show), the place words, the band with its dot, the setlist link with its count, then its note. A plain function: the list draws every row (conventions, section 8). */
function tapeRow(row: TapeWantedRow): ReactNode {
  const date = row.date ?? "Date not known";
  const songs = tapesSetlistWords(row.hasSetlist, row.songs);
  return (
    <li key={row.id} className={`${row.theme} show-row`}>
      {showRowCells(row)}
      <span className="row-marks">
        {row.hasSetlist && row.href ? (
          <Link href={row.href} prefetch={false} className={SMALL_LINK}>
            {songs}
            <span className="sr-only">{`: the setlist of ${date}`}</span>
          </Link>
        ) : (
          songs
        )}
      </span>
      {row.note && (
        <div className="col-span-full text-small text-body">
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

/** The count line and the toggle: a plain link to the other list's address. */
function ListHeader({ list, counts }: { list: TapesList; counts: Record<TapesList, number> }) {
  const words = tapesCountWords(list, counts[list]);
  const other: TapesList = list === "setlist" ? "dated" : "setlist";
  return (
    <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1 border-b border-line pb-2.5">
      <p className="text-body">
        <strong className="font-display text-lead font-semibold text-ink">{words.count}</strong> {words.rest}
      </p>
      <Link href={tapesListHref(other)} prefetch={false} className={SMALL_LINK}>
        {tapesToggleWords(other, counts[other])}
      </Link>
    </div>
  );
}

/** "Tapes we know exist" (HSA-646): the shows the curator marked, above the list, in the show order. No heading when it is empty. */
function KnownSection({ rows }: { rows: readonly TapeWantedRow[] }) {
  if (rows.length === 0) return null;
  return (
    <section className="flex flex-col gap-2" aria-labelledby="tapes-known">
      <h2 id="tapes-known" className="flex flex-wrap items-baseline gap-x-3 font-display text-section font-semibold text-ink">
        {TAPES_KNOWN_HEADING}
        <span className="font-sans text-small font-normal text-muted tabular-nums">{tapesKnownCountWords(rows.length)}</span>
      </h2>
      <ol className="flex flex-col rounded-card border border-line bg-paper">{rows.map(tapeRow)}</ol>
    </section>
  );
}

/** The list: "Tapes we know exist", the header, then one section per year, its heading the link to the year page with the year's count. */
async function WantedList({ of }: { of: TapesList | Promise<TapesList> }) {
  await connection();
  const list = await of;
  const { rows: all, counts } = await readTapesWanted(list);
  const rows = all.filter((row) => row.section === "list");
  return (
    <>
      <KnownSection rows={all.filter((row) => row.section === "known")} />
      <ListHeader list={list} counts={counts} />
      {rows.length === 0 && <p className="text-body">{TAPES_NONE}</p>}
      {byYear(rows).map(([year, group]) => (
        <section key={year ?? "unknown"} className="flex flex-col gap-2" aria-label={year === null ? "Year not known" : String(year)}>
          <h2 className="flex flex-wrap items-baseline gap-x-3 font-display text-section font-semibold text-ink tabular-nums">
            {year === null ? (
              "Year not known"
            ) : (
              <Link href={periodPath(yearPeriod(year))} prefetch={false} className="card-link">
                {year}
              </Link>
            )}
            <span className="font-sans text-small font-normal text-muted">{tapesCountWords(list, group.length).count}</span>
          </h2>
          <ol className="flex flex-col rounded-card border border-line bg-paper">{group.map(tapeRow)}</ol>
        </section>
      ))}
    </>
  );
}

/**
 * "Tapes we're looking for": the title, the introduction, "Tapes we know exist", the count line
 * with the toggle, and the shows by year. Next.js gives the list as a promise of its query, read inside the Suspense.
 */
export function TapesWantedArticle({ list }: { list: TapesList | Promise<TapesList> }) {
  return (
    <article className={`${bandThemeClass({ slug: "robert-hunter" })} mx-auto flex w-full max-w-4xl flex-col gap-4 px-4 py-6 sm:px-6`}>
      <Suspense fallback={<h1 className="font-display text-title font-semibold text-ink">{TAPES_WANTED_TITLE}</h1>}>
        <TapesIntro />
      </Suspense>
      <Suspense fallback={<p>Loading…</p>}>
        <WantedList of={list} />
      </Suspense>
    </article>
  );
}
