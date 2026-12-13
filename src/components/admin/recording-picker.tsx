"use client";

import { useId, useState } from "react";
import { searchRecordingsAction } from "@/app/admin/picker-action";
import { Combobox, useSuggestions, type ComboOption } from "@/components/ui/combobox";
import { PickerLine } from "@/components/admin/ui/picker-line";
import { HINT_CLASS, INPUT_CLASS } from "@/components/admin/ui/styles";
import { recentFirst, rememberPick, searchData } from "@/components/admin/ui/recent-picks";
import { isUndatedQuery, RECORDING_LIMIT, showDateQuery, type RecordingChoice } from "@/lib/recordings/show-date-query";

/**
 * Pick a recording by the date of its show (HSA-454): type `1978`, `1978-05` or `1978-05-23` and
 * the recordings of those shows list as you type. It is the one picker line of the admin
 * (HSA-504), like the record picker: a link-like value with ×, "None" in grey, the search in
 * place. A recording has no "+ New": a recording belongs to a show, and the show editor adds it.
 */
export function RecordingPicker({ label = "Recording", value, onChange }: { label?: string; value: RecordingChoice | null; onChange: (choice: RecordingChoice | null) => void }) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const asked = showDateQuery(text) || isUndatedQuery(text) ? text.trim() : "";
  const { items, problem } = useSuggestions(asked, async (q) => searchData(await searchRecordingsAction({ q })));
  const ordered = items ? recentFirst("recording", items) : null;
  const options: ComboOption[] | null =
    asked && ordered
      ? ordered.map((choice) => ({
          key: String(choice.id),
          label: choice.label,
        }))
      : null;
  return (
    <PickerLine
      label={label}
      word="recording"
      chosen={value ? value.label : null}
      emptyText="None"
      onClear={value ? () => onChange(null) : undefined}
      open={open}
      onOpenChange={setOpen}
      search={
        <div className="flex flex-col gap-1" onKeyDown={(event) => (event.key === "Escape" ? setOpen(false) : undefined)}>
          <label htmlFor={id} className="sr-only">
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
              rememberPick("recording", choice.id);
              onChange(choice);
              setText("");
              setOpen(false);
            }}
            inputClassName={INPUT_CLASS}
          />
          <p className={HINT_CLASS}>
            Type the date of the show: a year, a month or a day. A show with no date: type &quot;undated&quot;. A show with a range of days is on each of its days.
          </p>
          {items && items.length >= RECORDING_LIMIT ? (
            <p className={HINT_CLASS}>The list shows the first {RECORDING_LIMIT} recordings. Type a month or a day to narrow it.</p>
          ) : null}
        </div>
      }
    />
  );
}
