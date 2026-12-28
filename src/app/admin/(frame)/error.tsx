"use client";

import { ErrorPage } from "@/components/ui/error-page";

/** The error page of the admin: plain words in the admin frame, so one failing page does not blank the top bar (HSA-27). */
export default function AdminError({ error, retry }: { error: unknown; retry: () => void }) {
  return <ErrorPage error={error} retry={retry} />;
}
