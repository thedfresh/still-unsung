// Checks an agent's pull request description before scripts/open-pr.mjs opens the PR.
// Every PR names the shared modules it used or created (docs/CONVENTIONS.md, principle 2), on a
// line that starts "Shared modules used or created:" (bold allowed) and is not empty, e.g.
// "Shared modules used or created: none" or "Shared modules used or created: src/lib/order/".

export const SHARED_MODULES_LINE = "Shared modules used or created:";

const LINE = /^\s*(?:[-*]\s+)?(?:\*\*)?Shared modules used or created:(?:\*\*)?[ \t]*(\S.*)$/m;

/** Returns null when the description is fine, or the reason to refuse it. */
export function checkPrBody(body) {
  const match = LINE.exec(body ?? "");
  if (!match || match[1].replace(/\*/g, "").trim() === "") {
    return (
      `The PR description has no "${SHARED_MODULES_LINE}" line. Add one line that starts with ` +
      `"${SHARED_MODULES_LINE}" and names each shared module the change used or created, ` +
      `or says "none" (docs/CONVENTIONS.md, principle 2).`
    );
  }
  return null;
}
