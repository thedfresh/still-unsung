"use client";

import type { RefObject } from "react";
import { useCopy } from "@/components/admin/copy-button";
import { setReference } from "@/lib/data/labels/agent-reference";
import type { DraftSet } from "@/lib/shows/draft";
import { canJoinAbove, joinWithAbove } from "@/lib/shows/draft-moves";
import { canMove, moveSet } from "@/lib/shows/draft-ops";
import { useEditor } from "./editor-context";
import { MoreMenu, type MenuItem } from "@/components/admin/ui/row-menu";
import { useRowTools } from "./row-tools";

interface Props {
  set: DraftSet;
  /** The set's number as shown: 1 for the first live set. */
  n: number;
  /** Open the set's cite form on the whole set. */
  onCite: () => void;
  /** Open the set's changes in the History tab (HSA-357). */
  onChanges: () => void;
  buttonRef: RefObject<HTMLButtonElement | null>;
}

/**
 * The set ⋯ menu at the end of a set's header line (HSA-355): move the set up or down, join it
 * with the set above, cite the whole set, copy the reference an agent's tools take, the set's
 * changes, and delete the set. Each action is the one the set had before. An action that cannot
 * happen is not listed; a new set has no citation, reference or changes until it saves.
 */
export function SetMenu({ set, n, onCite, onChanges, buttonRef }: Props) {
  const { doc, update, setTypes, pending, showSlug } = useEditor();
  const tools = useRowTools();
  const { said, copy } = useCopy();
  const saved = doc.panels[set.key] !== undefined;
  const items: MenuItem[] = [];
  if (canMove(doc.sets, set.key, -1, (s) => !!s.removed)) items.push({ label: "Move set up", onSelect: () => update((d) => moveSet(d, set.key, -1)) });
  if (canMove(doc.sets, set.key, 1, (s) => !!s.removed)) items.push({ label: "Move set down", onSelect: () => update((d) => moveSet(d, set.key, 1)) });
  if (canJoinAbove(doc, set.key)) items.push({ label: "Join with the set above (removes the setbreak)", onSelect: () => update((d) => joinWithAbove(d, set.key, setTypes)) });
  if (saved) items.push({ label: "Cite the whole set…", onSelect: onCite });
  if (set.id !== null) {
    const reference = setReference({ id: set.id, position: n }, { id: doc.showId, slug: showSlug });
    items.push({ label: "Copy reference (for an agent)", onSelect: () => copy(reference) });
  }
  if (saved) items.push({ label: "Changes to this set", onSelect: onChanges });
  items.push({ label: "Delete set…", onSelect: () => tools.removeSetAsk(set.key) });
  return (
    <span className="ml-auto flex items-center gap-1">
      {said ? (
        <span role="status" className="text-small">
          {said}
        </span>
      ) : null}
      <MoreMenu name={`set ${n}`} items={items} disabled={pending} buttonRef={buttonRef} />
    </span>
  );
}
