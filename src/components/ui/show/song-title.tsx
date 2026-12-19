import Link from "next/link";
import { TITLE_LINK, titleLinkIn } from "@/components/ui/styles";
import { sungByText } from "@/lib/data/wording";
import type { ItemSingers } from "@/lib/shows/singers";

/**
 * The title of a song in a setlist (round 3). Every title with a song page is a link
 * (`TITLE_LINK`): plain, underlined on hover and keyboard focus only. A song that someone other
 * than Hunter sang is in the band's singer colour, with no dotted underline (user, 2026-12-05);
 * a screen reader hears "(sung by …)" after the title, inside the link. The Performance notes
 * name the singers on screen (docs/CONVENTIONS.md section 7). A fragment's title is in the body
 * grey of its line. A song Hunter sat out (`satOut`, item 153) is in the muted grey, over any
 * other colour. A work with no page is plain text. On the Complete view's run-on line (`plain`) a
 * title is at the normal weight (direction C, HSA-571): the whole line is titles, so no weight is
 * needed to set a title apart from the text around it. In a show card (`card`) the link is a plain
 * `<a>` with one short class (HSA-590): a list holds thousands of titles, and a `Link` each would
 * start up and preload in the browser.
 */
export function SongTitle({
  title,
  href,
  singers,
  fragment = false,
  satOut = false,
  plain = false,
  card = false,
}: {
  title: string;
  href: string | null;
  singers?: ItemSingers;
  fragment?: boolean;
  satOut?: boolean;
  plain?: boolean;
  card?: boolean;
}) {
  const byOther = singers?.byOther === true;
  const sungBy = byOther ? <span className="sr-only"> ({sungByText(singers!.people.map((person) => person.name))})</span> : null;
  const colour = satOut ? "text-muted" : fragment ? "text-body" : byOther ? "text-band-sing" : null;
  const marked = byOther ? { "data-sung-by-other": true } : {};
  const linkClass = colour ? titleLinkIn(colour) : TITLE_LINK;
  if (!href) {
    return (
      <span className={`${plain ? "" : "font-medium "}${colour ?? "text-ink"}`} {...marked}>
        {title}
        {sungBy}
      </span>
    );
  }
  if (card) {
    return (
      <a href={href} className={`card-link ${colour ?? "text-ink"}`} {...marked}>
        {title}
        {sungBy}
      </a>
    );
  }
  return (
    <Link href={href} className={plain ? linkClass.replace("font-medium ", "") : linkClass} {...marked}>
      {title}
      {sungBy}
    </Link>
  );
}
