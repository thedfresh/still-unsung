import { notFound } from "next/navigation";
import { BandArticle, bandPageMetadata } from "@/components/ui/band/band-page";
import { recordRoute } from "@/components/ui/record/record-page";
import { getPublicBandPage } from "@/lib/data/public/band";

type Props = PageProps<"/bands/[slug]">;

/** The band and every show of the band. The metadata and the page read it with the same arguments, so once. */
async function readBand({ params }: Props) {
  return getPublicBandPage((await params).slug);
}

/** The metadata (`bandPageMetadata`): both tabs point search engines to the band's page. */
export async function generateMetadata(props: Props) {
  return bandPageMetadata(await readBand(props));
}

/**
 * The band page (A5.2, HSA-254). `src/proxy.ts` gives an unknown or private slug a real 404 before
 * the page renders. The page itself is `BandArticle`, which the plain public server draws too
 * (HSA-611), with the tab and the filters of the address (HSA-675, HSA-676).
 */
async function BandPage(props: Props) {
  const [band, query] = await Promise.all([readBand(props), props.searchParams]);
  if (!band) notFound();
  return <BandArticle band={band} params={query} />;
}

export default recordRoute(BandPage);
