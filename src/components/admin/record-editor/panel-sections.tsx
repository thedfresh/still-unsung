"use client";

import type { PanelDraft } from "@/lib/records/edit-types";
import { LinksSection } from "./panel-links";
import type { PanelProps } from "./panel-props";
import { NotesSection, PageTextSection } from "./panel-text";

/** The whole shared panel of an editor, in its order: page text and visibility, notes and mentions, outside IDs. Citations hang from the cite marks of the facts. */
export function PanelSections<D extends PanelDraft>(props: PanelProps<D>) {
  return (
    <>
      <PageTextSection {...props} />
      <NotesSection {...props} />
      <LinksSection {...props} />
    </>
  );
}
