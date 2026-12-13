"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { INDEX_LINK_CLASS, IndexRow, IndexTags, IndexTop, PUBLIC_OPTIONS, useScrollToRow } from "@/components/admin/index/index-parts";
import { listHref, Pager } from "@/components/admin/list-controls";
import { SearchForm } from "@/components/admin/search-form";
import { TextLink } from "@/components/admin/ui/components";
import { useListRead } from "@/components/admin/use-list-read";
import { INDEX_AT, recordFromIndexHref } from "@/lib/admin-index";
import { ENTITY_CONFIGS, entityListParamsSchema, SORT_LABEL, sortsOf, type EntityKind, type ListPaneData } from "@/lib/entity-lists";
import { parseId } from "@/lib/ids";

/**
 * The index of one catalogue kind (HSA-502), at the full width: the deleted line, "+ New", the
 * filter bar (search, the places' kind, Public, sort), then one line per record and the pager.
 * Every choice, the page and the row last opened (`at`) are in the address, so "Back to <list>" on
 * a record opens the index as it was. It reads its page from `/api/admin/list`, a GET that a newer
 * read cancels; the old rows stay in view while the new ones load.
 */
export function EntityIndex({ kind }: { kind: EntityKind }) {
  const config = ENTITY_CONFIGS[kind];
  const base = `/admin/${kind}`;
  const params = useSearchParams();
  const query = entityListParamsSchema.parse(Object.fromEntries(params));
  const deletedParam = params.get("deleted");
  const deleted = deletedParam === null ? null : parseId(deletedParam);
  const { q, sort, page, type, notPublic } = query;
  const search = new URLSearchParams({ kind, q, sort, page: String(page), type });
  if (notPublic) search.set("notPublic", notPublic);
  if (deleted !== null) search.set("deleted", String(deleted));
  const { data, failed } = useListRead<ListPaneData>(`/api/admin/list?${search}`);
  const at = parseId(params.get(INDEX_AT) ?? "");
  useScrollToRow(at, data !== null);

  const typeValue = data?.types?.value ?? type;
  const defaultType = data?.types?.defaultValue ?? "";
  const choices: Record<string, string> = notPublic ? { notPublic } : {};
  const rowHref = (id: number) => recordFromIndexHref(`${base}/${id}`, base, params);
  const noun = data?.total === 1 ? config.singular : config.plural.toLowerCase();

  return (
    <div className="flex flex-col gap-4">
      <IndexTop deleted={data?.deleted} newHref={`${base}?new=1`} newLabel={`+ New ${config.newWord}`}>
        <SearchForm
          action={base}
          label={config.searchLabel}
          q={q}
          sort={sort}
          defaultSort="name"
          sortOptions={sortsOf(kind).map((value) => ({ value, label: SORT_LABEL[value] }))}
          filter={data?.types ? { name: "type", label: "Show", value: data.types.value, defaultValue: data.types.defaultValue, options: data.types.options } : undefined}
          choices={[{ name: "notPublic", label: "Public", value: notPublic ?? "", options: PUBLIC_OPTIONS }]}
        />
      </IndexTop>
      {failed ? <p role="alert">The list did not load. Reload the page.</p> : null}
      {data === null ? (
        <p role="status">Loading…</p>
      ) : (
        <>
          <p role="status">
            {data.total} {noun}. Page {data.page} of {data.pageCount}.
          </p>
          {data.rows.length === 0 ? (
            <p>
              No {config.singular} matches.{" "}
              <TextLink href={`${base}?new=1${q ? `&name=${encodeURIComponent(q)}` : ""}`}>Make it as a new {config.newWord} instead</TextLink>
            </p>
          ) : (
            <ul className="flex flex-col border-t border-line">
              {data.rows.map((row) => (
                <IndexRow key={row.id} id={row.id} current={row.id === at} stripe={row.stripe}>
                  <Link href={rowHref(row.id)} className={`${INDEX_LINK_CLASS} min-w-0 flex-[1_1_14rem]`}>
                    {row.name}
                  </Link>
                  {row.detail ? <span className="min-w-0 flex-[2_1_16rem] text-small">{row.detail}</span> : null}
                  {row.shows !== null ? (
                    <span className="shrink-0 text-small text-muted">
                      {row.shows} {row.shows === 1 ? "show" : "shows"}
                    </span>
                  ) : null}
                  <IndexTags tags={row.tags} />
                </IndexRow>
              ))}
            </ul>
          )}
          <Pager page={data.page} pageCount={data.pageCount} href={(next) => listHref(base, { q, sort, page: next, type: typeValue }, "name", defaultType, choices)} />
        </>
      )}
    </div>
  );
}
