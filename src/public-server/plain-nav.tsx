import { MENU_BUTTON_CLASS, MenuIcon, MenuList, NAV_CLASS, type NavItem } from "@/components/ui/site-nav-parts";

/** The id of the box that opens the menu on a phone. */
const MENU_SWITCH = "main-menu-open";

/**
 * The main menu of the plain public server: the look of `SiteNav`, with no script. From 1024 px it
 * is a row of links. Below, the menu button is the label of a hidden checkbox, and the list shows
 * while the box is ticked, so a tap, Enter or Space opens and closes it. (A `<details>` cannot
 * show its list as a row on a wide screen while it is closed.)
 */
export function PlainNav({ items, pathname }: { items: readonly NavItem[]; pathname: string }) {
  return (
    <nav aria-label="Main" className={NAV_CLASS}>
      <input type="checkbox" id={MENU_SWITCH} aria-controls="main-menu" className="peer sr-only" />
      <label htmlFor={MENU_SWITCH} className={`${MENU_BUTTON_CLASS} cursor-pointer peer-focus-visible:outline-2 peer-focus-visible:outline-gold-darker`}>
        <MenuIcon />
      </label>
      <MenuList items={items} pathname={pathname} shown="hidden peer-checked:flex" />
    </nav>
  );
}
