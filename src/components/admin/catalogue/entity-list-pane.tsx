"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { readListPaneAction, type ListPaneData } from "@/app/admin/(frame)/[kind]/list-action";
import { CatalogueTabs } from "@/components/admin/catalogue/catalogue-tabs";
import { DeletedLine } from "@/components/admin/deleted-line";
import { listHref, Pager } from "@/components/admin/list-controls";
import { SearchForm } from "@/components/admin/search-form";
import { ButtonLink, TextLink } from "@/components/admin/ui/components";
import { ROW_CLASS } from "@/components/admin/ui/styles";
import { ENTITY_CONFIGS, entityListParamsSchema, SORT_LABEL, sortsOf, type EntityKind } from "@/lib/entity-lists";
import { parseId } from "@/lib/ids";

/**
 * The list pane of one catalogue kind (HSA-435): the tabs, the deleted line, "+ New", the search,
 * the rows and the pager. It lives in the kind's layout, so it stays while the user picks one row
 * after another: the search, the page and the scroll stay. It reads the search from the address
 * and asks the server for the page. The old rows stay in view while the new ones load.
 */
export function EntityListPane({ kind }: { kind: EntityKind }) {
  const config = ENTITY_CONFIGS[kind];
  const base = `/admin/${kind}`;
  const pathname = usePathname();
  const params = useSearchParams();
  const query = entityListParamsSchema.parse(Object.fromEntries(params));
  const deletedParam = params.get("deleted");
  const deleted = deletedParam === null ? null : parseId(deletedParam);
  const adding = params.get("new") === "1";
  const [data, setData] = useState<ListPaneData | null>(null);
  const [failed, setFailed] = useState(false);

  const { q, sort, page, type } = query;
  useEffect(() => {
    let current = true;
    void readListPaneAction({ kind, q, sort, page, type, deleted }).then((result) => {
      if (!current) return;
      setFailed(!result.ok);
      if (result.ok) setData(result.data);
    });
    return () => {
      current = false;
    };
    // The path is a dependency on purpose: after a save the user picks a row, and the list reads again.
  }, [kind, q, sort, page, type, deleted, pathname]);

  const typeValue = data?.types?.value ?? type;
  const defaultType = data?.types?.defaultValue ?? "";
  const rowHref = (id: number) => listHref(`${base}/${id}`, { q, sort, page, type: typeValue }, "name", defaultType);
  const currentId = parseId(pathname.slice(base.length + 1));
  const noun = data?.total === 1 ? config.singular : config.plural.toLowerCase();

  return (
    <div className="flex flex-col gap-3 p-4">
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
        hidden={adding ? { new: "1" } : undefined}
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
          <Pager page={data.page} pageCount={data.pageCount} href={(next) => listHref(pathname, { q, sort, page: next, type: typeValue }, "name", defaultType)} />
        </>
      )}
    </div>
  );
}
