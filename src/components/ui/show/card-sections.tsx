import Link from "next/link";
import type { ReactNode } from "react";
import type { PublicShowCard } from "@/lib/data/public/card-types";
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
  hiddenGroup,
}: {
  groups: readonly CardGroup[];
  sectionClass?: string;
  headingClass: string;
  linkClass: string;
  linkNote: string;
  listClass?: string;
  card: (card: PublicShowCard) => ReactNode;
  /** True for a group with no card in view: its section is hidden (the shows list's browser filters, HSA-591). */
  hiddenGroup?: (group: CardGroup) => boolean;
}) {
  return groups.map((group) => (
    <section key={group.key} aria-labelledby={`shows-${group.key}`} className={sectionClass} data-show-section="" hidden={hiddenGroup?.(group) || undefined}>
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
        {group.cards.map(card)}
      </ol>
    </section>
  ));
}
