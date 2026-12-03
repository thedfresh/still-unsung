import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { ShowCard } from "@/components/ui/show/show-card";
import { SMALL_LINK } from "@/components/ui/styles";
import { listHref } from "@/lib/lists/address";
import { bandThemeClass } from "@/lib/band-theme";
import { listPublicShows } from "@/lib/data/public/show-list";
import { PLAIN_SHOW_LIST, SHOWS_LIST, TODAY_TIME_ZONE_WORDS, monthDayText, monthDayWords, todayMonthDay } from "@/lib/shows/show-list";
import { NewsletterForm } from "@/components/ui/newsletter-form";
import { SITE_DESCRIPTION, SITE_NAME } from "@/lib/site-config";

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
            <Link href={listHref(SHOWS_LIST, query)} className={SMALL_LINK}>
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

const BROWSE = [
  { href: "/shows", label: "Shows", text: "Every show, by date." },
  { href: "/songs", label: "Songs", text: "Every song, and where it was played." },
  { href: "/places", label: "Places", text: "Venues, cities and countries." },
  { href: "/bands", label: "Bands", text: "The bands he led or joined." },
  { href: "/people", label: "People", text: "The musicians who played with him." },
];

export default function Home() {
  return (
    <div className={`${bandThemeClass({ slug: "robert-hunter" })} mx-auto flex w-full max-w-3xl flex-1 flex-col gap-6 px-4 py-10 sm:px-8`}>
      <div className="flex flex-col gap-4">
        <h1 className="text-title font-semibold">{SITE_NAME}</h1>
        {/* PLACEHOLDER (F22): this text moves into a guide page (P17) when F22 makes the guide pages. Until then it stays here. */}
        <p className="text-lg">
          {SITE_NAME} is {SITE_DESCRIPTION.replace(/^The /, "the ")}: a record of the shows Robert Hunter played, the songs he sang and the
          people who played with him.
        </p>
        {/* PLACEHOLDER: the photo is not in this repository yet. The curator adds it here; its credit is on the credits page. */}
        <p className="text-small text-muted">
          Photo: David Saddler, CC BY 2.0.{" "}
          <Link href="/credits#photo-credit" className={SMALL_LINK}>
            Credits and rights
          </Link>
        </p>
      </div>
      <NewsletterForm idPrefix="home-newsletter" prominent />
      <nav aria-labelledby="browse-heading" className="flex flex-col gap-2">
        <h2 id="browse-heading" className="text-section font-semibold text-band-ink">
          Browse the archive
        </h2>
        <ul className="flex flex-col gap-1">
          {BROWSE.map((item) => (
            <li key={item.href}>
              <Link href={item.href} className={SMALL_LINK}>
                {item.label}
              </Link>
              <span className="text-body"> – {item.text}</span>
            </li>
          ))}
        </ul>
      </nav>
      <section aria-labelledby="on-this-day" className="flex flex-col gap-2">
        <Suspense fallback={<p>Loading the shows on this day…</p>}>
          <TodayShows />
        </Suspense>
      </section>
    </div>
  );
}
