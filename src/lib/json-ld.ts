import type { PublicBandPage, PublicPersonPage } from "@/lib/data/public/band-types";
import type { PublicPlacePage } from "@/lib/data/public/place-types";
import type { PublicRecording, PublicSet, PublicShow } from "@/lib/data/public/show-types";
import type { PublicWorkPage } from "@/lib/data/public/work-types";
import { creditedNames, publicDate, recordingTypeName, saysCanceled } from "@/lib/data/wording";
import { showTitle } from "@/lib/data/labels";
import type { AddressKind } from "@/lib/data/addresses/paths";
import { publicHref } from "@/lib/record-links";
import { LICENSE_URL, SITE_LOGO_PATH, SITE_NAME } from "@/lib/site-config";

/**
 * JSON for a `<script type="application/ld+json">` tag. It escapes `<` as `<`, so a value
 * can never close the tag (Next.js guidance). The one helper for every page.
 */
export function jsonLdText(value: unknown): string {
  return JSON.stringify(value).replace(/</g, "\\u003c");
}

/** The fragment of each entity's `@id`. */
const ID_FRAGMENT = { Show: "show", Work: "song", Place: "place", Band: "band", Person: "person" } as const;

/**
 * The stable `@id` of a record: its canonical address and a fragment (SEO rules, "Structured
 * data"). Never a database ID. The record's own builder and every link to it use this one
 * function, so the two always agree. `url` is the record's absolute address.
 */
export function entityId(kind: keyof typeof ID_FRAGMENT, url: string): string {
  return `${url}#${ID_FRAGMENT[kind]}`;
}

/** A link to a record by its `@id` (and its name), when the record has a page; else null. */
function entityRef(kind: keyof typeof ID_FRAGMENT, slug: string | null, origin: string, name: string): { "@type": string; "@id": string; name: string } | null {
  const path = publicHref(kind, slug);
  return path ? { "@type": SCHEMA_TYPE[kind], "@id": entityId(kind, `${origin}${path}`), name } : null;
}

/** The schema.org type of each linked entity, so a tool that reads one page knows what a link is. */
const SCHEMA_TYPE = { Show: "MusicEvent", Work: "MusicComposition", Place: "Place", Band: "MusicGroup", Person: "Person" } as const;

/**
 * A source as a `CreativeWork`: its title only. A source has no public page yet, so it has no
 * `url`. The one builder for a source, wherever a page lists one.
 */
export function sourceJsonLd(source: { title: string }): Record<string, unknown> {
  return { "@type": "CreativeWork", name: source.title };
}

/**
 * The `MusicEvent` of a show. It carries only what the page shows. An unknown value has no
 * property. A date that is not confirmed gives no `startDate` (the page says it in words); a
 * partial date stays partial ("1980-11"). A place that is not confirmed gives no `location`.
 * `sources` are the titles of the public sources the page names: the `citation` list.
 */
export function showJsonLd(show: PublicShow, url: string, sources: readonly string[] = []): Record<string, unknown> {
  const startDate = publicDate(show.date).iso;
  const origin = new URL(url).origin;
  const place = show.placeName && show.placeCertainty === "CONFIRMED" ? (entityRef("Place", show.placeSlug, origin, show.placeName) ?? { "@type": "Place", name: show.placeName }) : null;
  // Hunter's own shows name him as a person, by his person page. Every other band is a group.
  const isHunter = !show.band || show.band.slug === "robert-hunter";
  const band = isHunter ? entityRef("Person", "robert-hunter", origin, show.band?.name ?? "Robert Hunter") : entityRef("Band", show.band!.slug, origin, show.band!.name);
  // The header says "canceled"; the markup says it only then, and only when the status is sure.
  const canceled = !show.tookPlace && show.statusCertainty === "CONFIRMED" && saysCanceled(show.statusWords);
  const recordings = show.recordings.map((recording, i) => recordingJsonLd(recording, `${url}#recording-${i + 1}`));
  return {
    "@context": "https://schema.org",
    "@type": "MusicEvent",
    "@id": entityId("Show", url),
    name: `${showTitle(show)}, ${publicDate(show.date).text}`,
    url,
    ...(startDate ? { startDate } : {}),
    ...(canceled ? { eventStatus: "https://schema.org/EventCancelled" } : {}),
    ...(place ? { location: place } : {}),
    performer: band ?? { "@type": isHunter ? "Person" : "MusicGroup", name: show.band?.name ?? "Robert Hunter" },
    ...(recordings.length > 0 ? { recordedIn: recordings } : {}),
    ...(sources.length > 0 ? { citation: sources.map((title) => sourceJsonLd({ title })) } : {}),
    license: LICENSE_URL,
    dateModified: show.updatedAt.toISOString().slice(0, 10),
  };
}

/**
 * A recording the show page lists, as a `MusicRecording` (the show's `recordedIn`). It carries
 * what the page shows: the type's name and the first outside link. Its `@id` is the
 * show's address with the recording's place in the list, never a database ID.
 */
function recordingJsonLd(recording: PublicRecording, id: string): Record<string, unknown> {
  const url = recording.links[0]?.url;
  return {
    "@type": "MusicRecording",
    "@id": id,
    name: recording.type ? recordingTypeName(recording.type) : "Recording",
    ...(url ? { url } : {}),
  };
}

/**
 * The setlist of a show as one `ItemList` per set (SEO rules, type table: "a set is an ItemList
 * of performances"). An entry is a counted play (the counting module's mark) of a public work
 * whose identity is confirmed: a fragment, a talk, a hidden title or a "probable" song is left
 * out, never claimed. Each entry names the work, with its song page when it has one. A set with
 * no entry gives no list.
 */
export function setlistJsonLd(sets: readonly PublicSet[], origin: string): Record<string, unknown>[] {
  return sets.flatMap((set) => {
    const plays = set.segments.filter((s) => s.counting === "played" && s.workTitle !== null && !s.workIsHidden && s.workCertainty === "CONFIRMED");
    if (plays.length === 0) return [];
    return [
      {
        "@context": "https://schema.org",
        "@type": "ItemList",
        ...(set.label.trim() ? { name: set.label } : {}),
        itemListElement: plays.map((s, i) => {
          const path = publicHref("Work", s.workSlug);
          const url = path ? `${origin}${path}` : null;
          return { "@type": "ListItem", position: i + 1, item: { "@type": "MusicComposition", ...(url ? { "@id": entityId("Work", url), url } : {}), name: s.workTitle } };
        }),
      },
    ];
  });
}

/**
 * A list page's records as an `ItemList`: each name as the list shows it, with its page when it
 * has one. One builder for the song, place and band lists.
 */
export function recordListJsonLd(kind: AddressKind, rows: readonly { title: string; slug: string | null }[], origin: string, firstPosition = 1): Record<string, unknown> {
  return {
    "@context": "https://schema.org",
    "@type": "ItemList",
    itemListElement: rows.map((row, i) => {
      const path = publicHref(kind, row.slug);
      return { "@type": "ListItem", position: firstPosition + i, name: row.title, ...(path ? { url: `${origin}${path}` } : {}) };
    }),
  };
}

/** The song list's page of songs as an `ItemList`. */
export function songListJsonLd(rows: readonly { title: string; slug: string | null }[], origin: string, firstPosition = 1): Record<string, unknown> {
  return recordListJsonLd("Work", rows, origin, firstPosition);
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
    "@id": entityId("Work", url),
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
    "@id": entityId("Place", url),
    name: place.name,
    url,
    ...(others.length > 0 ? { alternateName: others } : {}),
    ...(parent ? { containedInPlace: entityRef("Place", parent.slug, new URL(url).origin, parent.name) ?? { "@type": "Place", name: parent.name } } : {}),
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
    "@id": entityId("Band", url),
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
    "@id": entityId("Person", url),
    name: person.name,
    url,
    ...(sameAs.length > 0 ? { sameAs } : {}),
    license: LICENSE_URL,
    dateModified: person.updatedAt.toISOString().slice(0, 10),
  };
}

/**
 * The home page's `WebSite` and `Organization` (SEO rules, "Structured data", row "Site"): the
 * site's name and address, and the logo. `sameAs` is left out: the code holds no outside profile
 * of the site. No `SearchAction`: the SEO rules skip it. `origin` has no trailing slash.
 */
export function siteJsonLd(origin: string): Record<string, unknown>[] {
  const url = `${origin}/`;
  return [
    { "@context": "https://schema.org", "@type": "WebSite", name: SITE_NAME, url },
    { "@context": "https://schema.org", "@type": "Organization", name: SITE_NAME, url, logo: `${origin}${SITE_LOGO_PATH}` },
  ];
}

/** A `BreadcrumbList`: each step a name and an absolute address. */
export function breadcrumbJsonLd(steps: { name: string; url: string }[]): Record<string, unknown> {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: steps.map((step, i) => ({ "@type": "ListItem", position: i + 1, name: step.name, item: step.url })),
  };
}
