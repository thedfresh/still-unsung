import Link from "next/link";

/**
 * The parts of the main menu that the Next.js menu (`SiteNav`, a client component) and the plain
 * public server's menu (`PlainNav`, no script) share: the look of the menu button, the menu icon,
 * the list of links, and which link is the page you are on.
 */

/** A menu item: the address and its words. */
export type NavItem = { href: string; label: string };

/** The menu item of the page you are on: its own address, or a page under it. */
export function isCurrent(href: string, pathname: string): boolean {
  return pathname === href || pathname.startsWith(`${href}/`);
}

/** The `<nav>`: on the right on a phone, after the logo from 1024 px. */
export const NAV_CLASS = "ml-auto lg:ml-0";

/** The menu button: shown below 1024 px only. */
export const MENU_BUTTON_CLASS = "flex min-h-11 min-w-11 items-center justify-center rounded-control text-body hover:bg-sand lg:hidden";

/**
 * The list of links (`id="main-menu"`): a panel under the header on a phone, a row from 1024 px.
 * `shown` is the class that shows or hides it below 1024 px. The links are plain words with no
 * box: the page you are on has a gold rule under its word, and a pointer draws a pale one. In the plain server, `Link` is a plain `<a href>`.
 */
export function MenuList({ items, pathname, shown }: { items: readonly NavItem[]; pathname: string; shown: string }) {
  return (
    <ul
      id="main-menu"
      className={`${shown} absolute inset-x-0 top-full flex-col border-b border-tan bg-cream px-5 pb-3 pt-1 shadow-raised lg:static lg:flex lg:flex-row lg:gap-6 lg:border-0 lg:bg-transparent lg:p-0 lg:shadow-none`}
    >
      {items.map((item) => {
        const current = isCurrent(item.href, pathname);
        return (
          <li key={item.href} className="border-b border-sand last:border-b-0 lg:border-0">
            <Link
              href={item.href}
              aria-current={current ? "page" : undefined}
              className={`group flex min-h-11 items-center text-lead font-medium hover:text-gold-darker lg:min-h-9 lg:text-base ${
                current ? "text-gold-darker" : "text-body"
              }`}
            >
              <span className={`border-b-2 py-0.5 ${current ? "border-gold" : "border-transparent group-hover:border-tan"}`}>{item.label}</span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

/** The menu button's face: the word "Menu" for a screen reader, and three lines. */
export function MenuIcon() {
  return (
    <>
      <span className="sr-only">Menu</span>
      <svg aria-hidden="true" viewBox="0 0 24 24" className="size-6" fill="none" stroke="currentColor">
        <path d="M3 6h18M3 12h18M3 18h18" strokeWidth="2" strokeLinecap="round" />
      </svg>
    </>
  );
}
