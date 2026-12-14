import { FactList, FactsSection, ShowsLink } from "@/components/admin/record-editor/facts-section";
import { words } from "@/components/admin/record-editor/controls";
import type { WorkEditData } from "@/lib/works/edit-types";
import { playedAtWords } from "@/lib/data/wording";
import { namesPart } from "@/lib/data/wording/record-groups";

/** What the editor shows and does not change: plays, suite facts, old addresses, backlinks and past changes. */
export function ReadOnlySection({ data }: { data: WorkEditData }) {
  return (
    <FactsSection data={data} record="work" summary={[playedAtWords(data.playedAtShows), namesPart("Part of", data.partOf.map((suite) => suite.label))]}>
      <ShowsLink count={data.playedAtShows} href={data.playedAtHref} />
      <FactList label="Part of" items={data.partOf.map((suite) => suite.label)} empty="Not part of a suite." />
      {data.suiteStructure ? (
        <FactList
          label={`Suite parts in the official order (${words(data.suiteStructure)} structure)`}
          items={data.suiteParts.map((part) => `${part.position}. ${part.title}`)}
          empty="No parts are listed."
        />
      ) : null}
    </FactsSection>
  );
}
