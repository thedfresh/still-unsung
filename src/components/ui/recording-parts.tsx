import { Fragment } from "react";
import { recordingTypeName } from "@/lib/data/wording";
import { OUTSIDE_LINK } from "@/lib/outside-link";

// The parts of a recording's line that the show page's Recordings card and the tapes page share
// (HSA-666): the type pill and the recording's whole name.

/**
 * The type chip, with its full name for a screen reader. With `href` (the main archive item) the
 * chip opens it too (user, 2026-12-09). The item's name is the same link for keyboards and screen
 * readers, so the chip skips the tab order.
 */
export function TypeBadge({ type, href }: { type: string | null; href?: string }) {
  if (!type) return <span className="text-small font-semibold text-ink">Recording</span>;
  const chip = "rounded-full bg-sand px-2 py-1 text-label font-bold uppercase tracking-wide text-ink";
  return (
    <span>
      {href ? (
        <a href={href} {...OUTSIDE_LINK} tabIndex={-1} aria-hidden="true" className={`${chip} hover:bg-gold hover:text-paper`}>
          {type}
        </a>
      ) : (
        <span aria-hidden="true" className={chip}>
          {type}
        </span>
      )}
      <span className="sr-only">{recordingTypeName(type)}</span>
    </span>
  );
}

/** A recording's name longer than this is set in the smaller size, so that most names fit on one line. */
export const LONG_NAME = 36;

/** A recording's name, whole. A name too long for its line breaks after a dot, never in the middle of a part that fits. */
export function WholeName({ name }: { name: string }) {
  return name.split(/(?<=\.)/).map((part, i) => (
    <Fragment key={i}>
      {i > 0 && <wbr />}
      {part}
    </Fragment>
  ));
}
