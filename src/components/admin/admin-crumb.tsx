"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useFrameHeading } from "@/components/admin/admin-frame-context";
import { HIT } from "@/components/admin/ui/styles";
import { adminJob, adminJobOf } from "@/lib/admin-nav";

/** The header’s breadcrumb: the current job, then the page title, which the page sets. The job is a link. */
export function AdminCrumb() {
  const title = useFrameHeading().title ?? "";
  const pathname = usePathname();
  const id = adminJobOf(pathname);
  const job = id ? adminJob(id) : null;
  // On the job's own index the crumb is the job alone, whatever the page calls itself ("Songs", not "Songs › Works").
  const here = !job || !title || title === job.label || pathname === job.href;
  return (
    <nav aria-label="Breadcrumb" className="min-w-0">
      <ol className="flex min-w-0 items-center gap-2 text-small text-ground-muted">
        <li className="shrink-0">
          {here ? (
            <span aria-current="page" className="font-semibold text-ink">
              {job ? job.label : title}
            </span>
          ) : (
            <Link href={job!.href} className={`${HIT} inline-flex h-9 items-center font-semibold text-body underline-offset-4 hover:text-gold-darker hover:underline`}>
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
