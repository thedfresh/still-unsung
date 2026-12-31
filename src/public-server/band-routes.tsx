import { BandArticle, bandPageMetadata } from "@/components/ui/band/band-page";
import { BANDS_ARTICLE_CLASS, BandFacts, BandList, BandsHeader, bandsPageMetadata } from "@/components/ui/band/bands-page";
import { getPublicBandPage } from "@/lib/data/public/band";
import type { PublicBandPage } from "@/lib/data/public/band-types";
import { paramsOf } from "@/lib/lists/query";
import type { PageRoute } from "@/public-server/pages";
import { recordPageRoute } from "@/public-server/record-route";
import { RECORD_BAR_KEYS } from "@/lib/shows/record-bars";

/**
 * The band list on the plain server (HSA-611): `/bands`, drawn as the Next.js route draws it. The
 * list reads no query, so an address with any key goes to Next.js.
 */
export const BANDS_ROUTE: PageRoute = {
  pattern: /^\/bands$/,
  async load(_match, url) {
    if (url.searchParams.size > 0) return null;
    return {
      metadata: await bandsPageMetadata(),
      body: (
        <article className={BANDS_ARTICLE_CLASS}>
          <BandsHeader facts={<BandFacts />} />
          <BandList />
        </article>
      ),
    };
  },
};

/**
 * The band page on the plain server (HSA-611): `BandArticle`, for a public band at its own address.
 * It reads the tab (`view`) and the filters of its filter row (HSA-676); its shows have no sort.
 */
export const BAND_ROUTE: PageRoute = recordPageRoute<PublicBandPage>({
  kind: "Band",
  read: getPublicBandPage,
  metadata: bandPageMetadata,
  Page: ({ record, query }) => <BandArticle band={record} params={paramsOf(query)} />,
  reads: RECORD_BAR_KEYS,
});
