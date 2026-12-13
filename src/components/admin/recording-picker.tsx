"use client";

import { useId, useState } from "react";
import { searchRecordingsAction } from "@/app/admin/picker-action";
import { Combobox, useSuggestions, type ComboOption } from "@/components/ui/combobox";
import { IconAction } from "@/components/admin/ui/icon-action";
import { BUTTON_CLASS, HINT_CLASS, INPUT_CLASS, LABEL_CLASS } from "@/components/admin/ui/styles";
import { isUndatedQuery, RECORDING_LIMIT, showDateQuery, type RecordingChoice } from "@/lib/recordings/show-date-query";

/**
 * Pick a recording by the date of its show (HSA-454): type `1978`, `1978-05` or `1978-05-23` and
 * the recordings of those shows list as you type. Off the show editor, this is how a citation
 * and the evidence of a save name a recording. It has no typed ID.
 */
export function RecordingPicker({ label = "Recording", value, onChange }: { label?: string; value: RecordingChoice | null; onChange: (choice: RecordingChoice | null) => void }) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const asked = showDateQuery(text) || isUndatedQuery(text) ? text.trim() : "";
  const { items, problem } = useSuggestions(asked, async (q) => {
    const result = await searchRecordingsAction({ q });
    if (!result.ok) throw new Error(result.error.message);
    return result.data;
  });
  const options: ComboOption[] | null = asked && items ? items.map((choice) => ({ key: String(choice.id), label: choice.label })) : null;
  return (
    <div className="flex min-w-0 flex-col gap-2">
      <p>
        <span className="font-semibold">{label}:</span> {value ? value.label : "No recording picked yet"}
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} className={BUTTON_CLASS.secondary}>
          {open ? "Close recording search" : "Find recording"}
        </button>
        {value ? <IconAction icon="remove" words="Clear recording" onClick={() => onChange(null)} /> : null}
      </div>
      {open ? (
        <div className="flex flex-col gap-2 rounded-card border border-line bg-surface p-3">
          <label htmlFor={id} className={LABEL_CLASS}>
            Search recording by show date
          </label>
          <Combobox
            id={id}
            type="text"
            value={text}
            onValueChange={setText}
            options={options}
            listLabel="Matching recordings"
            emptyText="No recording of a show on that date."
            problem={problem}
            placeholder="1978-05-23, 1978-05, 1978 or undated"
            onSelect={(option) => {
              const choice = items?.find((c) => String(c.id) === option.key);
              if (!choice) return;
              onChange(choice);
              setText("");
              setOpen(false);
            }}
            inputClassName={INPUT_CLASS}
          />
          <p className={HINT_CLASS}>Type the date of the show: a year, a month or a day. A show with no date: type &quot;undated&quot;. A show with a range of days is on each of its days.</p>
          {items && items.length >= RECORDING_LIMIT ? <p className={HINT_CLASS}>The list shows the first {RECORDING_LIMIT} recordings. Type a month or a day to narrow it.</p> : null}
        </div>
      ) : null}
    </div>
  );
}
