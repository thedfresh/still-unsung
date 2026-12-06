import type { Metadata } from "next";
import { GuidePage } from "@/components/ui/guide-page";
import { pathFor } from "@/lib/data/addresses/paths";
import { getPublicGuidePage } from "@/lib/data/guide-pages";
import { noteLead } from "@/lib/data/text";
import { pageMetadata } from "@/lib/seo/page-metadata";
import { SITE_DESCRIPTION, SITE_NAME } from "@/lib/site-config";

type Props = PageProps<"/guides/[slug]">;

/** The description is the page's first line of text (`noteLead`), or the site's own words for a page with none. */
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const page = await getPublicGuidePage(slug);
  const path = page && pathFor("GuidePage", page.slug);
  if (!page || !path) return { title: SITE_NAME };
  return pageMetadata({ title: `${page.title} – ${SITE_NAME}`, description: noteLead(page.body) ?? SITE_DESCRIPTION, path });
}

/**
 * A guide page at `/guides/<slug>` (architecture P17). `src/proxy.ts` gives an unknown or private
 * slug a real 404 before the page renders, and sends `/guides/about` to `/about`.
 */
export default function GuideRoute({ params }: Props) {
  return <GuidePage slug={params.then((p) => p.slug)} />;
}
