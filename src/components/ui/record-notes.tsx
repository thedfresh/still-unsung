import { PublicText } from "@/components/ui/public-text";
import { SectionHeading } from "@/components/ui/section-heading";
import type { PublicNote } from "@/lib/data/public/show-types";

/** The public notes of a record page, under one heading with its rule. Each note goes through the text module. */
export function RecordNotes({ notes, id, title = "Notes" }: { notes: PublicNote[]; id: string; title?: string }) {
  if (notes.length === 0) return null;
  return (
    <section aria-labelledby={id}>
      <SectionHeading id={id} look="band">
        {title}
      </SectionHeading>
      <div className="flex flex-col gap-3">
        {notes.map((note) => (
          <PublicText key={note.id} source={note.body} />
        ))}
      </div>
    </section>
  );
}

/** The notes of one set of a show, in small italic text. */
export function SetNotes({ notes }: { notes: PublicNote[] }) {
  return notes.map((note) => (
    <div key={note.id} className="mb-2 text-small italic text-body">
      <PublicText source={note.body} />
    </div>
  ));
}
