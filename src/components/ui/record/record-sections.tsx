import type { ReactNode } from "react";
import { RecordNotes } from "@/components/ui/record-notes";
import type { PublicNote } from "@/lib/data/public/show-types";

/** A narrow section of a record page (a suite, the albums, "written about", the outside links), with whether it has something to show. */
export interface NarrowSection {
  key: string;
  shown: boolean;
  section: ReactNode;
}

/**
 * The notes and the narrow sections of a song or place page, before its list (HSA-664, HSA-665).
 * One note stops at a reading width (about 700 px); two or more take the whole row in two columns
 * on a wide screen. The narrow sections sit beside a single note, or beside each other. On a
 * phone, one column. A section with nothing to show is left out; with nothing at all, no part.
 */
export function RecordSections({ notes, notesId, narrow }: { notes: PublicNote[]; notesId: string; narrow: readonly NarrowSection[] }) {
  const shown = narrow.filter((one) => one.shown);
  if (notes.length === 0 && shown.length === 0) return null;
  return (
    <div data-record-sections className="flex w-full flex-wrap items-start gap-x-16 gap-y-8">
      {notes.length > 0 && (
        <div className={notes.length > 1 ? "min-w-0 basis-full" : "min-w-0 max-w-full flex-[0_1_700px]"}>
          <RecordNotes notes={notes} id={notesId} columns />
        </div>
      )}
      {shown.map((one) => (
        <div key={one.key} className="min-w-0 max-w-md flex-[1_1_300px]">
          {one.section}
        </div>
      ))}
    </div>
  );
}
