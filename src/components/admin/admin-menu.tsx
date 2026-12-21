"use client";

import { AdminLink } from "@/components/admin/ui/admin-link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { menuKeys } from "@/components/admin/ui/menu-keys";
import { useCloseOutside } from "@/components/admin/ui/use-close-outside";
import type { AdminJob } from "@/lib/admin-nav";

/** The count of what waits: open previews and kept drafts. Hidden at 0. */
function Badge({ count, testId }: { count: number; testId: string }) {
  if (count <= 0) return null;
  return (
    <span data-testid={testId} className="min-w-5 rounded-pill bg-gold px-1.5 text-center text-[0.75rem] font-bold leading-5 text-ink">
      <span aria-hidden>{count}</span>
      <span className="sr-only">{count} open previews and kept drafts</span>
    </span>
  );
}

/**
 * The small menu at the right end of the admin top bar (HSA-526): Settings and Changes, and who is
 * signed in. The Changes count shows on the menu button and on Changes inside it. The button is
 * raised like a current tab while the page belongs to one of its jobs. Keys: Enter, Space and ↓
 * open it; ↑ ↓ Home End move; Escape closes and returns to the button; Tab and a click outside close it.
 */
export function AdminMenu({ jobs, current, changesCount, account }: { jobs: readonly AdminJob[]; current: string | null; changesCount: number; account?: ReactNode }) {
  // The page the menu is open on. A tap on a link leaves it open until the new page is there, so the
  // link can show the loading bar; then it closes.
  const path = usePathname();
  const [openOn, setOpenOn] = useState<string | null>(null);
  if (openOn !== null && openOn !== path) setOpenOn(null);
  const open = openOn !== null && openOn === path;
  const setOpen = useCallback((next: boolean) => setOpenOn(next ? path : null), [path]);
  const wrap = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const menuId = useId();
  const entries = () => Array.from(wrap.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? []);
  const here = jobs.some((job) => job.id === current);

  useEffect(() => {
    if (open) entries()[0]?.focus();
  }, [open]);

  useCloseOutside(wrap, open, setOpen);

  function onButtonKey(event: KeyboardEvent<HTMLButtonElement>) {
    if (event.key !== "ArrowDown") return;
    event.preventDefault();
    setOpen(true);
  }

  return (
    <div ref={wrap} className="relative shrink-0">
      <button
        ref={button}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        onClick={() => setOpen(!open)}
        onKeyDown={onButtonKey}
        className={`flex h-10 items-center gap-1.5 rounded-button px-2.5 text-ink hover:bg-paper/60 ${here ? "bg-paper shadow-lift" : ""}`}
      >
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden>
          <path d="M4 7h10M18 7h2M4 17h2M10 17h10" />
          <circle cx="16" cy="7" r="2" />
          <circle cx="8" cy="17" r="2" />
        </svg>
        <span className="sr-only">Settings and Changes</span>
        <Badge count={changesCount} testId="changes-badge" />
      </button>
      {open ? (
        <div className="absolute right-0 z-40 mt-1 flex min-w-64 flex-col rounded-admin-card border border-ground-line bg-paper py-1 shadow-soft">
          <ul
            id={menuId}
            role="menu"
            aria-label="Settings and Changes"
            onKeyDown={(event) =>
              menuKeys(event, entries(), (toOpener) => {
                setOpen(false);
                if (toOpener) button.current?.focus();
              })
            }
          >
            {jobs.map((job) => (
              <li key={job.id} role="none">
                <AdminLink
                  href={job.href}
                  role="menuitem"
                  tabIndex={-1}
                  aria-current={job.id === current ? "page" : undefined}
                  onClick={job.href === path ? () => setOpen(false) : undefined}
                  className={`flex min-h-11 items-center justify-between gap-3 px-3 py-2 text-ink no-underline hover:bg-surface focus-visible:bg-surface ${job.id === current ? "font-semibold" : ""}`}
                >
                  {job.label}
                  {job.id === "changes" ? <Badge count={changesCount} testId="changes-badge-menu" /> : null}
                </AdminLink>
              </li>
            ))}
          </ul>
          {account ? <p className="mt-1 flex min-w-0 border-t border-hairline px-3 pb-1 pt-2 text-small text-ground-muted">{account}</p> : null}
        </div>
      ) : null}
    </div>
  );
}
