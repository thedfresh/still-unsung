"use client";

import type { ReactNode } from "react";
import { TEXT_BUTTON_CLASS } from "@/components/admin/ui/styles";
import type { DraftSegment } from "@/lib/shows/draft";
import { inheritedAt } from "@/lib/shows/draft-inherited";
import { entriesAt, toggleAbsent } from "@/lib/shows/draft-lineup";
import { Cite } from "./cite";
import { useEditor } from "./editor-context";
import { EntryCite, GuestCard, GuestPicker } from "./lineup-section";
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

/** One compact line of a list: a name and its controls. */
const ITEM = "flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-small";

/** The people the song inherits from the show and its set. A click marks one "not on this song", and takes it back. */
function FromTheShow({ setKey, segment, name }: { setKey: string; segment: DraftSegment; name: string }) {
  const { doc, update, pending, lineupBands } = useEditor();
  const inherited = inheritedAt(doc, lineupBands, setKey);
  const absent = entriesAt(doc, segment.key).filter((entry) => entry.absent && !entry.removed);
  // Someone marked absent here whom the show no longer brings: still listed, so the mark can come off.
  const people = [...inherited, ...absent.filter((entry) => !inherited.some((p) => p.personId === entry.personId)).map((entry) => ({ personId: entry.personId, name: entry.personLabel }))];
  if (people.length === 0) return <p className="text-small">No one is in the lineup of this song&apos;s set yet.</p>;
  return (
    <ul className="flex flex-col">
      {people.map((person) => {
        const offEntry = absent.find((entry) => entry.personId === person.personId);
        const off = offEntry !== undefined;
        return (
          <li key={person.personId} className={ITEM}>
            <span className={off ? "line-through" : "font-semibold"}>{person.name}</span>
            <button
              type="button"
              disabled={pending}
              aria-pressed={off}
              className={TEXT_BUTTON_CLASS}
              onClick={() => update((d) => toggleAbsent(d, segment.key, { id: person.personId, label: person.name }))}
            >
              {off ? `Back on this song: ${person.name}` : `Not on this song: ${person.name}`}
            </button>
            <EntryCite entry={offEntry} where={`on ${name}`} />
          </li>
        );
      })}
    </ul>
  );
}

/**
 * "Who played and sang" in the opened row (HSA-234): the lineup the song inherits, with a click
 * for "not on this song"; the song's own guests; and "Sung by", one line per singer with role,
 * scope and delivery (HSA-353). The row's chips show only the exceptions.
 */
export function SegmentWho({ setKey, segment, name }: { setKey: string; segment: DraftSegment; name: string }) {
  const level = segment.key;
  const guests = (segment.lineup ?? []).filter((entry) => !entry.absent);
  return (
    <section aria-label={`Who played and sang on ${name}`} className="flex min-w-0 flex-col gap-1">
      <SubHeading after={<Cite recordKey={segment.key} name={name} aspect="SHOW_LINEUP" />}>Who played and sang</SubHeading>
      <h4 className="text-small font-semibold text-muted">From the show</h4>
      <FromTheShow setKey={setKey} segment={segment} name={name} />
      <h4 className="text-small font-semibold text-muted">Also on this song</h4>
      {guests.length === 0 ? <p className="text-small">No one else is recorded on this song.</p> : null}
      <ul className="flex flex-col gap-2">
        {guests.map((entry) => (
          <GuestCard key={entry.key} level={level} entry={entry} noun="song" where={`on ${name}`} />
        ))}
      </ul>
      <GuestPicker level={level} noun="song" compact />
      <VocalsTable segment={segment} name={name} />
    </section>
  );
}
