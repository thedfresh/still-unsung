"use client";

import Link, { useLinkStatus } from "next/link";
import type { ComponentProps } from "react";
import { LoadingBar } from "./loading-bar";

/** The loading bar while the link's page is on its way. */
function PendingBar() {
  return useLinkStatus().pending ? <LoadingBar /> : null;
}

/**
 * The one link of the admin. It never loads its page before the tap: Next.js by default loads the
 * page of every link in view, and an admin page is a full read on the server, so a list of shows
 * read every show in view while the tapped one waited. From the tap until the page answers, the
 * loading bar shows. Never import `next/link` in the admin (lint).
 */
export function AdminLink({ children, ...rest }: Omit<ComponentProps<typeof Link>, "prefetch">) {
  return (
    <Link {...rest} prefetch={false}>
      {children}
      <PendingBar />
    </Link>
  );
}
