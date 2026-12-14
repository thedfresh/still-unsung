import { notFound } from "next/navigation";
import { BandMembers, BandSetOnlyShows, BandShows, BandTiles, BandWorks } from "@/components/ui/band/band-sections";
import { RecordNotes } from "@/components/ui/record-notes";
import { RecordPage, SideBySide, recordMetadata, recordRoute } from "@/components/ui/record/record-page";
import { BillSection } from "@/components/ui/record/bill-section";
import { bandThemeClass } from "@/lib/band-theme";
import { getPublicBandPage } from "@/lib/data/public/band";
import type { PublicBandPage } from "@/lib/data/public/band-types";
import { bandSummary, publicDate } from "@/lib/data/wording";
import { bandJsonLd } from "@/lib/json-ld";
import { listPage } from "@/lib/lists/query";

type Props = PageProps<"/bands/[slug]">;

/** The band and one page of its shows. The metadata and the page read it with the same arguments, so once. */
async function readBand({ params, searchParams }: Props) {
  return getPublicBandPage((await params).slug, await listPage(searchParams));
}

/** The page's summary: under the header, and the description of its metadata. */
function summaryOf(band: PublicBandPage): string {
  return bandSummary({
    name: band.name,
    isHunterBand: band.isHunterBand,
    members: band.memberCount,
    totalShows: band.totalShows,
    notCounted: band.listedShows - band.totalShows,
    first: band.first ? publicDate(band.first.date).text : null,
    last: band.last ? publicDate(band.last.date).text : null,
  });
}

export async function generateMetadata(props: Props) {
  const band = await readBand(props);
  return recordMetadata("Band", band && { name: band.name, slug: band.slug, summary: summaryOf(band) });
}

/**
 * The band page (A5.2, HSA-254). `src/proxy.ts` gives an unknown or private slug a real 404 before
 * the page renders. The page sits on the band's theme. The page text (item 144) shows at the top.
 * Round 3: the band's colour as the header rule, the stat tiles, and the shows by year as cards.
 */
async function BandPage(props: Props) {
  const band = await readBand(props);
  if (!band) notFound();
  const summary = summaryOf(band);
  return (
    <RecordPage
      kind="Band"
      record={band}
      name={band.name}
      label={band.isHunterBand ? undefined : "Band he sat in with"}
      summary={summary}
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

export default recordRoute(BandPage);
