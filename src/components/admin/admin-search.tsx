"use client";

import { useRouter } from "next/navigation";
import { useId, useState, type FormEvent } from "react";
import { adminSearchAction } from "@/app/admin/picker-action";
import { ClearSearch } from "@/components/admin/index/index-parts";
import { searchData } from "@/components/admin/ui/recent-picks";
import { useSuggestions, type ComboOption } from "@/components/ui/combobox";
import { SearchField } from "@/components/ui/search-field";
import type { AdminSearchGroup, AdminSearchItem } from "@/lib/data/search/admin";

/** The matches of a text, in one flat list in group order: each with its group heading. */
function rowsOf(groups: AdminSearchGroup[]): (AdminSearchItem & { heading: string })[] {
  return groups.flatMap((group) => group.items.map((item) => ({ ...item, heading: group.heading })));
}

async function search(text: string): Promise<AdminSearchGroup[]> {
  return searchData(await adminSearchAction({ q: text }));
}

/**
 * The search box of the admin top bar (HSA-526): it finds records of every kind by name, and the
 * shows of a typed date. The matches show under the box, grouped by kind; each opens its admin
 * page. Enter opens the active match, or the first one when none is active.
 */
export function AdminSearch() {
  const id = useId();
  const router = useRouter();
  const [text, setText] = useState("");
  // One answer per pause in typing; the signal is not passed on (a Server Action cannot be cancelled).
  const { items, problem } = useSuggestions(text, async (q) => [await search(q)]);
  const rows = items ? rowsOf(items[0]) : null;
  const options: ComboOption[] | null = rows ? rows.map((row) => ({ key: row.href, label: row.label, detail: row.detail ?? undefined, group: row.heading })) : null;

  function open(href: string) {
    setText("");
    router.push(href);
  }

  // Enter with no active match: open the first match. A quick Enter asks for the matches itself.
  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (text.trim() === "") return;
    const first = rows ? rows[0] : rowsOf(await search(text))[0];
    if (first) open(first.href);
  }

  /** Empty the box (the × or Escape, HSA-548); the focus stays in it. */
  function clear() {
    setText("");
    document.getElementById(id)?.focus();
  }

  return (
    <form
      role="search"
      aria-label="Archive"
      className="w-full split:w-64"
      onSubmit={onSubmit}
      onKeyDown={(event) => {
        if (event.key === "Escape" && text !== "") clear();
      }}
    >
      <SearchField
        after={text !== "" ? <ClearSearch onClear={clear} className="absolute top-1 right-1" /> : null}
        id={id}
        text={text}
        setText={setText}
        options={options}
        listLabel="Matches"
        emptyText="Nothing matches. Type a name, or a date such as 1978-05-23."
        problem={problem}
        onSelect={(option) => open(option.key)}
        placeholder="Search the archive"
        inputClassName="h-9 w-full min-w-0 rounded-button border border-field-line bg-panel pl-9 pr-9 text-small text-ink placeholder:text-ground-muted [&::-webkit-search-cancel-button]:hidden"
        iconClassName="left-3 top-2.5 size-4 text-ground-muted"
      />
    </form>
  );
}
