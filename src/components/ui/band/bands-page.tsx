import type { Metadata } from "next";
import type { ReactNode } from "react";
import { RecordListJsonLd } from "@/components/ui/json-ld-blocks";
import { bandListTiles } from "@/components/ui/list/list-facts";
import { ListFacts, ListHeader } from "@/components/ui/list/list-header";
import { PAGE_COLUMN } from "@/components/ui/styles";
import { BandListView } from "@/components/ui/band/band-list-view";
import { RECORD_KINDS } from "@/components/ui/record/record-kinds";
import { bandThemeClass } from "@/lib/band-theme";
import { listPublicBands } from "@/lib/data/public/band";
import { readBandListFacts } from "@/lib/data/public/list-facts";
import { pageMetadata } from "@/lib/seo/page-metadata";
import { SITE_NAME } from "@/lib/site-config";

// The band list page, as one module that both servers draw (HSA-611): the Next.js route
// (`src/app/(public)/bands/page.tsx`) and the plain public server (`src/public-server/`).

/** The address of the band list. It has no search, so it has one address. */
const BANDS_PATH = RECORD_KINDS.Band.list.path;

const THEME = bandThemeClass({ slug: "robert-hunter" });

/** The class of the page's `<article>`: the whole width. The header spans it; the list is in the page column (`BandList`). */
export const BANDS_ARTICLE_CLASS = `${THEME} w-full`;

/** The band list's metadata (A5.1, HSA-254). It has one address, and that address is indexed. */
export function bandsPageMetadata(): Promise<Metadata> {
  return pageMetadata({
    title: `Bands – ${SITE_NAME}`,
    description: "Robert Hunter's bands, from his first folk and bluegrass groups to Roadhog, Comfort and the Dinosaurs, the bands he sat in with, and the acts he shared a bill with.",
    path: BANDS_PATH,
  });
}

/** The page's one-row header (HSA-681, `ListHeader`): the title and the key facts (`BandFacts`). On Next.js the facts stream. */
export function BandsHeader({ facts }: { facts: ReactNode }) {
  return <ListHeader theme={THEME} name="Bands" facts={facts} />;
}

/** The header's key facts, read at request time: solo shows, shows with a band, guest appearances. */
export async function BandFacts() {
  return <ListFacts tiles={bandListTiles(await readBandListFacts())} />;
}

/** The list, read at request time: the build has no database. */
export async function BandList() {
  const list = await listPublicBands();
  // The bands the list shows as cards, as an ItemList (SEO rules, "List and browse pages").
  return (
    <div className={`${PAGE_COLUMN} flex flex-col gap-9 py-6`}>
      <RecordListJsonLd kind="Band" rows={[...list.main, ...list.other, ...list.sitIn].map((band) => ({ title: band.name, slug: band.slug }))} />
      <BandListView list={list} />
    </div>
  );
}
