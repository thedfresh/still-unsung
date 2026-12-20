import { notFound } from "next/navigation";
import { recordRoute } from "@/components/ui/record/record-page";
import { PlaceArticle, placePageMetadata } from "@/components/ui/place/place-page";
import { getPublicPlacePage } from "@/lib/data/public/place";

type Props = PageProps<"/places/[slug]">;

/** The place and every show there. The metadata and the page read it with the same arguments, so once. */
async function readPlace({ params }: Props) {
  return getPublicPlacePage((await params).slug);
}

/** The metadata (`placePageMetadata`): every sort of the table carries a canonical link to the plain address. */
export async function generateMetadata(props: Props) {
  return placePageMetadata(await readPlace(props));
}

/**
 * The place page (A4.2, HSA-253). `src/proxy.ts` gives an unknown or private slug a real 404 before
 * the page renders. The data is not cached yet (CONVENTIONS section 5). The page itself is
 * `PlaceArticle`, which the plain public server draws too (HSA-610).
 */
async function PlacePage(props: Props) {
  const place = await readPlace(props);
  if (!place) notFound();
  return <PlaceArticle place={place} />;
}

export default recordRoute(PlacePage);
