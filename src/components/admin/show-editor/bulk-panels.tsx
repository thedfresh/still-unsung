"use client";

import { RecordPicker } from "@/components/admin/record-picker";
import { HINT_CLASS, LABEL_CLASS, TEXT_BUTTON_CLASS } from "@/components/admin/ui/styles";
import { factWords } from "@/lib/citations/cite";
import { newPersonNamed } from "@/lib/people/new-person";
import { citable, citeEach } from "@/lib/shows/draft-panels";
import { inheritedAt } from "@/lib/shows/draft-inherited";
import { absentAtAll, addGuestToAll, entryOfPerson, isAbsentAt, newPeopleInDraft, peopleAt, toggleAbsentAll } from "@/lib/shows/draft-lineup";
import { headsOf } from "@/lib/shows/draft-moves";
import { rowState } from "@/lib/shows/setlist-row";
import { BulkCiteForm, FlowPanel } from "./cite";
import { useEditor } from "./editor-context";
import { plural, useRowTools } from "./row-tools";

/**
 * "Lineup…" on the ticked rows (HSA-359): the row lineup controls, applied to every ticked row in
 * one step. A person the rows inherit can be marked not on these songs, or back; a person can be
 * added as a guest of every ticked row. A blank row is left: it saves no lineup.
 */
export function BulkLineup({ keys, onClose }: { keys: readonly string[]; onClose: () => void }) {
  const { doc, lineupBands, pending, fail } = useEditor();
  const { bulk } = useRowTools();
  const heads = headsOf(doc, keys).filter(({ segment }) => rowState(segment) !== "blank");
  const levels = heads.map(({ segment }) => segment.key);
  const people = new Map<number, string>();
  for (const { set, segment } of heads) {
    const brought = inheritedAt(doc, lineupBands, set.key).map((p) => ({ id: p.personId, name: p.name }));
    for (const person of peopleAt(doc, segment.key, brought)) if (!people.has(person.id)) people.set(person.id, person.name);
  }
  const rows = plural(levels.length, "row", "rows");
  const addGuest = (person: { id: number; label: string }, defaults: number[]) => {
    if (levels.every((level) => entryOfPerson(doc, level, person.id))) return fail(`${person.label} is already in the lineup of every ticked row.`);
    bulk(`Added ${person.label} to ${rows}.`, (d) => addGuestToAll(d, levels, person, defaults));
  };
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
                <button type="button" disabled={pending || levels.length === 0} aria-pressed={all} className={TEXT_BUTTON_CLASS} onClick={() => bulk(`${all ? "Back on" : "Not on"} ${rows}: ${name}.`, (d) => toggleAbsentAll(d, levels, { id, label: name }))}>
                  {words}
                </button>
              </li>
            );
          })}
        </ul>
      )}
      <h4 className={LABEL_CLASS}>Also on the ticked rows</h4>
      <RecordPicker
        kind="person"
        label="Person to add to the ticked rows"
        value={null}
        emptyText="Nobody picked yet"
        compact="inline"
        onChange={(choice) => {
          if (choice && levels.length > 0) addGuest({ id: choice.id, label: choice.label }, choice.instrumentIds ?? []);
        }}
        onNew={(name) => {
          if (levels.length > 0) addGuest(newPersonNamed(name, newPeopleInDraft(doc)), []);
        }}
      />
    </FlowPanel>
  );
}

/**
 * "Cite ticked…" (HSA-359): the cite form once. It adds the same citation, of the chosen fact or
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
  return (
    <FlowPanel label={label} close={`Close: ${label.toLowerCase()}`} onClose={onClose}>
      {left > 0 ? <p className={HINT_CLASS}>{plural(left, "new row is", "new rows are")} left out. Save a new row first: a citation hangs from a saved record.</p> : null}
      {records.length === 0 ? null : (
        <BulkCiteForm
          name={`each of the ${rows}`}
          onAdd={(aspect, values) => {
            bulk(`Cited ${factWords(aspect)} on ${rows}.`, (d) => citeEach(d, records, aspect, values));
            onClose();
          }}
        />
      )}
    </FlowPanel>
  );
}
