"use client";

import { useId } from "react";
import { ButtonLink } from "@/components/admin/ui/components";
import { HINT_CLASS } from "@/components/admin/ui/styles";

/** A record before or after this one: its address and its name. */
export interface Neighbour {
  href: string;
  label: string;
}

interface LinkProps {
  neighbour: Neighbour | null;
  word: "Previous" | "Next";
  /** The kind in the link's name: "show", "song". */
  noun: string;
  /** Said on hover after the record's name, or nothing. */
  hover?: string;
  /** The id of the words that say why the link waits, while it waits; else null. */
  waitsId: string | null;
  onLeave?: () => void;
  className?: string;
}

/**
 * One link to the record before or after this one: an arrow and a word. Its name says the whole
 * record. Plain words at an end of the list. While the editor's draft has unsaved changes and the
 * link waits, it is a disabled link that names the reason.
 */
function NeighbourLink({ neighbour, word, noun, hover, waitsId, onLeave, className }: LinkProps) {
  const arrowed = (
    <span aria-hidden="true">
      {word === "Previous" ? "← " : null}
      <span className={className}>{word}</span>
      {word === "Next" ? " →" : null}
    </span>
  );
  if (!neighbour) {
    const end = word === "Previous" ? `No earlier ${noun}: this is the first.` : `No later ${noun}: this is the last.`;
    return (
      <span title={end} className="inline-flex min-h-11 items-center px-2 text-small text-muted">
        <span aria-hidden="true">{word === "Previous" ? "← First" : "Last →"}</span>
        <span className="sr-only">{end}</span>
      </span>
    );
  }
  const name = word === "Previous" ? `← Previous ${noun}: ${neighbour.label}` : `Next → ${noun}: ${neighbour.label}`;
  if (waitsId) {
    return (
      <span role="link" aria-disabled="true" aria-label={name} aria-describedby={waitsId} className="inline-flex min-h-11 items-center px-2 text-small text-muted">
        {arrowed}
      </span>
    );
  }
  return (
    <ButtonLink href={neighbour.href} aria-label={name} title={hover ? `${neighbour.label}. ${hover}` : neighbour.label} onClick={onLeave} className={className ? "split:max-xl:px-3" : undefined /* narrower beside a hidden word */}>
      {arrowed}
    </ButtonLink>
  );
}

interface Props {
  /** The name of the navigation: "Shows in date order". */
  label: string;
  noun: string;
  previous: Neighbour | null;
  next: Neighbour | null;
  hover?: string;
  /** Why the links wait (unsaved changes in the draft), or null when they can open. */
  waits?: string | null;
  onLeave?: () => void;
  /** The class of the word beside each arrow: the show editor hides it from 900 to 1279 px. */
  wordClass?: string;
}

/** The previous and next links of an editor: the show editor in show order, the song editor in the works list's order (HSA-404). */
export function NeighbourLinks({ label, noun, previous, next, hover, waits = null, onLeave, wordClass }: Props) {
  const id = useId();
  const waitsId = waits ? id : null;
  const shared = { noun, hover, waitsId, onLeave, className: wordClass };
  return (
    <nav aria-label={label} className={`flex shrink-0 items-center gap-1${waits ? " flex-wrap" : ""}`}>
      <NeighbourLink neighbour={previous} word="Previous" {...shared} />
      <NeighbourLink neighbour={next} word="Next" {...shared} />
      {waits ? (
        <span id={id} className={HINT_CLASS}>
          {waits}
        </span>
      ) : null}
    </nav>
  );
}
