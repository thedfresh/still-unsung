import type { ReactNode } from "react";
import { SaveProblems } from "@/components/admin/save-problems";
import { Button } from "@/components/admin/ui/components";
import type { SaveConflict } from "@/lib/data/changes/admin-save";

/**
 * The foot of a review that saves after a check (`useCheckedDelete`): a record's delete (HSA-402)
 * and its merge (HSA-403). The problems of the check and the save, then the review's own button
 * (`children`) and the button that closes the review without a change, which has the first focus.
 */
export function ReviewButtons({ problem, form, saving, closeWords, onClose, children }: { problem: string | null; form: { messages: string[]; conflicts: SaveConflict[] }; saving: boolean; closeWords: string; onClose: () => void; children: ReactNode }) {
  return (
    <>
      <SaveProblems messages={[...(problem ? [problem] : []), ...form.messages]} conflicts={form.conflicts} />
      <p className="flex flex-wrap gap-2">
        {children}
        <Button type="button" variant="quiet" disabled={saving} onClick={onClose} data-autofocus>
          {closeWords}
        </Button>
      </p>
    </>
  );
}
