import { Message, TextLink } from "@/components/admin/ui/components";
import { deletedRecordWords } from "@/lib/data/wording/record-delete";

/**
 * The line a list shows after a delete from an editor (a show, HSA-393; a work, person, band,
 * place or source, HSA-402): what went, with a link to the change and its Undo. After an undo it
 * says the record is back. `name` reads in a sentence: "the show of 1980-11-14, …", `the work "Test Song"`.
 */
export function DeletedLine({ changesetId, name, goes, undone }: { changesetId: number; name: string; goes: readonly string[]; undone: boolean }) {
  const change = <TextLink href={`/admin/changes#change-${changesetId}`}>{changesetId}</TextLink>;
  if (undone) {
    return (
      <Message tone="info">
        <p>
          {`${name.charAt(0).toUpperCase()}${name.slice(1)}`} is back: change {change} was undone.
        </p>
      </Message>
    );
  }
  return (
    <Message tone="success">
      <p>
        {deletedRecordWords(name, goes)} It is change {change} in the changes.{" "}
        <TextLink href={`/admin/changes/${changesetId}/undo`} aria-label={`Undo the delete of ${name}`}>
          Undo
        </TextLink>
      </p>
    </Message>
  );
}
