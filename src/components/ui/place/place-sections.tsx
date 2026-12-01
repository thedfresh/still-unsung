import Link from "next/link";
import type { ReactNode } from "react";
import { MarkdownBody } from "@/components/ui/markdown-body";
import type { PublicPlaceLink, PublicPlaceName, PublicPlacePage, PublicPlaceShow } from "@/lib/data/public/place-types";
import type { PublicNote } from "@/lib/data/public/show-types";
import { kindText, nameUseText } from "@/lib/places/place-words";
import { publicHref } from "@/lib/record-links";
import { placeText, publicDate } from "@/lib/shows/public-words";
import { Pager } from "../song/performances";
import { HEADING, SMALL_LINK } from "../song/song-sections";
import { PlaceName, ShowsCount } from "./place-list-view";

/** The facts about the place: kind, the chain it is inside, and the dates of its first and last show. */
export function PlaceFacts({ place }: { place: PublicPlacePage }) {
  const facts: [string, ReactNode][] = [["Kind", kindText(place.kind)]];
  if (place.chain.length > 0) {
    facts.push([
      "Inside",
      place.chain.map((one, i) => (
        <span key={one.id}>
          {i > 0 && " › "}
          <PlaceName name={one.name} slug={one.slug} />
        </span>
      )),
    ]);
  }
  if (place.first && place.last) {
    const first = publicDate(place.first.date).text;
    const last = publicDate(place.last.date).text;
    facts.push(["Shows from", first === last ? first : `${first} to ${last}`]);
  }
  return (
    <section aria-labelledby="about-place">
      <h2 id="about-place" className={HEADING}>
        About the place
      </h2>
      <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1">
        {facts.map(([label, value]) => (
          <div key={label} className="contents">
            <dt className="font-semibold text-ink">{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

function ShowDate({ show }: { show: PublicPlaceShow["show"] }) {
  const date = publicDate(show.date);
  const href = publicHref("Show", show.slug);
  const label = date.iso ? <time dateTime={date.iso}>{date.text}</time> : date.text;
  return href ? (
    <Link href={href} className={SMALL_LINK}>
      {label}
    </Link>
  ) : (
    label
  );
}

function NameLine({ name }: { name: PublicPlaceName }) {
  const first = name.first ? publicDate(name.first.date).text : null;
  const last = name.last ? publicDate(name.last.date).text : null;
  return (
    <li className="flex flex-col gap-1">
      <span>
        <span className="font-medium text-ink">{name.name}</span>
        {name.latest && <span className="text-small text-body"> (the latest name)</span>}
      </span>
      <span className="text-small text-body">
        {nameUseText({ name: name.name, latest: name.latest, shows: name.shows, first, last })}
        {name.first && name.last && name.shows > 1 && (
          <>
            {" "}
            First: <ShowDate show={name.first} />. Last: <ShowDate show={name.last} />.
          </>
        )}
        {name.first && name.shows === 1 && (
          <>
            {" "}
            <ShowDate show={name.first} />.
          </>
        )}
      </span>
      {name.notes.map((note) => (
        <MarkdownBody key={note.id} source={note.body} />
      ))}
    </li>
  );
}

/** The names of the place in order, with when each was in use, worked out from the shows (item 81). */
export function PlaceNames({ names }: { names: PublicPlaceName[] }) {
  if (names.length === 0) return null;
  return (
    <section aria-labelledby="place-names">
      <h2 id="place-names" className={HEADING}>
        {names.length > 1 ? "Names, in order" : "Name"}
      </h2>
      {names.length > 1 && <p className="mb-2 text-small text-body">The dates come from the shows that used each name. No date is typed.</p>}
      <ol role="list" className="flex flex-col gap-3">
        {names.map((name) => (
          <NameLine key={name.id} name={name} />
        ))}
      </ol>
    </section>
  );
}

/** The places directly inside this one: the next level of the tree, each with its count of shows. */
export function PlaceChildren({ name, places }: { name: string; places: PublicPlaceLink[] }) {
  if (places.length === 0) return null;
  return (
    <section aria-labelledby="inside-place">
      <h2 id="inside-place" className={HEADING}>
        Inside {name}
      </h2>
      <ul role="list" className="flex flex-col">
        {places.map((child) => (
          <li key={child.id} className="flex flex-wrap items-baseline gap-x-3 border-b border-line py-1.5">
            <span className="font-medium text-ink">
              <PlaceName name={child.name} slug={child.slug} />
            </span>
            <span className="text-small text-body">{kindText(child.kind)}</span>
            <span className="text-small text-body">
              <ShowsCount place={child} />
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

function ShowRow({ row }: { row: PublicPlaceShow }) {
  const place = placeText(row.show.placeName, row.show.placeCertainty);
  return (
    <li className="flex flex-wrap items-baseline gap-x-2 border-b border-line py-2">
      <span className="font-medium text-ink">
        <ShowDate show={row.show} />
      </span>
      {row.inside ? (
        <span className="text-body">
          <PlaceName name={row.inside.name} slug={row.inside.slug} small />
          {place && place !== row.inside.name && <span className="text-small"> (as {place})</span>}
        </span>
      ) : (
        place && <span className="text-body">{place}</span>
      )}
    </li>
  );
}

/** Every counted show at the place and inside it, one line each, in date order. */
export function PlaceShows({ place, pageHref }: { place: PublicPlacePage; pageHref: (page: number) => string }) {
  return (
    <section aria-labelledby="place-shows" id="shows-section" className="flex flex-col gap-2">
      <h2 id="place-shows" className={HEADING}>
        Shows
      </h2>
      {place.totalShows === 0 ? (
        <p className="italic text-body">The archive records no show here yet.</p>
      ) : (
        <>
          <p className="text-small text-body">
            {place.totalShows} {place.totalShows === 1 ? "show" : "shows"} at {place.name}
            {place.children.length > 0 || place.directShows !== place.totalShows ? " and inside it" : ""}. Spurious and canceled shows
            and studio dates are not counted. The counts are provisional: some counting rules are still open.
          </p>
          <ol role="list">
            {place.shows.rows.map((row) => (
              <ShowRow key={row.show.id} row={row} />
            ))}
          </ol>
          <Pager page={place.shows.page} pages={place.shows.pages} href={pageHref} label="Pages of shows" />
        </>
      )}
    </section>
  );
}

/** The public notes on the place. */
export function PlaceNotes({ notes }: { notes: PublicNote[] }) {
  if (notes.length === 0) return null;
  return (
    <section aria-labelledby="place-notes">
      <h2 id="place-notes" className={HEADING}>
        Notes
      </h2>
      <div className="flex flex-col gap-3">
        {notes.map((note) => (
          <MarkdownBody key={note.id} source={note.body} />
        ))}
      </div>
    </section>
  );
}
