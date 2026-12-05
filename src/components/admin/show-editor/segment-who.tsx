"use client";

import { useState } from "react";
import { RecordPicker } from "@/components/admin/record-picker";
import type { DraftSegment } from "@/lib/shows/draft";
import { inheritedAt } from "@/lib/shows/draft-inherited";
import { entriesAt, toggleAbsent } from "@/lib/shows/draft-lineup";
import { addVocal, leadOf, removeVocal, setLead, setVocalRole, VOCAL_ROLES } from "@/lib/shows/draft-vocals";
import { Choices } from "./choice-select";
import { Cite } from "./cite";
import { BUTTON, markClass, MarkWord, SECTION_CARD, useEditor } from "./editor-context";
import { EntryCite, GuestCard, GuestPicker } from "./lineup-section";

/** The people the song inherits from the show and its set. A click marks one "not on this song", and takes it back. */
function FromTheShow({ setKey, segment, name }: { setKey: string; segment: DraftSegment; name: string }) {
  const { doc, update, pending, lineupBands } = useEditor();
  const inherited = inheritedAt(doc, lineupBands, setKey);
  const absent = entriesAt(doc, segment.key).filter((entry) => entry.absent && !entry.removed);
  // Someone marked absent here whom the show no longer brings: still listed, so the mark can come off.
  const people = [...inherited, ...absent.filter((entry) => !inherited.some((p) => p.personId === entry.personId)).map((entry) => ({ personId: entry.personId, name: entry.personLabel }))];
  if (people.length === 0) return <p>No one is in the lineup of this song&apos;s set yet.</p>;
  return (
    <ul className="flex flex-col gap-2">
      {people.map((person) => {
        const offEntry = absent.find((entry) => entry.personId === person.personId);
        const off = offEntry !== undefined;
        return (
          <li key={person.personId} className={`${SECTION_CARD} flex flex-wrap items-center gap-2`}>
            <span className={off ? "line-through" : "font-semibold"}>{person.name}</span>
            <button
              type="button"
              disabled={pending}
              aria-pressed={off}
              className={BUTTON}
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

/** Other vocal entries of the whole song: harmony, backing, and any lead after the first. */
function OtherVocals({ segment }: { segment: DraftSegment }) {
  const { update, marks, pending } = useEditor();
  const lead = leadOf(segment);
  const others = (segment.vocals ?? []).filter((vocal) => vocal.key !== lead?.key);
  if (others.length === 0) return null;
  return (
    <ul className="flex flex-col gap-2">
      {others.map((vocal) => {
        const who = vocal.personLabel ?? "Singer not known";
        const mark = marks.get(vocal.key);
        return (
          <li key={vocal.key} className={`${SECTION_CARD} ${markClass(mark ?? (vocal.removed ? "removed" : undefined))} flex flex-wrap items-center gap-3`}>
            <MarkWord kind={mark ?? (vocal.removed ? "removed" : undefined)} />
            <span className="font-semibold">{who}</span>
            {vocal.removed ? (
              <button type="button" disabled={pending} className={BUTTON} onClick={() => update((d) => removeVocal(d, segment.key, vocal.key, false))}>
                Keep {who} as {vocal.role.toLowerCase()}
              </button>
            ) : (
              <>
                <Choices label={`Role of ${who}`} options={[["LEAD", "Lead"], ...VOCAL_ROLES]} value={vocal.role} onChange={(role) => update((d) => setVocalRole(d, segment.key, vocal.key, role))} />
                <button type="button" disabled={pending} className={BUTTON} onClick={() => update((d) => removeVocal(d, segment.key, vocal.key))}>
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
function Vocals({ segment }: { segment: DraftSegment }) {
  const { update, doc, fail } = useEditor();
  const [role, setRole] = useState<string>("HARMONY");
  const lead = leadOf(segment);
  return (
    <div className="flex flex-col gap-3">
      <h4 className="font-semibold">Lead vocal</h4>
      <p>Blank means the work&apos;s default singer sings it.</p>
      <RecordPicker
        kind="person"
        label="Lead vocal"
        value={lead && lead.personId !== null ? { id: lead.personId, label: lead.personLabel ?? "" } : null}
        emptyText={lead ? "A singer who is not known" : "Nobody: the work's default singer"}
        onChange={(choice) => update((d) => setLead(d, segment.key, choice ? { id: choice.id, label: choice.label } : null))}
      />
      <h4 className="font-semibold">Harmony and backing</h4>
      <OtherVocals segment={segment} />
      <div className={`${SECTION_CARD} flex flex-col gap-2`}>
        <Choices label="Add the next person as" options={VOCAL_ROLES} value={role} onChange={setRole} />
        <RecordPicker
          kind="person"
          label="Person for harmony or backing"
          value={null}
          emptyText="Nobody picked yet"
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
    <section aria-label={`Who played and sang on ${name}`} className="flex flex-col gap-3">
      <h3 className="text-lg font-semibold">Who played and sang</h3>
      <Cite recordKey={segment.key} name={name} aspect="SHOW_LINEUP" />
      <h4 className="font-semibold">From the show</h4>
      <FromTheShow setKey={setKey} segment={segment} name={name} />
      <h4 className="font-semibold">Also on this song</h4>
      {guests.length === 0 ? <p>No one else is recorded on this song.</p> : null}
      <ul className="flex flex-col gap-3">
        {guests.map((entry) => (
          <GuestCard key={entry.key} level={level} entry={entry} noun="song" where={`on ${name}`} />
        ))}
      </ul>
      <GuestPicker level={level} noun="song" />
      <Vocals segment={segment} />
      <Cite recordKey={segment.key} name={name} aspect="SEGMENT_VOCALS" />
    </section>
  );
}
