import { TextLink } from "@/components/admin/ui/components";
import type { WorkEditData } from "@/lib/works/edit-types";
import { Section, words } from "./controls";

function List({ label, items, empty }: { label: string; items: string[]; empty: string }) {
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

/** What the editor shows and does not change: plays, suite facts, old addresses, backlinks and past changes. */
export function ReadOnlySection({ data }: { data: WorkEditData }) {
  return (
    <Section id="read-only" title="Facts kept elsewhere">
      <p>
        <TextLink href={data.playedAtHref}>
          Played at {data.playedAtShows} {data.playedAtShows === 1 ? "show" : "shows"}
        </TextLink>
      </p>
      <List label="Part of" items={data.partOf.map((suite) => suite.label)} empty="Not part of a suite." />
      {data.suiteStructure ? (
        <List
          label={`Suite parts in the official order (${words(data.suiteStructure)} structure)`}
          items={data.suiteParts.map((part) => `${part.position}. ${part.title}`)}
          empty="No parts are listed."
        />
      ) : null}
      <List label="Old addresses" items={data.oldAddresses} empty="No old addresses." />
      <List label="Links to this work from notes and guide pages" items={data.backlinks} empty="No links." />
      <div>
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
    </Section>
  );
}
