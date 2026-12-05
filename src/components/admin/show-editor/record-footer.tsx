"use client";

import { RecordFooter as SharedFooter, type RecordFooterProps } from "@/components/admin/record-panel/record-footer";
import { useEditor } from "./editor-context";

/** The shared record footer, tied to the show editor's save state: it waits while a save runs. */
export function RecordFooter(props: Omit<RecordFooterProps, "pending">) {
  const { pending } = useEditor();
  return <SharedFooter {...props} pending={pending} />;
}
