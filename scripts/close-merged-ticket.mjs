// Moves a merged pull request's ticket to Done (HSA-514).
//
// This runs from .github/workflows/close-merged-ticket.yml when a pull request is merged into
// any branch. It replaces a Jira Automation rule, because the Jira plan allows only a few automation
// actions a month and the Ready trigger needs them.
//
// Rules:
//   - The ticket is the first HSA-<n> in the pull request's title. Other keys stay open.
//   - A title with no key, or a ticket already Done, changes nothing.
//
// It calls Jira through the Atlassian MCP server (scripts/jira-mcp.mjs says why), signed in as
// the Jira user Claude.
//
// Needs: JIRA_EMAIL, JIRA_TOKEN, PR_TITLE. Optional: JIRA_SITE, MCP_URL, DRY_RUN=true (check, but
// do not move).
import { connectJira, payload, stopRun as stop } from "./jira-mcp.mjs";

const { JIRA_EMAIL, JIRA_TOKEN, PR_TITLE = "", JIRA_SITE = "dfresh.atlassian.net", MCP_URL, DRY_RUN = "" } = process.env;

const ticket = PR_TITLE.match(/\bHSA-\d+\b/)?.[0];
if (!ticket) {
  console.log("The pull request title names no ticket. Nothing to move.");
  process.exit(0);
}
for (const [name, value] of Object.entries({ JIRA_EMAIL, JIRA_TOKEN })) {
  if (!value) stop(`close-merged-ticket: ${name} is not set`);
}

try {
  const tool = await connectJira({ email: JIRA_EMAIL, token: JIRA_TOKEN, url: MCP_URL });
  const status = async () =>
    payload(await tool("getJiraIssue", { cloudId: JIRA_SITE, issueIdOrKey: ticket, fields: ["status"] })).fields?.status
      ?.name;

  const before = await status();
  if (before === "Done") {
    console.log(`${ticket} is already Done. Nothing to move.`);
    process.exit(0);
  }
  if (DRY_RUN === "true") {
    console.log(`Dry run. Would move ${ticket} from ${before ?? "unknown"} to Done.`);
    process.exit(0);
  }

  await tool("transitionJiraIssue", { cloudId: JIRA_SITE, issueIdOrKey: ticket, targetStatus: { name: "Done" } });
  const after = await status();
  if (after !== "Done") stop(`close-merged-ticket: ${ticket} did not move to Done (it is ${after ?? "unknown"}).`);
  console.log(`${ticket} moved from ${before ?? "unknown"} to Done.`);
} catch (error) {
  stop(`close-merged-ticket: ${error.message}`);
}
