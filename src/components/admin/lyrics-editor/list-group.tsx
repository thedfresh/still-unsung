import type { ReactNode } from "react";
import { HeadingStrip } from "@/components/admin/ui/record-shell";

/**
 * One group of the lyric page's list card (HSA-540): the versions of the words, of the tune, or
 * the song's passages, under a pale strip with the group's title and its count.
 */
export function ListGroup({ id, title, note, children }: { id: string; title: string; note?: string; children: ReactNode }) {
  return (
    <section aria-labelledby={id} data-list-group={id} className="flex flex-col">
      <HeadingStrip id={id} title={title} note={note} className="border-y border-hairline bg-panel px-4 py-1.5 text-small text-ground-muted" />
      <div className="flex min-w-0 flex-col gap-2 px-3 py-2">{children}</div>
    </section>
  );
}
