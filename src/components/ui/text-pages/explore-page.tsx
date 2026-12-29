import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { FieldGuideCard, PageCard, TapesCard } from "@/components/ui/explore/featured-cards";
import { PAGE_TITLE } from "@/components/ui/styles";
import { bandThemeClass } from "@/lib/band-theme";
import { readFeatured } from "@/lib/data/public/featured";
import { EXPLORE_DESCRIPTION, EXPLORE_INTRO, EXPLORE_TITLE, SHOWS_THAT_WERENT_CARD, UPDATES_CARD } from "@/lib/data/wording/explore";
import { UPDATES_TITLE } from "@/lib/data/wording/updates";
import { pageMetadata } from "@/lib/seo/page-metadata";
import { EXPLORE_PATH, SITE_NAME } from "@/lib/site-config";
import { UPDATES_PATH } from "@/lib/updates/updates-view";

// The Explore page (HSA-667), as one module that both servers draw: the Next.js route
// (`src/app/(public)/explore/page.tsx`) and the plain public server (`text-routes.tsx`).

/** The page's metadata. */
export async function exploreMetadata(): Promise<Metadata> {
  return pageMetadata({ title: `${EXPLORE_TITLE} – ${SITE_NAME}`, description: EXPLORE_DESCRIPTION, path: EXPLORE_PATH });
}

/** The cards: the Field Guide full width (hidden when it is not public), then Hunter on tape, Recent updates and Shows that weren't. Read at request time: the build has no database. */
async function ExploreCards() {
  await connection();
  const { fieldGuide, tapes } = await readFeatured();
  return (
    <>
      {fieldGuide && <FieldGuideCard card={fieldGuide} />}
      <div className="grid items-start gap-4 md:grid-cols-3">
        <TapesCard counts={tapes} />
        <PageCard id="explore-updates" href={UPDATES_PATH} title={UPDATES_TITLE} text={UPDATES_CARD.text} link={UPDATES_CARD.link} />
        <PageCard id="explore-werent" href="/shows-that-werent" title={SHOWS_THAT_WERENT_CARD.title} text={SHOWS_THAT_WERENT_CARD.text} link={SHOWS_THAT_WERENT_CARD.link} />
      </div>
    </>
  );
}

/** Explore (plan log, 2026-12-29): the pages that are not a list of shows, songs, places or bands. A later guide or collection gets a card here. */
export function ExploreArticle() {
  return (
    <article className={`${bandThemeClass({ slug: "robert-hunter" })} mx-auto flex w-full max-w-site flex-col gap-5 px-4 py-6 sm:px-6`}>
      <h1 className={PAGE_TITLE}>{EXPLORE_TITLE}</h1>
      <p className="text-body">{EXPLORE_INTRO}</p>
      <Suspense fallback={<p>Loading…</p>}>
        <ExploreCards />
      </Suspense>
    </article>
  );
}
