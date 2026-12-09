/**
 * The server setting that lets an agent token apply its own preview (HSA-457). Off unless the
 * environment says `AGENT_SELF_APPLY=true`. Staging turns it on for rehearsals; prod keeps it
 * off, so the user applies each agent preview in the admin. A change to the setting needs a
 * restart, not a code change. The one place that reads it.
 */
export function agentSelfApplyOn(): boolean {
  return process.env.AGENT_SELF_APPLY === "true";
}

/** The refusal a token gets from apply_changes while the setting is off. */
export const SELF_APPLY_OFF_MESSAGE =
  "This server does not let an agent apply its own preview. Show the preview to the user and ask them to apply it in the admin, in the pending changes, by its number.";
