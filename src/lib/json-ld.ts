import type { PublicBandPage, PublicPersonPage } from "@/lib/data/public/band-types";
import type { PublicPlacePage } from "@/lib/data/public/place-types";
import type { PublicShow } from "@/lib/data/public/show-types";
import type { PublicWorkPage } from "@/lib/data/public/work-types";
import { creditedNames, publicDate } from "@/lib/data/wording";
import { showTitle } from "@/lib/data/labels";
import { LICENSE_URL } from "@/lib/site-config";

/**
 * JSON for a `<script type="application/ld+json">` tag. It escapes `<` as `<`, so a value
 * can never close the tag (Next.js guidance). The one helper for every page.
 */
export function jsonLdText(value: unknown): string {
  return JSON.stringify(value).replace(/</g, "\\u003c");
}

/**
 * The `MusicEvent` of a show. It carries only what the page shows. An unknown value has no
 * property, and a date that is not confirmed gives no `startDate` (the page says it in words).
 */
export function showJsonLd(show: PublicShow): Record<string, unknown> {
  const performer = show.band?.name ?? "Robert Hunter";
  const startDate = publicDate(show.date).iso;
  return {
    "@context": "https://schema.org",
    "@type": "MusicEvent",
    name: `${showTitle(show)}, ${publicDate(show.date).text}`,
    ...(startDate ? { startDate } : {}),
    ...(show.placeName ? { location: { "@type": "Place", name: show.placeName } } : {}),
    // Hunter himself is a person; every other band is a group.
    performer: { "@type": !show.band || show.band.slug === "robert-hunter" ? "Person" : "MusicGroup", name: performer },
    license: LICENSE_URL,
    dateModified: show.updatedAt.toISOString().slice(0, 10),
  };
}

/**
 * The `MusicComposition` of a song page (SEO rules: "Song page"). It carries only what the page
 * shows: the title, the shown other names, the people credited and the outside pages that say
 * what the work is (`sameAs`, verified IDs only). No lyrics.
 */
export function workJsonLd(work: PublicWorkPage, url: string): Record<string, unknown> {
  const names = creditedNames(work.credits);
  const sameAs = work.links.filter((link) => link.identifies).map((link) => link.url);
  return {
    "@context": "https://schema.org",
    "@type": "MusicComposition",
    name: work.title,
    url,
    ...(work.alsoKnownAs.length > 0 ? { alternateName: work.alsoKnownAs } : {}),
    ...(names.length > 0 ? { creator: names.map((name) => ({ "@type": "Person", name })) } : {}),
    ...(sameAs.length > 0 ? { sameAs } : {}),
    license: LICENSE_URL,
    dateModified: work.updatedAt.toISOString().slice(0, 10),
  };
}

/**
 * The `MusicVenue` of a venue page, or the `Place` of an area (SEO rules: "Musician and venue
 * pages"). It carries only what the page shows: the name, the other names, the place it is inside
 * and the outside pages that say what the place is (`sameAs`, verified IDs only).
 */
export function placeJsonLd(place: PublicPlacePage, url: string): Record<string, unknown> {
  const parent = place.chain.at(-1);
  const sameAs = place.links.filter((link) => link.identifies).map((link) => link.url);
  const others = place.names.map((name) => name.name).filter((name) => name !== place.name);
  return {
    "@context": "https://schema.org",
    "@type": place.isVenue ? "MusicVenue" : "Place",
    name: place.name,
    url,
    ...(others.length > 0 ? { alternateName: others } : {}),
    ...(parent ? { containedInPlace: { "@type": "Place", name: parent.name } } : {}),
    ...(sameAs.length > 0 ? { sameAs } : {}),
    license: LICENSE_URL,
    dateModified: place.updatedAt.toISOString().slice(0, 10),
  };
}

/** The `MusicGroup` of a band page. It carries what the page shows: the name, the members and the outside pages. */
export function bandJsonLd(band: PublicBandPage, url: string): Record<string, unknown> {
  const sameAs = band.links.filter((link) => link.identifies).map((link) => link.url);
  return {
    "@context": "https://schema.org",
    "@type": "MusicGroup",
    name: band.name,
    url,
    ...(band.members.length > 0 ? { member: band.members.map((member) => ({ "@type": "Person", name: member.person.name })) } : {}),
    ...(sameAs.length > 0 ? { sameAs } : {}),
    license: LICENSE_URL,
    dateModified: band.updatedAt.toISOString().slice(0, 10),
  };
}

/** The `Person` of a person page: the name and the outside pages that say who the person is. Never an email. */
export function personJsonLd(person: PublicPersonPage, url: string): Record<string, unknown> {
  const sameAs = person.links.filter((link) => link.identifies).map((link) => link.url);
  return {
    "@context": "https://schema.org",
    "@type": "Person",
    name: person.name,
    url,
    ...(sameAs.length > 0 ? { sameAs } : {}),
    license: LICENSE_URL,
    dateModified: person.updatedAt.toISOString().slice(0, 10),
  };
}

/** A `BreadcrumbList`: each step a name and an absolute address. */
export function breadcrumbJsonLd(steps: { name: string; url: string }[]): Record<string, unknown> {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: steps.map((step, i) => ({ "@type": "ListItem", position: i + 1, name: step.name, item: step.url })),
  };
}
