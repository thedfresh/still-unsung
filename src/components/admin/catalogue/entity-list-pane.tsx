"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { useListVersion } from "@/components/admin/catalogue/list-changed";
import { CatalogueTabs } from "@/components/admin/catalogue/catalogue-tabs";
import { DeletedLine } from "@/components/admin/deleted-line";
import { listHref, Pager } from "@/components/admin/list-controls";
import { SAVE_BAR_ROOM } from "@/components/admin/save-bar";
import { SearchForm } from "@/components/admin/search-form";
import { ButtonLink, TextLink } from "@/components/admin/ui/components";
import { ROW_CLASS } from "@/components/admin/ui/styles";
import { ENTITY_CONFIGS, entityListParamsSchema, SORT_LABEL, sortsOf, type EntityKind, type ListPaneData } from "@/lib/entity-lists";
import { parseId } from "@/lib/ids";

/** The params that belong to the list. Every other param of the address is the record page's own (HSA-435). */
const LIST_PARAMS = ["q", "sort", "page", "type", "deleted"];

/**
 * The list pane of one catalogue kind (HSA-435): the tabs, the deleted line, "+ New", the search,
 * the rows and the pager. It lives in the kind's layout, so it stays while the user picks one row
 * after another: the search, the page and the scroll stay. It reads the search from the address
 * and reads the page from `/api/admin/list`, a GET that a newer read cancels. The old rows stay in
 * view while the new ones load. The list reads again after a save, a create or a delete, not on every row pick.
 */
export function EntityListPane({ kind }: { kind: EntityKind }) {
  const config = ENTITY_CONFIGS[kind];
  const base = `/admin/${kind}`;
  const pathname = usePathname();
  const params = useSearchParams();
  const query = entityListParamsSchema.parse(Object.fromEntries(params));
  const deletedParam = params.get("deleted");
  const deleted = deletedParam === null ? null : parseId(deletedParam);
  // The record page's own query (`?show=…&row=…`, `?new=1`, `?declare=1`): a search keeps it.
  const carry = Object.fromEntries([...params].filter(([name]) => !LIST_PARAMS.includes(name)));
  const [data, setData] = useState<ListPaneData | null>(null);
  const [failed, setFailed] = useState(false);

  const { q, sort, page, type } = query;
  const saves = useListVersion();
  useEffect(() => {
    const controller = new AbortController();
    const search = new URLSearchParams({ kind, q, sort, page: String(page), type });
    if (deleted !== null) search.set("deleted", String(deleted));
    fetch(`/api/admin/list?${search}`, { signal: controller.signal, cache: "no-store" })
      .then(async (response) => {
        if (!response.ok) throw new Error("The list did not load.");
        setData((await response.json()) as ListPaneData);
        setFailed(false);
      })
      .catch((err: unknown) => {
        // A read that a newer one replaced is not a failure.
        if (!(err instanceof DOMException && err.name === "AbortError")) setFailed(true);
      });
    return () => controller.abort();
  }, [kind, q, sort, page, type, deleted, saves]);

  const typeValue = data?.types?.value ?? type;
  const defaultType = data?.types?.defaultValue ?? "";
  const rowHref = (id: number) => listHref(`${base}/${id}`, { q, sort, page, type: typeValue }, "name", defaultType);
  const currentId = parseId(pathname.slice(base.length + 1));
  const noun = data?.total === 1 ? config.singular : config.plural.toLowerCase();

  // A record page has the save bar at the foot of the window, over this pane too: leave room under the pager.
  const barShows = currentId !== null || params.get("new") !== null;

  return (
    <div className={`flex flex-col gap-3 p-4 ${barShows ? SAVE_BAR_ROOM : ""}`}>
      <CatalogueTabs active={kind} />
      {data?.deleted ? <DeletedLine {...data.deleted} /> : null}
      <ButtonLink href={`${base}?new=1`} variant="primary" className="self-start">
        + New {config.newWord}
      </ButtonLink>
      <SearchForm
        action={pathname}
        storeAs={base}
        label={config.searchLabel}
        q={q}
        sort={sort}
        defaultSort="name"
        sortOptions={sortsOf(kind).map((value) => ({ value, label: SORT_LABEL[value] }))}
        carry={carry}
        filter={data?.types ? { name: "type", label: "Show", value: data.types.value, defaultValue: data.types.defaultValue, options: data.types.options } : undefined}
      />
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
            <ul className="flex flex-col gap-2">
              {data.rows.map((row) => (
                <li key={row.id} className={`${ROW_CLASS} ${row.stripe ?? ""} ${row.id === currentId ? "outline outline-2 outline-ink" : ""}`}>
                  <Link href={rowHref(row.id)} aria-current={row.id === currentId ? "page" : undefined} className="inline-flex min-h-11 items-center font-semibold text-gold-darker underline underline-offset-2 hover:text-ink">
                    {row.name}
                  </Link>
                  {row.detail ? <p className="text-small">{row.detail}</p> : null}
                  {row.shows !== null ? (
                    <p className="text-small">
                      {row.shows} {row.shows === 1 ? "show" : "shows"}
                    </p>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
          <Pager page={data.page} pageCount={data.pageCount} href={(next) => listHref(pathname, { q, sort, page: next, type: typeValue }, "name", defaultType, carry)} />
        </>
      )}
    </div>
  );
}
