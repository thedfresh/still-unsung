import type { Metadata } from "next";
import { GuideArticle, guidePageMetadata } from "@/components/ui/text-pages/guide-route";

type Props = PageProps<"/guides/[slug]">;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return guidePageMetadata((await params).slug);
}

/**
 * A guide page at `/guides/<slug>`. `src/proxy.ts` gives an unknown or private
 * slug a real 404 before the page renders, and sends `/guides/about` to `/about`.
 */
export default function GuideRoute({ params }: Props) {
  return <GuideArticle slug={params.then((p) => p.slug)} />;
}
