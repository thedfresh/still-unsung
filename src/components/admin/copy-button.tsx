"use client";

import { useState } from "react";
import { Button } from "@/components/admin/ui/components";

/**
 * A button that copies one value to the clipboard, and says in words that it did. The status line
 * is a live region, so a screen reader hears "Copied" too. When the browser refuses, it says so.
 */
export function CopyButton({ value, label }: { value: string; label: string }) {
  const [said, setSaid] = useState("");
  return (
    <span className="inline-flex items-center gap-2">
      <Button
        variant="quiet"
        aria-label={label}
        onClick={() => {
          void navigator.clipboard
            .writeText(value)
            .then(() => setSaid("Copied"))
            .catch(() => setSaid("Not copied: select the text and copy it"));
        }}
      >
        Copy
      </Button>
      <span role="status" className="text-sm">
        {said}
      </span>
    </span>
  );
}
