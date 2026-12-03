import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "next/link";
import { GuidePage } from "@/components/ui/guide-page";
import { SITE_DESCRIPTION, SITE_NAME } from "@/lib/site-config";
import { siteOriginFromHeaders } from "@/lib/site-url";

export async function generateMetadata(): Promise<Metadata> {
  return {
    title: `About – ${SITE_NAME}`,
    description: `What ${SITE_NAME} is, where its facts come from and how to help.`,
    alternates: { canonical: `${siteOriginFromHeaders(await headers())}/about` },
  };
}

const LINK = "underline hover:text-gold-darker";

/**
 * The plain first text of the about page. PLACEHOLDER: it shows until a public guide page with
 * the slug `about` exists; the curator writes that page's text.
 */
function AboutPlaceholder() {
  return (
    <>
      <h1 className="text-section font-semibold text-ink">About {SITE_NAME}</h1>
      <p className="text-body">
        {SITE_NAME} is {SITE_DESCRIPTION.replace(/^The /, "the ")}. It lists the shows Robert Hunter played, the songs he sang, the places
        and the people who played with him.
      </p>
      <h2 className="text-lead font-semibold text-ink">Where the facts come from</h2>
      <p className="text-body">
        Each fact comes from a source: a tape, a flyer, a book or a person who was there. A page shows its sources, so a reader can check
        them.
      </p>
      <h2 className="text-lead font-semibold text-ink">How to help</h2>
      <p className="text-body">
        Do you know a date, a setlist or a name that we have wrong or do not have? <Link href="/contact" className={LINK}>Write to us</Link>.
      </p>
      <p className="text-body">
        The <Link href="/credits" className={LINK}>credits and rights page</Link> says who made the archive and how you may reuse it.
      </p>
      <p className="text-small text-muted">Placeholder text. The curator will rewrite this page.</p>
    </>
  );
}

/** About (A6.2, architecture P17): the guide page `about`, or the plain first text. */
export default function AboutPage() {
  return <GuidePage slug="about" fallback={<AboutPlaceholder />} />;
}
