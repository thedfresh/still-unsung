"use client";

import { useEffect, useLayoutEffect, useState } from "react";
import { PickList, type PickOption } from "@/components/ui/list/instant-parts";
import { pickFind, pickLabel, type FilterBar, type PickKey } from "@/lib/shows/link-filters";
import { SHOW_PICK_WORDS } from "@/lib/shows/show-list";
import { PillPanel } from "./pill-panels";

/** What a picker shows while its names load, when they fail, and when they came. */
type Names = { state: "loading" } | { state: "failed" } | { state: "ready"; options: PickOption[] };

/**
 * The panel of one picker of a filter row (HSA-679): Band or player, Place (Venue in a town's row, `bar`) or Song. It asks the
 * server for its names when it opens (`href`, `pickOptionsHref`), each with the shows it leaves
 * among every other filter, so no page carries the names. The list is the pick lists' own
 * (`PickList`, the Songs and Places bars): it narrows as the reader types. A pick is a link to the
 * list with that name (`onPick`). When the picked name, or every name, leaves no show, the panel says so.
 */
export function PickerPanel({ id, bar, pick, href, picked, sheet, onPick, onDone }: { id: string; bar: FilterBar; pick: PickKey; href: string; picked: string | null; sheet: string | null; onPick: (value: string) => void; onDone: () => void }) {
  const [names, setNames] = useState<{ href: string; names: Names }>({ href, names: { state: "loading" } });
  useEffect(() => {
    const stop = new AbortController();
    fetch(href, { signal: stop.signal, headers: { Accept: "application/json" } })
      .then((response) => (response.ok ? (response.json() as Promise<PickOption[]>) : Promise.reject(new Error(String(response.status)))))
      .then((options) => setNames({ href, names: { state: "ready", options } }))
      .catch(() => {
        if (!stop.signal.aborted) setNames({ href, names: { state: "failed" } });
      });
    return () => stop.abort();
  }, [href]);
  // The names came: the search box takes the focus, so the list shows at once, as on Songs and
  // Places. Not when the reader has moved the focus out of the panel. A layout effect: the
  // focus moves in the same step as the box appears.
  const ready = names.href === href && names.names.state === "ready";
  useLayoutEffect(() => {
    const active = document.activeElement;
    if (ready && (active === document.body || document.getElementById(id)?.contains(active))) document.getElementById(`${id}-${pick}`)?.focus();
  }, [ready, id, pick]);
  const now: Names = names.href === href ? names.names : { state: "loading" };
  const label = pickLabel(pick, bar);
  // An old address's text can name several records: no option is it, and its shows are in the list.
  const empty = now.state === "ready" && (now.options.length === 0 || now.options.find((option) => option.value === picked)?.count === 0);
  return (
    <PillPanel id={id} label={label} sheet={sheet} onDone={onDone}>
      {empty && (
        <p role="status" className="text-small text-ink">
          {SHOW_PICK_WORDS.noShow}
        </p>
      )}
      {now.state === "ready" ? (
        <PickList id={`${id}-${pick}`} field={{ name: pick, label, find: pickFind(pick, now.options.length, bar), options: now.options }} onPick={onPick} />
      ) : (
        <p role="status" className="text-small text-body">
          {now.state === "loading" ? SHOW_PICK_WORDS.loading : SHOW_PICK_WORDS.failed}
        </p>
      )}
    </PillPanel>
  );
}
