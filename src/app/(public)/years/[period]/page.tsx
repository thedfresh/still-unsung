import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { PERIOD_ARTICLE_CLASS, PeriodBody, periodPageMetadata } from "@/components/ui/show/period-page";
import { isSingle, parsePeriod, type Period } from "@/lib/shows/period";

/**
 * A year, month or day list (HSA-306), at `/shows/1978`, `/shows/1978-07` or `/shows/1978-07-15`.
 * `src/proxy.ts` rewrites those addresses to this route, after `resolve` finds no show with that
 * slug. It sends the old `/1978` and `/years/1978` to the new address, and gives a path that is
 * not a real period a 404 before the page renders. The page itself is `PeriodBody`, which the plain
 * public server draws too (HSA-603).
 */
async function periodOf(params: PageProps<"/years/[period]">["params"]): Promise<Period | null> {
  const period = parsePeriod((await params).period);
  return period && isSingle(period) ? period : null;
}

export async function generateMetadata({ params, searchParams }: PageProps<"/years/[period]">): Promise<Metadata> {
  const period = await periodOf(params);
  if (!period) return { title: "Not found" };
  return periodPageMetadata(period, await searchParams);
}

async function PeriodPage({ params }: Pick<PageProps<"/years/[period]">, "params">) {
  const period = await periodOf(params);
  if (!period) notFound();
  return <PeriodBody period={period} />;
}

export default function PeriodRoute({ params }: PageProps<"/years/[period]">) {
  return (
    <article className={PERIOD_ARTICLE_CLASS}>
      <Suspense fallback={<p>Loading…</p>}>
        <PeriodPage params={params} />
      </Suspense>
    </article>
  );
}
