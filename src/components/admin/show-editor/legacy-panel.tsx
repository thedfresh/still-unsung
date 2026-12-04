import type { LegacyPart } from "@/lib/shows/legacy-view";
import { SECTION_CARD } from "./editor-context";

/**
 * The old site's data for the show, in one box above the setlist, closed until opened. Read-only
 * and for admins only: no public page shows it. The editor draws it only when the show has some.
 */
export function LegacyPanel({ parts }: { parts: LegacyPart[] }) {
  return (
    <details aria-labelledby="legacy-heading" className={SECTION_CARD}>
      <summary className="cursor-pointer">
        <h2 id="legacy-heading" className="inline text-lg font-semibold">
          Old site data
        </h2>
        <span className="ml-2 text-sm">Read-only. Private: no public page shows it.</span>
      </summary>
      <div className="mt-3 flex flex-col gap-3">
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
      </div>
    </details>
  );
}
