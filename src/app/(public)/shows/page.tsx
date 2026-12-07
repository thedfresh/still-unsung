import type { Metadata } from "next";
import { Suspense } from "react";
import { BandChips } from "@/components/ui/show/band-chips";
import { ShowTimeline } from "@/components/ui/show/show-timeline";
import { ShowListForm, ShowListView } from "@/components/ui/show/show-list-view";
import { SMALL_LINK } from "@/components/ui/styles";
import { bandThemeClass } from "@/lib/band-theme";
import { listPublicShowIndex, listPublicShows } from "@/lib/data/public/show-list";
import { hasListFilter } from "@/lib/shows/show-list";
import { pageMetadata } from "@/lib/seo/page-metadata";
import { SITE_NAME } from "@/lib/site-config";
import { parseShowListQuery } from "@/lib/validation/show-list";

/**
 * The shows index (P2, HSA-306, HSA-414): every counted show in one list in date order, with no
 * paging. The six band-group chips filter the list; each year is a jump link to its place in it.
 * The year pages stay, for links and the sitemap.
 * Only the plain index is indexed; its canonical link is `/shows`. With a text filter (a date range,
 * place, band or person, song or "all"), `/shows` is the filtered list: it is not indexed (SEO rules,
 * "List and browse pages"). A typed year, month or date with no other filter goes to its own page;
 * `src/proxy.ts` sends that redirect.
 */
export async function generateMetadata({ searchParams }: PageProps<"/shows">): Promise<Metadata> {
  const query = parseShowListQuery(await searchParams);
  const plain = !hasListFilter(query) && query.band.length === 0 && query.page === 1;
  return pageMetadata({
    title: `Shows – ${SITE_NAME}`,
    description: "Every show in the archive in date order, with its setlist. Filter by band, or jump to a year.",
    path: "/shows",
    index: plain,
  });
}

/** The years and the chips. It reads at request time: it reads the query string, and the build has no database. */
async function Index({ searchParams }: Pick<PageProps<"/shows">, "searchParams">) {
  const query = parseShowListQuery(await searchParams);
  const index = await listPublicShowIndex(query, undefined, { cards: true });
  return (
    <>
      <BandChips chips={index.chips} allCount={index.allBands} path="/shows" />
      <p className="text-body" role="status">
        {index.total === 0 ? "No show matches." : `${index.total} ${index.total === 1 ? "show" : "shows"} in ${index.years.length} ${index.years.length === 1 ? "year" : "years"}.`}{" "}
        Spurious, canceled and studio shows, and shows Hunter did not play, are not counted. The counts are provisional: some counting rules are still open.
      </p>
      <nav aria-label="Jump to a year">
        <ul className="flex flex-wrap gap-x-6 gap-y-2">
          {index.years.map(({ year, count }) => (
            <li key={year}>
              <a href={`#shows-${year}`} className={SMALL_LINK}>
                {year}
              </a>{" "}
              <span className="text-small text-body">({count})</span>
            </li>
          ))}
        </ul>
      </nav>
      <ShowTimeline cards={index.cards} by="year" band={query.band} />
    </>
  );
}

/** The filtered list: every filter in the address. */
async function FilteredList({ searchParams }: Pick<PageProps<"/shows">, "searchParams">) {
  const query = parseShowListQuery(await searchParams);
  const list = await listPublicShows(query);
  return (
    <>
      <ShowListForm query={query} list={list} />
      <ShowListView query={query} list={list} />
    </>
  );
}

async function ShowsBody({ searchParams }: Pick<PageProps<"/shows">, "searchParams">) {
  const query = parseShowListQuery(await searchParams);
  return hasListFilter(query) ? <FilteredList searchParams={searchParams} /> : <Index searchParams={searchParams} />;
}

export default function ShowsRoute({ searchParams }: PageProps<"/shows">) {
  return (
    <article className={`${bandThemeClass({ slug: "robert-hunter" })} mx-auto flex w-full max-w-site flex-col gap-4 px-4 py-6 sm:px-6`}>
      <h1 className="text-section font-semibold text-ink">Shows</h1>
      <p className="text-body">
        Every show in the archive, in date order, with its songs. Choose a band to filter the list, or a year to jump to it.
      </p>
      <Suspense fallback={<p>Loading…</p>}>
        <ShowsBody searchParams={searchParams} />
      </Suspense>
    </article>
  );
}
