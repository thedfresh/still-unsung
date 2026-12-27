import type { Metadata } from "next";
import { RecordListJsonLd } from "@/components/ui/json-ld-blocks";
import { PAGE_TITLE } from "@/components/ui/styles";
import { BandListView } from "@/components/ui/band/band-list-view";
import { RECORD_KINDS } from "@/components/ui/record/record-kinds";
import { bandThemeClass } from "@/lib/band-theme";
import { listPublicBands } from "@/lib/data/public/band";
import { pageMetadata } from "@/lib/seo/page-metadata";
import { SITE_NAME } from "@/lib/site-config";

// The band list page, as one module that both servers draw (HSA-611): the Next.js route
// (`src/app/(public)/bands/page.tsx`) and the plain public server (`src/public-server/`).

/** The address of the band list. It has no search, so it has one address. */
const BANDS_PATH = RECORD_KINDS.Band.list.path;

/** The class of the page's `<article>`. */
export const BANDS_ARTICLE_CLASS = `${bandThemeClass({ slug: "robert-hunter" })} mx-auto flex w-full max-w-site flex-col gap-9 px-4 py-6 sm:px-6`;

/** The band list's metadata (A5.1, HSA-254). It has one address, and that address is indexed. */
export function bandsPageMetadata(): Promise<Metadata> {
  return pageMetadata({
    title: `Bands – ${SITE_NAME}`,
    description: "Robert Hunter's bands, from his first folk and bluegrass groups to Roadhog, Comfort and the Dinosaurs, the bands he sat in with, and the acts he shared a bill with.",
    path: BANDS_PATH,
  });
}

/** The page's heading. */
export function BandsHeader() {
  return <h1 className={PAGE_TITLE}>Bands</h1>;
}

/** The list, read at request time: the build has no database. */
export async function BandList() {
  const list = await listPublicBands();
  // The bands the list shows as cards, as an ItemList (SEO rules, "List and browse pages").
  return (
    <>
      <RecordListJsonLd kind="Band" rows={[...list.main, ...list.other, ...list.sitIn].map((band) => ({ title: band.name, slug: band.slug }))} />
      <BandListView list={list} />
    </>
  );
}
