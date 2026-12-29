import { PAGE_TITLE } from "@/components/ui/styles";
import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "next/link";
import { Suspense } from "react";
import { GuidePage } from "@/components/ui/guide-page";
import { siteCitation } from "@/lib/cite";
import { TrafficNote } from "@/components/ui/traffic-script";
import { pageMetadata } from "@/lib/seo/page-metadata";
import { LICENSE_TEXT, LICENSE_URL, SITE_NAME } from "@/lib/site-config";
import { siteOriginFromHeaders } from "@/lib/site-url";
import { OUTSIDE_LINK_NOTE } from "@/lib/data/wording";
import { OUTSIDE_LINK } from "@/lib/outside-link";

// The credits page, as one module that both servers draw (HSA-612): the Next.js route
// (`src/app/(public)/credits/page.tsx`) and the plain public server (`src/public-server/`).

/** The credits page's metadata. */
export async function creditsPageMetadata(): Promise<Metadata> {
  return pageMetadata({
    title: `Credits and rights – ${SITE_NAME}`,
    description: `Who made ${SITE_NAME}, how you may reuse it, how to cite it and how to ask for removal.`,
    path: "/credits",
  });
}

const LINK = "underline hover:text-gold-darker";
const H2 = "text-lead font-semibold text-ink";

/**
 * The example citation of the "Citing the archive" section (A6.3, D4). The license rules are in
 * the planning repository's licensing document.
 */
async function CitationExample() {
  const origin = siteOriginFromHeaders(await headers());
  return (
    <p className="rounded-card border border-line bg-surface p-3 text-body">
      {siteCitation({ title: "Page title", url: `${origin}/shows`, siteName: SITE_NAME, accessedIso: "2026-12-01" })}
    </p>
  );
}

/**
 * The fixed text of the credits page: licence, reuse, citing and removal. The guide page with the
 * slug `credits` holds the contributors' names; its text shows after this as "Contributors".
 */
function CreditsText() {
  return (
    <>
      <h1 className={PAGE_TITLE}>Credits and rights</h1>

      <h2 className={H2}>Credits</h2>
      <p className="text-body">
        {SITE_NAME} is made and kept by its curator, with help from the people who share tapes, dates and memories. Thank you to all of
        them.
      </p>

      <Suspense fallback={null}>
        <TrafficNote />
      </Suspense>

      <h2 className={H2}>License</h2>
      <p className="text-body">
        The archive&apos;s own data and text are under{" "}
        <a href={LICENSE_URL} {...OUTSIDE_LINK} className={LINK}>
          CC BY 4.0<span className="sr-only"> {OUTSIDE_LINK_NOTE}</span>
        </a>
        . You may reuse them if you credit the archive. The statement is: {LICENSE_TEXT}.
      </p>
      <p className="text-body">
        The CC BY 4.0 license does not cover the logo or the name {SITE_NAME}. A copy of this site may not present itself as the archive.
      </p>
      <p className="text-body">
        Material by others keeps its own license, and each item shows its own credit. Quoted passages and song lyrics belong to their
        owners.
      </p>

      <h2 id="photo-credit" className={`${H2} scroll-mt-4`}>
        Photo credit
      </h2>
      <p className="text-body">
        The photo of Robert Hunter on the home page is by David Saddler (
        <a href="https://www.flickr.com/photos/80502454@N00/2118101391/" {...OUTSIDE_LINK} className={LINK}>
          Flickr<span className="sr-only"> {OUTSIDE_LINK_NOTE}</span>
        </a>
        ), under{" "}
        <a href="https://creativecommons.org/licenses/by/2.0/" {...OUTSIDE_LINK} className={LINK}>
          CC BY 2.0<span className="sr-only"> {OUTSIDE_LINK_NOTE}</span>
        </a>
        .
      </p>

      <h2 id="citing" className={`${H2} scroll-mt-4`}>
        Citing the archive
      </h2>
      <p className="text-body">
        Every page has an address that stays the same. If a page moves, the old address redirects to the new one. We do not use a DOI or
        any other identifier.
      </p>
      <p className="text-body">To cite a page, give the page title, the site name, the address and the date you read it. For example:</p>
      <Suspense fallback={null}>
        <CitationExample />
      </Suspense>

      <h2 id="removal" className={`${H2} scroll-mt-4`}>
        Ask for removal
      </h2>
      <p className="text-body">
        Do you own material on this site and want it removed? <Link href="/contact" className={LINK}>Write to us</Link>. Tell us the page,
        the item and how you can show that you own it. We hide the material while we check, and we reply as soon as we can.
      </p>
    </>
  );
}

/** Credits and rights: the guide page `credits`, or the plain first text. */
export function CreditsArticle() {
  return <GuidePage slug="credits" fallback={<CreditsText />} section="Contributors" />;
}
