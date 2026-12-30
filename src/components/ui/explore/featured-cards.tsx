import Link from "next/link";
import type { ReactNode } from "react";
import { LINK, SMALL_LINK } from "@/components/ui/styles";
import type { FieldGuideCard as FieldGuideFacts } from "@/lib/data/public/featured";
import type { TapesCounts } from "@/lib/data/public/tapes-wanted";
import { FIELD_GUIDE_CARD, TAPES_CARD, withRecordingWords, withoutRecordingWords } from "@/lib/data/wording/explore";
import { TAPES_TITLE } from "@/lib/data/wording/tapes-wanted";
import { TAPES_PATH } from "@/lib/shows/tapes-wanted";

// The featured cards (HSA-667; plan log, 2026-12-29): the Field Guide large and Hunter on tape
// beside it on the home page, and the same cards on the Explore page. Server HTML only: plain links.

/** A card's frame: the card's line and corners, its content from the top. */
const FRAME = "flex min-w-0 flex-col gap-3 rounded-card border p-4 shadow-card sm:p-5";

/** A card's title, a link to its page. */
function CardTitle({ id, href, children }: { id: string; href: string; children: ReactNode }) {
  return (
    <h2 id={id} className="font-display text-section font-semibold text-ink">
      <Link href={href} className="card-link">
        {children}
      </Link>
    </h2>
  );
}

/** The link at a card's foot: what it opens, in words. */
function CardLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <p>
      <Link href={href} className={`${LINK} font-semibold`}>
        {children}
      </Link>
    </p>
  );
}

/** The Field Guide card, cream: its title, its sentence, its link, then each era with its years as a link to its chapter. */
export function FieldGuideCard({ card, className = "" }: { card: FieldGuideFacts; className?: string }) {
  return (
    <section aria-labelledby="featured-field-guide" className={`${FRAME} border-tan bg-cream ${className}`.trim()}>
      <CardTitle id="featured-field-guide" href={card.href}>
        {FIELD_GUIDE_CARD.title}
      </CardTitle>
      <p className="text-body">{FIELD_GUIDE_CARD.text}</p>
      <CardLink href={card.href}>{FIELD_GUIDE_CARD.link}</CardLink>
      {card.eras.length > 0 && (
        <ol aria-label={FIELD_GUIDE_CARD.eras} className="grid items-start gap-x-6 gap-y-1 sm:grid-cols-2">
          {card.eras.map((era) => (
            <li key={era.href} className="flex items-baseline justify-between gap-3 border-b border-sand py-1">
              <Link href={era.href} className={SMALL_LINK}>
                {era.title}
              </Link>
              {era.years && <span className="text-small text-muted tabular-nums whitespace-nowrap">{era.years}</span>}
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

/** One count of the Hunter on tape card: the number large, its words under it. */
function CountItem({ count, words }: { count: number; words: string }) {
  return (
    <li>
      <span className="block font-display text-title font-semibold text-ink tabular-nums">{count}</span> {words}
    </li>
  );
}

/** The Hunter on tape card: its sentence, the shows with a public recording and the shows the page lists without one, then its link. The second number covers two views, so neither number is a link. */
export function TapesCard({ counts }: { counts: TapesCounts }) {
  return (
    <section aria-labelledby="featured-tapes" className={`${FRAME} border-line bg-paper`}>
      <CardTitle id="featured-tapes" href={TAPES_PATH}>
        {TAPES_TITLE}
      </CardTitle>
      <p className="text-body">{TAPES_CARD.text}</p>
      <ul className="flex flex-wrap gap-x-7 gap-y-3 text-small text-body">
        <CountItem count={counts.withRecording} words={withRecordingWords(counts.withRecording)} />
        <CountItem count={counts.withoutRecording} words={withoutRecordingWords(counts.withoutRecording)} />
      </ul>
      <CardLink href={TAPES_PATH}>{TAPES_CARD.link}</CardLink>
    </section>
  );
}

/** A plain card of the Explore page: its title, its sentence and its link. */
export function PageCard({ id, href, title, text, link }: { id: string; href: string; title: string; text: string; link: string }) {
  return (
    <section aria-labelledby={id} className={`${FRAME} border-line bg-paper`}>
      <CardTitle id={id} href={href}>
        {title}
      </CardTitle>
      <p className="text-body">{text}</p>
      <CardLink href={href}>{link}</CardLink>
    </section>
  );
}
