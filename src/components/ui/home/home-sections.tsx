import Link from "next/link";
import type { ReactNode } from "react";
import { SectionHeading } from "@/components/ui/section-heading";
import { CardListKey } from "@/components/ui/show/setlist-key";
import { TimelineCard } from "@/components/ui/show/timeline-card";
import { SMALL_LINK } from "@/components/ui/styles";
import type { PublicTimelineCard } from "@/lib/data/public/card-types";

/** One section of the homepage: a serif heading, an optional line under it, then its content. */
export function HomeSection({ id, title, sub, children }: { id: string; title: ReactNode; sub?: ReactNode; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className="flex flex-col gap-3">
      <div>
        <SectionHeading id={id}>{title}</SectionHeading>
        {sub && <p className="-mt-2 text-small text-body">{sub}</p>}
      </div>
      {children}
    </section>
  );
}

/** Show cards as the year list draws them (`TimelineCard`, HSA-385), one under the other, with their key above (HSA-638). */
export function HomeCards({ cards }: { cards: readonly PublicTimelineCard[] }) {
  return (
    <>
      <CardListKey cards={cards} />
      <ol role="list" className="flex flex-col gap-3">
        {cards.map((card) => (
          <TimelineCard key={card.id} card={card} />
        ))}
      </ol>
    </>
  );
}

const SECTIONS = [
  { href: "/songs", label: "Songs", text: "Every song, and where it is documented." },
  { href: "/bands", label: "Bands", text: "His bands, and the acts he played with." },
  { href: "/places", label: "Places", text: "Venues, cities and countries." },
];

/** "Browse by section": the song, band and place lists, one card each. */
export function SectionLinks() {
  return (
    <ul role="list" className="grid gap-3 sm:grid-cols-3">
      {SECTIONS.map((item) => (
        <li key={item.href}>
          <Link href={item.href} className="flex h-full flex-col gap-1 rounded-card border border-line bg-paper p-4 shadow-card hover:border-gold">
            <span className="font-display text-lead font-semibold text-ink">{item.label}</span>
            <span className="text-small text-body">{item.text}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

/** The link under a list of cards that opens the whole list. */
export function MoreLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <p className="text-small">
      <Link href={href} className={SMALL_LINK}>
        {children}
      </Link>
    </p>
  );
}
