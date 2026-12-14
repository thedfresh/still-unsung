"use client";

import { useEffect, useId, useState } from "react";
import { renditionToVariantAction, renditionVariantFormAction } from "@/app/admin/(frame)/lyrics/rendition-variant-action";
import { EvidencePicker } from "@/components/admin/evidence-picker";
import { SaveProblems } from "@/components/admin/save-problems";
import { ChoicePicker } from "@/components/admin/ui/choice-picker";
import { Button, Field, Message } from "@/components/admin/ui/components";
import { BUTTON_CLASS, HINT_CLASS, INPUT_CLASS } from "@/components/admin/ui/styles";
import { useAdminSave } from "@/components/admin/use-admin-save";
import type { RecentEvidence } from "@/lib/data/changes/admin-save";
import type { RenditionVariantForm as FormData } from "@/lib/data/lyrics/rendition-variant";
import { convertWords, ROW_NEEDS_VERSION_WORDS, variantInsteadWords, WHOLE_PASSAGE_WORDS } from "@/lib/data/wording/rendition-variant";
import { evidenceOf, type EvidenceChoice } from "@/lib/evidence-choice";

interface Props {
  renditionId: number;
  evidence: EvidenceChoice;
  setEvidence: (choice: EvidenceChoice) => void;
  recent: RecentEvidence[];
  /** True while the page's draft has unsaved changes: the conversion saves on its own, so it waits. */
  unsaved: boolean;
  onClose: () => void;
}

/**
 * "Make a variant" from a rendition's ⋯ in the side panel (HSA-374; question 4). The form opens filled in
 * from the rendition. Its save makes the variant (or uses an existing one that changes the same
 * passage), ticks it on the row and removes the rendition, as one change with one Undo. The page
 * refreshes after the save.
 */
export function RenditionVariantForm({ renditionId, evidence, setEvidence, recent, unsaved, onClose }: Props) {
  const [form, setForm] = useState<FormData | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [versionId, setVersionId] = useState<number | null>(null);
  const [existing, setExisting] = useState<{ id: number; name: string } | null>(null);
  const save = useAdminSave(renditionToVariantAction);
  const titleId = useId();
  const unsavedId = useId();

  useEffect(() => {
    let live = true;
    void renditionVariantFormAction({ renditionId }).then((result) => {
      if (!live) return;
      if (!result.ok) return setProblem(result.error.message);
      setForm(result.data);
      setDescription(result.data.description);
    });
    return () => {
      live = false;
    };
  }, [renditionId]);

  const version = form?.rowVersion?.id ?? versionId;
  const instead = form?.instead.filter((v) => v.versionId === version) ?? [];

  const submit = () => {
    if (!form) return;
    const proof = evidenceOf(evidence);
    if ("error" in proof) return setProblem(proof.error);
    setProblem(null);
    const choice = existing ? { existingVariantId: existing.id } : { name, description };
    save.save({ renditionId, ...choice, ...(form.rowVersion === null && version !== null ? { versionId: version } : {}), evidence: proof.evidence }, onClose);
  };

  const saveWords = existing ? `Tick "${existing.name}" and remove the rendition` : "Make the variant";
  return (
    <section aria-labelledby={titleId} className="flex flex-col gap-3 rounded-card border-2 border-gold-darker bg-paper p-3">
      <h3 id={titleId} className="font-semibold">
        Make a variant from this rendition
      </h3>
      {form === null && problem === null ? <p role="status">Reading the rendition…</p> : null}
      {form ? (
        <>
          <p className="text-small">{form.row}</p>
          {form.rowVersion ? (
            <p className="text-small">Of the version: {form.rowVersion.name}</p>
          ) : (
            <div className="flex flex-col gap-1">
              {/* No "+ New": this form saves on its own and makes only the variant. */}
              <ChoicePicker
                label="Words version"
                word="words version"
                value={versionId === null ? null : String(versionId)}
                choices={form.versionChoices.map((v) => ({ key: String(v.id), label: v.name }))}
                emptyText="Choose a words version"
                onPick={(key) => {
                  setVersionId(key === null ? null : Number(key));
                  setExisting(null);
                }}
              />
              <p className={HINT_CLASS}>{ROW_NEEDS_VERSION_WORDS}</p>
            </div>
          )}
          {existing ? (
            <p className="flex flex-wrap items-center gap-2">
              <span>Uses the variant &quot;{existing.name}&quot;.</span>
              <button type="button" className={BUTTON_CLASS.secondary} onClick={() => setExisting(null)}>
                Make a new variant instead
              </button>
            </p>
          ) : (
            <>
              <Field label="Name">
                <input className={INPUT_CLASS} value={name} onChange={(e) => setName(e.target.value)} />
              </Field>
              <Field label="Description">
                <textarea className={INPUT_CLASS} rows={2} value={description} onChange={(e) => setDescription(e.target.value)} />
              </Field>
              {form.time !== null ? <p className={HINT_CLASS}>{WHOLE_PASSAGE_WORDS}</p> : null}
              {form.facts.length > 0 ? (
                <dl aria-label="Taken from the rendition" className="grid grid-cols-[auto_1fr] gap-x-3 text-small">
                  {form.facts.map((fact) => (
                    <div key={fact.label} className="contents">
                      <dt className="font-semibold">{fact.label}</dt>
                      <dd className="whitespace-pre-wrap">{fact.value}</dd>
                    </div>
                  ))}
                </dl>
              ) : null}
              <InsteadChoices choices={instead} onChoose={setExisting} />
            </>
          )}
          <BrokenLinks links={form.brokenLinks} />
          <p className="text-small">{convertWords(existing ? existing.name : null)}</p>
          <EvidencePicker value={evidence} onChange={setEvidence} recent={recent} />
          {unsaved ? (
            <Message tone="info">
              <p id={unsavedId}>The draft has unsaved changes. Save or discard them first: this saves on its own.</p>
            </Message>
          ) : null}
        </>
      ) : null}
      <SaveProblems messages={[...(problem ? [problem] : []), ...save.messages]} conflicts={save.conflicts} />
      <p className="flex flex-wrap gap-2">
        <button type="button" disabled={!form || unsaved || save.pending} aria-busy={save.pending || undefined} aria-describedby={unsaved ? unsavedId : undefined} className={BUTTON_CLASS.save} onClick={submit}>
          {save.pending ? "Saving…" : saveWords}
        </button>
        <Button type="button" variant="quiet" disabled={save.pending} onClick={onClose}>
          Keep the rendition
        </Button>
      </p>
    </section>
  );
}

/** The existing variants that change the same passage: a button for each one that loses nothing, the refusal for the others. */
function InsteadChoices({ choices, onChoose }: { choices: FormData["instead"]; onChoose: (variant: { id: number; name: string }) => void }) {
  return choices.map((v) =>
    v.refusal ? (
      <p key={v.id} className={HINT_CLASS}>
        {v.refusal}
      </p>
    ) : (
      <button key={v.id} type="button" className={`${BUTTON_CLASS.secondary} self-start`} onClick={() => onChoose({ id: v.id, name: v.name })}>
        {variantInsteadWords(v.name)}
      </button>
    ),
  );
}

/** The texts that link to the rendition, which the save removes. */
function BrokenLinks({ links }: { links: FormData["brokenLinks"] }) {
  if (links.items.length === 0) return null;
  return (
    <div className="text-small">
      <p>{links.intro}</p>
      <ul className="list-disc pl-5">
        {links.items.map((item, i) => (
          <li key={i}>{item}</li>
        ))}
      </ul>
    </div>
  );
}
