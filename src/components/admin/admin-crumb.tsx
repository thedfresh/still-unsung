"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { adminJob, adminJobOf } from "@/lib/admin-nav";

/** The header's breadcrumb: the current job, then the page. The job is a link. */
export function AdminCrumb({ title }: { title: string }) {
  const id = adminJobOf(usePathname());
  const job = id ? adminJob(id) : null;
  const here = !job || title === job.label || title === "Admin";
  return (
    <nav aria-label="Breadcrumb" className="min-w-0">
      <ol className="flex min-w-0 items-center gap-2 text-small text-muted">
        <li className="shrink-0">
          {here ? (
            <span aria-current="page" className="font-semibold text-ink">
              {job ? job.label : title}
            </span>
          ) : (
            <Link href={job!.href} className="relative inline-flex h-9 items-center font-semibold text-body underline-offset-4 hover:text-gold-darker hover:underline after:absolute after:-inset-y-1 after:inset-x-0">
              {job!.label}
            </Link>
          )}
        </li>
        {here ? null : (
          <>
            <li aria-hidden className="shrink-0">
              ›
            </li>
            <li aria-current="page" className="min-w-0 truncate font-semibold text-ink">
              {title}
            </li>
          </>
        )}
      </ol>
    </nav>
  );
}
