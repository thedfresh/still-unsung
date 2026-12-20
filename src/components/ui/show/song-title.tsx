import Link from "next/link";
import type { ReactNode } from "react";
import { TITLE_LINK, titleLinkIn } from "@/components/ui/styles";
import { sungByText } from "@/lib/data/wording";
import type { ItemSingers } from "@/lib/shows/singers";

/** What a song title shows: its words, its page, who sang it and the greys of its line. */
export interface SongTitleFacts {
  title: string;
  href: string | null;
  singers?: ItemSingers;
  fragment?: boolean;
  satOut?: boolean;
}

/** The title's colour: the muted grey Hunter sat out, over the body grey of a fragment, over the singer colour; else none. */
function colourOf({ singers, fragment = false, satOut = false }: SongTitleFacts) {
  const byOther = singers?.byOther === true;
  return satOut ? "text-muted" : fragment ? "text-body" : byOther ? "text-band-sing" : null;
}

/** What a screen reader hears after the title of a song someone other than Hunter sang, and the mark the CSS reads. */
function sungByOf(singers: ItemSingers | undefined): { words: ReactNode; marked: { "data-sung-by-other"?: true } } {
  if (singers?.byOther !== true) return { words: null, marked: {} };
  return { words: <span className="sr-only"> ({sungByText(singers.people.map((person) => person.name))})</span>, marked: { "data-sung-by-other": true } };
}

/**
 * The title of a song in a setlist (round 3). Every title with a song page is a link
 * (`TITLE_LINK`): plain, underlined on hover and keyboard focus only. A song that someone other
 * than Hunter sang is in the band's singer colour, with no dotted underline (user, 2026-12-05);
 * a screen reader hears "(sung by …)" after the title, inside the link. The Performance notes
 * name the singers on screen (docs/CONVENTIONS.md section 7). A fragment's title is in the body
 * grey of its line. A song Hunter sat out (`satOut`, item 153) is in the muted grey, over any
 * other colour. A work with no page is plain text. On the Complete view's run-on line (`plain`) a
 * title is at the normal weight (direction C, HSA-571): the whole line is titles, so no weight is
 * needed to set a title apart from the text around it. A show card draws its titles with
 * `cardSongTitle`.
 */
export function SongTitle({ plain = false, ...facts }: SongTitleFacts & { plain?: boolean }) {
  const colour = colourOf(facts);
  const { words, marked } = sungByOf(facts.singers);
  const linkClass = colour ? titleLinkIn(colour) : TITLE_LINK;
  if (!facts.href) {
    return (
      <span className={`${plain ? "" : "font-medium "}${colour ?? "text-ink"}`} {...marked}>
        {facts.title}
        {words}
      </span>
    );
  }
  return (
    <Link href={facts.href} className={plain ? linkClass.replace("font-medium ", "") : linkClass} {...marked}>
      {facts.title}
      {words}
    </Link>
  );
}

/**
 * A song title in a show card (HSA-590, HSA-600, HSA-622), as `SongTitle` draws it on the
 * Complete line, but as a plain element, not a component: a list holds thousands of titles, and
 * each component costs the server's render time. The link is a plain `<a>` with no class: the
 * card's set line (`card-set`) styles it, and a `Link` each would start up and preload in the
 * browser.
 */
export function cardSongTitle(facts: SongTitleFacts, key: string): ReactNode {
  const { words, marked } = sungByOf(facts.singers);
  if (!facts.href) {
    const colour = colourOf(facts);
    // The set line is in the ink colour already: a plain title with no colour of its own is its words (HSA-630).
    if (!colour && !words) return facts.title;
    return (
      <span key={key} className={colour ?? "text-ink"} {...marked}>
        {facts.title}
        {words}
      </span>
    );
  }
  return (
    <a key={key} href={facts.href} {...marked}>
      {facts.title}
      {words}
    </a>
  );
}
