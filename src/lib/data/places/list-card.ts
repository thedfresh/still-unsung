import type { PrismaClient } from "@/generated/prisma/client";
import { placeShows } from "@/lib/data/counting";
import { placeLine } from "@/lib/data/labels/place-line";
import { showGroup, type ShowDetail } from "@/lib/data/shows/show-rows";
import { placeCardKind, placeCardLine } from "@/lib/data/wording/places";
import { sortByName } from "@/lib/order/names";
import { chainOf, insideOf, type PlaceTree } from "@/lib/places/tree";
import { adminHref } from "@/lib/record-links";
import { foundGroup, yearSpanWords, type CardGroup, type CardRow } from "@/lib/records/list-card";
import type { PlaceCardFacts } from "@/lib/places/edit-types";
import { tree, type TreePlace } from "./tree";

/**
 * A place's list card (HSA-537): the kind line ("Place · theatre · part of Passaic, NJ"), the line
 * under the name ("Hunter played here at 2 shows · 1978"), the shows here and the places inside.
 * "Shows here" lists every show at the place and inside it, oldest first, each with its band; its
 * count and years are of the counted shows, on the places list's rule (`placeShows`), and each row
 * the count leaves out has a tag. A fixed number of queries, whatever the count.
 */

/** A show's band, and its venue when the show is at a place inside this one. */
const bandAndVenue =
  (placeId: number): ShowDetail =>
  (line) =>
    [line.band ?? "No band", line.placeId === placeId ? null : line.place].filter((part): part is string => !!part).join(" · ");

/**
 * The list card of one place; null when the place tree has no such place. A caller that read the
 * tree already passes it, so the tree is read once (HSA-541).
 */
export async function placeCard(db: PrismaClient, id: number, placesRead: Promise<PlaceTree<TreePlace>> = tree(db)): Promise<PlaceCardFacts | null> {
  const places = await placesRead;
  const place = places.byId.get(id);
  if (!place) return null;
  const shows = await showGroup(db, await placeShows(db, insideOf(places.children, id)), "here", bandAndVenue(id));
  // "Part of": the place line of the place above, from every place, public or not (the admin sees all).
  const above = chainOf(places.parents, id).ids.flatMap((at) => {
    const up = places.byId.get(at);
    return up?.latestName ? [{ name: up.latestName, slug: null, kind: up.kind }] : [];
  });
  const partOf = above.length === 0 ? null : placeLine(above[0].name, null, above.slice(1)).map((part) => part.name).join(", ");
  const inside: CardRow[] = sortByName(
    (places.children.get(id) ?? []).flatMap((child) => {
      const one = places.byId.get(child);
      return one ? [{ key: `inside-${child}`, label: one.latestName ?? `Place ${child}`, detail: one.kind ?? "", href: adminHref("Place", child) }] : [];
    }),
    (row) => row.label,
  );
  const groups: CardGroup[] = [{ key: "shows", title: "Shows here", ...shows }];
  if (inside.length > 0) groups.push({ key: "inside", title: "Places inside", ...foundGroup(inside) });
  return { kind: placeCardKind(place.kind, partOf), line: placeCardLine(shows.count, yearSpanWords(shows.years), shows.listed), groups };
}
