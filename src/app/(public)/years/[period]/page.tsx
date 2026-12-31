import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { PageLoading } from "@/components/ui/page-loading";
import { listFilterOf } from "@/lib/shows/show-filters";
import { SHOWS_ARTICLE_CLASS, ShowsBody, showsPageMetadata } from "@/components/ui/show/shows-page";
import { listShowCards, showListLinks } from "@/lib/data/public/show-list";
import { parsePeriod, periodPath, periodText, type Period } from "@/lib/shows/period";
import { parseShowListQuery } from "@/lib/validation/show-list";

/**
 * A date address (HSA-306, HSA-631): `/shows/1978`, `/shows/1978-07`, `/shows/1978-07-15`,
 * `/shows/1977-1979`. `src/proxy.ts` rewrites those addresses to this route, after `resolve` finds
 * no show with that slug. It sends the old `/1978` and `/years/1978` to the new address, and gives
 * a path that is not a real period a 404 before the page renders. The page is the one show list
 * with the period as its date filter (`ShowsBody`), as the plain public server draws it.
 */
async function periodOf(params: PageProps<"/years/[period]">["params"]): Promise<Period | null> {
  const text = (await params).period;
  const period = parsePeriod(text);
  return period && periodText(period) === text ? period : null;
}

export async function generateMetadata({ params, searchParams }: PageProps<"/years/[period]">): Promise<Metadata> {
  const period = await periodOf(params);
  if (!period) return { title: "Not found" };
  const query = { ...parseShowListQuery(await searchParams), date: "" };
  return showsPageMetadata(query, period, await showListLinks(query));
}

/**
 * The page, inside Suspense: its period is the path, which Next.js reads at request time. The
 * header draws the address's filter (`listFilterOf`), as the pill row reads it.
 */
async function PeriodPage({ params, searchParams }: Pick<PageProps<"/years/[period]">, "params" | "searchParams">) {
  const period = await periodOf(params);
  if (!period) notFound();
  // The path gives the dates: a date in the query says nothing.
  const query = { ...parseShowListQuery(await searchParams), date: "" };
  return <ShowsBody list={await listShowCards(query)} period={period} filter={listFilterOf(periodPath(period), query)} />;
}

export default function PeriodRoute({ params, searchParams }: PageProps<"/years/[period]">) {
  return (
    <article className={SHOWS_ARTICLE_CLASS}>
      <Suspense fallback={<PageLoading />}>
        <PeriodPage params={params} searchParams={searchParams} />
      </Suspense>
    </article>
  );
}
