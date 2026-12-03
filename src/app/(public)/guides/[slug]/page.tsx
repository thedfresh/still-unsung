import type { Metadata } from "next";
import { headers } from "next/headers";
import { GuidePage } from "@/components/ui/guide-page";
import { pathFor } from "@/lib/data/addresses/paths";
import { getPublicGuidePage } from "@/lib/data/guide-pages";
import { SITE_NAME } from "@/lib/site-config";
import { siteOriginFromHeaders } from "@/lib/site-url";

type Props = PageProps<"/guides/[slug]">;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const page = await getPublicGuidePage(slug);
  const path = page && pathFor("GuidePage", page.slug);
  if (!page || !path) return { title: SITE_NAME };
  return { title: `${page.title} – ${SITE_NAME}`, alternates: { canonical: `${siteOriginFromHeaders(await headers())}${path}` } };
}

/**
 * A guide page at `/guides/<slug>` (architecture P17). `src/proxy.ts` gives an unknown or private
 * slug a real 404 before the page renders, and sends `/guides/about` to `/about`.
 */
export default function GuideRoute({ params }: Props) {
  return <GuidePage slug={params.then((p) => p.slug)} />;
}
