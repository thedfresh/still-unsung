import type { ReactNode } from "react";
import { TextLink } from "@/components/admin/ui/components";
import { countPart, summaryWords } from "@/lib/data/wording/record-groups";
import type { ChangeLine, PanelData } from "@/lib/records/edit-types";
import { Section } from "./controls";

/** A titled list of read-only lines, or the words for "none". */
export function FactList({ label, items, empty }: { label: string; items: string[]; empty: string }) {
  return (
    <div>
      <h3 className="text-lg font-semibold">{label}</h3>
      {items.length === 0 ? (
        <p>{empty}</p>
      ) : (
        <ul className="list-disc pl-6">
          {items.map((item, index) => (
            <li key={index} className="break-words">
              {item}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** The panel's read-only part: old addresses and links in. `record` is the noun ("work"). */
export function PanelFacts({ data, record }: { data: PanelData; record: string }) {
  return (
    <>
      <FactList label="Old addresses" items={data.oldAddresses} empty="No old addresses." />
      <FactList label={`Links to this ${record} from notes and guide pages`} items={data.backlinks} empty="No links." />
    </>
  );
}

/** The past changes of a record, newest first, each with Undo: the History box of the ⋯ menu (HSA-517). */
export function ChangeList({ changes }: { changes: ChangeLine[] }) {
  if (changes.length === 0) return <p>No changes are recorded.</p>;
  return (
    <ul className="flex flex-col gap-1">
      {changes.map((change) => (
        <li key={`${change.changesetId}-${change.action}`} className="break-words">
          {change.when} · {change.action} · {change.summary}{" "}
          <TextLink href={`/admin/changes/${change.changesetId}/undo`}>
            Undo<span className="sr-only"> change {change.changesetId}</span>
          </TextLink>
        </li>
      ))}
    </ul>
  );
}

/**
 * The read-only group of a record page (HSA-517): the facts kept elsewhere, opened on demand.
 * `summary` adds the editor's own parts before the panel's counts.
 */
export function FactsSection({ data, record, summary = [], children }: { data: PanelData; record: string; summary?: Array<string | null>; children?: ReactNode }) {
  return (
    <Section id="read-only" title="Facts kept elsewhere" summary={summaryWords([...summary, countPart("Old addresses", data.oldAddresses.length), countPart("Links in", data.backlinks.length)])}>
      {children}
      <PanelFacts data={data} record={record} />
    </Section>
  );
}

/** A link that shows how many shows, with its address. */
export function ShowsLink({ count, href }: { count: number; href: string }) {
  return (
    <p>
      <TextLink href={href}>
        Played at {count} {count === 1 ? "show" : "shows"}
      </TextLink>
    </p>
  );
}
