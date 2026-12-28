"use client";

import Link from "next/link";
import { useAddressQuery, type AddressQuery } from "@/components/ui/page-address";
import { Fragment, useMemo, useState } from "react";
import { Combobox, type ComboOption } from "@/components/ui/combobox";
import { BUTTON, CONTROL, FIELD, LIST_HEADING, MUTED_SMALL_LINK, PILL, SMALL_LINK } from "@/components/ui/styles";
import { UncertainMark } from "@/components/ui/uncertain-mark";
import { INSTANT_SORT_WORDS, PICK_WORDS } from "@/lib/data/wording/lists";
import { holdsSearch, searchKey, stateOf, type InstantCell, type InstantColumn, type InstantGroup, type InstantPhonePart, type InstantState, type InstantTab, type SortDir } from "@/lib/lists/instant";

/** A filter the server applies: a pill that picks one name from a list (user, 2026-12-23). The address holds the name's `value`. */
export interface PickField {
  name: string;
  label: string;
  /** The words in the panel's search box, such as "Find a singer". */
  find: string;
  options: readonly PickOption[];
}

/** One name of a pick list: its value in the address, the name, and the heading of its group. */
export interface PickOption {
  value: string;
  label: string;
  group?: string;
}

/** The choices of an instant table's first pill, such as who wrote a song: the address parameter, the pill's label and the choices ("" is All). */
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

/**
 * A row's second line under 640 px: its pieces one after another (dates, a town, separators).
 * A piece's `lead` is read by a screen reader only, so each date says what it is; a separator is
 * silent. No labels show.
 */
export function PhoneLine({ line, muted = false }: { line: InstantPhonePart[]; muted?: boolean }) {
  return (
    <span className="text-body">
      {line.map((part, i) => (
        <Fragment key={i}>
          {part.sep ? (
            <span aria-hidden="true">{part.text}</span>
          ) : (
            <>
              {part.lead && <span className="sr-only">{part.lead} </span>}
              {part.href ? (
                <Link href={part.href} prefetch={false} className={muted ? MUTED_SMALL_LINK : SMALL_LINK}>
                  {part.text}
                  {part.sr && <span className="sr-only">{part.sr}</span>}
                </Link>
              ) : (
                part.text
              )}
              <UncertainMark doubt={part.doubt} />
            </>
          )}
        </Fragment>
      ))}
    </span>
  );
}

/** The state the address holds now: what the table shows when it mounts (a link, a reload, Back). */
export function useAddressState(columns: readonly InstantColumn[], defaults: { sort: string; dir: SortDir }, tabParam: string, tabs: readonly string[]): InstantState {
  const params = useAddressQuery();
  const dir = params.get("dir");
  const sort = params.get("sort");
  return stateOf({ q: params.get("q") ?? "", sort: sort ?? defaults.sort, dir: dir === "asc" || dir === "desc" ? dir : sort ? "" : defaults.dir, tab: params.get(tabParam) ?? "" }, columns, defaults.sort, tabs);
}

/** The choices of the first pill: one applies at once, and the panel stays open until Done, as on the show list. */
export function TabChoices({ name, tabs, current, onPick }: { name: string; tabs: TabSet; current: string; onPick: (tab: string) => void }) {
  return (
    <fieldset className="flex flex-col">
      <legend className="sr-only">{tabs.label}</legend>
      {tabs.options.map((tab) => (
        <label key={tab.value} className="flex min-h-11 cursor-pointer items-center gap-3 rounded-control px-2 text-ink hover:bg-sand sm:min-h-10">
          <input type="radio" name={name} checked={current === tab.value} onChange={() => onPick(tab.value)} className="size-4 shrink-0 accent-gold-darker" />
          <span className={current === tab.value ? "font-semibold" : ""}>{tab.label}</span>
        </label>
      ))}
    </fieldset>
  );
}

/**
 * The body of a pick pill's panel: the shared `Combobox` over the pill's names. The whole list
 * shows at once and narrows as you type; a click, a tap or Enter picks one name. The box keeps the
 * height of an open list, so the list stays inside the panel and a phone's sheet.
 */
export function PickList({ id, field, onPick }: { id: string; field: PickField; onPick: (value: string) => void }) {
  const [text, setText] = useState("");
  const keys = useMemo(() => field.options.map((option) => searchKey([option.label])), [field.options]);
  const options: ComboOption[] = field.options.filter((_, i) => holdsSearch(keys[i], text)).map((option) => ({ key: option.value, label: option.label, group: option.group }));
  return (
    <div className="h-[23.5rem]">
      <label htmlFor={id} className="sr-only">
        {field.find}
      </label>
      <Combobox id={id} value={text} onValueChange={setText} options={options} onSelect={(option) => onPick(option.key)} listLabel={field.label} listWhenEmpty emptyText={PICK_WORDS.none} placeholder={field.find} inputClassName={`${CONTROL} w-full`} />
    </div>
  );
}

/**
 * With no JavaScript the pills and the heading buttons do nothing: a select for each pill, a sort
 * select, an order select and a button stand in for them, in the list's plain GET form.
 */
export function NoScriptForm({ id, columns, state, tabs, picks, values }: { id: string; columns: readonly InstantColumn[]; state: InstantState; tabs?: TabSet; picks: readonly PickField[]; values?: AddressQuery }) {
  return (
    <noscript>
      <div className="flex flex-wrap items-end gap-x-4 gap-y-2">
        {tabs && (
          <div className={FIELD}>
            <label htmlFor={`${id}-${tabs.param}`}>{tabs.label}</label>
            <select id={`${id}-${tabs.param}`} name={tabs.param} defaultValue={state.tab} className={CONTROL}>
              {tabs.options.map((tab) => (
                <option key={tab.value} value={tab.value}>
                  {tab.label}
                </option>
              ))}
            </select>
          </div>
        )}
        {picks.map((field) => (
          <div key={field.name} className={FIELD}>
            <label htmlFor={`${id}-${field.name}`}>{field.label}</label>
            <select id={`${id}-${field.name}`} name={field.name} defaultValue={values?.get(field.name) ?? ""} className={CONTROL}>
              <option value="">{INSTANT_SORT_WORDS.any}</option>
              {field.options.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>
        ))}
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
      <h2 id={id} className={LIST_HEADING}>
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
