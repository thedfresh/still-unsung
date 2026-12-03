import { notFound } from "next/navigation";
import { BandFacts, BandMembers, BandShows, BandWorks } from "@/components/ui/band/band-sections";
import { RecordNotes } from "@/components/ui/record-notes";
import { RecordPage, SideBySide, recordMetadata, recordRoute } from "@/components/ui/record/record-page";
import { BillSection } from "@/components/ui/record/bill-section";
import { bandThemeClass } from "@/lib/band-theme";
import { getPublicBandPage } from "@/lib/data/public/band";
import { bandSummary, publicDate } from "@/lib/data/wording";
import { bandJsonLd } from "@/lib/json-ld";
import { listPage } from "@/lib/lists/query";

type Props = PageProps<"/bands/[slug]">;

/** The band and one page of its shows. The metadata and the page read it with the same arguments, so once. */
async function readBand({ params, searchParams }: Props) {
  return getPublicBandPage((await params).slug, await listPage(searchParams));
}

export async function generateMetadata(props: Props) {
  return recordMetadata("Band", await readBand(props));
}

/**
 * The band page (A5.2, HSA-254). `src/proxy.ts` gives an unknown or private slug a real 404 before
 * the page renders. The page sits on the band's theme. The page text (item 144) has no field yet.
 */
async function BandPage(props: Props) {
  const band = await readBand(props);
  if (!band) notFound();
  const summary = bandSummary({
    name: band.name,
    isHunterBand: band.isHunterBand,
    members: new Set(band.members.map((member) => member.person.id)).size,
    totalShows: band.totalShows,
    first: band.first ? publicDate(band.first.date).text : null,
    last: band.last ? publicDate(band.last.date).text : null,
  });
  return (
    <RecordPage
      kind="Band"
      record={band}
      name={band.name}
      label={band.isHunterBand ? "Band" : "Band he sat in with"}
      summary={summary}
      jsonLd={(url) => bandJsonLd(band, url)}
      theme={bandThemeClass(band)}
      about="the band"
    >
      <SideBySide>
        <BandFacts band={band} />
        <BandMembers members={band.members} />
      </SideBySide>
      <BandWorks band={band} />
      <BillSection bill={band.bill} id="band-bill" />
      <RecordNotes notes={band.notes} id="band-notes" />
      <BandShows band={band} />
    </RecordPage>
  );
}

export default recordRoute(BandPage);
