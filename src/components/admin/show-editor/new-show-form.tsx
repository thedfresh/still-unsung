"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { createShowAction } from "@/app/admin/(frame)/shows/new-show-action";
import { NewRecordFrame } from "@/components/admin/new-record-frame";
import { RecordPicker } from "@/components/admin/record-picker";
import { useAdminSave } from "@/components/admin/use-admin-save";
import type { RecentEvidence } from "@/lib/data/changes/admin-save";
import { NEW_RECORD_ID, typedName } from "@/lib/records/new-records";
import { BLANK_NEW_SHOW, readNewShow, type NewShowFields, type PickedRecord } from "@/lib/shows/new-show";
import { DateFields } from "./show-time-fields";

const INTRO =
  "Give the date as known, and the place or the band as known. Add the rest in the show’s editor, which opens after the save. If a show on the same full date has no time, the save numbers the shows of that day (1, 2, …), that show too.";

/**
 * "+ New show" on the admin show list (HSA-347): the least a show needs, the date as known and
 * the place or the band as known. The show editor's date box and its place and band pickers, in
 * the frame every "New …" form shares (`NewRecordFrame`), and one save through the shared save.
 */
export function NewShowForm({ recent, startOpen = false }: { recent: RecentEvidence[]; startOpen?: boolean }) {
  const router = useRouter();
  const [fields, setFields] = useState<NewShowFields>(BLANK_NEW_SHOW);
  const form = useAdminSave(createShowAction);
  const set = (patch: Partial<NewShowFields>) => setFields((f) => ({ ...f, ...patch }));
  /** A picked record, or the new one the save makes with the typed name (HSA-335). */
  const picked = (choice: { id: number; label: string } | null): PickedRecord | null => (choice ? { id: choice.id, label: choice.label } : null);
  const made = (text: string): PickedRecord => ({ id: NEW_RECORD_ID, label: typedName(text) });

  return (
    <NewRecordFrame
      word="show"
      intro={INTRO}
      recent={recent}
      startOpen={startOpen}
      save={form}
      check={() => {
        const read = readNewShow(fields);
        return read.ok ? null : read.error;
      }}
      send={(evidence) => form.save({ ...fields, evidence }, (saved) => router.push(`/admin/shows/${saved.showId}`))}
    >
      <DateFields draft={fields} set={set} />
      <RecordPicker
        kind="place"
        label="Place"
        value={fields.place}
        emptyText="No place"
        compact
        onChange={(choice) => set({ place: picked(choice) })}
        onNew={(text) => set({ place: made(text) })}
      />
      <RecordPicker
        kind="band"
        label="Band"
        value={fields.band}
        emptyText="No band"
        compact
        onChange={(choice) => set({ band: picked(choice) })}
        onNew={(text) => set({ band: made(text) })}
      />
    </NewRecordFrame>
  );
}
