"use client";

import { useActionState } from "react";
import { checkRulesAction, type RuleCheckState } from "@/app/admin/(frame)/rules/actions";
import { Button, Message } from "@/components/admin/ui/components";

const START: RuleCheckState = { lines: null, error: null, checkedAt: null };

/**
 * The save-rule check (HSA-438). It runs only when the admin presses the button: the page asks the
 * database nothing on load. The answer lives in this page's state, so a new visit starts blank.
 */
export function RuleCheck() {
  const [state, act, pending] = useActionState(checkRulesAction, START);
  const { lines } = state;
  return (
    <>
      <p>
        Every rule that a save enforces, run over the whole database, with the records that break it. Except for rules 2 and 8, which only this check covers, a save that touches a listed record is refused until the break is fixed.
      </p>
      <p>The check reads the whole database and can take a while. It runs only when you ask.</p>
      <form action={act}>
        <Button type="submit" variant="primary" busy={pending}>
          Check the rules now
        </Button>
      </form>
      {state.error ? <Message tone="error">{state.error}</Message> : null}
      {lines ? (
        <section aria-label="Result of the check" className="flex flex-col gap-3">
          <p>Checked at {state.checkedAt} UTC.</p>
          <ol className="flex flex-col gap-3">
            {lines.map((row) => (
              <li key={row.number} id={`rule-${row.number}`}>
                <p>
                  <strong>Rule {row.number}.</strong> {row.text} {row.breaks === null ? null : <strong>{row.count === 0 ? "No breaks." : `${row.count} breaks.`}</strong>}
                </p>
                {row.heldBy ? <p>Held by {row.heldBy}.</p> : null}
                {row.breaks && row.breaks.messages.length > 0 ? (
                  <ul className="list-disc pl-6">
                    {row.breaks.messages.map((message, index) => (
                      <li key={index}>{message}</li>
                    ))}
                    {row.breaks.more > 0 ? <li>… and {row.breaks.more} more.</li> : null}
                  </ul>
                ) : null}
              </li>
            ))}
          </ol>
        </section>
      ) : null}
    </>
  );
}
