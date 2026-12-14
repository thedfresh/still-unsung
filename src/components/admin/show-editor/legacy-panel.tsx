"use client";

import { RecordGroup } from "@/components/admin/show-editor/record-group";
import { namesPart, summaryWords } from "@/lib/data/wording/record-groups";
import type { LegacyPart } from "@/lib/shows/legacy-view";

/**
 * The old site's data for the show, a group of the show's facts (HSA-517), opened on demand.
 * Read-only and for admins only: no public page shows it.
 */
export function LegacyPanel({ parts }: { parts: LegacyPart[] | null }) {
  const list = parts ?? [];
  return (
    <RecordGroup id="legacy-heading" title="Old site data" summary={summaryWords([namesPart("Old site", list.map((part) => part.label), 3)])}>
      <p className="text-small">Read-only. Private: no public page shows it.</p>
      {list.length === 0 ? <p>The old site has no data for this show.</p> : null}
      {list.map((part) => (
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
    </RecordGroup>
  );
}
