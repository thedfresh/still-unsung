"use client";

import { ListRow, RowList } from "@/components/admin/ui/list-row";
import { moveItem } from "@/lib/order/move-item";
import { useAddedRows } from "@/components/admin/ui/added-rows";
import { valueChanges } from "@/lib/order/row-changes";
import { useSavedDraft } from "./record-editor";
import { countNote } from "@/lib/data/wording/record-groups";
import { quotedNames, savedQuotedNames } from "@/lib/data/labels/item-label";
import { ListButton, Section, TextField, type Update } from "./controls";

/** The record's other names, for an editor whose draft has `otherNames` (a person, a source). */
export function OtherNamesSection<D extends { otherNames: string[] }>({ draft, update }: { draft: D; update: Update<D> }) {
  const saved = useSavedDraft<D>();
  return <TextListSection id="names" title="Other names" noun="other name" items={draft.otherNames} saved={saved?.otherNames} onChange={(otherNames) => update((d) => ({ ...d, otherNames }))} />;
}

/**
 * A list of plain texts in order, one box each, in the one row pattern (HSA-511): drag, Alt+↑/↓
 * and ↑ ↓ move a text, the ⋯ menu deletes it. `noun` is the singular ("other name"). `saved` is
 * the list as saved: a text that differs from it is a changed row (HSA-528).
 */
export function TextListSection(props: TextListProps) {
  return (
    <Section id={props.id} title={props.title} note={countNote(props.items.length, props.noun)}>
      <TextList {...props} />
    </Section>
  );
}

interface TextListProps {
  id: string;
  title: string;
  noun: string;
  items: string[];
  saved?: string[];
  onChange: (items: string[]) => void;
}

/** The rows of a `TextListSection` and its "+ Add" button, for a card that holds more than the list (a person's Names). */
export function TextList({ id, title, noun, items, saved, onChange }: TextListProps) {
  // Which rows this draft added, by row, not by place: only they get Cancel and × (HSA-555).
  const added = useAddedRows(items.length, saved);
  const move = (from: number, to: number) => {
    added.move(from, to);
    onChange(moveItem(items, from, to));
  };
  const remove = (index: number) => {
    added.remove(index);
    onChange(items.filter((_, at) => at !== index));
  };
  const changes = saved ? valueChanges(saved, items, (index) => `${id}-${index}`) : undefined;
  // Each row is called by its saved text ("the other name "Bob""), never by its number (HSA-538),
  // so its label holds still while the text is typed (HSA-541).
  const names = saved ? savedQuotedNames(items, saved, noun) : quotedNames(items, noun);
  return (
    <>
      <RowList label={title} onReorder={move} changes={changes}>
        {items.map((item, index) => (
          // A text has no key of its own: its place in the list is its key.
          <ListRow key={index} rowKey={`${id}-${index}`} name={names[index]} index={index} count={items.length} onMove={(to) => move(index, to)} onDelete={() => remove(index)} added={added.isAdded(index)}>
            <div className="min-w-48 flex-1">
              <TextField label={`Spelling of ${names[index]}`} value={item} onChange={(text) => onChange(items.map((old, at) => (at === index ? text : old)))} />
            </div>
          </ListRow>
        ))}
      </RowList>
      <ListButton label={`Add an ${noun}`} onClick={() => {
          added.add();
          onChange([...items, ""]);
        }} />
    </>
  );
}
