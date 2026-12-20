import type { Metadata } from "next";
import { headers } from "next/headers";
import { connection } from "next/server";
import { Suspense, cache } from "react";
import { HomeExamples, HomeHero } from "@/components/ui/home/home-hero";
import { HomePills } from "@/components/ui/home/home-pills";
import { HomeCards, HomeSection, MoreLink, SectionLinks } from "@/components/ui/home/home-sections";
import { YearBars } from "@/components/ui/home/year-bars";
import { island } from "@/components/ui/island";
import { JsonLdBlocks } from "@/components/ui/json-ld-blocks";
import { NewsletterForm } from "@/components/ui/newsletter-form";
import { bandThemeClass } from "@/lib/band-theme";
import { getPublicHome } from "@/lib/data/public/home";
import { homeSearchExamples } from "@/lib/data/public/home-examples";
import { listHref } from "@/lib/lists/address";
import { siteJsonLd } from "@/lib/json-ld";
import { pageMetadata } from "@/lib/seo/page-metadata";
import { siteOriginFromHeaders } from "@/lib/site-url";
import { packFlags } from "@/lib/shows/show-filters";
import { PLAIN_SHOW_LIST, SHOWS_LIST, TODAY_TIME_ZONE_WORDS, monthDayText, monthDayWords, todayMonthDay } from "@/lib/shows/show-list";
import { HOME_DESCRIPTION, SITE_DESCRIPTION, SITE_NAME } from "@/lib/site-config";

// The home page, as one module that both servers draw (HSA-613): the Next.js route
// (`src/app/(public)/page.tsx`) and the plain public server (`src/public-server/`).

/** The pill row: an island on the plain public server (HSA-613); a choice opens /shows with the filter. */
const PillRow = island("home-pills", HomePills);

/** The home page's card: the site's name and what it holds, at the site's root. */
export function homePageMetadata(): Promise<Metadata> {
  return pageMetadata({ path: "/", title: `${SITE_NAME}: ${SITE_DESCRIPTION}`, description: HOME_DESCRIPTION });
}

/**
 * The homepage sections that read the archive (HSA-387): On this day, Recently added and the
 * browse sections. One read (`getPublicHome`, shared with the hero's examples through `cache`) at request time; "today" is the date in the
 * archive's time zone. On this day and Recently added are hidden when they hold no show.
 */
const readHome = cache(async () => {
  await connection();
  const on = todayMonthDay();
  return { on, home: await getPublicHome(on) };
});

/** The pill row under the search box, with the shows' facts from the same read. */
async function Pills() {
  const { home } = await readHome();
  return <PillRow packed={packFlags(home.pills.flags)} span={home.pills.span} />;
}

/** The hero's "For example:" searches, from the shows the homepage already reads (the same `readHome`, so no new query). */
async function Examples() {
  const { home } = await readHome();
  return <HomeExamples examples={homeSearchExamples([...home.recent, ...home.today.cards])} />;
}

async function HomeBody() {
  const { on, home } = await readHome();
  const { today, recent, index } = home;
  const words = monthDayWords(on);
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
      {index.years.length > 0 && (
        <HomeSection id="browse-year" title="Browse by year">
          <YearBars years={index.years} datedTotal={index.datedTotal} />
        </HomeSection>
      )}
    </>
  );
}

/** The home page's `WebSite` and `Organization` data (SEO rules, "Structured data"), the same on both servers. */
async function SiteJsonLd() {
  const origin = siteOriginFromHeaders(await headers());
  return <JsonLdBlocks blocks={siteJsonLd(origin)} />;
}

/** The home page's body, inside the site frame. */
export function HomePage() {
  return (
    <div className={`${bandThemeClass({ slug: "robert-hunter" })} flex flex-1 flex-col`}>
      <Suspense fallback={null}>
        <SiteJsonLd />
      </Suspense>
      <HomeHero
        examples={
          <Suspense fallback={null}>
            <Examples />
          </Suspense>
        }
        pills={
          <Suspense fallback={null}>
            <Pills />
          </Suspense>
        }
      />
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
