import type { LegacyPart } from "@/lib/shows/legacy-view";
import { SECTION_CARD } from "./editor-context";

/**
 * The old site's data for the show, beside the setlist. Read-only and for admins only: no public
 * page shows it. The editor draws it only when the show has some.
 */
export function LegacyPanel({ parts }: { parts: LegacyPart[] }) {
  return (
    <aside aria-labelledby="legacy-heading" className={`${SECTION_CARD} flex flex-col gap-3 lg:sticky lg:top-4`}>
      <h2 id="legacy-heading" className="text-lg font-semibold">
        Old site data
      </h2>
      <p className="text-sm">Read-only. Private: no public page shows it.</p>
      {parts.map((part) => (
        <section key={part.label} aria-label={part.label} className="flex flex-col gap-1">
          <h3 className="font-semibold">{part.label}</h3>
          {part.lines ? (
            <ul className="list-disc pl-5">
              {part.lines.map((line, index) => (
                <li key={index}>{line}</li>
              ))}
            </ul>
          ) : (
            <p className="whitespace-pre-wrap break-words">{part.text}</p>
          )}
        </section>
      ))}
    </aside>
  );
}
