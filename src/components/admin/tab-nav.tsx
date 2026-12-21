import { AdminLink } from "@/components/admin/ui/admin-link";
import { TAB_CHIP_CLASS } from "@/components/admin/ui/styles";

export interface TabLink<Id extends string> {
  id: Id;
  label: string;
  href: string;
}

/**
 * The tabs of a job page (Changes, Settings), as chips beside its title (HSA-541). The open tab is
 * raised and has `aria-current`.
 */
export function TabNav<Id extends string>({ label, tabs, active }: { label: string; tabs: ReadonlyArray<TabLink<Id>>; active: Id | null }) {
  return (
    <nav aria-label={label}>
      <ul className="flex flex-wrap items-center gap-2">
        {tabs.map((tab) => (
          <li key={tab.id}>
            <AdminLink href={tab.href} aria-current={tab.id === active ? "page" : undefined} className={TAB_CHIP_CLASS}>
              {tab.label}
            </AdminLink>
          </li>
        ))}
      </ul>
    </nav>
  );
}
