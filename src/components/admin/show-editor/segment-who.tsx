"use client";

import type { ReactNode } from "react";
import type { DraftSegment } from "@/lib/shows/draft";
import type { EditPassage } from "@/lib/shows/edit-types";
import { inheritedAt } from "@/lib/shows/draft-inherited";
import { peopleAt } from "@/lib/shows/draft-lineup";
import { RowList } from "@/components/admin/ui/list-row";
import { Cite } from "./cite";
import { useEditor } from "./editor-context";
import { GuestLine, GuestPicker, guestsAt, PersonLine } from "./lineup-section";
import { VocalsTable } from "./vocals-table";

/** A small heading inside a band, with what follows it on its line (a cite mark). */
function SubHeading({ children, after }: { children: string; after?: ReactNode }) {
  return (
    <div className="flex min-h-8 flex-wrap items-center gap-2">
      <h4 className="text-small font-semibold">{children}</h4>
      {after}
    </div>
  );
}

/**
 * "Who played and sang" in the opened row (HSA-234): one line for each person the song inherits,
 * with what they play, sings, counts as, how sure and "not on this song" (HSA-354); the song's
 * own guests; and "Sung by", one line per singer with role, scope and delivery (HSA-353). The
 * row's chips show only the exceptions.
 */
export function SegmentWho({ setKey, segment, name, passages }: { setKey: string; segment: DraftSegment; name: string; passages: EditPassage[] | null }) {
  const { doc, lineupBands } = useEditor();
  const level = segment.key;
  const where = `on ${name}`;
  const people = peopleAt(doc, level, inheritedAt(doc, lineupBands, setKey).map((p) => ({ id: p.personId, name: p.name })));
  const guests = guestsAt(segment.lineup ?? [], people);
  return (
    <section aria-label={`Who played and sang on ${name}`} className="flex min-w-0 flex-col gap-1">
      <SubHeading after={<Cite recordKey={segment.key} name={name} aspect="SHOW_LINEUP" />}>Who played and sang</SubHeading>
      <h4 className="text-small font-semibold text-muted">From the show</h4>
      {people.length === 0 ? (
        <p className="text-small">No one is in the lineup of this song&apos;s set yet.</p>
      ) : (
        <RowList label={`From the show ${where}`}>
          {people.map((person, index) => (
            <PersonLine key={person.id} level={level} person={person} noun="song" where={where} index={index} count={people.length} />
          ))}
        </RowList>
      )}
      <h4 className="text-small font-semibold text-muted">Also on this song</h4>
      {guests.length === 0 ? <p className="text-small">No one else is recorded on this song.</p> : null}
      <RowList label={`Also ${where}`}>
        {guests.map((entry, index) => (
          <GuestLine key={entry.key} level={level} entry={entry} noun="song" where={where} index={index} count={guests.length} />
        ))}
      </RowList>
      <GuestPicker level={level} noun="song" compact />
      <VocalsTable segment={segment} name={name} passages={passages} />
    </section>
  );
}
