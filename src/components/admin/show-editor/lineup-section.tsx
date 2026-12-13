"use client";

import { useState } from "react";
import { InstrumentChecks } from "@/components/admin/record-editor/instrument-checks";
import { RecordPicker } from "@/components/admin/record-picker";
import { RecordLink } from "@/components/admin/ui/components";
import { IconAction } from "@/components/admin/ui/icon-action";
import { COMPACT_CHOICE_CLASS, TEXT_BUTTON_CLASS } from "@/components/admin/ui/styles";
import { isNewPerson, newPersonNamed } from "@/lib/people/new-person";
import type { InstrumentPick } from "@/lib/records/instrument-edits";
import { instrumentsAbove } from "@/lib/shows/draft-inherited";
import {
  addGuest,
  entriesAt,
  entryOfPerson,
  isAbsentAt,
  newPeopleInDraft,
  patchEntry,
  peopleAt,
  removeEntry,
  setFacts,
  toggleAbsent,
  type DraftLineupEntry,
  type LineupFacts,
  type LineupLevel,
  picksOf,
} from "@/lib/shows/draft-lineup";
import { COUNTS_AS } from "@/lib/shows/draft-words";
import type { ChangeKind } from "@/lib/shows/draft";
import { adminHref } from "@/lib/record-links";
import { CellChoice } from "@/components/admin/ui/choice-select";
import { HowSure } from "@/components/admin/ui/fact-line";
import { Cite } from "./cite";
import { markClass, MarkWord, MarkWords, proposedClass, SECTION_CARD, useEditor } from "./editor-context";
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

/** "show", "set" or "song": the level a line is on, for its words. */
type Noun = "show" | "set" | "song";

/** The words of the present/absent button: "Not at this show", "Back on this song". */
const absentWords = (noun: Noun, absent: boolean) => `${absent ? "Back" : "Not"} ${noun === "song" ? "on" : "at"} this ${noun}`;

/** One line of a lineup: a list item whose controls wrap at narrow widths. */
const LINE = "flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 text-small";

/**
 * What a person plays here, as words; a click opens the check boxes. `startOpen`: a guest just
 * added shows the check boxes at once, with the person's defaults ticked.
 */
function Plays({ name, picks, stored, startOpen, onChange }: { name: string; picks: InstrumentPick[]; stored: InstrumentPick[]; startOpen: boolean; onChange: (picks: InstrumentPick[]) => void }) {
  const { instruments, pending } = useEditor();
  const [open, setOpen] = useState(startOpen);
  const words = picks.flatMap((pick) => instruments.find((item) => item.id === pick.instrumentId)?.label ?? []).join(", ") || "no instruments";
  return (
    <>
      <button type="button" disabled={pending} aria-expanded={open} aria-label={`${name} plays ${words}`} className={TEXT_BUTTON_CLASS} onClick={() => setOpen(!open)}>
        plays {words}
      </button>
      {open ? (
        <div className="basis-full">
          <InstrumentChecks legend={`Instruments of ${name}`} choices={instruments} picks={picks} stored={stored} onChange={onChange} />
        </div>
      ) : null}
    </>
  );
}

/** Sings, counts as and how sure: the facts every line has, member, guest or absent (HSA-354). */
function Facts({ name, sings, memberOverride, certainty, set }: { name: string; sings: boolean; memberOverride: string | null; certainty: string; set: (facts: LineupFacts) => void }) {
  const { pending } = useEditor();
  return (
    <>
      <label className={COMPACT_CHOICE_CLASS}>
        <input type="checkbox" disabled={pending} checked={sings} onChange={(e) => set({ sings: e.target.checked })} />
        {name} sings
      </label>
      <span className="inline-flex items-center gap-1">
        <span aria-hidden="true">counts as</span>
        <CellChoice label={`${name} counts as`} options={COUNTS_AS} value={memberOverride ?? ""} onChange={(v) => set({ memberOverride: v === "" ? null : v })} />
      </span>
      <HowSure fact={name} value={certainty} onChange={(value) => set({ certainty: value })} />
    </>
  );
}

/** The person's name: a link to the person, or "(new person)" for one the save makes. */
function PersonName({ id, name, struck }: { id: number; name: string; struck: boolean }) {
  if (isNewPerson(id)) return <span className="font-semibold">{name} (new person)</span>;
  return <span className={struck ? "line-through" : "font-semibold"}>{struck ? name : <RecordLink href={adminHref("Person", id)}>{name}</RecordLink>}</span>;
}

/**
 * One person the level brings without typing them: a band member, or someone a song inherits
 * from the show or its set. One line: the person, what they play, sings, counts as, how sure,
 * present or absent, and the entry's cite mark and menu once stored (HSA-354). A first change of
 * a fact makes an entry of the same shape a guest has; "Clear" takes the entry away.
 */
export function PersonLine({ level, person, noun, where }: { level: LineupLevel; person: { id: number; name: string }; noun: Noun; where: string }) {
  const { doc, update, pending, marks, proposed, lineupBands } = useEditor();
  const entry = entryOfPerson(doc, level, person.id);
  const taken = entriesAt(doc, level).find((e) => e.personId === person.id && e.removed);
  const absent = isAbsentAt(doc, level, person.id);
  const defaults = instrumentsAbove(doc, lineupBands, level, person.id);
  const who = { id: person.id, label: person.name };
  const set = (facts: LineupFacts) => update((d) => setFacts(d, level, who, defaults, facts));
  const mark = marks.get(entry?.key ?? taken?.key ?? "");
  const offer = proposed.marks.get(entry?.key ?? taken?.key ?? "");
  // An entry that follows the defaults has no instruments of its own: the line shows the current ones.
  const picks = entry && !entry.follows ? entry.instruments : picksOf(defaults);
  return (
    <li className={`${LINE} ${markClass(mark === "removed" ? undefined : mark)} ${proposedClass(offer, mark === "removed" ? undefined : mark)} pl-1`}>
      <PersonName id={person.id} name={person.name} struck={absent} />
      {absent ? <span>{absentWords(noun, false).toLowerCase()}</span> : <Plays name={person.name} picks={picks} stored={entry?.stored ?? []} startOpen={false} onChange={(instruments) => set({ instruments })} />}
      <Facts
        name={person.name}
        sings={entry?.sings ?? false}
        memberOverride={entry?.memberOverride ?? null}
        certainty={entry?.certainty ?? "CONFIRMED"}
        set={(facts) => (entry?.absent ? update((d) => patchEntry(d, level, entry.key, facts)) : set(facts))}
      />
      <button type="button" disabled={pending} aria-pressed={absent} className={TEXT_BUTTON_CLASS} onClick={() => update((d) => toggleAbsent(d, level, who))}>
        {`${absentWords(noun, absent)}: ${person.name}`}
      </button>
      {entry && !entry.absent ? <IconAction icon="remove" words={`Clear what is set for ${person.name} here`} disabled={pending} onClick={() => update((d) => removeEntry(d, level, entry.key))} /> : null}
      {!entry && taken && !taken.absent ? (
        <button type="button" disabled={pending} className={TEXT_BUTTON_CLASS} onClick={() => update((d) => removeEntry(d, level, taken.key, false))}>
          Keep {person.name} at this {noun}
        </button>
      ) : null}
      <LineEnd entry={entry} where={where} marks={[mark, offer]} />
    </li>
  );
}

/** The end of a person's line: the entry's cite mark and menu, then the draft's and the proposal's marks (HSA-232). */
function LineEnd({ entry, where, marks }: { entry: DraftLineupEntry | undefined; where: string; marks: [ChangeKind | undefined, ChangeKind | undefined] }) {
  return (
    <>
      <EntryCite entry={entry} where={where} />
      <MarkWords draft={marks[0]} proposed={marks[1]} />
    </>
  );
}

/** One guest of the show, a set or a song: the same line, with Remove. A removed stored guest can be put back. */
export function GuestLine({ level, entry, noun, where }: { level: LineupLevel; entry: DraftLineupEntry; noun: Noun; where: string }) {
  const { update, marks, proposed, pending } = useEditor();
  const name = entry.personLabel;
  const mark = marks.get(entry.key);
  const offer = proposed.marks.get(entry.key);
  if (entry.removed) {
    return (
      <li className={`${LINE} ${markClass(mark ?? "removed")} pl-1`}>
        <span className="line-through">{name}</span>
        <MarkWord kind={mark ?? "removed"} />
        <button type="button" disabled={pending} className={TEXT_BUTTON_CLASS} onClick={() => update((d) => removeEntry(d, level, entry.key, false))}>
          Keep {name} at this {noun}
        </button>
      </li>
    );
  }
  const set = (facts: LineupFacts) => update((d) => patchEntry(d, level, entry.key, facts));
  return (
    <li className={`${LINE} ${markClass(mark)} ${proposedClass(offer, mark)} pl-1`}>
      <PersonName id={entry.personId} name={name} struck={false} />
      <Plays name={name} picks={entry.instruments} stored={entry.stored} startOpen={entry.id === null} onChange={(instruments) => set({ instruments })} />
      <Facts name={name} sings={entry.sings} memberOverride={entry.memberOverride ?? null} certainty={entry.certainty} set={set} />
      <IconAction icon="remove" words={`Remove ${name}`} disabled={pending} onClick={() => update((d) => removeEntry(d, level, entry.key))} />
      <LineEnd entry={entry} where={where} marks={[mark, offer]} />
    </li>
  );
}

/** The guests of a level: its present entries for people the level does not bring. */
export const guestsAt = (entries: DraftLineupEntry[], brought: ReadonlyArray<{ id: number }>): DraftLineupEntry[] =>
  entries.filter((entry) => !entry.absent && !brought.some((person) => person.id === entry.personId));

/** The band's members, one line each. Someone marked absent here who is no longer a member is still listed, so the mark can come off. */
interface MembersProps {
  level: LineupLevel;
  band: ReturnType<typeof useEditor>["lineupBands"][number] | null;
  bandId: number | null;
  people: Array<{ id: number; name: string }>;
  noun: Noun;
  where: string;
}

function Members({ level, band, bandId, people, noun, where }: MembersProps) {
  return (
    <div className="flex flex-col gap-2">
      <p>
        {band ? (
          <>
            The band: <RecordLink href={adminHref("Band", band.id)}>{band.label}</RecordLink>. The band editor owns its members and their dates. Change a member&apos;s facts here for this {noun} only.
          </>
        ) : bandId === null ? (
          "This " + noun + " has no band, so it has no members to show."
        ) : (
          "The members of this band show after you save the band."
        )}
      </p>
      {people.length === 0 ? null : (
        <ul className="flex flex-col gap-2">
          {people.map((person) => (
            <PersonLine key={person.id} level={level} person={person} noun={noun} where={where} />
          ))}
        </ul>
      )}
    </div>
  );
}

/** The members a level lists: the band's, then anyone marked absent here who is not one. */
const membersAt = (doc: ReturnType<typeof useEditor>["doc"], level: LineupLevel, band: { members: Array<{ personId: number; name: string }> } | null) =>
  peopleAt(doc, level, (band?.members ?? []).map((m) => ({ id: m.personId, name: m.name })));

/** A picker that adds a person as a guest of one level (the show, a set or a song). The default instruments are copied in. `compact`: one line, no card (the opened row, HSA-361). */
export function GuestPicker({ level, noun, compact = false }: { level: LineupLevel; noun: string; compact?: boolean }) {
  const { doc, update, fail, madeNew } = useEditor();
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
          const person = newPersonNamed(name, newPeopleInDraft(doc), madeNew.people);
          if (entryOfPerson(doc, level, person.id)) return fail(`${person.label} is already in the lineup of this ${noun}.`);
          update((d) => addGuest(d, level, person, []));
        }}
      />
    </div>
  );
}

/**
 * The lineup controls of one level: one line for each of the band's members, then one for each
 * guest, and a picker to add a person. Used for the show and for each set.
 */
function LineupControls({ level, bandId, noun, where }: { level: LineupLevel; bandId: number | null; noun: "show" | "set"; where: string }) {
  const { doc, lineupBands } = useEditor();
  const band = lineupBands.find((b) => b.id === bandId) ?? null;
  const people = membersAt(doc, level, band);
  const guests = guestsAt(entriesAt(doc, level), people);
  return (
    <div className="flex flex-col gap-3">
      <Members level={level} band={band} bandId={bandId} people={people} noun={noun} where={where} />
      <h4 className="font-semibold">Also at this {noun}</h4>
      {guests.length === 0 ? <p>No one else is recorded at this {noun}.</p> : null}
      <ul className="flex flex-col gap-2">
        {guests.map((entry) => (
          <GuestLine key={entry.key} level={level} entry={entry} noun={noun} where={where} />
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
