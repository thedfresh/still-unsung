"use client";

import { CopyButton } from "@/components/admin/copy-button";
import { NeighbourLinks } from "@/components/admin/ui/neighbour-links";
import { adminHref } from "@/lib/record-links";
import type { EditChoice, ShowEditData } from "@/lib/shows/edit-types";

/** What a previous or next link says on hover: the draft stays (architecture 3.8). */
const DRAFT_STAYS = "Your unsaved changes stay in this show's draft on the server. It opens again when you come back.";

const linkOf = (show: EditChoice | null) => (show ? { href: adminHref("Show", show.id) ?? `/admin/shows/${show.id}`, label: show.label } : null);

/**
 * The shows before and after this one in the one show order (S15), on the top bar: an arrow and a
 * word, only the arrow from 900 to 1279 px, so the top bar stays one line (HSA-362). They never
 * wait: `onLeave` keeps the draft on the server before the link opens the other show.
 */
export function ShowNeighbours({ show, onLeave }: { show: Pick<ShowEditData, "neighbours">; onLeave: () => void }) {
  return (
    <NeighbourLinks
      label="Shows in date order"
      noun="show"
      previous={linkOf(show.neighbours.previous)}
      next={linkOf(show.neighbours.next)}
      hover={DRAFT_STAYS}
      onLeave={onLeave}
      wordClass="split:max-xl:hidden"
    />
  );
}

/** One part of the show's reference, with its copy button. */
function ReferencePart({ name, value }: { name: string; value: string | null }) {
  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      <span>{name}:</span>
      {value === null ? (
        <span>none yet</span>
      ) : (
        <>
          <code className="break-all font-mono text-ink">{value}</code>
          <CopyButton value={value} label={`Copy the ${name === "ID" ? name : name.toLowerCase()}`} />
        </>
      )}
    </span>
  );
}

/**
 * The top of the left column (S18): how the draft works, and the show's slug and ID to copy, the
 * reference an agent's tools take.
 */
export function ShowReference({ show, count }: { show: Pick<ShowEditData, "id" | "slug">; count: number }) {
  return (
    <div className="flex flex-col gap-2 text-small">
      <p>Your edits wait in a draft, kept on the server: it opens again on any device. Nothing saves until you save the draft. One save is one change on the Changes page, with its evidence.</p>
      {count > 0 ? <p>Your draft stays on the server when you open another show.</p> : null}
      <div role="group" aria-label="Reference for an agent" className="flex flex-wrap items-center gap-x-6 gap-y-2">
        <ReferencePart name="Slug" value={show.slug} />
        <ReferencePart name="ID" value={String(show.id)} />
      </div>
    </div>
  );
}
