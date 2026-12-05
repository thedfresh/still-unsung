"use client";

import { citationCount } from "@/lib/citations/cite";
import { BADGE_CLASS } from "@/components/admin/ui/styles";
import { useEditor } from "./editor-context";

/** How many chips a closed row shows before "+n". */
const SHOWN = 3;

/**
 * The chips of a row: what differs from the default. On the closed row's line they are small
 * pills, the first three and "+n" for the rest; the opened row lists them all.
 */
export function RowChips({ name, chips, all = false }: { name: string; chips: string[]; all?: boolean }) {
  if (chips.length === 0) return null;
  const shown = all ? chips : chips.slice(0, SHOWN);
  const rest = chips.slice(shown.length);
  return (
    <ul aria-label={`Facts of ${name}`} className={all ? "flex flex-wrap gap-2" : "flex min-w-0 shrink items-center gap-1 overflow-hidden"}>
      {shown.map((chip) => (
        <li key={chip} title={chip} className={`${BADGE_CLASS.neutral} min-w-0 ${all ? "" : "max-w-40"}`}>
          <span className="min-w-0 truncate">{chip}</span>
        </li>
      ))}
      {rest.length > 0 ? (
        <li title={rest.join(", ")} className={`${BADGE_CLASS.neutral} shrink-0`}>
          <span aria-hidden="true">+{rest.length}</span>
          <span className="sr-only">{rest.join(", ")}</span>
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
