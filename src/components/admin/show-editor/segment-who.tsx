"use client";

import type { ReactNode } from "react";
import type { DraftSegment } from "@/lib/shows/draft";
import { inheritedAt } from "@/lib/shows/draft-inherited";
import { entriesAt } from "@/lib/shows/draft-lineup";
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

/** The people the song inherits from the show and its set, and anyone marked "not on this song" whom the show no longer brings, so the mark can come off. */
function broughtTo(doc: ReturnType<typeof useEditor>["doc"], bands: ReturnType<typeof useEditor>["lineupBands"], setKey: string, segment: DraftSegment) {
  const inherited = inheritedAt(doc, bands, setKey).map((p) => ({ id: p.personId, name: p.name }));
  const absent = entriesAt(doc, segment.key).filter((entry) => entry.absent && !entry.removed && !inherited.some((p) => p.id === entry.personId));
  return [...inherited, ...absent.map((entry) => ({ id: entry.personId, name: entry.personLabel }))];
}

/**
 * "Who played and sang" in the opened row (HSA-234): one line for each person the song inherits,
 * with what they play, sings, counts as, how sure and "not on this song" (HSA-354); the song's
 * own guests; and "Sung by", one line per singer with role, scope and delivery (HSA-353). The
 * row's chips show only the exceptions.
 */
export function SegmentWho({ setKey, segment, name }: { setKey: string; segment: DraftSegment; name: string }) {
  const { doc, lineupBands } = useEditor();
  const level = segment.key;
  const where = `on ${name}`;
  const people = broughtTo(doc, lineupBands, setKey, segment);
  const guests = guestsAt(segment.lineup ?? [], people);
  return (
    <section aria-label={`Who played and sang on ${name}`} className="flex min-w-0 flex-col gap-1">
      <SubHeading after={<Cite recordKey={segment.key} name={name} aspect="SHOW_LINEUP" />}>Who played and sang</SubHeading>
      <h4 className="text-small font-semibold text-muted">From the show</h4>
      {people.length === 0 ? (
        <p className="text-small">No one is in the lineup of this song&apos;s set yet.</p>
      ) : (
        <ul className="flex flex-col gap-1">
          {people.map((person) => (
            <PersonLine key={person.id} level={level} person={person} noun="song" where={where} />
          ))}
        </ul>
      )}
      <h4 className="text-small font-semibold text-muted">Also on this song</h4>
      {guests.length === 0 ? <p className="text-small">No one else is recorded on this song.</p> : null}
      <ul className="flex flex-col gap-1">
        {guests.map((entry) => (
          <GuestLine key={entry.key} level={level} entry={entry} noun="song" where={where} />
        ))}
      </ul>
      <GuestPicker level={level} noun="song" compact />
      <VocalsTable segment={segment} name={name} />
    </section>
  );
}
