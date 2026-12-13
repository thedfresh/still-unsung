"use client";

import { useRef, useState } from "react";
import { CitePopover } from "@/components/admin/citations/cite-popover";
import { RecordPicker } from "@/components/admin/record-picker";
import { IconAction } from "@/components/admin/ui/icon-action";
import { HINT_CLASS, LABEL_CLASS, TEXT_BUTTON_CLASS } from "@/components/admin/ui/styles";
import { newPersonNamed } from "@/lib/people/new-person";
import { citable, citeEach } from "@/lib/shows/draft-panels";
import { inheritedAt } from "@/lib/shows/draft-inherited";
import { absentAtAll, addGuestToAll, addGuestToSet, entryOfPerson, guestsOn, isAbsentAt, levelsAbsent, levelsWith, newPeopleInDraft, peopleAt, removePersonFromAll, rowEntriesOf, toggleAbsentAll, wholeSetOf } from "@/lib/shows/draft-lineup";
import { headsOf } from "@/lib/shows/draft-moves";
import { rowState } from "@/lib/shows/setlist-row";
import { BulkCiteForm, FlowPanel } from "./cite";
import { useEditor } from "./editor-context";
import { plural, useRowTools } from "./row-tools";

/**
 * "Lineup…" on the ticked rows (HSA-359): the row lineup controls, applied to every ticked row in
 * one step. A person the rows inherit can be marked not on these songs, or back; a person can be
 * added as a guest of every ticked row. A blank row is left: it saves no lineup.
 * HSA-235: a guest of the ticked rows can be taken off them all; the add counts the rows that list
 * the person already; when the ticked rows are every row of a set, the add offers one entry for
 * the set instead.
 */
export function BulkLineup({ keys, onClose }: { keys: readonly string[]; onClose: () => void }) {
  const { doc, lineupBands, pending, fail, madeNew } = useEditor();
  const { bulk } = useRowTools();
  const [heldRaw, setHeld] = useState<{ person: { id: number; label: string }; defaults: number[]; keys: string } | null>(null);
  // A held choice belongs to the ticks it was made for: other ticks drop it.
  const tickKey = keys.join(",");
  const held = heldRaw && heldRaw.keys === tickKey ? heldRaw : null;
  const heads = headsOf(doc, keys).filter(({ segment }) => rowState(segment) !== "blank");
  const levels = heads.map(({ segment }) => segment.key);
  const people = new Map<number, string>();
  const brought = new Map<string, Set<number>>();
  for (const { set, segment } of heads) {
    const inherited = inheritedAt(doc, lineupBands, set.key).map((p) => ({ id: p.personId, name: p.name }));
    brought.set(segment.key, new Set(inherited.map((p) => p.id)));
    for (const person of peopleAt(doc, segment.key, inherited)) if (!people.has(person.id)) people.set(person.id, person.name);
  }
  const guests = guestsOn(doc, levels, brought);
  const whole = wholeSetOf(doc, levels);
  const rows = plural(levels.length, "row", "rows");
  const addToRows = (person: { id: number; label: string }, defaults: number[]) => {
    setHeld(null);
    const have = levelsWith(doc, levels, person.id);
    const away = levelsAbsent(doc, levels, person.id);
    if (have + away === levels.length) return fail(`${person.label} is already in the lineup of, or marked not on, every ticked row.`);
    const skipped = `${have > 0 ? `; already on ${have} of ${rows}` : ""}${away > 0 ? `; marked not on ${away} of ${rows}` : ""}`;
    bulk(`Added ${person.label} to ${plural(levels.length - have - away, "row", "rows")}${skipped}.`, (d) => addGuestToAll(d, levels, person, defaults));
  };
  const addToSet = (set: { key: string; number: number }, person: { id: number; label: string }, defaults: number[]) => {
    setHeld(null);
    if (entryOfPerson(doc, set.key, person.id)) return fail(`${person.label} is already in the lineup of set ${set.number}.`);
    const { plain, own } = rowEntriesOf(doc, levels, person.id, defaults);
    const took = plain.length > 0 ? `; took off their ${plural(plain.length, "row entry", "row entries")}` : "";
    const kept = own.length > 0 ? `${plain.length > 0 ? ", " : "; "}kept ${own.length} with its own facts (instruments, sings or how sure)` : "";
    bulk(`Added ${person.label} to set ${set.number}${took}${kept}.`, (d) => addGuestToSet(d, set.key, levels, person, defaults));
  };
  // Every row of a set is ticked: the pick waits for a choice between the set and each row.
  const pick = (person: { id: number; label: string }, defaults: number[]) => (whole ? setHeld({ person, defaults, keys: tickKey }) : addToRows(person, defaults));
  const label = `Lineup of the ${rows} ticked`;
  return (
    <FlowPanel label={label} close={`Close: ${label.toLowerCase()}`} onClose={onClose}>
      {levels.length === 0 ? <p>The ticked rows are blank. Give a row a title first.</p> : null}
      <h4 className={LABEL_CLASS}>From the show</h4>
      {people.size === 0 ? (
        <p className="text-small">No one is in the lineup of these songs&apos; sets yet.</p>
      ) : (
        <ul className="flex flex-col gap-1">
          {[...people].map(([id, name]) => {
            const all = absentAtAll(doc, levels, id);
            const some = levels.filter((level) => isAbsentAt(doc, level, id)).length;
            const words = `${all ? "Back on" : "Not on"} the ticked rows: ${name}`;
            return (
              <li key={id} className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 text-small">
                <span className={all ? "line-through" : "font-semibold"}>{name}</span>
                {some > 0 && !all ? <span>not on {some} of the {rows}</span> : null}
                <button type="button" disabled={pending || levels.length === 0} className={TEXT_BUTTON_CLASS} onClick={() => bulk(`${all ? "Back on" : "Not on"} ${rows}: ${name}.`, (d) => toggleAbsentAll(d, levels, { id, label: name }))}>
                  {words}
                </button>
              </li>
            );
          })}
        </ul>
      )}
      {guests.length > 0 ? (
        <>
          <h4 className={LABEL_CLASS}>Guests on the ticked rows</h4>
          <ul className="flex flex-col gap-1">
            {guests.map((guest) => (
              <li key={guest.id} className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 text-small">
                <span className="font-semibold">{guest.name}</span>
                {guest.rows < levels.length ? <span>on {guest.rows} of the {rows}</span> : null}
                <IconAction icon="remove" words={`Remove from the ticked rows: ${guest.name}`} disabled={pending} onClick={() => bulk(`Removed ${guest.name} from ${plural(guest.rows, "row", "rows")}.`, (d) => removePersonFromAll(d, levels, guest.id, brought))} />
              </li>
            ))}
          </ul>
        </>
      ) : null}
      <h4 className={LABEL_CLASS}>Also on the ticked rows</h4>
      {whole ? <p className={HINT_CLASS}>These are all the rows of set {whole.number}. A person on every song of the set can be one entry for the set instead.</p> : null}
      <RecordPicker
        kind="person"
        label="Person to add to the ticked rows"
        value={null}
        emptyText="Nobody picked yet"
        compact="inline"
        onChange={(choice) => {
          if (choice && levels.length > 0) pick({ id: choice.id, label: choice.label }, choice.instrumentIds ?? []);
        }}
        onNew={(name) => {
          if (levels.length > 0) pick(newPersonNamed(name, newPeopleInDraft(doc), madeNew.people), []);
        }}
      />
      {held && whole ? (
        <div role="group" aria-label={`Where to add ${held.person.label}`} className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 text-small">
          <span>Add {held.person.label} to:</span>
          <button type="button" disabled={pending} className={TEXT_BUTTON_CLASS} onClick={() => addToSet(whole, held.person, held.defaults)}>
            {`The whole set ${whole.number} (one entry)`}
          </button>
          <button type="button" disabled={pending} className={TEXT_BUTTON_CLASS} onClick={() => addToRows(held.person, held.defaults)}>
            {`Each of the ${rows} (one entry per row)`}
          </button>
          <button type="button" className={TEXT_BUTTON_CLASS} onClick={() => setHeld(null)}>
            Cancel
          </button>
        </div>
      ) : null}
    </FlowPanel>
  );
}

/**
 * "Cite ticked…" (HSA-359, HSA-501): the cite form once, in the cite popover. It adds the same citation, of the chosen fact or
 * of the whole row, to each ticked row. A new row is left: a citation hangs from a saved record.
 */
export function BulkCite({ keys, onClose }: { keys: readonly string[]; onClose: () => void }) {
  const { doc } = useEditor();
  const { bulk } = useRowTools();
  const ordered = headsOf(doc, keys).map(({ segment }) => segment.key);
  const records = citable(doc, ordered);
  const left = ordered.length - records.length;
  const rows = plural(records.length, "ticked row", "ticked rows");
  const label = `Cite the ${rows}`;
  // The one cite popover (HSA-501), under the bar that opened it; Close and Escape call `onClose`.
  const anchor = useRef<HTMLSpanElement>(null);
  return (
    <>
      <span ref={anchor} className="block h-0 w-full basis-full" />
      <CitePopover title={label} anchor={anchor} onClose={onClose}>
        {left > 0 ? <p className={HINT_CLASS}>{plural(left, "new row is", "new rows are")} left out. Save a new row first: a citation hangs from a saved record.</p> : null}
        {records.length === 0 ? null : (
          <BulkCiteForm
            name={`the ${rows}`}
            onAdd={(aspect, values) => {
              bulk(`Cited ${plural(records.length, "row", "rows")}.`, (d) => citeEach(d, records, aspect, values));
              onClose();
            }}
          />
        )}
      </CitePopover>
    </>
  );
}
