"use client";

import { useState } from "react";
import { RecordPicker } from "@/components/admin/record-picker";
import { ListRow, RowList } from "@/components/admin/ui/list-row";
import { TEXT_BUTTON_CLASS } from "@/components/admin/ui/styles";
import { Button, Field } from "@/components/admin/ui/components";
import { Part } from "@/components/admin/ui/gallery-part";
import { CHOICE_CLASS, CHOICE_INPUT_CLASS, INPUT_CLASS } from "@/components/admin/ui/styles";

/** A list inside a record, in its states: a closed row, a row with a move, a row that cannot be deleted. */
function RowsPart() {
  const [names, setNames] = useState(["First sample name", "Second sample name"]);
  const move = (from: number, to: number) =>
    setNames((list) => {
      const next = [...list];
      next.splice(to, 0, next.splice(from, 1)[0]);
      return next;
    });
  return (
    <Part id="rows" title="Rows in a list">
      <RowList label="Sample list" onReorder={move}>
        {names.map((name, index) => (
          <ListRow
            key={name}
            rowKey={name}
            name={`sample ${index + 1}`}
            index={index}
            count={names.length}
            onMove={(to) => move(index, to)}
            onDelete={() => setNames((list) => list.filter((n) => n !== name))}
            summary="1 note · 2 citations"
            details={<p>The row&apos;s other fields open here, one row at a time.</p>}
          >
            <span className="min-h-11 py-2">{name}</span>
          </ListRow>
        ))}
      </RowList>
      <button type="button" className={`${TEXT_BUTTON_CLASS} self-start`} onClick={() => setNames((list) => [...list, `Sample name ${list.length + 1}`])}>
        <span aria-hidden="true">+&nbsp;</span>Add a sample name
      </button>
    </Part>
  );
}

/** The form parts of the gallery. A client file, because the record picker takes a handler. */
export function FieldsPart() {
  return (
    <>
      <Part id="fields" title="Form fields">
        <form className="flex max-w-md flex-col gap-4" aria-label="Sample form" onSubmit={(event) => event.preventDefault()}>
          <Field label="Text field" hint="A hint says what to enter.">
            <input name="text" className={INPUT_CLASS} />
          </Field>
          <Field label="Field with an error" error="Enter a title.">
            <input name="bad" aria-invalid="true" className={INPUT_CLASS} />
          </Field>
          <Field label="Disabled field">
            <input name="off" disabled defaultValue="Cannot change" className={INPUT_CLASS} />
          </Field>
          <Field label="Text area">
            <textarea name="area" rows={3} className={INPUT_CLASS} />
          </Field>
          <Field label="Select">
            <select name="select" className={INPUT_CLASS}>
              <option>First choice</option>
              <option>Second choice</option>
            </select>
          </Field>
          <fieldset className="flex flex-col">
            <legend className="text-small font-semibold text-body">Checkbox and radio</legend>
            <label className={CHOICE_CLASS}>
              <input type="checkbox" name="check" className={CHOICE_INPUT_CLASS} />A checkbox
            </label>
            <label className={CHOICE_CLASS}>
              <input type="radio" name="radio" defaultChecked className={CHOICE_INPUT_CLASS} />
              First radio
            </label>
            <label className={CHOICE_CLASS}>
              <input type="radio" name="radio" className={CHOICE_INPUT_CLASS} />
              Second radio
            </label>
          </fieldset>
          <RecordPicker kind="work" label="Sample work" value={null} onChange={() => {}} emptyText="None" onNew={() => {}} />
          <RecordPicker kind="person" label="Sample person" value={{ id: 1, label: "Invented Person" }} onChange={() => {}} emptyText="None" onNew={() => {}} />
          <RecordPicker kind="place" label="Sample new place" value={{ id: -1, label: "Invented Place" }} onChange={() => {}} emptyText="None" onNew={() => {}} />
          <Button type="submit" variant="primary" className="self-start">
            Submit sample
          </Button>
        </form>
      </Part>
      <RowsPart />
    </>
  );
}
