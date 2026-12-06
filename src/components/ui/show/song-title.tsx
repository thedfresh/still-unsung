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
 * grey of its line. A work with no page is plain text.
 */
export function SongTitle({ title, href, singers, fragment = false }: { title: string; href: string | null; singers?: ItemSingers; fragment?: boolean }) {
  const byOther = singers?.byOther === true;
  const sungBy = byOther ? <span className="sr-only"> ({sungByText(singers!.people.map((person) => person.name))})</span> : null;
  const colour = fragment ? "text-body" : byOther ? "text-band-sing" : null;
  const marked = byOther ? { "data-sung-by-other": true } : {};
  if (!href) {
    return (
      <span className={`font-medium ${colour ?? "text-ink"}`} {...marked}>
        {title}
        {sungBy}
      </span>
    );
  }
  return (
    <Link href={href} className={colour ? titleLinkIn(colour) : TITLE_LINK} {...marked}>
      {title}
      {sungBy}
    </Link>
  );
}
