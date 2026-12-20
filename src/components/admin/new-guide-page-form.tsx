"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { createGuidePageAction } from "@/app/admin/(frame)/guide-pages/new-guide-page-action";
import { EvidencePicker } from "@/components/admin/evidence-picker";
import { SaveProblems } from "@/components/admin/save-problems";
import { Button, Field } from "@/components/admin/ui/components";
import { INPUT_CLASS } from "@/components/admin/ui/styles";
import { useAdminSave } from "@/components/admin/use-admin-save";
import type { RecentEvidence } from "@/lib/data/changes/admin-save";
import { evidenceOf, OWN_KNOWLEDGE, type EvidenceChoice } from "@/lib/evidence-choice";
import { readNewGuidePage } from "@/lib/guide-pages/edits";
import { adminHref, GUIDE_PAGES_PATH } from "@/lib/record-links";

/**
 * "New guide page" (HSA-629): the title and the address name, one evidence choice, Save and
 * Cancel. The address name is checked as a record's slug is. The new page starts not public with
 * no text; a good save opens its editor.
 */
export function NewGuidePageForm({ recent }: { recent: RecentEvidence[] }) {
  const router = useRouter();
  const [title, setTitle] = useState("");
  const [slug, setSlug] = useState("");
  const [choice, setChoice] = useState<EvidenceChoice>(OWN_KNOWLEDGE);
  const [formError, setFormError] = useState<string | null>(null);
  const form = useAdminSave(createGuidePageAction);

  function submit(event: React.FormEvent) {
    event.preventDefault();
    const read = readNewGuidePage(title, slug);
    if (!read.ok) return setFormError(read.error);
    const evidence = evidenceOf(choice);
    if ("error" in evidence) return setFormError(evidence.error);
    setFormError(null);
    form.save({ title: read.title, slug: read.slug, evidence: evidence.evidence }, (saved) => router.push(adminHref("GuidePage", saved.recordId) ?? GUIDE_PAGES_PATH));
  }

  return (
    <form onSubmit={submit} aria-label="New guide page" className="flex max-w-3xl flex-col gap-3">
      <p className="text-small">Give the title and the address name. The new page starts not public, with no text. Write its text in the editor, which opens after the save.</p>
      <fieldset disabled={form.pending} className="m-0 flex min-w-0 flex-col gap-3 border-0 p-0">
        <Field label="Title">
          <input className={INPUT_CLASS} value={title} onChange={(event) => setTitle(event.target.value)} autoComplete="off" />
        </Field>
        <Field label="Address name" hint="Lowercase letters a-z, digits 0-9 and single dashes. The page is at /guides/<address name>.">
          <input className={INPUT_CLASS} value={slug} onChange={(event) => setSlug(event.target.value)} autoComplete="off" />
        </Field>
        <EvidencePicker value={choice} onChange={setChoice} recent={recent} />
      </fieldset>
      <SaveProblems messages={[...(formError ? [formError] : []), ...form.messages]} conflicts={form.conflicts} />
      <p className="flex flex-wrap gap-2">
        <Button type="submit" variant="save" busy={form.pending}>
          {form.pending ? "Saving…" : "Save the new guide page"}
        </Button>
        <Button type="button" variant="quiet" disabled={form.pending} onClick={() => router.push(GUIDE_PAGES_PATH)}>
          Cancel
        </Button>
      </p>
    </form>
  );
}
