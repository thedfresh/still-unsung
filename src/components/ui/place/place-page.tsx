import type { Metadata } from "next";
import { VenueLine } from "@/components/ui/list/venue-line";
import { PlaceNameLines, PlaceShows, PlaceViewTabs, placeKeyFacts, placeNotes, placeTabbed } from "@/components/ui/place/place-sections";
import { LIST_SIZE_HEADINGS } from "@/components/ui/section-heading";
import { bandViewOf, type BandView } from "@/lib/bands/band-views";
import { FactTiles } from "@/components/ui/record/fact-tiles";
import { OutsideLinks } from "@/components/ui/record/outside-links";
import { RecordPage, recordMetadata } from "@/components/ui/record/record-page";
import { RecordSections } from "@/components/ui/record/record-sections";
import { WrittenAbout } from "@/components/ui/record/written-about";
import { bandThemeClass } from "@/lib/band-theme";
import type { PublicPlacePage } from "@/lib/data/public/place-types";
import { recordFilters } from "@/lib/data/public/record-shows";
import { placeSummary } from "@/lib/data/wording";
import { placeJsonLd } from "@/lib/json-ld";
import type { SearchParams } from "@/lib/lists/query";
import { publicHref } from "@/lib/record-links";
import { placeBar } from "@/lib/shows/record-bars";

// The place page, as one module that both servers draw (HSA-610): the Next.js route
// (`src/app/(public)/places/[slug]/page.tsx`) and the plain public server (`src/public-server/`).
// Each server reads the place; everything after that is here.

/** The page's summary: the description of its metadata, never shown on the page (HSA-663). */
function summaryOf(place: PublicPlacePage): string {
  return placeSummary({
    name: place.name,
    kind: place.kind,
    isVenue: place.isVenue,
    parent: place.chain.at(-1)?.name ?? null,
    totalShows: place.totalShows,
    first: place.first?.date ?? null,
    last: place.last?.date ?? null,
  });
}

/** The page's metadata: both tabs, under every filter, carry a canonical link to the place's plain address. */
export function placePageMetadata(place: PublicPlacePage | null): Promise<Metadata> {
  return recordMetadata("Place", place && { name: place.name, slug: place.slug, summary: summaryOf(place) });
}

/**
 * The page of one place (A4.2, HSA-253; redesigned in HSA-665), and one level of the place tree: a
 * country, a region, a town or a venue. The header: the title, the town and region line (linked),
 * the other names, and from six shows the key facts. No kind label, and the visible breadcrumb is
 * only "Places": the line under the title holds the chain. The body: the page text, the notes, "written about" and the outside links, then the shows by the size rule. Only
 * the cite line follows them. No Names section and no chart. From six shows (the size rule) the
 * header has the key facts and two tabs (HSA-676): "Shows", the list of dates, and "Full
 * setlists" at `?view=setlists`, the shows with their setlists. With fewer
 * shows there are no tabs and the setlists are on the page. `params` is the address's query: the tab
 * and the filters of its filter row (`placeBar`). The header's facts stay the place's own.
 */
export async function PlaceArticle({ place, params }: { place: PublicPlacePage; params: SearchParams }) {
  const facts = placeKeyFacts(place);
  const tabbed = placeTabbed(place);
  const shown: BandView = tabbed ? bandViewOf(params) : "dates";
  const filters = await recordFilters(placeBar(place, shown), params);
  const about = "the place";
  return (
    <RecordPage
      kind="Place"
      record={place}
      name={place.name}
      jsonLd={(url) => placeJsonLd(place, url)}
      theme={`${bandThemeClass({ slug: "robert-hunter" })} ${LIST_SIZE_HEADINGS}`}
      about={about}
      chain={place.chain.map((one) => ({ name: one.name, path: publicHref("Place", one.slug) }))}
      chainInHeader={false}
      header={
        <div className="flex flex-col gap-2">
          {place.line.length > 0 && (
            <p className="text-lead text-body">
              <VenueLine line={place.line} display />
            </p>
          )}
          <PlaceNameLines names={place.names} />
        </div>
      }
      facts={facts.length > 0 ? <FactTiles tiles={facts} /> : undefined}
      belowFacts={tabbed ? <PlaceViewTabs place={place} view={shown} /> : undefined}
      foot={null}
    >
      {shown === "dates" && (
        <>
          <RecordSections
            notes={placeNotes(place)}
            notesId="place-notes"
            narrow={[
              { key: "written-about", shown: place.writtenAbout.length > 0 || place.mentionedIn.length > 0, section: <WrittenAbout writtenAbout={place.writtenAbout} mentionedIn={place.mentionedIn} /> },
              { key: "outside", shown: place.links.length > 0, section: <OutsideLinks links={place.links} about={about} /> },
            ]}
          />
        </>
      )}
      <PlaceShows place={place} view={shown} filters={filters} />
    </RecordPage>
  );
}
