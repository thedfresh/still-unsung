import Link from "next/link";
import type { ReactNode } from "react";
import { SectionHeading } from "@/components/ui/section-heading";
import { TimelineCard } from "@/components/ui/show/timeline-card";
import { YearStrip } from "@/components/ui/show/year-strip";
import { SMALL_LINK } from "@/components/ui/styles";
import { parseBandGroup } from "@/lib/band-group";
import { groupThemeClass } from "@/lib/band-theme";
import { showsText } from "@/lib/data/wording";
import type { BandChip, PublicShowCard } from "@/lib/data/public/show-list-types";
import { listHref } from "@/lib/lists/address";
import { periodPath, yearPeriod } from "@/lib/shows/period";
import { PLAIN_SHOW_LIST, SHOWS_LIST } from "@/lib/shows/show-list";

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

/** Show cards as the year list draws them (`TimelineCard`, HSA-385), one under the other. */
export function HomeCards({ cards }: { cards: readonly PublicShowCard[] }) {
  return (
    <ol role="list" className="flex flex-col gap-3">
      {cards.map((card) => (
        <TimelineCard key={card.id} card={card} />
      ))}
    </ol>
  );
}

/**
 * "Browse by band": a tile for each of the six band groups, in the group's colours, with its
 * count of shows from the shows index. Each tile opens the show list for that group.
 */
export function BandTiles({ chips }: { chips: readonly BandChip[] }) {
  return (
    <ul role="list" className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
      {chips.map((chip) => {
        const group = parseBandGroup(chip.value);
        if (!group) return null;
        return (
          <li key={group} className={groupThemeClass(group)}>
            <Link
              href={listHref(SHOWS_LIST, { ...PLAIN_SHOW_LIST, band: [group] })}
              className="flex h-full min-h-24 flex-col justify-between gap-2 rounded-card border border-line border-t-6 border-t-band-bar bg-band-bg px-4 py-3 shadow-card hover:shadow-raised"
            >
              <span className="font-display text-lead font-semibold text-band-ink">{chip.label}</span>
              <span className="text-small text-ink">{showsText(chip.count)}</span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

/** "Browse by year": the year strip of the year list (HSA-385), with no year marked. */
export function YearLinks({ years }: { years: readonly { year: number; count: number }[] }) {
  return <YearStrip years={years} current={null} href={(year) => periodPath(yearPeriod(year))} />;
}

const SECTIONS = [
  { href: "/songs", label: "Songs", text: "Every song, and where it was played." },
  { href: "/people", label: "People", text: "The musicians who played with him." },
  { href: "/places", label: "Places", text: "Venues, cities and countries." },
];

/** "Browse by section": the song, people and place lists, one card each. */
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
