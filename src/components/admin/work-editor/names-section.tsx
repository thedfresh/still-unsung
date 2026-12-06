"use client";

import { CARD, ListButton, SelectField, Section, TextField } from "@/components/admin/record-editor/controls";
import { IconAction } from "@/components/admin/ui/icon-action";
import type { NameMark } from "@/lib/works/edit-types";
import type { EditorProps } from "./editor-props";

const MARKS: Array<[NameMark, string]> = [
  ["shown", "Shown on the page"],
  ["search", "Search only"],
  ["spelling", "Match spelling (private)"],
];

/** One list of the work's other names. Each name says how it is used (item 142). */
export function NamesSection({ draft, update }: EditorProps) {
  const change = (index: number, patch: Partial<(typeof draft.names)[number]>) =>
    update((d) => ({ ...d, names: d.names.map((name, at) => (at === index ? { ...name, ...patch } : name)) }));
  return (
    <Section id="names" title="Other names">
      <p>A name is shown on the page, found by search only, or kept as a private match spelling for paste and import.</p>
      <ul className="flex flex-col gap-3">
        {draft.names.map((name, index) => (
          <li key={index} className={CARD}>
            <TextField label={`Name ${index + 1}`} value={name.text} onChange={(text) => change(index, { text })} />
            <SelectField label={`Use of name ${index + 1}`} value={name.mark} onChange={(mark) => change(index, { mark: mark as NameMark })} options={MARKS} />
            <IconAction icon="remove" words={`Remove name ${index + 1}`} className="self-start" onClick={() => update((d) => ({ ...d, names: d.names.filter((_, at) => at !== index) }))} />
          </li>
        ))}
      </ul>
      <ListButton label="Add a name" onClick={() => update((d) => ({ ...d, names: [...d.names, { text: "", mark: "shown" }] }))} />
    </Section>
  );
}
