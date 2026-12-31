import { DateList } from "@/components/ui/list/date-list";
import { FullSetlists } from "@/components/ui/list/full-setlists";
import { ViewTabs } from "@/components/ui/record/view-tabs";
import { bandViewHref, type BandView } from "@/lib/bands/band-views";
import type { PublicBandPage } from "@/lib/data/public/band-types";
import { publicHref } from "@/lib/record-links";

/** The band page's own address. */
function bandPath(band: PublicBandPage): string {
  return publicHref("Band", band.slug) ?? "/bands";
}

/** The two tabs at the foot of the tinted header (drawing `Comfort`), each a plain link to its own address. */
export function BandViewTabs({ band, view }: { band: PublicBandPage; view: BandView }) {
  return <ViewTabs path={bandPath(band)} view={view} />;
}

/**
 * Every listed show of the band (item 189), in date order (HSA-675). With tabs, the "Shows" tab is
 * the list of dates (`DateList`), and "Full setlists" the same shows as rows with their setlists
 * under the pill row. With no tabs (a band with a few shows) the rows are on the page, with no pill
 * row. A band's own page leaves the band out of both.
 */
export function BandShows({ band, view, tabbed }: { band: PublicBandPage; view: BandView; tabbed: boolean }) {
  const { rows, flags, span } = band.shows;
  if (rows.length === 0) return <p className="text-body">No show by this band is listed yet.</p>;
  return (
    <section id="shows-section" aria-label="Shows" className="flex w-full flex-col">
      {tabbed && view === "dates" ? (
        <DateList cards={rows} id="band-years" />
      ) : (
        <FullSetlists cards={rows} flags={flags} span={span} bar={tabbed} ofOneBand clearHref={bandViewHref(bandPath(band), "setlists")} />
      )}
    </section>
  );
}
