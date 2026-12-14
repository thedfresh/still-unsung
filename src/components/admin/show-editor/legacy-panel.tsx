"use client";

import type { LegacyPart } from "@/lib/shows/legacy-view";

/**
 * The old site's data for the show, in the show's "Sources" card (HSA-533). Read-only and for
 * admins only: no public page shows it.
 */
export function LegacyPanel({ parts }: { parts: LegacyPart[] | null }) {
  const list = parts ?? [];
  return (
    <section aria-labelledby="legacy-heading" className="flex flex-col gap-2">
      <h3 id="legacy-heading" className="font-semibold">
        Old site data
      </h3>
      <p className="text-small">Read-only. Private: no public page shows it.</p>
      {list.length === 0 ? <p>The old site has no data for this show.</p> : null}
      {list.map((part) => (
        <section key={part.label} aria-label={part.label} className="flex flex-col gap-1">
          <h4 className="font-semibold">{part.label}</h4>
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
    </section>
  );
}
