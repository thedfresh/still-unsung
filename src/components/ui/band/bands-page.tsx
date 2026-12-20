import type { Metadata } from "next";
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
export const BANDS_ARTICLE_CLASS = `${bandThemeClass({ slug: "robert-hunter" })} mx-auto flex w-full max-w-site flex-col gap-4 px-4 py-6 sm:px-6`;

/** The band list's metadata (A5.1, HSA-254). It has one address, and that address is indexed. */
export function bandsPageMetadata(): Promise<Metadata> {
  return pageMetadata({
    title: `Bands – ${SITE_NAME}`,
    description: "Robert Hunter's own bands and the bands he sat in with, with their members and the number of shows.",
    path: BANDS_PATH,
  });
}

/** The page's heading and its first line, above the list. */
export function BandsHeader() {
  return (
    <>
      <h1 className="text-section font-semibold text-ink">Bands</h1>
      <p className="text-body">
        The bands Robert Hunter led or played in, and the bands he sat in with. Open a band to see its members, its shows and the songs
        written for it.
      </p>
    </>
  );
}

/** The list, read at request time: the build has no database. */
export async function BandList() {
  return <BandListView list={await listPublicBands()} />;
}
