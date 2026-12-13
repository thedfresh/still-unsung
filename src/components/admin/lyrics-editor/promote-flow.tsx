"use client";

import { useEffect, useMemo, useRef, useState, useTransition, type ReactNode } from "react";
import { promoteVariantsAction, promotionFormAction } from "@/app/admin/(frame)/lyrics/promote-action";
import { useAdminSave } from "@/components/admin/use-admin-save";
import type { RecentEvidence } from "@/lib/data/changes/admin-save";
import type { PromotionForm } from "@/lib/data/lyrics/promote";
import { PROMOTE_WORDS, UNNAMED_ROW_WORDS } from "@/lib/data/wording/promote";
import { evidenceOf, OWN_KNOWLEDGE, type EvidenceChoice } from "@/lib/evidence-choice";
import type { LyricsEditData } from "@/lib/lyrics/draft";
import { promotionProblems, unusedAfter } from "@/lib/lyrics/promote";
import { planOf, promoteInputOf, rowChoicesOf, startChoices, tickCounts, type PromoteChoices } from "@/lib/lyrics/promote-flow";
import type { PromoteTicking } from "./promote-ticks";
import { PromoteReview } from "./promote-review";
import { PromoteVersion } from "./promote-version";
import type { LyricsDraft } from "./use-lyrics-draft";

interface Open {
  form: PromotionForm;
  choices: PromoteChoices;
  step: 2 | 3;
}

export interface Promotion {
  /** Step 1: the ticks on the opened version's variants and the bar. */
  ticking: PromoteTicking;
  /** The new version's name in the left column, "<name> (new)"; null while no promotion is open. */
  listed: string | null;
  /** Steps 2 and 3 in the centre, in place of the opened version; null while no promotion is open. */
  panel: ReactNode | null;
}

/**
 * "Make a version from these…" on the lyric page (HSA-376; round 4 of the lyrics design review):
 * tick variants of the opened version, see the new version, then review the rows and save. The
 * promotion always saves on its own, through the same builder as the MCP `promote_variants`
 * (user, 2026-12-05). Opened from a show, the show's draft is kept first, and the page goes back to
 * the show after the save: the show's edits stay unsaved.
 */
export function usePromotion({ data, draft, versionKey, versionId, recent, locked }: { data: LyricsEditData; draft: LyricsDraft; versionKey: string | null; versionId: number | null; recent: RecentEvidence[]; locked: boolean }): Promotion {
  const [ticks, setTicks] = useState<{ versionKey: string | null; ids: number[] }>({ versionKey: null, ids: [] });
  const [open, setOpen] = useState<Open | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [reading, startReading] = useTransition();
  const save = useAdminSave(promoteVariantsAction);
  // Ticks hold for one version: another version opened starts with none.
  const ticked = useMemo(() => (ticks.versionKey === versionKey ? ticks.ids : []), [ticks, versionKey]);
  const variants = useMemo(() => data.variants.filter((v) => v.versionId === versionId), [data.variants, versionId]);
  const counts = useMemo(() => tickCounts(variants, ticked), [variants, ticked]);

  const finish = () => {
    setOpen(null);
    setTicks({ versionKey, ids: [] });
  };

  const start = () => {
    setProblem(null);
    startReading(async () => {
      const result = await promotionFormAction({ variantIds: ticked });
      if (!result.ok) return setProblem(result.error.message);
      setOpen({ form: result.data, choices: startChoices(ticked, result.data.suggested), step: 2 });
    });
  };

  const ticking: PromoteTicking = {
    ticked,
    toggle: (variantId) => setTicks({ versionKey, ids: ticked.includes(variantId) ? ticked.filter((id) => id !== variantId) : [...ticked, variantId] }),
    clear: () => setTicks({ versionKey, ids: [] }),
    start,
    // The page's own changes would be saved apart from the promotion: they wait. A show's changes, opened from a show, stay in its draft.
    waits: draft.changes.length > 0 ? PROMOTE_WORDS.unsaved : null,
    pending: reading,
    counts,
    problem,
  };

  if (!open) return { ticking, listed: null, panel: null };
  return { ticking, listed: `${open.choices.name.trim() || "New version of the words"} (new)`, panel: <PromoteSteps key="promote" open={open} setOpen={setOpen} data={data} draft={draft} recent={recent} locked={locked} save={save} onSaved={finish} /> };
}

function PromoteSteps({ open, setOpen, data, draft, recent, locked, save, onSaved }: { open: Open; setOpen: (open: Open | null) => void; data: LyricsEditData; draft: LyricsDraft; recent: RecentEvidence[]; locked: boolean; save: ReturnType<typeof useAdminSave<Parameters<typeof promoteVariantsAction>[0]>>; onSaved: () => void }) {
  // The promotion's own evidence: opened from a show, the draft's choice is the show's.
  const [evidence, setEvidence] = useState<EvidenceChoice>(OWN_KNOWLEDGE);
  const { form, choices } = open;
  // Step 3's opener, the Next button, unmounts with step 2: when step 2 comes back, focus its new Next button.
  const [submitting, setSubmitting] = useState(false);
  const wasStep = useRef(open.step);
  useEffect(() => {
    if (wasStep.current === 3 && open.step === 2) document.querySelector<HTMLElement>("[data-promote-next]")?.focus();
    wasStep.current = open.step;
  }, [open.step]);
  const plan = useMemo(() => planOf(form.source, choices), [form.source, choices]);
  const names = useMemo(
    () => ({
      passage: (id: number) => form.passageLabels[String(id)] ?? `passage ${id}`,
      variant: (id: number) => form.variantNames[String(id)] ?? `variant ${id}`,
      row: (id: number) => form.rows[String(id)]?.line ?? UNNAMED_ROW_WORDS,
    }),
    [form],
  );
  const setChoices = (change: (choices: PromoteChoices) => PromoteChoices) => setOpen({ ...open, choices: change(open.choices) });
  const words = new Map(Object.entries(choices.words).map(([key, value]) => [Number(key), value]));
  // Step 2 asks only for the version: a name, and one text where two variants clash.
  const versionProblems = promotionProblems(form.source, plan, { variantIds: choices.variantIds, version: { name: choices.name }, words, choices: new Map() }, names);
  const moves = rowChoicesOf(plan, choices);
  const allProblems = promotionProblems(form.source, plan, { variantIds: choices.variantIds, version: { name: choices.name }, words, choices: moves }, names);
  const props = { form, choices, setChoices, plan, names, locked: locked || save.pending || submitting };

  if (open.step === 2) {
    return <PromoteVersion {...props} problems={versionProblems} recordings={data.recordings} onCancel={() => setOpen(null)} onNext={() => setOpen({ ...open, step: 3 })} />;
  }

  const submit = async () => {
    // The modal is busy for the whole submit, also while the show's draft is kept, before the save starts.
    setSubmitting(true);
    try {
      await send();
    } finally {
      setSubmitting(false);
    }
  };

  const send = async () => {
    // The page's own changes would save apart from the promotion: check again, not only at the start.
    if (draft.changes.length > 0) return save.report({ ok: false, error: { code: "invalid_input", message: PROMOTE_WORDS.unsaved } });
    const proof = evidenceOf(evidence);
    if ("error" in proof) return save.report({ ok: false, error: { code: "invalid_input", message: proof.error } });
    // Opened from a show: keep the show's draft first, so its edits are safe while the page saves and goes back.
    if (draft.joined && !(await draft.keep())) return;
    const back = draft.joined?.back.href ?? null;
    save.save({ ...promoteInputOf(form.source, choices), evidence: proof.evidence }, () => {
      if (back) window.location.assign(back);
      else onSaved();
    });
  };

  return (
    <PromoteReview
      {...props}
      title={data.title}
      problems={allProblems}
      evidence={evidence}
      setEvidence={setEvidence}
      recent={recent}
      save={{ pending: save.pending || submitting, messages: save.messages, conflicts: save.conflicts }}
      joined={draft.joined !== null}
      unused={unusedAfter(plan, choices.variantIds, moves)}
      onBack={() => {
        save.clear();
        setOpen({ ...open, step: 2 });
      }}
      onSave={() => void submit()}
    />
  );
}
