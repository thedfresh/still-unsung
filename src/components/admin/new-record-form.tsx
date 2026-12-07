"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { createRecordAction } from "@/app/admin/(frame)/[kind]/new-record-action";
import { NewRecordFrame } from "@/components/admin/new-record-frame";
import { Field } from "@/components/admin/ui/components";
import { INPUT_CLASS } from "@/components/admin/ui/styles";
import { useAdminSave } from "@/components/admin/use-admin-save";
import type { RecentEvidence } from "@/lib/data/changes/admin-save";
import { NEW_NAME_FIELD, readNewName, type NewRecordKindName } from "@/lib/records/new-record";

/** What the save adds to the typed name, in words for the form. */
const MADE_BY_SAVE: Record<NewRecordKindName, string> = {
  work: "The save gives the song the usual work kind, a song.",
  person: "The save makes the person's key from the name.",
  band: "",
  place: "The name becomes the place's first name.",
  source: "The save makes the source's key from the title. Use this for a source with no Zotero record, an album for example.",
};

/**
 * "+ New song", "+ New person", "+ New band", "+ New place" and "+ New source" on the admin list
 * pages (HSA-401): the name or title only, in the frame every "New …" form shares. One save
 * through the shared save; a good save opens the new record's editor at `editorPath`/<id>.
 */
export function NewRecordForm({ kind, word, editorPath, recent, initialName = "", startOpen = false }: { kind: NewRecordKindName; word: string; editorPath: string; recent: RecentEvidence[]; initialName?: string; startOpen?: boolean }) {
  const router = useRouter();
  const [name, setName] = useState(initialName);
  const form = useAdminSave(createRecordAction);
  const field = NEW_NAME_FIELD[kind];
  const intro = [`Give the ${field}.`, MADE_BY_SAVE[kind], `Add the rest in the ${word}’s editor, which opens after the save.`].filter(Boolean).join(" ");

  return (
    <NewRecordFrame
      word={word}
      intro={intro}
      recent={recent}
      startOpen={startOpen}
      save={form}
      check={() => {
        const read = readNewName(kind, name);
        return read.ok ? null : read.error;
      }}
      send={(evidence) => form.save({ kind, name, evidence }, (saved) => router.push(`${editorPath}/${saved.recordId}`))}
    >
      <Field label={field === "title" ? "Title" : "Name"}>
        <input className={INPUT_CLASS} value={name} onChange={(event) => setName(event.target.value)} autoComplete="off" />
      </Field>
    </NewRecordFrame>
  );
}
