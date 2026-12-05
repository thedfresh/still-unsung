import type { LegacyPart } from "@/lib/shows/legacy-view";

/**
 * The old site's data for the show, in the rail's "Old site" tab. Read-only and for admins only:
 * no public page shows it.
 */
export function LegacyPanel({ parts }: { parts: LegacyPart[] | null }) {
  return (
    <div className="flex flex-col gap-3">
      <h2 id="legacy-heading" className="text-lg font-semibold">
        Old site data
      </h2>
      <p className="text-small">Read-only. Private: no public page shows it.</p>
      {parts === null || parts.length === 0 ? <p>The old site has no data for this show.</p> : null}
      {(parts ?? []).map((part) => (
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
  );
}
