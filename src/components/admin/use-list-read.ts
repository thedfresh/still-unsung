"use client";

import { useEffect, useState } from "react";
import { useListVersion } from "@/components/admin/catalogue/list-changed";

/**
 * The read of an admin list pane (HSA-435, HSA-439): one GET of `url`, cancelled when a newer
 * address replaces it. The old data stays in view while the new data loads. It reads again after a
 * save, a create or a delete, not on every row pick.
 */
export function useListRead<T>(url: string): { data: T | null; failed: boolean } {
  const [data, setData] = useState<T | null>(null);
  const [failed, setFailed] = useState(false);
  const saves = useListVersion();
  useEffect(() => {
    const controller = new AbortController();
    fetch(url, { signal: controller.signal, cache: "no-store" })
      .then(async (response) => {
        if (!response.ok) throw new Error("The list did not load.");
        setData((await response.json()) as T);
        setFailed(false);
      })
      .catch((err: unknown) => {
        // A read that a newer one replaced is not a failure.
        if (!(err instanceof DOMException && err.name === "AbortError")) setFailed(true);
      });
    return () => controller.abort();
  }, [url, saves]);
  return { data, failed };
}
