"use client";

import { CopyButton } from "@/components/admin/copy-button";
import { ButtonLink } from "@/components/admin/ui/components";
import { adminHref } from "@/lib/record-links";
import type { EditChoice, ShowEditData } from "@/lib/shows/edit-types";

/** What a previous or next link says on hover: the draft stays (architecture 3.8). */
const DRAFT_STAYS = "Your unsaved changes stay in this show's draft on the server. It opens again when you come back.";

/** One link to the show before or after this one; plain words at an end of the archive. */
function NeighbourLink({ show, word, onLeave }: { show: EditChoice | null; word: "Previous" | "Next"; onLeave: () => void }) {
  if (!show) return <span>{word === "Previous" ? "No earlier show: this is the first." : "No later show: this is the last."}</span>;
  return (
    <ButtonLink href={adminHref("Show", show.id) ?? `/admin/shows/${show.id}`} title={DRAFT_STAYS} onClick={onLeave}>
      {word === "Previous" ? `← Previous show: ${show.label}` : `Next show: ${show.label} →`}
    </ButtonLink>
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
 * The editor's header (S15, S18): the shows before and after this one in the one show order, and
 * the show's slug and ID to copy, the reference an agent's tools take. `onLeave` keeps the draft
 * on the server before the link opens the other show.
 */
export function ShowHeader({ show, count, onLeave }: { show: Pick<ShowEditData, "id" | "slug" | "neighbours">; count: number; onLeave: () => void }) {
  return (
    <div className="flex flex-col gap-3">
      <nav aria-label="Shows in date order" className="flex flex-wrap items-center justify-between gap-2">
        <NeighbourLink show={show.neighbours.previous} word="Previous" onLeave={onLeave} />
        <NeighbourLink show={show.neighbours.next} word="Next" onLeave={onLeave} />
      </nav>
      {count > 0 ? <p>Your draft stays on the server when you open another show.</p> : null}
      <div role="group" aria-label="Reference for an agent" className="flex flex-wrap items-center gap-x-6 gap-y-2">
        <ReferencePart name="Slug" value={show.slug} />
        <ReferencePart name="ID" value={String(show.id)} />
      </div>
    </div>
  );
}
