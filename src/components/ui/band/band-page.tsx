import type { Metadata } from "next";
import { bandThemeClass } from "@/lib/band-theme";
import type { PublicBandPage } from "@/lib/data/public/band-types";
import { bandSummary, publicDate } from "@/lib/data/wording";
import { bandJsonLd } from "@/lib/json-ld";
import { BandMembers, BandSetOnlyShows, BandShows, BandTiles, BandWorks } from "./band-sections";
import { RecordNotes } from "@/components/ui/record-notes";
import { BillSection } from "@/components/ui/record/bill-section";
import { RecordPage, SideBySide, recordMetadata } from "@/components/ui/record/record-page";

// The band page, as one module that both servers draw (HSA-611): the Next.js route
// (`src/app/(public)/bands/[slug]/page.tsx`) and the plain public server (`src/public-server/`).
// Each server reads the band; everything after that is here.

/** The page's summary: under the header, and the description of its metadata. */
function summaryOf(band: PublicBandPage): string {
  return bandSummary({
    name: band.name,
    isHunterBand: band.isHunterBand,
    totalShows: band.totalShows,
    notCounted: band.listedShows - band.totalShows,
    first: band.first ? publicDate(band.first.date).text : null,
    last: band.last ? publicDate(band.last.date).text : null,
  });
}

/** The page's metadata. */
export function bandPageMetadata(band: PublicBandPage | null): Promise<Metadata> {
  return recordMetadata("Band", band && { name: band.name, slug: band.slug, summary: summaryOf(band) });
}

/**
 * The page of one band (A5.2, HSA-254). The page sits on the band's theme. The page text (item
 * 144) shows at the top. Round 3: the band's colour as the header rule, the stat tiles, and the
 * shows by year as cards. It has no island of its own: the shows are cards, with no sort.
 */
export function BandArticle({ band }: { band: PublicBandPage }) {
  return (
    <RecordPage
      kind="Band"
      record={band}
      name={band.name}
      label={band.isHunterBand ? undefined : "Band he sat in with"}
      summary={summaryOf(band)}
      jsonLd={(url) => bandJsonLd(band, url)}
      theme={bandThemeClass(band)}
      about="the band"
      facts={<BandTiles band={band} />}
      bandRule
    >
      <SideBySide>
        <BandMembers members={band.members} />
        <BandWorks band={band} />
      </SideBySide>
      <BillSection bill={band.bill} id="band-bill" />
      <RecordNotes notes={band.notes} id="band-notes" />
      <BandShows band={band} />
      <BandSetOnlyShows band={band} />
    </RecordPage>
  );
}
