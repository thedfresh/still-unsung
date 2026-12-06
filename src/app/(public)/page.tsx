import { connection } from "next/server";
import { Suspense } from "react";
import { HomeHero } from "@/components/ui/home/home-hero";
import { BandTiles, HomeCards, HomeSection, MoreLink, SectionLinks, YearLinks } from "@/components/ui/home/home-sections";
import { NewsletterForm } from "@/components/ui/newsletter-form";
import { bandThemeClass } from "@/lib/band-theme";
import { getPublicHome } from "@/lib/data/public/home";
import { listHref } from "@/lib/lists/address";
import { PLAIN_SHOW_LIST, SHOWS_LIST, TODAY_TIME_ZONE_WORDS, monthDayText, monthDayWords, todayMonthDay } from "@/lib/shows/show-list";

/**
 * The homepage sections that read the archive (HSA-387): On this day, Recently added and the
 * browse sections. One read (`getPublicHome`) at request time; "today" is the date in the
 * archive's time zone. On this day and Recently added are hidden when they hold no show.
 */
async function HomeBody() {
  await connection();
  const on = todayMonthDay();
  const words = monthDayWords(on);
  const { today, recent, index } = await getPublicHome(on);
  return (
    <>
      {today.total > 0 && (
        <HomeSection id="on-this-day" title={`On this day: ${words}`} sub={`Shows on this day in any year. Today is the date in ${TODAY_TIME_ZONE_WORDS}.`}>
          <HomeCards cards={today.cards} />
          <MoreLink href={listHref(SHOWS_LIST, { ...PLAIN_SHOW_LIST, on: monthDayText(on) })}>
            {today.total === 1 ? "The show" : `All ${today.total} shows`} on {words}
            <span className="sr-only">, open the show list for this day</span>
          </MoreLink>
        </HomeSection>
      )}
      {recent.length > 0 && (
        <HomeSection id="recently-added" title="Recently added" sub="Shows added to the archive since it opened, newest first.">
          <HomeCards cards={recent} />
        </HomeSection>
      )}
      <HomeSection id="browse-band" title="Browse by band" sub="Each band keeps its colour across the archive.">
        <BandTiles chips={index.chips} />
      </HomeSection>
      {index.years.length > 0 && (
        <HomeSection id="browse-year" title="Browse by year" sub="Each year with its number of shows. The counts are provisional.">
          <YearLinks years={index.years} />
        </HomeSection>
      )}
    </>
  );
}

export default function Home() {
  return (
    <div className={`${bandThemeClass({ slug: "robert-hunter" })} flex flex-1 flex-col`}>
      <HomeHero />
      <div className="mx-auto flex w-full max-w-site flex-col gap-10 px-4 py-10 sm:px-6">
        <Suspense fallback={<p>Loading the archive…</p>}>
          <HomeBody />
        </Suspense>
        <HomeSection id="browse-section" title="Browse by section">
          <SectionLinks />
        </HomeSection>
        <NewsletterForm idPrefix="home-newsletter" prominent />
      </div>
    </div>
  );
}
