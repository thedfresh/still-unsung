import type { Metadata } from "next";
import { bandThemeClass } from "@/lib/band-theme";
import type { PublicBandPage } from "@/lib/data/public/band-types";
import Link from "next/link";
import { QUIET_LINK } from "@/components/ui/styles";
import { HUNTER_SOLO_WORDS, bandLabel, bandSummary, bandTitle, isHunterSolo } from "@/lib/data/wording";
import { HUNTER_KEY } from "@/lib/people/hunter";
import { publicHref } from "@/lib/record-links";
import { bandJsonLd } from "@/lib/json-ld";
import { BandMembers, BandSetOnlyShows, BandTiles, BandWorks } from "./band-sections";
import { BandShows, BandViewTabs } from "./band-shows";
import { RecordNotes } from "@/components/ui/record-notes";
import { BillSection } from "@/components/ui/record/bill-section";
import { LIST_SIZE_HEADINGS } from "@/components/ui/section-heading";
import { RecordPage, recordMetadata } from "@/components/ui/record/record-page";
import { bandViewOf, type BandView } from "@/lib/bands/band-views";
import { recordFilters } from "@/lib/data/public/record-shows";
import type { SearchParams } from "@/lib/lists/query";
import { bandBar } from "@/lib/shows/record-bars";
import { entrySize } from "@/lib/records/entry-size";

// The band page, as one module that both servers draw (HSA-611): the Next.js route
// (`src/app/(public)/bands/[slug]/page.tsx`) and the plain public server (`src/public-server/`).
// Each server reads the band; everything after that is here.

/** The page's summary: the description of its metadata, never shown on the page (HSA-663). */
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
 * The page of one band (A5.2, HSA-254, HSA-675). The page sits on the band's theme. The page text
 * (item 144) shows at the top. The band's colour is the header's rule (HSA-663). A band with many
 * shows (the size rule, `entrySize`) has the key facts and two tabs in the header: "Shows", the
 * members and the other sections over the list of dates, and "Full setlists", the filter row
 * (`bandBar`) over the shows with their setlists. `params` is the address's query: the tab and the
 * row's filters. A band with a few shows has no key facts and no tabs: its
 * shows are on the page with their setlists.
 */
export async function BandArticle({ band, params }: { band: PublicBandPage; params: SearchParams }) {
  const tabbed = entrySize(band.totalShows) === "many";
  const shown: BandView = tabbed ? bandViewOf(params) : "dates";
  const filters = await recordFilters(bandBar(band, shown), params);
  return (
    <RecordPage
      kind="Band"
      record={band}
      name={bandTitle(band)}
      label={bandLabel(band)}
      header={<HunterLink band={band} />}
      jsonLd={(url) => bandJsonLd({ ...band, name: bandTitle(band) }, url)}
      theme={`${bandThemeClass(band)} ${LIST_SIZE_HEADINGS}`}
      about={isHunterSolo(band) ? "his solo shows" : "the band"}
      facts={tabbed ? <BandTiles band={band} /> : undefined}
      belowFacts={tabbed ? <BandViewTabs band={band} view={shown} /> : undefined}
    >
      {shown === "dates" && (
        <>
          <BandMembers members={band.members} />
          <BandWorks band={band} />
          <BillSection bill={band.bill} id="band-bill" />
          <RecordNotes notes={band.notes} id="band-notes" />
        </>
      )}
      <BandShows band={band} view={shown} tabbed={tabbed} filters={filters} />
      {shown === "dates" && <BandSetOnlyShows band={band} />}
    </RecordPage>
  );
}
