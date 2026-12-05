"use client";

import { useState, type ReactNode } from "react";
import { RecordPicker } from "@/components/admin/record-picker";
import { TEXT_BUTTON_CLASS } from "@/components/admin/ui/styles";
import type { DraftSegment } from "@/lib/shows/draft";
import { inheritedAt } from "@/lib/shows/draft-inherited";
import { entriesAt, toggleAbsent } from "@/lib/shows/draft-lineup";
import { addVocal, leadOf, removeVocal, setLead, setVocalRole, VOCAL_ROLES, type DraftVocal } from "@/lib/shows/draft-vocals";
import { InlineChoice } from "./choice-select";
import { Cite } from "./cite";
import { markClass, MarkWord, useEditor } from "./editor-context";
import { EntryMenu } from "./entry-menu";
import { EntryCite, GuestCard, GuestPicker } from "./lineup-section";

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
 * The cite mark and the entry menu of one stored singer entry (HSA-352). The mark cites who sang
 * (`SEGMENT_VOCALS`) on the entry's own record, as a lineup entry's does (HSA-346).
 */
function VocalMarks({ vocal, where }: { vocal: DraftVocal; where: string }) {
  if (vocal.id === null || vocal.removed) return null;
  const name = `${vocal.personLabel ?? "Singer not known"}, ${vocal.role.toLowerCase()} on ${where}`;
  return (
    <>
      <Cite recordKey={vocal.key} name={name} aspect="SEGMENT_VOCALS" />
      <EntryMenu entry={vocal} name={name} />
    </>
  );
}

/** Other vocal entries of the whole song: harmony, backing, and any lead after the first. */
function OtherVocals({ segment, name }: { segment: DraftSegment; name: string }) {
  const { update, marks, pending } = useEditor();
  const lead = leadOf(segment);
  const others = (segment.vocals ?? []).filter((vocal) => vocal.key !== lead?.key);
  if (others.length === 0) return null;
  return (
    <ul className="flex flex-col gap-1">
      {others.map((vocal) => {
        const who = vocal.personLabel ?? "Singer not known";
        const mark = marks.get(vocal.key);
        return (
          <li key={vocal.key} className={`${ITEM} rounded-control ${markClass(mark ?? (vocal.removed ? "removed" : undefined))}`}>
            <MarkWord kind={mark ?? (vocal.removed ? "removed" : undefined)} />
            <span className="font-semibold">{who}</span>
            {vocal.removed ? (
              <button type="button" disabled={pending} className={TEXT_BUTTON_CLASS} onClick={() => update((d) => removeVocal(d, segment.key, vocal.key, false))}>
                Keep {who} as {vocal.role.toLowerCase()}
              </button>
            ) : (
              <>
                <VocalMarks vocal={vocal} where={name} />
                <InlineChoice label={`Role of ${who}`} options={[["LEAD", "Lead"], ...VOCAL_ROLES]} value={vocal.role} onChange={(role) => update((d) => setVocalRole(d, segment.key, vocal.key, role))} />
                <button type="button" disabled={pending} className={TEXT_BUTTON_CLASS} onClick={() => update((d) => removeVocal(d, segment.key, vocal.key))}>
                  Remove {who} from the vocals
                </button>
              </>
            )}
          </li>
        );
      })}
    </ul>
  );
}

/** The lead vocal (blank: the work's default singer), and a person to add as harmony or backing. */
function Vocals({ segment, name, cite }: { segment: DraftSegment; name: string; cite: ReactNode }) {
  const { update, doc, fail } = useEditor();
  const [role, setRole] = useState<string>("HARMONY");
  const lead = leadOf(segment);
  return (
    <div className="flex flex-col gap-1">
      <SubHeading after={cite}>Lead vocal</SubHeading>
      <p className="text-small text-muted">Blank means the work&apos;s default singer sings it.</p>
      <RecordPicker
        kind="person"
        label="Lead vocal"
        value={lead && lead.personId !== null ? { id: lead.personId, label: lead.personLabel ?? "" } : null}
        emptyText={lead ? "A singer who is not known" : "Nobody: the work's default singer"}
        compact
        onChange={(choice) => update((d) => setLead(d, segment.key, choice ? { id: choice.id, label: choice.label } : null))}
      />
      {/* The stored lead entry's own line: its cite mark and its entry menu (HSA-352). */}
      {lead && lead.id !== null ? (
        <div className={ITEM}>
          <span>Lead vocal entry: {lead.personLabel ?? "Singer not known"}</span>
          <VocalMarks vocal={lead} where={name} />
        </div>
      ) : null}
      <SubHeading>Harmony and backing</SubHeading>
      <OtherVocals segment={segment} name={name} />
      <div className={ITEM}>
        <InlineChoice label="Add the next person as" options={VOCAL_ROLES} value={role} onChange={setRole} />
        <RecordPicker
          kind="person"
          label="Person for harmony or backing"
          value={null}
          emptyText="Nobody picked yet"
          compact="inline"
          onChange={(choice) => {
            if (!choice) return;
            const there = doc.sets.flatMap((s) => s.segments).find((s) => s.key === segment.key);
            if ((there?.vocals ?? []).some((vocal) => !vocal.removed && vocal.personId === choice.id && vocal.role === role)) return fail(`${choice.label} is already in the vocals of this song.`);
            update((d) => addVocal(d, segment.key, { id: choice.id, label: choice.label }, role));
          }}
        />
      </div>
    </div>
  );
}

/**
 * "Who played and sang" in the opened row (HSA-234): the lineup the song inherits, with a click
 * for "not on this song"; the song's own guests; the lead vocal; harmony and backing. Who sang a
 * single passage is on the lyrics screen, not here. The row's chips show only these exceptions.
 */
export function SegmentWho({ setKey, segment, name }: { setKey: string; segment: DraftSegment; name: string }) {
  const level = segment.key;
  const guests = (segment.lineup ?? []).filter((entry) => !entry.absent);
  return (
    <section aria-label={`Who played and sang on ${name}`} className="flex flex-col gap-1">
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
      <Vocals segment={segment} name={name} cite={<Cite recordKey={segment.key} name={name} aspect="SEGMENT_VOCALS" />} />
    </section>
  );
}
