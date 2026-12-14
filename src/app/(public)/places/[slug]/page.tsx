import { notFound } from "next/navigation";
import { VenueLine } from "@/components/ui/list/venue-line";
import { PlaceChildren, PlaceNames, PlaceShows, PlaceTiles } from "@/components/ui/place/place-sections";
import { RecordNotes } from "@/components/ui/record-notes";
import { RecordPage, recordMetadata, recordRoute } from "@/components/ui/record/record-page";
import { bandThemeClass } from "@/lib/band-theme";
import { getPublicPlacePage } from "@/lib/data/public/place";
import type { PublicPlacePage } from "@/lib/data/public/place-types";
import { kindText, placeSummary, publicDate } from "@/lib/data/wording";
import { placeJsonLd } from "@/lib/json-ld";
import { listPage } from "@/lib/lists/query";
import { publicHref } from "@/lib/record-links";

type Props = PageProps<"/places/[slug]">;

/** The place and one page of its shows. The metadata and the page read it with the same arguments, so once. */
async function readPlace({ params, searchParams }: Props) {
  return getPublicPlacePage((await params).slug, await listPage(searchParams));
}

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

export async function generateMetadata(props: Props) {
  const place = await readPlace(props);
  return recordMetadata("Place", place && { name: place.name, slug: place.slug, summary: summaryOf(place) });
}

/**
 * The place page (A4.2, HSA-253), and one level of the place tree: a country, a region, a town or a
 * venue. `src/proxy.ts` gives an unknown or private slug a real 404 before the page renders. The
 * data is not cached yet (CONVENTIONS section 5). The page text (item 144) shows at the top.
 * Round 3: the town and region line under the name, the stat tiles, and the shows in a table.
 */
async function PlacePage(props: Props) {
  const place = await readPlace(props);
  if (!place) notFound();
  const summary = summaryOf(place);
  return (
    <RecordPage
      kind="Place"
      record={place}
      name={place.name}
      label={kindText(place.kind)}
      summary={summary}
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

export default recordRoute(PlacePage);
