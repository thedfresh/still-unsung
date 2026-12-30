import Link from "next/link";
import type { ReactNode } from "react";
import type { PublicTimelineCard } from "@/lib/data/public/card-types";
import type { CardGroup } from "./card-groups";

/**
 * Groups of show cards, each a section with its heading and its list. The heading links to that
 * period's page when it has one. The caller gives the classes and draws each card.
 */
export function CardSections({
  groups,
  sectionClass,
  headingClass,
  linkClass,
  linkNote,
  listClass,
  card,
  rows,
}: {
  groups: readonly CardGroup[];
  sectionClass?: string;
  headingClass: string;
  linkClass: string;
  linkNote: string;
  listClass?: string;
  /** Draws one show; or `rows` draws a group's whole list at once (the show list's rows, HSA-671). */
  card?: (card: PublicTimelineCard) => ReactNode;
  rows?: (group: CardGroup) => ReactNode;
}) {
  return groups.map((group) => (
    <section key={group.key} data-card-group={group.key} aria-labelledby={`shows-${group.key}`} className={sectionClass}>
      <h2 id={`shows-${group.key}`} className={headingClass}>
        {group.href ? (
          <Link href={group.href} className={linkClass}>
            {group.title}
            <span className="sr-only">, {linkNote}</span>
          </Link>
        ) : (
          group.title
        )}
      </h2>
      <ol role="list" className={listClass}>
        {rows ? rows(group) : card && group.cards.map(card)}
      </ol>
    </section>
  ));
}
