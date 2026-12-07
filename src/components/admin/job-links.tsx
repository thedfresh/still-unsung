import { TextLink } from "@/components/admin/ui/components";
import { ROW_CLASS } from "@/components/admin/ui/styles";
import { ADMIN_NAV, type AdminNavItem } from "@/lib/admin-nav";

/** The pages of one job, each with its purpose. The job pages and the admin home show it. */
export function JobLinks({ job, extra = [] }: { job: AdminNavItem["job"]; extra?: readonly AdminNavItem[] }) {
  return (
    <ul className="flex flex-col gap-3">
      {[...ADMIN_NAV.filter((item) => item.job === job), ...extra].map((item) => (
        <li key={item.href} className={ROW_CLASS}>
          <TextLink href={item.href}>{item.label}</TextLink>
          <p>{item.purpose}</p>
        </li>
      ))}
    </ul>
  );
}
