import { ChangeLine } from "@/components/admin/deleted-line";
import { mergedLineWords, mergeUndoneWords } from "@/lib/data/wording/record-merge";

/**
 * The line the kept record's editor shows after a merge (HSA-403): which record went into it, with
 * a link to the change and its Undo. After an undo it says the record is back. `name` reads as the
 * review names it: `work "Test Song"`.
 */
export function MergedLine({ changesetId, name, noun, undone }: { changesetId: number; name: string; noun: string; undone: boolean }) {
  return <ChangeLine changesetId={changesetId} done={mergedLineWords(name, noun)} back={mergeUndoneWords(name)} undoName={`Undo the merge of the ${name}`} undone={undone} />;
}
