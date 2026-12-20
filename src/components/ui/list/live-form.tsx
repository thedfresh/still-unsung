"use client";

import { useEffect, useRef, useState, useTransition, type ChangeEvent, type FormEvent, type ReactNode } from "react";
import Link from "next/link";
import { useAddressQuery, useReloadAt } from "@/components/ui/page-address";
import { BUTTON, LINK } from "@/components/ui/styles";
import { LIVE_WAIT_MS } from "./live-wait";

/** The query part of an address, without the "?". */
function queryOf(href: string): string {
  const at = href.indexOf("?");
  return at < 0 ? "" : href.slice(at + 1);
}

/**
 * A list's form that filters the list as you type (HSA-406). Every change goes to the address
 * (`useReloadAt`, so typing adds no step for the Back button), and the list is the page the
 * address names. `toHref` gives that address from the form's fields. A text box waits for a pause;
 * a select or a check box applies at once. Enter applies at once too. With no JavaScript the form
 * is a plain GET form, so every view is still an address. On the plain public server (an island,
 * HSA-611) there is no client router: each change is a full page load.
 *
 * When the address changes by another way (a link, Back), `key` changes, and the form mounts again
 * with the fields of that address: a box never shows a search that the list does not hold.
 */
export function useLiveForm(toHref: (data: FormData, form: HTMLFormElement) => string, onApplied?: (href: string) => void) {
  const reloadAt = useReloadAt();
  const query = useAddressQuery().toString();
  const [pending, startTransition] = useTransition();
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  /** The queries this form put in the address. */
  const [sent, setSent] = useState<string[]>([]);
  const [seen, setSeen] = useState(query);
  const [key, setKey] = useState(0);

  useEffect(() => () => clearTimeout(timer.current), []);

  if (query !== seen) {
    setSeen(query);
    if (!sent.includes(query)) setKey((n) => n + 1);
  }

  /** Go to the address of the form's fields, on page 1. A newer navigation replaces an older one. */
  function apply(form: HTMLFormElement) {
    clearTimeout(timer.current);
    const href = toHref(new FormData(form), form);
    setSent((list) => [...list, queryOf(href)]);
    onApplied?.(href);
    startTransition(() => reloadAt(href));
  }

  function onChange(event: ChangeEvent<HTMLFormElement>) {
    const form = event.currentTarget;
    const target = event.target;
    const typed = target instanceof HTMLInputElement && (target.type === "search" || target.type === "text");
    clearTimeout(timer.current);
    if (typed) timer.current = setTimeout(() => apply(form), LIVE_WAIT_MS);
    else apply(form);
  }

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    apply(event.currentTarget);
  }

  return { key, pending, apply, onChange, onSubmit };
}

/** The address of a list with the form's non-empty fields. A select left on its first option (its default) is left out. */
function plainHref(path: string, data: FormData, form: HTMLFormElement): string {
  const query = new URLSearchParams();
  for (const [name, value] of data) {
    if (typeof value !== "string" || value === "") continue;
    const field = form.elements.namedItem(name);
    if (field instanceof HTMLSelectElement && field.options[0]?.value === value) continue;
    query.append(name, value);
  }
  const text = query.toString();
  return text ? `${path}?${text}` : path;
}

/**
 * The form of a public list: a search, a sort and filters. The list filters as you type. Without
 * JavaScript, a Search button (`submit`) sends the form. `action` is the list's path.
 */
export function LiveForm({ action, label, submit, className, children }: { action: string; label: string; submit: string; className?: string; children: ReactNode }) {
  const live = useLiveForm((data, form) => plainHref(action, data, form));
  // Any field in the address means a filter is on: "Reset all filters" goes to the plain list.
  const filtered = useAddressQuery().toString() !== "";
  return (
    <form
      key={live.key}
      action={action}
      method="get"
      role="search"
      aria-label={label}
      aria-busy={live.pending || undefined}
      className={className ?? "flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-end"}
      onChange={live.onChange}
      onSubmit={live.onSubmit}
    >
      {children}
      {filtered && (
        <Link href={action} scroll={false} className={`${LINK} self-start py-2 text-small sm:self-end`}>
          Reset all filters
        </Link>
      )}
      <noscript>
        <button type="submit" className={BUTTON}>
          {submit}
        </button>
      </noscript>
    </form>
  );
}
