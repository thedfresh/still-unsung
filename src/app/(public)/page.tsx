import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { ShowCard } from "@/components/ui/show/show-card";
import { SMALL_LINK } from "@/components/ui/song/song-sections";
import { bandThemeClass } from "@/lib/band-theme";
import { listPublicShows } from "@/lib/data/public/show-list";
import { PLAIN_SHOW_LIST, TODAY_TIME_ZONE_WORDS, monthDayText, monthDayWords, showListHref, todayMonthDay } from "@/lib/shows/show-list";
import { SITE_NAME } from "@/lib/site-config";

/** At most this many shows on today's date show on the home page; the rest are one link away. */
const TODAY_LIMIT = 10;

/**
 * The shows on today's date in any year (A2.7), rendered on the server with the same show card as
 * the show list. "Today" is the date in the archive's time zone. It reads at request time.
 */
async function TodayShows() {
  await connection();
  const on = todayMonthDay();
  const query = { ...PLAIN_SHOW_LIST, on: monthDayText(on) };
  const list = await listPublicShows(query);
  const words = monthDayWords(on);
  return (
    <>
      <h2 id="on-this-day" className="text-section font-semibold text-band-ink">
        On this day: {words}
      </h2>
      {list.total === 0 ? (
        <p className="text-body">The archive records no show on {words} in any year.</p>
      ) : (
        <>
          <ol role="list">
            {list.cards.slice(0, TODAY_LIMIT).map((card) => (
              <ShowCard key={card.id} card={card} />
            ))}
          </ol>
          <p className="text-small">
            <Link href={showListHref(query)} className={SMALL_LINK}>
              {list.total === 1 ? "The show" : `All ${list.total} shows`} on {words}
              <span className="sr-only">, open the show list for this day</span>
            </Link>
          </p>
        </>
      )}
      <p className="text-small text-body">Today&apos;s date is the date in {TODAY_TIME_ZONE_WORDS}.</p>
    </>
  );
}

export default function Home() {
  return (
    <div className={`${bandThemeClass({ slug: "robert-hunter" })} mx-auto flex w-full max-w-3xl flex-1 flex-col gap-6 px-4 py-10 sm:px-8`}>
      <div className="flex flex-col gap-4">
        <h1 className="text-title font-semibold">{SITE_NAME}</h1>
        <p className="text-lg">
          The Robert Hunter Performance Archive is being rebuilt. This is the new app&apos;s skeleton; the archive itself is still at its
          current home.
        </p>
        <p>
          <Link href="/shows" className={SMALL_LINK}>
            Browse every show
          </Link>
        </p>
      </div>
      <section aria-labelledby="on-this-day" className="flex flex-col gap-2">
        <Suspense fallback={<p>Loading the shows on this day…</p>}>
          <TodayShows />
        </Suspense>
      </section>
    </div>
  );
}
