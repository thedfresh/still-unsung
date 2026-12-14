"use client";

import { useSearchParams } from "next/navigation";
import type { FilterChip } from "@/components/admin/index/filter-chips";
import { INDEX_AT, indexParams, recordFromIndexHref } from "@/lib/admin-index";
import { BAND_GROUP_LABELS, BAND_GROUPS, type BandGroup } from "@/lib/band-group";
import { groupThemeClass } from "@/lib/band-theme";
import { parseId } from "@/lib/ids";

/**
 * The address of an admin index with filter chips (HSA-530, HSA-531): the Shows index and the song
 * list. Every chip, the sort, the page and the row last opened (`at`) are in the address. These
 * build the addresses that the chips, the pager and the rows go to, so both indexes build them
 * one way.
 */
export interface IndexAddress {
  params: URLSearchParams;
  /** The row last opened, or null. */
  at: number | null;
  /** The index's own params for its list read: no `at`. */
  readParams: URLSearchParams;
  /** The index with one param set (or removed, with null), back on page 1. */
  withParam: (name: string, value: string | null) => string;
  /** The index at one page. */
  pageHref: (page: number) => string;
  /** The address of a record opened from the index. */
  rowHref: (id: number) => string;
  /** The params of `names` that are set: the chips that the search form sends again as they are. */
  kept: (names: readonly string[]) => Record<string, string>;
  /** A chip that sets a filter to "1", or clears it when on. */
  toggle: (name: string, label: string, on: boolean, tint: string) => FilterChip;
}

/** The address of the index at `index` (`/admin/shows`), from the page's search params. */
export function useIndexAddress(index: string): IndexAddress {
  const params = useSearchParams();
  const at = parseId(params.get(INDEX_AT) ?? "");
  const own = () => {
    const next = indexParams(index, params);
    next.delete(INDEX_AT);
    return next;
  };
  const hrefOf = (next: URLSearchParams) => {
    const text = next.toString();
    return text ? `${index}?${text}` : index;
  };
  const withParam = (name: string, value: string | null) => {
    const next = own();
    next.delete("page");
    if (value === null) next.delete(name);
    else next.set(name, value);
    return hrefOf(next);
  };
  return {
    params,
    at,
    readParams: own(),
    withParam,
    pageHref: (page) => {
      const next = own();
      if (page > 1) next.set("page", String(page));
      else next.delete("page");
      return hrefOf(next);
    },
    rowHref: (id) => recordFromIndexHref(`${index}/${id}`, index, params),
    kept: (names) => Object.fromEntries(names.flatMap((name) => (params.get(name) ? [[name, params.get(name)!]] : []))),
    toggle: (name, label, on, tint) => ({ kind: "toggle", key: name, label, on, href: withParam(name, on ? null : "1"), tint }),
  };
}

/**
 * The band chip (param `group`): a dashed choice of the band groups; the group in force in its
 * band's tint, with ✕. `word` turns a group's name into the chip's words ("Played by Comfort").
 */
export function bandGroupChip(address: IndexAddress, value: BandGroup | undefined, label: string, anyLabel: string, word: (name: string) => string = (name) => name): FilterChip {
  return {
    kind: "choice",
    key: "group",
    label,
    value: value ?? "",
    options: [{ value: "", label: anyLabel, href: address.withParam("group", null) }, ...BAND_GROUPS.map((group) => ({ value: group, label: word(BAND_GROUP_LABELS[group]), href: address.withParam("group", group) }))],
    tint: value ? `${groupThemeClass(value)} border-band-border bg-band-bg text-band-ink` : "",
    clearHref: address.withParam("group", null),
    dashed: true,
  };
}
