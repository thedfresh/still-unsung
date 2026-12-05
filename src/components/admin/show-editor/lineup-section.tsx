"use client";

import { InstrumentChecks } from "@/components/admin/record-editor/instrument-checks";
import { RecordPicker } from "@/components/admin/record-picker";
import { RecordLink } from "@/components/admin/ui/components";
import { isNewPerson, newPersonNamed } from "@/lib/people/new-person";
import { addGuest, entriesAt, entryOfPerson, isAbsentAt, newPeopleInDraft, patchEntry, removeEntry, toggleAbsent, type DraftLineupEntry, type LineupLevel } from "@/lib/shows/draft-lineup";
import { adminHref } from "@/lib/record-links";
import { CERTAINTY, Choices } from "./choice-select";
import { Cite } from "./cite";
import { BUTTON, CHOICE, CHOICE_INPUT, markClass, MarkWord, SECTION_CARD, useEditor } from "./editor-context";
import { EntryMenu } from "./entry-menu";

/**
 * The cite mark and the entry menu of one stored lineup entry. The mark cites the entry's own
 * record, where the Sources view reads it (HSA-346); the menu opens the entry's notes, mentions
 * and changes (HSA-352). `where` tells two entries of one person apart: "at set 2", "on Song".
 */
export function EntryCite({ entry, where }: { entry: DraftLineupEntry | undefined; where: string }) {
  if (!entry || entry.id === null || entry.removed) return null;
  const name = `${entry.personLabel} ${where}`;
  return (
    <>
      <Cite recordKey={entry.key} name={name} aspect="SHOW_LINEUP" />
      <EntryMenu entry={entry} name={name} />
    </>
  );
}

/** One guest of the show or set: instruments, sings, how sure, remove. A removed stored guest can be put back. */
export function GuestCard({ level, entry, noun, where }: { level: LineupLevel; entry: DraftLineupEntry; noun: string; where: string }) {
  const { update, marks, pending, instruments } = useEditor();
  const name = entry.personLabel;
  const mark = marks.get(entry.key);
  if (entry.removed) {
    return (
      <li className={`${SECTION_CARD} ${markClass(mark ?? "removed")} flex flex-wrap items-center gap-2`}>
        <MarkWord kind={mark ?? "removed"} />
        <span className="line-through">{name}</span>
        <button type="button" disabled={pending} className={BUTTON} onClick={() => update((d) => removeEntry(d, level, entry.key, false))}>
          Keep {name} at this {noun}
        </button>
      </li>
    );
  }
  return (
    <li className={`${SECTION_CARD} ${markClass(mark)} flex flex-col gap-3`}>
      <div className="flex flex-wrap items-center gap-2">
        <p className="font-semibold">
          {isNewPerson(entry.personId) ? `${name} (new person)` : <RecordLink href={adminHref("Person", entry.personId)}>{name}</RecordLink>}
        </p>
        <EntryCite entry={entry} where={where} />
      </div>
      <MarkWord kind={mark} />
      <InstrumentChecks legend={`Instruments of ${name}`} choices={instruments} picks={entry.instruments} stored={entry.stored} onChange={(picks) => update((d) => patchEntry(d, level, entry.key, { instruments: picks }))} />
      <label className={CHOICE}>
        <input type="checkbox" className={CHOICE_INPUT} checked={entry.sings} onChange={(e) => update((d) => patchEntry(d, level, entry.key, { sings: e.target.checked }))} />
        {name} sings
      </label>
      <Choices label={`How sure about ${name}`} options={CERTAINTY} value={entry.certainty} onChange={(certainty) => update((d) => patchEntry(d, level, entry.key, { certainty }))} />
      <button type="button" disabled={pending} className={`${BUTTON} self-start`} onClick={() => update((d) => removeEntry(d, level, entry.key))}>
        Remove {name}
      </button>
    </li>
  );
}

/** The band's members, each with a button that marks the person absent here, and takes it back. */
function Members({ level, bandId, noun, where }: { level: LineupLevel; bandId: number | null; noun: string; where: string }) {
  const { doc, update, pending, lineupBands } = useEditor();
  const band = lineupBands.find((b) => b.id === bandId) ?? null;
  const entries = entriesAt(doc, level);
  const people = [
    ...(band?.members ?? []).map((m) => ({ id: m.personId, name: m.name, instruments: m.instruments })),
    ...entries.filter((e) => e.absent && !band?.members.some((m) => m.personId === e.personId)).map((e) => ({ id: e.personId, name: e.personLabel, instruments: [] as string[] })),
  ];
  return (
    <div className="flex flex-col gap-2">
      <p>
        {band ? (
          <>
            The band: <RecordLink href={adminHref("Band", band.id)}>{band.label}</RecordLink>. The band editor owns its members and their dates.
          </>
        ) : bandId === null ? (
          "This " + noun + " has no band, so it has no members to show."
        ) : (
          "The members of this band show after you save the band."
        )}
      </p>
      {people.length === 0 ? null : (
        <ul className="flex flex-col gap-2">
          {people.map((person) => {
            const absent = isAbsentAt(doc, level, person.id);
            const live = entryOfPerson(doc, level, person.id);
            return (
              <li key={person.id} className={`${SECTION_CARD} flex flex-wrap items-center gap-2`}>
                <span className={absent ? "line-through" : "font-semibold"}>{person.name}</span>
                <span>{absent ? "Not at this " + noun : person.instruments.join(", ")}</span>
                <button
                  type="button"
                  disabled={pending}
                  aria-pressed={absent}
                  className={BUTTON}
                  onClick={() => update((d) => toggleAbsent(d, level, { id: person.id, label: person.name }))}
                >
                  {absent ? `Back at this ${noun}: ${person.name}` : `Not at this ${noun}: ${person.name}`}
                </button>
                {live && !live.absent ? <span>(also has a guest entry below)</span> : null}
                {live?.absent ? <EntryCite entry={live} where={where} /> : null}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

/** A picker that adds a person as a guest of one level (the show, a set or a song). The default instruments are copied in. `compact`: one line, no card (the opened row, HSA-361). */
export function GuestPicker({ level, noun, compact = false }: { level: LineupLevel; noun: string; compact?: boolean }) {
  const { doc, update, fail } = useEditor();
  return (
    <div className={compact ? "flex flex-col" : `${SECTION_CARD} flex flex-col gap-2`}>
      <RecordPicker
        kind="person"
        label={`Person to add to the ${noun}`}
        value={null}
        emptyText="Nobody picked yet"
        compact={compact ? "inline" : false}
        onChange={(choice) => {
          if (!choice) return;
          if (entryOfPerson(doc, level, choice.id)) return fail(`${choice.label} is already in the lineup of this ${noun}.`);
          update((d) => addGuest(d, level, { id: choice.id, label: choice.label }, choice.instrumentIds ?? []));
        }}
        onNew={(name) => {
          const person = newPersonNamed(name, newPeopleInDraft(doc));
          if (entryOfPerson(doc, level, person.id)) return fail(`${person.label} is already in the lineup of this ${noun}.`);
          update((d) => addGuest(d, level, person, []));
        }}
      />
    </div>
  );
}

/**
 * The lineup controls of one level: the band's members with "not at this show", the guests with
 * their details, and a picker to add a person. Used for the show and for each set.
 */
function LineupControls({ level, bandId, noun, where }: { level: LineupLevel; bandId: number | null; noun: "show" | "set"; where: string }) {
  const { doc } = useEditor();
  const guests = entriesAt(doc, level).filter((e) => !e.absent);
  return (
    <div className="flex flex-col gap-3">
      <Members level={level} bandId={bandId} noun={noun} where={where} />
      <h4 className="font-semibold">Also at this {noun}</h4>
      {guests.length === 0 ? <p>No one else is recorded at this {noun}.</p> : null}
      <ul className="flex flex-col gap-3">
        {guests.map((entry) => (
          <GuestCard key={entry.key} level={level} entry={entry} noun={noun} where={where} />
        ))}
      </ul>
      <GuestPicker level={level} noun={noun} />
    </div>
  );
}

/** The lineup of the whole show: the band, then the exceptions (data-model item 84). */
export function LineupSection() {
  const { doc } = useEditor();
  return (
    <section aria-labelledby="lineup" className="flex flex-col gap-3">
      <h2 id="lineup" className="text-xl font-semibold">
        Lineup for the show
      </h2>
      <Cite recordKey="show" name="the show" aspect="SHOW_LINEUP" />
      <p>The band&apos;s members play unless you mark them absent. Add a person who joined only for this show.</p>
      <LineupControls level="show" bandId={doc.show.fields.bandId} noun="show" where="at the show" />
    </section>
  );
}

/**
 * The same controls in a set's header: someone for this whole set. The set's own band, else the
 * show's. The set's own lineup has a cite mark too, as the show's and a song's have (HSA-346).
 */
export function SetLineup({ setKey, n, bandId, className = "", linkClass = "min-h-11 cursor-pointer font-semibold" }: { setKey: string; n: number; bandId: number | null; className?: string; linkClass?: string }) {
  const { doc } = useEditor();
  const count = entriesAt(doc, setKey).filter((e) => !e.removed).length;
  return (
    <details className={className}>
      <summary className={linkClass}>Someone for this whole set{count > 0 ? ` (${count})` : ""}</summary>
      <div className="mt-3 flex flex-col gap-3">
        <Cite recordKey={setKey} name={`set ${n}`} aspect="SHOW_LINEUP" />
        <LineupControls level={setKey} bandId={bandId} noun="set" where={`at set ${n}`} />
      </div>
    </details>
  );
}
