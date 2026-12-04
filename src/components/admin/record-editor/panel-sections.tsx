"use client";

import type { PanelDraft } from "@/lib/records/edit-types";
import { CitationsSection, LinksSection } from "./panel-links";
import type { PanelProps } from "./panel-props";
import { NotesSection, PageTextSection } from "./panel-text";

/** The whole shared panel of an editor, in its order: page text and visibility, notes, citations, outside IDs and references. */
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
