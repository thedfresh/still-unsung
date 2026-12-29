import Link from "next/link";
import type { ReactNode } from "react";
import { QUIET_LINK } from "@/components/ui/styles";
import { UncertainMark } from "@/components/ui/uncertain-mark";
import { dateWithTime, publicDate, publicDateMark } from "@/lib/data/wording";
import { publicHref } from "@/lib/record-links";

/** The show a feature block names: its address and its date. */
export interface FeaturedShow {
  slug: string | null;
  date: Parameters<typeof publicDate>[0];
  /** "Early", "Late" or a time, when the date needs it to name one show. */
  timeText?: string | null;
}

/**
 * The feature block of a page that lists one entry (the size rule `one`, HSA-663): a bar in the
 * band's colour at the left, the show's date in words, large and linked to the show, then the
 * lines the page gives (the place, the band and the set). `theme` is the show's band class
 * (`bandThemeClass`). A doubtful date keeps its "?" mark. A show with no page has its date as text.
 */
export function FeatureBlock({ show, theme, lines = [] }: { show: FeaturedShow; theme: string; lines?: ReactNode[] }) {
  const date = publicDateMark(show.date);
  const href = publicHref("Show", show.slug);
  const text = dateWithTime(date.text, show.timeText ?? null);
  const words = date.iso ? <time dateTime={date.iso}>{text}</time> : text;
  return (
    <div data-feature-block className={`${theme} flex flex-col gap-1 border-l-6 border-band-bar py-1 pl-5`}>
      <p className="font-display text-title font-semibold text-ink">
        {href ? (
          <Link href={href} className={QUIET_LINK}>
            {words}
          </Link>
        ) : (
          words
        )}
        <UncertainMark doubt={date.doubt} />
      </p>
      {lines.map((line, i) => (
        <div key={i} className="text-body">
          {line}
        </div>
      ))}
    </div>
  );
}
