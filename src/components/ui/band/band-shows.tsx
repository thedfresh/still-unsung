import { DateList } from "@/components/ui/list/date-list";
import { FullSetlists } from "@/components/ui/list/full-setlists";
import { ViewTabs } from "@/components/ui/record/view-tabs";
import type { BandView } from "@/lib/bands/band-views";
import type { PublicBandPage, PublicBandShows } from "@/lib/data/public/band-types";
import { publicHref } from "@/lib/record-links";

/** The two tabs at the foot of the tinted header (drawing `Comfort`), each a plain link to its own address. */
export function BandViewTabs({ band, view }: { band: PublicBandPage; view: BandView }) {
  return <ViewTabs path={publicHref("Band", band.slug) ?? "/bands"} view={view} />;
}

/**
 * Every listed show of the band (item 189), in date order (HSA-675). With tabs, the "Shows" tab is
 * the list of dates (`DateList`), and "Full setlists" the same shows as rows with their setlists
 * under the filter row (`filters`). With no tabs (a band with a few shows) the rows are on the page,
 * with no filter row. The read chose the list (`getPublicBandShows`). A band's own page leaves the band out of both.
 */
export function BandShows({ list, filters }: Pick<PublicBandShows, "list" | "filters">) {
  if (list.shows.rows.length === 0) return <p className="text-body">No show by this band is listed yet.</p>;
  return (
    <section id="shows-section" aria-label="Shows" className="flex w-full flex-col">
      {list.kind === "dates" ? (
        <DateList cards={list.shows.rows} id="band-years" />
      ) : (
        <FullSetlists shows={list.shows} filters={filters} ofOneBand />
      )}
    </section>
  );
}
