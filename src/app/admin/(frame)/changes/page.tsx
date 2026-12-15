import { pageCount } from "@/lib/lists/pages";
import Link from "next/link";
import { Suspense } from "react";
import { RecordLoading } from "@/components/admin/pane";
import { requireAdminPage } from "@/components/admin/admin-shell";
import { IndexGrid, ROW_LINK_CLASS, type GridColumn } from "@/components/admin/index/index-grid";
import { JobCard, JobPage } from "@/components/admin/job-page";
import { UndoModal } from "@/components/admin/changes/undo-modal";
import { ReadoutView } from "@/components/admin/readout-view";
import { TextLink } from "@/components/admin/ui/components";
import { CHANGES_PAGE_SIZE, listChangesets, type ChangesetRow } from "@/lib/data/changes/list";
import { pageOfChange } from "@/lib/data/changes/pending";
import { adminHref } from "@/lib/record-links";

export const metadata = { title: "Changes" };

const utc = (change: ChangesetRow) => (change.appliedAt ? `${change.appliedAt.toISOString().slice(0, 16).replace("T", " ")} UTC` : "not applied");

/** The log's columns (HSA-541): when, what the change did, and who made it. */
const COLUMNS: readonly GridColumn[] = [
  { key: "when", label: "When", width: "11rem" },
  { key: "what", label: "What it did", width: "minmax(0px, 1fr)" },
  { key: "by", label: "By", width: "minmax(0px, 16rem)" },
];

/** One change in a card above the log: who, when, what it did, and Undo. */
function ChangeDetail({ change, page }: { change: ChangesetRow; page: number }) {
  // A show that heads a group of the readout links from its heading already: list only the others.
  const headed = new Set(change.readoutData.groups.map((group) => group.href));
  const shows = change.shows.filter((show) => !headed.has(adminHref("Show", show.id) ?? undefined));
  return (
    <JobCard id="change-detail" title={`${change.status === "UNDONE" ? "Undone: " : ""}${change.counts}`}>
      <TextLink href={`/admin/changes?page=${page}`}>‹ Back to the log</TextLink>
      <p>
        By {change.userEmail ?? "unknown"} ({change.userRole}). Evidence: {change.evidence}. {utc(change)}.
      </p>
      {shows.length > 0 ? (
        <p>
          Shows:{" "}
          {shows.map((show, index) => (
            <span key={show.id}>
              {index > 0 ? ", " : ""}
              <Link href={`/admin/shows/${show.id}`} className="font-semibold text-ink underline underline-offset-2 hover:decoration-2">
                {show.label}
              </Link>
            </span>
          ))}
        </p>
      ) : null}
      {/* The title says the counts: the readout does not say them again. */}
      <ReadoutView readout={change.readoutData} counts={false} />
      {change.undoesId !== null ? (
        <p>
          This change undid <TextLink href={`/admin/changes?change=${change.undoesId}`}>change {change.undoesId}</TextLink>.
        </p>
      ) : null}
      {change.status === "UNDONE" ? <p>This change was undone.</p> : null}
      {change.status === "APPLIED" ? (
        <div>
          <UndoModal id={change.id} />
        </div>
      ) : null}
    </JobCard>
  );
}

function Pager({ page, pages }: { page: number; pages: number }) {
  return (
    <nav aria-label="Pages of changes" className="flex flex-wrap items-center gap-x-4">
      {page > 1 && <TextLink href={`/admin/changes?page=${page - 1}`}>Newer</TextLink>}
      <span>
        Page {page} of {pages}
      </span>
      {page < pages && <TextLink href={`/admin/changes?page=${page + 1}`}>Older</TextLink>}
    </nav>
  );
}

const positive = (value: string | string[] | undefined): number | null => {
  const n = typeof value === "string" ? Number.parseInt(value, 10) : NaN;
  return Number.isInteger(n) && n > 0 ? n : null;
};

async function Changes({ query }: { query: Promise<{ page: number | null; change: number | null }> }) {
  // Sign-in first: nothing is read before this call.
  await requireAdminPage();
  const { page: asked, change: openId } = await query;
  // A link to one change names no page: find the page that holds it.
  const requested = asked ?? (openId !== null ? await pageOfChange(openId) : 1);
  const { changes, total, page } = await listChangesets(requested);
  const pages = pageCount(total, CHANGES_PAGE_SIZE);
  const open = changes.find((change) => change.id === openId) ?? null;
  return (
    <JobPage job="changes" active="log" title="Changes" intro="Every applied change, newest first. An undo is a change too. Open one to read what it did, and to undo it.">
      {open ? <ChangeDetail change={open} page={page} /> : null}
      {changes.length === 0 ? (
        <p>No changes yet.</p>
      ) : (
        <IndexGrid
          label="Log of changes"
          columns={COLUMNS}
          current={open?.id ?? null}
          rows={changes.map((change) => ({
            id: change.id,
            cells: {
              when: <span className="tabular-nums">{utc(change)}</span>,
              what: (
                <Link href={`/admin/changes?page=${page}&change=${change.id}`} className={`${ROW_LINK_CLASS} block truncate`} title={change.counts}>
                  {change.status === "UNDONE" ? "Undone: " : ""}
                  {change.counts}
                </Link>
              ),
              by: <span className="block truncate">{change.userEmail ?? "unknown"}</span>,
            },
          }))}
        />
      )}
      {changes.length > 0 ? <Pager page={page} pages={pages} /> : null}
      <p>
        <TextLink href="/admin/import-rules">Import rules: the text an agent receives</TextLink>
      </p>
    </JobPage>
  );
}

export default function ChangesPage({ searchParams }: PageProps<"/admin/changes">) {
  const query = searchParams.then((p) => ({ page: positive(p.page), change: positive(p.change) }));
  return (
    <Suspense fallback={<RecordLoading />}>
      <Changes query={query} />
    </Suspense>
  );
}
