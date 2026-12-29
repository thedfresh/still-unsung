import type { Metadata } from "next";
import { bandThemeClass } from "@/lib/band-theme";
import type { PublicBandPage } from "@/lib/data/public/band-types";
import Link from "next/link";
import { QUIET_LINK } from "@/components/ui/styles";
import { HUNTER_SOLO_WORDS, bandLabel, bandSummary, bandTitle, isHunterSolo } from "@/lib/data/wording";
import { HUNTER_KEY } from "@/lib/people/hunter";
import { publicHref } from "@/lib/record-links";
import { bandJsonLd } from "@/lib/json-ld";
import { BandMembers, BandSetOnlyShows, BandShows, BandTiles, BandWorks } from "./band-sections";
import { RecordNotes } from "@/components/ui/record-notes";
import { BillSection } from "@/components/ui/record/bill-section";
import { RecordPage, SideBySide, recordMetadata } from "@/components/ui/record/record-page";

// The band page, as one module that both servers draw (HSA-611): the Next.js route
// (`src/app/(public)/bands/[slug]/page.tsx`) and the plain public server (`src/public-server/`).
// Each server reads the band; everything after that is here.

/** The page's summary: the description of its metadata and JSON-LD, never shown on the page (HSA-663). */
function summaryOf(band: PublicBandPage): string {
  return bandSummary({
    name: band.name,
    slug: band.slug,
    isHunterBand: band.isHunterBand,
    billAct: band.billAct,
    totalShows: band.totalShows,
    first: band.first?.date ?? null,
    last: band.last?.date ?? null,
  });
}

/** The page's metadata. */
export function bandPageMetadata(band: PublicBandPage | null): Promise<Metadata> {
  return recordMetadata("Band", band && { name: bandTitle(band), slug: band.slug, summary: summaryOf(band) });
}

/** On Hunter's solo page: the link to his person page, which holds every show. */
function HunterLink({ band }: { band: PublicBandPage }) {
  if (!isHunterSolo(band)) return null;
  const href = publicHref("Person", HUNTER_KEY);
  return href ? (
    <p className="text-body">
      <Link href={href} className={QUIET_LINK}>
        {HUNTER_SOLO_WORDS.toPerson}
      </Link>
    </p>
  ) : null;
}

/**
 * The page of one band (A5.2, HSA-254). The page sits on the band's theme. The page text (item
 * 144) shows at the top. The band's colour is the header's rule (HSA-663), the key facts sit in
 * the header, and the shows go by year as cards. It has no island of its own: the shows are cards, with no sort.
 */
export function BandArticle({ band }: { band: PublicBandPage }) {
  return (
    <RecordPage
      kind="Band"
      record={band}
      name={bandTitle(band)}
      label={bandLabel(band)}
      header={<HunterLink band={band} />}
      summary={summaryOf(band)}
      jsonLd={(url) => bandJsonLd({ ...band, name: bandTitle(band) }, url)}
      theme={bandThemeClass(band)}
      about={isHunterSolo(band) ? "his solo shows" : "the band"}
      facts={<BandTiles band={band} />}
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
