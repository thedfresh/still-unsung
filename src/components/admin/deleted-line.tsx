import { Message, TextLink } from "@/components/admin/ui/components";
import { changeHref } from "@/lib/record-links";
import { deletedRecordWords } from "@/lib/data/wording/record-delete";

/**
 * The line a page shows after a change it sent there: what the change did, with a link to the
 * change and its Undo (`undoName` names the Undo link). After an undo it says `back` instead.
 * The delete's line below and the merge's (`MergedLine`, HSA-403) both read it.
 */
export function ChangeLine({ changesetId, done, back, undoName, undone }: { changesetId: number; done: string; back: string; undoName: string; undone: boolean }) {
  const change = <TextLink href={changeHref(changesetId)}>{changesetId}</TextLink>;
  if (undone) {
    return (
      <Message tone="info">
        <p>
          {back} It was change {change}.
        </p>
      </Message>
    );
  }
  return (
    <Message tone="success">
      <p>
        {done} It is change {change} in the changes.{" "}
        <TextLink href={`/admin/changes/${changesetId}/undo`} aria-label={undoName}>
          Undo
        </TextLink>
      </p>
    </Message>
  );
}

/**
 * The line a list shows after a delete from an editor (a show, HSA-393; a work, person, band,
 * place or source, HSA-402): what went, with a link to the change and its Undo. After an undo it
 * says the record is back. `name` reads in a sentence: "the show of 1980-11-14, …", `the work "Test Song"`.
 */
export function DeletedLine({ changesetId, name, goes, undone }: { changesetId: number; name: string; goes: readonly string[]; undone: boolean }) {
  const back = `${name.charAt(0).toUpperCase()}${name.slice(1)} is back: the delete was undone.`;
  return <ChangeLine changesetId={changesetId} done={deletedRecordWords(name, goes)} back={back} undoName={`Undo the delete of ${name}`} undone={undone} />;
}
