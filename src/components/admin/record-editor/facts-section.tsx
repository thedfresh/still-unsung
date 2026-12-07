import { TextLink } from "@/components/admin/ui/components";
import type { PanelData } from "@/lib/records/edit-types";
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

/** The panel's read-only part: old addresses, links in, and the past changes, each with Undo. `record` is the noun ("work"). */
export function PanelFacts({ data, record }: { data: PanelData; record: string }) {
  return (
    <>
      <FactList label="Old addresses" items={data.oldAddresses} empty="No old addresses." />
      <FactList label={`Links to this ${record} from notes and guide pages`} items={data.backlinks} empty="No links." />
      <div id="record-changes" className="scroll-mt-32">
        <h3 className="text-lg font-semibold">Changes</h3>
        {data.changes.length === 0 ? (
          <p>No changes are recorded.</p>
        ) : (
          <ul className="flex flex-col gap-1">
            {data.changes.map((change) => (
              <li key={`${change.changesetId}-${change.action}`} className="break-words">
                {change.when} · {change.action} · {change.summary}{" "}
                <TextLink href={`/admin/changes/${change.changesetId}/undo`}>
                  Undo<span className="sr-only"> change {change.changesetId}</span>
                </TextLink>
              </li>
            ))}
          </ul>
        )}
      </div>
    </>
  );
}

/** The read-only part of an editor that has facts of its own: a section holding the lines and the panel's facts. */
export function FactsSection({ data, record, children }: { data: PanelData; record: string; children?: React.ReactNode }) {
  return (
    <Section id="read-only" title="Facts kept elsewhere">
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
