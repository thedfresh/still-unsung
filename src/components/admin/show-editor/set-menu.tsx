"use client";

import { useCopy } from "@/components/admin/copy-button";
import { setReference } from "@/lib/data/labels/agent-reference";
import type { DraftSet } from "@/lib/shows/draft";
import { canJoinAbove, joinWithAbove } from "@/lib/shows/draft-moves";
import { useEditor } from "./editor-context";
import type { MenuItem } from "@/components/admin/ui/row-menu";

/**
 * A set's own actions in its row's one ⋯ menu (HSA-355, HSA-512): join it with the set above, copy
 * the reference an agent's tools take, and the set's changes. Move, Cite and Delete are the row's
 * (`ListRow`). An action that cannot happen is not listed; a new set has no reference or changes
 * until it saves. `said` is the "Copied" note, for beside the menu.
 */
export function useSetActions(set: DraftSet, n: number, onChanges: () => void): { actions: MenuItem[]; said: string | null } {
  const { doc, update, setTypes, showSlug } = useEditor();
  const { said, copy } = useCopy();
  const saved = doc.panels[set.key] !== undefined;
  const actions: MenuItem[] = [];
  if (canJoinAbove(doc, set.key)) actions.push({ label: "Join with the set above (removes the setbreak)", onSelect: () => update((d) => joinWithAbove(d, set.key, setTypes)) });
  if (set.id !== null) {
    const reference = setReference({ id: set.id, position: n }, { id: doc.showId, slug: showSlug });
    actions.push({ label: "Copy reference (for an agent)", onSelect: () => copy(reference) });
  }
  if (saved) actions.push({ label: "Changes to this set", onSelect: onChanges });
  return { actions, said: said || null };
}
