import Link from "next/link";
import type { PublicBandLink, PublicBandList, PublicBandRow } from "@/lib/data/public/band-types";
import { membersText, showsText } from "@/lib/data/wording";
import { publicHref } from "@/lib/record-links";
import { LINK, SMALL_LINK } from "../song/song-sections";

/** A band name as a link to its page, or plain text when it has none yet. */
export function BandName({ band, small = false }: { band: Pick<PublicBandLink, "name" | "slug">; small?: boolean }) {
  const href = publicHref("Band", band.slug);
  return href ? (
    <Link href={href} className={small ? SMALL_LINK : LINK}>
      {band.name}
    </Link>
  ) : (
    <span>{band.name}</span>
  );
}

/** A count of shows is a link to the list of those shows on the band's page (CONVENTIONS section 14). */
function ShowsCount({ band }: { band: PublicBandRow }) {
  const href = publicHref("Band", band.slug);
  if (band.shows === 0 || !href) return <span>{showsText(band.shows)}</span>;
  return (
    <Link href={`${href}#shows-section`} className={SMALL_LINK}>
      {showsText(band.shows)}
      <span className="sr-only">, open the list of shows by {band.name}</span>
    </Link>
  );
}

function Group({ id, title, text, bands }: { id: string; title: string; text: string; bands: PublicBandRow[] }) {
  if (bands.length === 0) return null;
  return (
    <section aria-labelledby={id} className="flex flex-col gap-2">
      <h2 id={id} className="text-lead font-semibold text-band-ink">
        {title}
      </h2>
      <p className="text-small text-body">{text}</p>
      <ul role="list">
        {bands.map((band) => (
          <li key={band.id} className="flex flex-col gap-0.5 border-b border-line py-2">
            <span className="font-medium text-ink">
              <BandName band={band} />
            </span>
            <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-small text-body">
              <ShowsCount band={band} />
              <span>{membersText(band.members)}</span>
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** The band list (A5.1): Hunter's own bands, then the bands he sat in with, each with members and shows. */
export function BandListView({ list }: { list: PublicBandList }) {
  if (list.own.length === 0 && list.sitIn.length === 0) return <p className="italic text-body">The archive has no band page yet.</p>;
  return (
    <>
      <Group id="own-bands" title="Hunter's own bands" text="The bands Robert Hunter led or played in." bands={list.own} />
      <Group id="sit-in-bands" title="Bands he sat in with" text="Other bands that he played with as a guest." bands={list.sitIn} />
      <p className="text-small text-body">The counts are provisional: some counting rules are still open.</p>
    </>
  );
}
