"use client";

import { ErrorPage } from "@/components/ui/error-page";

/** The error page of the public site: plain words in the site frame (`ErrorPage`). */
export default function PublicError({ error, retry }: { error: unknown; retry: () => void }) {
  return <ErrorPage error={error} retry={retry} />;
}
