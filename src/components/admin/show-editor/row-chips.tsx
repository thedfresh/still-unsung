"use client";

import type { MouseEvent } from "react";
import { citationCount } from "@/lib/citations/cite";
import type { PanelGroup, RowTag, TagTone } from "@/lib/shows/setlist-row";
import { useEditor } from "./editor-context";

/** How many tags a row shows before "+n". */
const SHOWN = 3;

const TAG_BASE = "inline-flex min-h-6 min-w-0 max-w-40 items-center rounded-pill border px-2 text-label font-semibold hover:underline focus-visible:outline-2";

/** A tag's colours by its tone: the colour roles' doubt (amber) and not public (grey), each with its word. */
const TONE_CLASS: Record<TagTone, string> = {
  plain: "border-muted bg-surface text-body",
  doubt: "border-doubt bg-doubt-tint text-doubt",
  notpublic: "border-notpublic bg-notpublic-tint text-notpublic",
};

/**
 * The tags of a row (HSA-503): only what differs from the default, the first three and "+n" for
 * the rest. A click on a tag opens the row in the segment panel, at the group that holds the fact.
 * On the selected row (`compact`), ↑ ↓, ⋯ and the switch take the room: the tags collapse to their
 * count ("+2"), so the title keeps its first words (HSA-541).
 */
export function RowTags({ name, tags, onOpen, compact = false }: { name: string; tags: readonly RowTag[]; onOpen: (group: PanelGroup) => void; compact?: boolean }) {
  if (tags.length === 0) return null;
  const shown = compact ? [] : tags.slice(0, SHOWN);
  const rest = compact ? tags : tags.slice(SHOWN);
  // The row's own click selects it with no group: the tag's group must win.
  const open = (event: MouseEvent, group: PanelGroup) => {
    event.stopPropagation();
    onOpen(group);
  };
  return (
    <ul data-row-tags="" aria-label={`Facts of ${name}`} className="flex min-w-0 max-w-36 shrink items-center gap-1 overflow-hidden">
      {shown.map((tag) => (
        <li key={tag.label} className="min-w-0">
          <button type="button" title={tag.label} aria-label={`${tag.label}: open it in the details of ${name}`} className={`${TAG_BASE} ${TONE_CLASS[tag.tone]}`} onClick={(event) => open(event, tag.group)}>
            <span className="min-w-0 truncate">{tag.label}</span>
          </button>
        </li>
      ))}
      {rest.length > 0 ? (
        <li className="shrink-0">
          <button type="button" title={rest.map((tag) => tag.label).join(", ")} aria-label={`${rest.map((tag) => tag.label).join(", ")}: open them in the details of ${name}`} className={`${TAG_BASE} ${TONE_CLASS.plain}`} onClick={(event) => open(event, rest[0].group)}>
            <span aria-hidden="true">+{rest.length}</span>
          </button>
        </li>
      ) : null}
    </ul>
  );
}

/** How many citations the row has, on every fact; nothing when it has none. */
export function CiteCount({ recordKey }: { recordKey: string }) {
  const { doc } = useEditor();
  const count = citationCount(doc.panels[recordKey]?.citations);
  if (count === 0) return null;
  const words = `${count} ${count === 1 ? "citation" : "citations"}`;
  return (
    <span title={words} className="shrink-0 text-label font-semibold text-muted">
      <span aria-hidden="true">❝{count}</span>
      <span className="sr-only">{words}</span>
    </span>
  );
}
