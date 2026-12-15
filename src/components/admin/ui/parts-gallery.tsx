import { IndexGrid, ROW_LINK_CLASS, type GridColumn } from "@/components/admin/index/index-grid";
import { CHANGES_TABS, JobCard } from "@/components/admin/job-frame";
import { SaveProblems } from "@/components/admin/save-problems";
import { TabNav } from "@/components/admin/tab-nav";
import { Badge, Button, ButtonLink, Message, TextLink } from "@/components/admin/ui/components";
import { FactsPart } from "@/components/admin/ui/facts-gallery";
import { FieldsPart } from "@/components/admin/ui/fields-gallery";
import { Part } from "@/components/admin/ui/gallery-part";
import { ERROR_CLASS, ROW_CLASS } from "@/components/admin/ui/styles";
import { TextPart } from "@/components/admin/ui/text-gallery";
import { WarmCardsPart } from "@/components/admin/ui/warm-cards-gallery";

const VARIANTS = ["save", "primary", "secondary", "add", "quiet", "danger", "proposed", "source"] as const;

function ButtonsPart() {
  return (
    <Part id="buttons" title="Buttons">
      <p>A button is 40 px tall with 8 px corners. Save is the only gold control. An &ldquo;add&rdquo; button has a dashed edge.</p>
      {VARIANTS.map((variant) => (
        <div key={variant} className="flex flex-wrap items-center gap-3">
          <Button variant={variant}>{`Save ${variant}`}</Button>
          <Button variant={variant} disabled>
            {`Disabled ${variant}`}
          </Button>
          <Button variant={variant} busy>
            {`Busy ${variant}`}
          </Button>
          <ButtonLink href="/admin/design" variant={variant}>
            {`Link ${variant}`}
          </ButtonLink>
        </div>
      ))}
      <p>
        A <TextLink href="/admin/design">text link</TextLink> sits inside a sentence or alone on a line.
      </p>
    </Part>
  );
}

const SAMPLE_COLUMNS: readonly GridColumn[] = [
  { key: "name", label: "Name", width: "minmax(0px, 1fr)" },
  { key: "shows", label: "Shows", width: "5rem", numeric: true },
  { key: "state", label: "State", width: "8rem" },
];

/** The index grid, the tabs as chips and a job card: the parts of every list and of Changes and Settings (HSA-530, HSA-541). */
function ListsPart() {
  return (
    <Part id="lists" title="Index grid, tabs and job card">
      <p>Every list is the index grid: one white card, the column names on a pale strip, one row per record. A selected row takes the band tint.</p>
      <div className="rounded-admin-card bg-ground p-3">
        <IndexGrid
          label="Sample list"
          columns={SAMPLE_COLUMNS}
          current={2}
          rows={[
            { id: 1, cells: { name: <a href="#lists" className={ROW_LINK_CLASS}>First sample record</a>, shows: 12, state: <Badge>in use by 3</Badge> } },
            { id: 2, cells: { name: <a href="#lists" className={ROW_LINK_CLASS}>Second sample record</a>, shows: 4, state: <Badge tone="private">private</Badge> } },
            { id: 3, cells: { name: <a href="#lists" className={ROW_LINK_CLASS}>Third sample record</a>, shows: 0, state: <Badge tone="warning">uncertain</Badge> } },
          ]}
        />
      </div>
      <p>Changes and Settings put their pages in tabs as chips, and their parts in white cards on the sand.</p>
      <div className="flex flex-col gap-3 rounded-admin-card bg-ground p-3">
        <TabNav label="Sample tabs" tabs={CHANGES_TABS} active="log" />
        <JobCard id="sample-job-card" title="A job card">
          <p>A card holds one form or one group of content.</p>
        </JobCard>
      </div>
      <p>A readout (a change, a show review) puts each record in a row box:</p>
      <div className={ROW_CLASS}>
        <TextLink href="/admin/design">A readout row</TextLink>
        <p>A row box has a link and a line of detail.</p>
      </div>
    </Part>
  );
}

const SAMPLE_CONFLICT = {
  record: "show 12",
  expectedRev: 1,
  currentRev: 2,
  yours: [{ field: "Title", value: "Your title" }],
  stored: [{ field: "Title", value: "Stored title" }],
};

function MessagesPart() {
  return (
    <Part id="messages" title="Messages">
      <Message tone="success">Saved.</Message>
      <Message tone="info">A note about the page.</Message>
      <Message tone="error">The save was refused. Check the fields.</Message>
      <p className={ERROR_CLASS}>An error line below a field uses this style.</p>
      <SaveProblems messages={[]} conflicts={[SAMPLE_CONFLICT]} />
    </Part>
  );
}

/** The admin parts, each in its states. */
export function AdminPartsGallery() {
  return (
    <>
      <WarmCardsPart />
      <ButtonsPart />
      <FieldsPart />
      <FactsPart />
      <TextPart />
      <ListsPart />
      <MessagesPart />
    </>
  );
}
