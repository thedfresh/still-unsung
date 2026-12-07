"use client";

import { useState } from "react";
import { Button } from "@/components/admin/ui/components";

/** What the status line says when the browser has no clipboard or refuses it. */
export const NOT_COPIED = "Not copied: select the text and copy it";

/**
 * Copy one value to the clipboard, and say in words that it did: `said` is "Copied", or what to
 * do when the browser refuses. A ⋯ menu's "Copy reference" uses it too (HSA-355). A page that is
 * not on https (or localhost) has no clipboard: it says so the same way.
 */
export function useCopy(): { said: string; copy: (value: string) => void } {
  const [said, setSaid] = useState("");
  const copy = (value: string) => {
    setSaid("");
    const refused = () => setSaid(NOT_COPIED);
    if (typeof navigator === "undefined" || !navigator.clipboard) return refused();
    void navigator.clipboard
      .writeText(value)
      .then(() => setSaid("Copied"))
      .catch(refused);
  };
  return { said, copy };
}

/** The live line after a ⋯ menu's copy: "Copied", or what to do when the browser refuses. Nothing while `said` is empty. */
export function CopiedStatus({ said }: { said: string }) {
  return said ? (
    <span role="status" className="text-small">
      {said}
    </span>
  ) : null;
}

/**
 * A button that copies one value to the clipboard, and says in words that it did. The status line
 * is a live region, so a screen reader hears "Copied" too. When the browser refuses, it says so.
 */
export function CopyButton({ value, label }: { value: string; label: string }) {
  const { said, copy } = useCopy();
  return (
    <span className="inline-flex items-center gap-2">
      <Button variant="quiet" aria-label={label} onClick={() => copy(value)}>
        Copy
      </Button>
      <span role="status" className="text-sm">
        {said}
      </span>
    </span>
  );
}
