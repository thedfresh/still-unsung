import Link from "next/link";
import type { ReactNode } from "react";
import { FieldGuideCard, TapesCard } from "@/components/ui/explore/featured-cards";
import { SectionHeading } from "@/components/ui/section-heading";
import { CardListKey } from "@/components/ui/show/setlist-key";
import { showRowCells } from "@/components/ui/show/show-rows";
import { TimelineCard } from "@/components/ui/show/timeline-card";
import { SMALL_LINK } from "@/components/ui/styles";
import type { PublicTimelineCard } from "@/lib/data/public/card-types";
import type { FeaturedPages } from "@/lib/data/public/featured";
import type { RecentlyUpdatedShow } from "@/lib/data/public/recent-updates";
import { RECENTLY_UPDATED } from "@/lib/data/wording/explore";
import { updatesRowWords } from "@/lib/data/wording/updates";
import { UPDATES_PATH } from "@/lib/updates/updates-view";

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

/** The featured row (HSA-667): the Field Guide as the large card, Hunter on tape beside it. On a phone they stack, the Field Guide first. */
export function FeaturedRow({ featured }: { featured: FeaturedPages }) {
  return (
    <div className="grid items-start gap-4 lg:grid-cols-3">
      {featured.fieldGuide && <FieldGuideCard card={featured.fieldGuide} className="lg:col-span-2" />}
      <TapesCard counts={featured.tapes} />
    </div>
  );
}

/** "Recently updated" (HSA-667): one slim show row per show, with what changed at the right, then the link to every update. Below 1024 px the change has its own line, so it does not squeeze the place or the band. Hidden with no row. */
export function RecentlyUpdated({ shows }: { shows: readonly RecentlyUpdatedShow[] }) {
  if (shows.length === 0) return null;
  return (
    <HomeSection id="recently-updated" title={RECENTLY_UPDATED.title} sub={RECENTLY_UPDATED.sub}>
      <ol className="show-rows rounded-card border border-line bg-paper lg:grid-cols-[minmax(7.5rem,max-content)_minmax(0,1fr)_11rem_15rem]!">
        {shows.map(({ row, kinds }) => (
          <li key={row.id} className={`${row.theme} show-row`}>
            {showRowCells(row)}
            <span className="row-marks col-span-full max-lg:justify-start! md:max-lg:col-start-2 lg:col-span-1">{updatesRowWords(kinds)}</span>
          </li>
        ))}
      </ol>
      <MoreLink href={UPDATES_PATH}>{RECENTLY_UPDATED.link}</MoreLink>
    </HomeSection>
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
