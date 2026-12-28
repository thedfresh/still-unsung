import type { Metadata } from "next";
import { GuideArticlePage } from "@/components/ui/guide-page";
import { pathFor } from "@/lib/data/addresses/paths";
import { getPublicGuidePage } from "@/lib/data/guide-pages";
import { noteLead } from "@/lib/data/text";
import { pageMetadata } from "@/lib/seo/page-metadata";
import { SITE_DESCRIPTION, SITE_NAME } from "@/lib/site-config";

// The guide page at `/guides/<slug>`, as one module that both servers draw (HSA-612): the Next.js
// route (`src/app/(public)/guides/[slug]/page.tsx`) and the plain public server.

/** The description is the page's first line of text (`noteLead`), or the site's own words for a page with none. */
export async function guidePageMetadata(slug: string): Promise<Metadata> {
  const page = await getPublicGuidePage(slug);
  const path = page && pathFor("GuidePage", page.slug);
  if (!page || !path) return { title: SITE_NAME };
  return pageMetadata({ title: `${page.title} – ${SITE_NAME}`, description: noteLead(page.body) ?? SITE_DESCRIPTION, path });
}

/** The article of the guide page at `/guides/<slug>`. */
export function GuideArticle({ slug }: { slug: string | Promise<string> }) {
  return <GuideArticlePage slug={slug} />;
}
