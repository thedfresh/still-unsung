"use client";

import type { PanelDraft } from "@/lib/records/edit-types";
import type { JumpSection } from "./record-frame";
import { CitationsSection, LinksSection } from "./panel-links";
import type { PanelProps } from "./panel-props";
import { NotesSection, PageTextSection } from "./panel-text";

/** The jump bar's links to the shared panel's cards, then to the facts card (HSA-437). */
export const PANEL_JUMP: JumpSection[] = [
  { id: "page-text", label: "Page text" },
  { id: "notes", label: "Notes and mentions" },
  { id: "citations", label: "Citations" },
  { id: "links", label: "Outside IDs" },
  { id: "read-only", label: "Facts kept elsewhere" },
];

/** The whole shared panel of an editor, in its order: page text and visibility, notes and mentions, citations, outside IDs. */
export function PanelSections<D extends PanelDraft>(props: PanelProps<D>) {
  return (
    <>
      <PageTextSection {...props} />
      <NotesSection {...props} />
      <CitationsSection {...props} />
      <LinksSection {...props} />
    </>
  );
}
