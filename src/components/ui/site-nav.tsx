"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useRef, useState } from "react";

type NavItem = { href: string; label: string };

/** The menu item of the page you are on: its own address, or a page under it. */
export function isCurrent(href: string, pathname: string): boolean {
  return pathname === href || pathname.startsWith(`${href}/`);
}

/**
 * The main navigation. From 1024 px up it is a row of links in the cream header; the link of the
 * page you are on has a gold underline. Below, the links sit behind a menu button and open as a
 * panel under the header. The button works by keyboard: Enter or Space opens it, Escape closes it
 * and puts focus back on the button. A closed menu is hidden, so its links leave the tab order.
 */
export function SiteNav({ items }: { items: readonly NavItem[] }) {
  const pathname = usePathname();
  // The menu is open for the page it was opened on, so a new page closes it.
  const [openOn, setOpenOn] = useState<string | null>(null);
  const open = openOn === pathname;
  const setOpen = (value: boolean) => setOpenOn(value ? pathname : null);
  const button = useRef<HTMLButtonElement>(null);

  return (
    <nav
      aria-label="Main"
      className="ml-auto lg:ml-0"
      onKeyDown={(event) => {
        if (event.key === "Escape" && open) {
          setOpen(false);
          button.current?.focus();
        }
      }}
    >
      <button
        ref={button}
        type="button"
        aria-expanded={open}
        aria-controls="main-menu"
        onClick={() => setOpen(!open)}
        className="flex min-h-11 min-w-11 items-center justify-center rounded-control text-body hover:bg-sand lg:hidden"
      >
        <span className="sr-only">Menu</span>
        <svg aria-hidden="true" viewBox="0 0 24 24" className="size-6" fill="none" stroke="currentColor">
          <path d="M3 6h18M3 12h18M3 18h18" strokeWidth="2" strokeLinecap="round" />
        </svg>
      </button>
      <ul
        id="main-menu"
        className={`${open ? "flex" : "hidden"} absolute inset-x-0 top-full flex-col border-b border-tan bg-cream px-5 pb-3 pt-1 shadow-raised lg:static lg:flex lg:flex-row lg:gap-1 lg:border-0 lg:bg-transparent lg:p-0 lg:shadow-none`}
      >
        {items.map((item) => {
          const current = isCurrent(item.href, pathname);
          return (
            <li key={item.href} className="border-b border-sand last:border-b-0 lg:border-0">
              <Link
                href={item.href}
                aria-current={current ? "page" : undefined}
                className={`flex min-h-11 items-center text-lead font-medium hover:bg-sand lg:min-h-9 lg:rounded-control lg:px-2.5 lg:text-base ${
                  current ? "text-gold-darker shadow-[inset_0_-2px_0_var(--color-gold)]" : "text-body"
                }`}
              >
                {item.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
