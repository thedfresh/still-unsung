"use client";

import { useState, useTransition } from "react";
import { useAdminSave } from "@/components/admin/use-admin-save";
import type { ActionResult } from "@/lib/actions";
import type { SaveResult } from "@/lib/data/changes/admin-save";
import { evidenceOf, type EvidenceChoice } from "@/lib/evidence-choice";

interface Options<P, I> {
  /** Read the delete's review again. */
  readPlan: () => Promise<ActionResult<P>>;
  /** True when two reads of the review say the same. */
  same: (a: P, b: P) => boolean;
  /** The problem shown when the review changed since the curator read it. */
  changedWords: string;
  /** The delete itself, through the shared save. */
  action: (input: I) => Promise<ActionResult<SaveResult>>;
  inputOf: (plan: P, evidence: unknown) => I;
  /** After the save: open the page that says what went. */
  onSaved: (changesetId: number) => void;
}

/**
 * The save of a delete that the curator reviewed first (a show, HSA-393; a work, person, band,
 * place or source, HSA-402; and the merge of one, HSA-403, which deletes the record that goes). It
 * reads the review again just before the delete: if it changed, it
 * shows the new review and stops. Otherwise it saves with the chosen evidence.
 */
export function useCheckedDelete<P, I>({ readPlan, same, changedWords, action, inputOf, onSaved }: Options<P, I>) {
  const [saving, startSaving] = useTransition();
  const [problem, setProblem] = useState<string | null>(null);
  const form = useAdminSave(action);

  /** Delete what `plan` showed. `adopt` takes a new review when the old one is out of date. */
  const run = (plan: P, choice: EvidenceChoice, adopt: (fresh: P) => void) => {
    const picked = evidenceOf(choice);
    if ("error" in picked) return setProblem(picked.error);
    setProblem(null);
    form.clear();
    startSaving(async () => {
      const fresh = await readPlan();
      if (!fresh.ok) return setProblem(fresh.error.message);
      if (!same(plan, fresh.data)) {
        adopt(fresh.data);
        setProblem(changedWords);
        return;
      }
      const result = await action(inputOf(plan, picked.evidence));
      if (result.ok && result.data.status === "saved") return onSaved(result.data.changesetId);
      form.report(result);
    });
  };

  return { saving, problem, setProblem, form, run };
}
