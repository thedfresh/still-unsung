import Link from "next/link";

export interface TabLink<Id extends string> {
  id: Id;
  label: string;
  href: string;
}

/** The tabs at the top of a list pane (the catalogue, HSA-435; the changes, HSA-438). The current tab has `aria-current`. */
export function TabNav<Id extends string>({ label, tabs, active }: { label: string; tabs: ReadonlyArray<TabLink<Id>>; active: Id }) {
  return (
    <nav aria-label={label} className="-mx-1 flex flex-wrap gap-1">
      {tabs.map((tab) => (
        <Link
          key={tab.id}
          href={tab.href}
          aria-current={tab.id === active ? "page" : undefined}
          className={`inline-flex min-h-11 items-center rounded-control px-3 text-small font-semibold ${
            tab.id === active ? "bg-ink text-paper" : "text-body hover:bg-paper hover:text-ink"
          }`}
        >
          {tab.label}
        </Link>
      ))}
    </nav>
  );
}
