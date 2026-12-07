"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ADMIN_NAV } from "@/lib/admin-nav";

/** The list beside every settings page (HSA-436): one link for each page of the Settings job. */
export function SettingsList() {
  const path = usePathname();
  return (
    <nav aria-label="Settings" className="flex flex-col py-2">
      <ul className="flex flex-col">
        {ADMIN_NAV.filter((item) => item.job === "settings").map((item) => {
          const here = path === item.href;
          return (
            <li key={item.href}>
              <Link
                href={item.href}
                aria-current={here ? "page" : undefined}
                className={`relative flex min-h-11 items-center px-4 text-body no-underline hover:bg-paper focus-visible:outline-offset-[-3px] ${here ? "bg-paper font-semibold text-ink" : ""}`}
              >
                {here ? <span aria-hidden className="absolute inset-y-0 left-0 w-1 bg-gold" /> : null}
                {item.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
