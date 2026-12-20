"use client";

import { usePathname } from "next/navigation";
import { useRef, useState } from "react";
import { isCurrent, MENU_BUTTON_CLASS, MenuIcon, MenuList, NAV_CLASS, type NavItem } from "@/components/ui/site-nav-parts";

export { isCurrent };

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
      className={NAV_CLASS}
      onKeyDown={(event) => {
        if (event.key === "Escape" && open) {
          setOpen(false);
          button.current?.focus();
        }
      }}
    >
      <button ref={button} type="button" aria-expanded={open} aria-controls="main-menu" onClick={() => setOpen(!open)} className={MENU_BUTTON_CLASS}>
        <MenuIcon />
      </button>
      <MenuList items={items} pathname={pathname} shown={open ? "flex" : "hidden"} />
    </nav>
  );
}
