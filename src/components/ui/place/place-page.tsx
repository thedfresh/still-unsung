import type { Metadata } from "next";
import { VenueLine } from "@/components/ui/list/venue-line";
import { PlaceChildren, PlaceNames, PlaceShows, PlaceTiles } from "@/components/ui/place/place-sections";
import { RecordNotes } from "@/components/ui/record-notes";
import { RecordPage, recordMetadata } from "@/components/ui/record/record-page";
import { bandThemeClass } from "@/lib/band-theme";
import type { PublicPlacePage } from "@/lib/data/public/place-types";
import { kindText, placeSummary, publicDate } from "@/lib/data/wording";
import { placeJsonLd } from "@/lib/json-ld";
import { publicHref } from "@/lib/record-links";

// The place page, as one module that both servers draw (HSA-610): the Next.js route
// (`src/app/(public)/places/[slug]/page.tsx`) and the plain public server (`src/public-server/`).
// Each server reads the place; everything after that is here.

/** The page's summary: under the header, and the description of its metadata. */
function summaryOf(place: PublicPlacePage): string {
  return placeSummary({
    name: place.name,
    kind: place.kind,
    isVenue: place.isVenue,
    parent: place.chain.at(-1)?.name ?? null,
    totalShows: place.totalShows,
    notCounted: place.listedShows - place.totalShows,
    first: place.first ? publicDate(place.first.date).text : null,
    last: place.last ? publicDate(place.last.date).text : null,
  });
}

/** The page's metadata: every sort of the shows table carries a canonical link to the plain address. */
export function placePageMetadata(place: PublicPlacePage | null): Promise<Metadata> {
  return recordMetadata("Place", place && { name: place.name, slug: place.slug, summary: summaryOf(place) });
}

/**
 * The page of one place (A4.2, HSA-253), and one level of the place tree: a country, a region, a
 * town or a venue. The page text (item 144) shows at the top. Round 3: the town and region line
 * under the name, the stat tiles, and the shows in a table.
 */
export function PlaceArticle({ place }: { place: PublicPlacePage }) {
  return (
    <RecordPage
      kind="Place"
      record={place}
      name={place.name}
      label={kindText(place.kind)}
      summary={summaryOf(place)}
      jsonLd={(url) => placeJsonLd(place, url)}
      theme={bandThemeClass({ slug: "robert-hunter" })}
      about="the place"
      chain={place.chain.map((one) => ({ name: one.name, path: publicHref("Place", one.slug) }))}
      header={
        place.line.length > 0 && (
          <p className="text-lead text-body">
            <VenueLine line={place.line} display />
          </p>
        )
      }
      facts={<PlaceTiles place={place} />}
    >
      <PlaceChildren name={place.name} kind={place.kind} places={place.children} />
      <PlaceNames names={place.names} />
      <RecordNotes notes={place.notes} id="place-notes" />
      <PlaceShows place={place} />
    </RecordPage>
  );
}
