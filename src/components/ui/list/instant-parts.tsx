"use client";

import Link from "next/link";
import { useSearchParams, type ReadonlyURLSearchParams } from "next/navigation";
import { Fragment } from "react";
import { BUTTON, CONTROL, FIELD, MUTED_SMALL_LINK, PILL, SMALL_LINK } from "@/components/ui/styles";
import { UncertainMark } from "@/components/ui/uncertain-mark";
import { INSTANT_SORT_WORDS } from "@/lib/data/wording/lists";
import { stateOf, type InstantCell, type InstantColumn, type InstantGroup, type InstantState, type InstantTab, type SortDir } from "@/lib/lists/instant";

/** A text box whose value the server filters on (a name it must look up): it reloads the list. */
export interface ServerField {
  name: string;
  label: string;
  hint?: string;
}

/** The tabs above an instant table: the address parameter, the group's label and the tabs ("" is All). */
export interface TabSet {
  param: string;
  label: string;
  options: InstantTab[];
}

/**
 * One cell: text or a number, or pieces (a link, words for a screen reader) joined by ", ". A link
 * does not prefetch: a whole list in view would fetch hundreds of pages, and a filter would fetch
 * more as rows come back into view.
 */
export function Cell({ cell, muted = false }: { cell: InstantCell; muted?: boolean }) {
  if (typeof cell !== "object") return <>{cell}</>;
  return (
    <>
      {cell.map((part, i) => (
        <Fragment key={i}>
          {i > 0 && ", "}
          {part.href ? (
            <Link href={part.href} prefetch={false} className={muted ? MUTED_SMALL_LINK : SMALL_LINK}>
              {part.text}
              {part.sr && <span className="sr-only">{part.sr}</span>}
            </Link>
          ) : (
            part.text
          )}
          <UncertainMark doubt={part.doubt} />
          {part.pill && <span className={`ml-1.5 ${PILL}`}>{part.pill}</span>}
        </Fragment>
      ))}
    </>
  );
}

/** The state the address holds now: what the table shows when it mounts (a link, a reload, Back). */
export function useAddressState(columns: readonly InstantColumn[], defaults: { sort: string; dir: SortDir }, tabParam: string, tabs: readonly string[]): InstantState {
  const params = useSearchParams();
  const dir = params.get("dir");
  const sort = params.get("sort");
  return stateOf({ q: params.get("q") ?? "", sort: sort ?? defaults.sort, dir: dir === "asc" || dir === "desc" ? dir : sort ? "" : defaults.dir, tab: params.get(tabParam) ?? "" }, columns, defaults.sort, tabs);
}

/** The text boxes the server filters on. Typing reloads the list after a pause (`onType`). */
export function ServerFields({ id, fields, values, onType }: { id: string; fields: readonly ServerField[]; values: ReadonlyURLSearchParams; onType: (form: HTMLFormElement | null) => void }) {
  return (
    <div className="flex flex-wrap items-start gap-x-4 gap-y-2">
      {fields.map((field) => (
        <div key={field.name} className={FIELD}>
          <label htmlFor={`${id}-${field.name}`}>{field.label}</label>
          <input
            id={`${id}-${field.name}`}
            type="search"
            name={field.name}
            defaultValue={values.get(field.name) ?? ""}
            maxLength={100}
            aria-describedby={field.hint ? `${id}-${field.name}-hint` : undefined}
            onChange={(event) => onType(event.currentTarget.form)}
            className={CONTROL}
          />
          {field.hint && (
            <span id={`${id}-${field.name}-hint`} className="text-small font-normal text-body">
              {field.hint}
            </span>
          )}
        </div>
      ))}
    </div>
  );
}

/** The tabs: links to each view, so they work with no JavaScript, that switch in the page. */
export function Tabs({ form, tabs, current, hrefOf, onPick }: { form: string; tabs: TabSet; current: string; hrefOf: (tab: string) => string; onPick: (tab: string) => void }) {
  return (
    <nav aria-label={tabs.label}>
      <ul role="list" className="flex flex-wrap gap-x-4 text-small">
        {tabs.options.map((tab) => {
          const on = current === tab.value;
          return (
            <li key={tab.value}>
              <a
                href={hrefOf(tab.value)}
                aria-current={on ? "true" : undefined}
                onClick={(event) => {
                  event.preventDefault();
                  onPick(tab.value);
                }}
                className={`inline-flex min-h-11 items-center ${on ? "font-semibold text-ink no-underline" : "text-gold-darker underline"}`}
              >
                {tab.label}
              </a>
            </li>
          );
        })}
      </ul>
      {current && <input type="hidden" form={form} name={tabs.param} value={current} />}
    </nav>
  );
}

/** With no JavaScript the heading buttons do nothing: a sort select, an order select and a button stand in for them. */
export function NoScriptSort({ id, columns, state }: { id: string; columns: readonly InstantColumn[]; state: InstantState }) {
  return (
    <noscript>
      <div className="flex flex-wrap items-end gap-x-4 gap-y-2">
        <div className={FIELD}>
          <label htmlFor={`${id}-sort`}>{INSTANT_SORT_WORDS.sortBy}</label>
          <select id={`${id}-sort`} name="sort" defaultValue={state.sort} className={CONTROL}>
            {columns
              .filter((column) => column.firstDir)
              .map((column) => (
                <option key={column.key} value={column.key}>
                  {column.label}
                </option>
              ))}
          </select>
        </div>
        <div className={FIELD}>
          <label htmlFor={`${id}-dir`}>{INSTANT_SORT_WORDS.order}</label>
          <select id={`${id}-dir`} name="dir" defaultValue={state.dir} className={CONTROL}>
            <option value="asc">{INSTANT_SORT_WORDS.up}</option>
            <option value="desc">{INSTANT_SORT_WORDS.down}</option>
          </select>
        </div>
        <button type="submit" className={BUTTON}>
          {INSTANT_SORT_WORDS.submit}
        </button>
      </div>
    </noscript>
  );
}

/** The groups above the table (HSA-489), such as the countries of the place list: each a link with its note. */
export function Groups({ id, heading, intro, groups }: { id: string; heading: string; intro?: string; groups: readonly InstantGroup[] }) {
  return (
    <section aria-labelledby={id} className="flex flex-col gap-2">
      <h2 id={id} className="text-lead font-semibold text-band-ink">
        {heading}
      </h2>
      {intro && <p className="text-small text-body">{intro}</p>}
      <ul role="list" className="flex flex-wrap gap-x-6 gap-y-2">
        {groups.map((group) => (
          <li key={group.key} className="flex items-baseline gap-2">
            <span className="font-medium text-ink">
              <Cell cell={group.cell} />
            </span>
            <span className="text-small text-body">{group.note}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
