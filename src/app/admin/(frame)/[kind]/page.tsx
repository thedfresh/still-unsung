import { notFound } from "next/navigation";
import { Suspense } from "react";
import { RecordLoading } from "@/components/admin/pane";
import { AdminShell, requireAdminPage } from "@/components/admin/admin-shell";
import { listHref, Pager } from "@/components/admin/list-controls";
import { NewRecordForm } from "@/components/admin/new-record-form";
import { SearchForm } from "@/components/admin/search-form";
import { recentEvidence } from "@/lib/data/changes/admin-save";
import { DeletedLine } from "@/components/admin/deleted-line";
import { TextLink } from "@/components/admin/ui/components";
import { deletedRecordLine } from "@/lib/data/records/delete-record";
import { parseId } from "@/lib/ids";
import { typeOfAdminPath } from "@/lib/record-links";
import { ROW_CLASS } from "@/components/admin/ui/styles";
import { listEntities, placeTypeOptions } from "@/lib/data/entity-lists";
import { DEFAULT_PLACE_TYPE, ENTITY_CONFIGS, entityKindOf, entityListParamsSchema, SORT_LABEL, SORTS } from "@/lib/entity-lists";

export const metadata = { title: "Records" };

const SORT_OPTIONS = SORTS.map((value) => ({ value, label: SORT_LABEL[value] }));

/** The line after a record's delete from its editor (HSA-402): what went, with its Undo. */
async function RecordDeletedLine({ type, changesetId }: { type: string; changesetId: number }) {
  const line = await deletedRecordLine(type, changesetId);
  return line ? <DeletedLine {...line} name={`the ${line.name}`} /> : null;
}

async function EntityListPage({ params, searchParams }: PageProps<"/admin/[kind]">) {
  // Sign-in first: nothing is read before this call.
  const user = await requireAdminPage();
  const kind = entityKindOf((await params).kind);
  if (!kind) notFound();
  const config = ENTITY_CONFIGS[kind];
  const path = `/admin/${kind}`;
  const query = entityListParamsSchema.parse(await searchParams);
  // Places: venues by default, with a choice of kind (HSA-185). Other lists have no filter.
  const typeOptions = kind === "places" ? await placeTypeOptions() : null;
  const known = (value: string) => typeOptions?.some((o) => o.value === value) ?? false;
  // Venues by default; if the kind list has no "venue" (an unseeded database), all places.
  const fallback = known(DEFAULT_PLACE_TYPE) ? DEFAULT_PLACE_TYPE : "all";
  const type = typeOptions ? (known(query.type) ? query.type : fallback) : "";
  const [list, recent] = await Promise.all([listEntities(kind, query.q, query.sort, query.page, type), recentEvidence(user.id)]);
  const typeLabel = typeOptions?.find((o) => o.value === type)?.label.toLowerCase();
  const raw = (await searchParams).deleted;
  const deletedId = typeof raw === "string" ? parseId(raw) : null;
  const recordType = typeOfAdminPath(kind);
  return (
    <AdminShell title={config.plural}>
      {deletedId !== null && recordType ? <RecordDeletedLine type={recordType} changesetId={deletedId} /> : null}
      {/* A record made before any show uses it (HSA-401). */}
      <NewRecordForm kind={config.newKind} word={config.newWord} editorPath={path} recent={recent} />
      <SearchForm
        action={path}
        label={config.searchLabel}
        q={query.q}
        sort={query.sort}
        defaultSort="name"
        sortOptions={SORT_OPTIONS}
        filter={typeOptions ? { name: "type", label: "Show", value: type, defaultValue: fallback, options: typeOptions } : undefined}
      />
      <p role="status">
        {list.total} {typeLabel && type !== "all" ? `${typeLabel}` : list.total === 1 ? config.singular : config.plural.toLowerCase()}. Page {list.page} of {list.pageCount}.
      </p>
      {list.rows.length === 0 ? (
        <p>No {config.singular} matches.</p>
      ) : (
        <ul className="flex flex-col gap-3">
          {list.rows.map((row) => (
            <li key={row.id} className={ROW_CLASS}>
              <TextLink href={`${path}/${row.id}`}>{row.name}</TextLink>
              {row.detail ? <p>{row.detail}</p> : null}
            </li>
          ))}
        </ul>
      )}
      <Pager page={list.page} pageCount={list.pageCount} href={(page) => listHref(path, { ...query, type, page }, "name", typeOptions ? fallback : "")} />
    </AdminShell>
  );
}

export default function Page(props: PageProps<"/admin/[kind]">) {
  return (
    <Suspense fallback={<RecordLoading />}>
      <EntityListPage {...props} />
    </Suspense>
  );
}
