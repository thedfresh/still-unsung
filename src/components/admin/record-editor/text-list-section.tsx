"use client";

import { IconAction } from "@/components/admin/ui/icon-action";
import { CARD, ListButton, Section, TextField, type Update } from "./controls";

/** The record's other names, for an editor whose draft has `otherNames` (a person, a source). */
export function OtherNamesSection<D extends { otherNames: string[] }>({ draft, update }: { draft: D; update: Update<D> }) {
  return <TextListSection id="names" title="Other names" noun="other name" items={draft.otherNames} onChange={(otherNames) => update((d) => ({ ...d, otherNames }))} />;
}

/** A list of plain texts, one box each, with Add and Remove. `noun` is the singular ("other name"). */
export function TextListSection({ id, title, noun, items, onChange }: { id: string; title: string; noun: string; items: string[]; onChange: (items: string[]) => void }) {
  return (
    <Section id={id} title={title}>
      <ul className="flex flex-col gap-3">
        {items.map((item, index) => (
          <li key={index} className={CARD}>
            <TextField label={`${noun[0].toUpperCase()}${noun.slice(1)} ${index + 1}`} value={item} onChange={(text) => onChange(items.map((old, at) => (at === index ? text : old)))} />
            <IconAction icon="remove" words={`Remove ${noun} ${index + 1}`} className="self-start" onClick={() => onChange(items.filter((_, at) => at !== index))} />
          </li>
        ))}
      </ul>
      <ListButton label={`Add an ${noun}`} onClick={() => onChange([...items, ""])} />
    </Section>
  );
}
