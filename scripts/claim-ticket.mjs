// Claims the run's ticket: moves it from Ready to In Progress as soon as the run starts (HSA-166).
//
// This runs as an early step of the ticket job in .github/workflows/claude-agent.yml, before the
// app setup and before Claude starts, so a ticket being worked never still shows Ready.
//
// Rules:
//   - It claims the ticket only if it is Ready and assigned to the Jira user it signs in as (Claude).
//   - Any other status or assignee stops the run with a clear message: nothing else is changed.
//
// It calls Jira through the Atlassian MCP server (scripts/jira-mcp.mjs says why).
//
// Needs: JIRA_EMAIL, JIRA_TOKEN, TICKET. Optional: JIRA_SITE, MCP_URL, DRY_RUN=true (check, but do
// not move).
import { connectJira, payload } from "./jira-mcp.mjs";

const { JIRA_EMAIL, JIRA_TOKEN, TICKET, JIRA_SITE = "dfresh.atlassian.net", MCP_URL, DRY_RUN = "" } = process.env;

const stop = (message) => {
  console.log(`::error::${message}`);
  process.exit(1);
};

for (const [name, value] of Object.entries({ JIRA_EMAIL, JIRA_TOKEN, TICKET })) {
  if (!value) stop(`claim-ticket: ${name} is not set`);
}
if (!/^HSA-\d+$/.test(TICKET)) stop(`claim-ticket: not a valid Jira key: '${TICKET}'`);

try {
  const tool = await connectJira({ email: JIRA_EMAIL, token: JIRA_TOKEN, url: MCP_URL });

  const myId = payload(await tool("atlassianUserInfo", {}))?.accountId;
  if (!myId) stop("claim-ticket: could not read the signed-in Jira user.");

  // The "evidence" view includes the assignee's account ID; the default view leaves it out.
  const issue = payload(
    await tool("getJiraIssue", { cloudId: JIRA_SITE, issueIdOrKey: TICKET, fields: ["status", "assignee"], view: "evidence" }),
  );
  const status = issue.fields?.status?.name ?? "(none)";
  const assignee = issue.fields?.assignee;

  if (assignee?.accountId !== myId) {
    stop(`${TICKET} is assigned to ${assignee?.displayName ?? "nobody"}, not to the agent. The run stops.`);
  }
  if (status !== "Ready") stop(`${TICKET} is ${status}, not Ready. Only a Ready ticket starts a run. The run stops.`);

  if (DRY_RUN === "true") {
    console.log(`Dry run. Would move ${TICKET} from Ready to In Progress.`);
    process.exit(0);
  }

  await tool("transitionJiraIssue", { cloudId: JIRA_SITE, issueIdOrKey: TICKET, transitionName: "In Progress" });
  const now = payload(await tool("getJiraIssue", { cloudId: JIRA_SITE, issueIdOrKey: TICKET, fields: ["status"] })).fields?.status?.name;
  if (now !== "In Progress") stop(`claim-ticket: ${TICKET} did not move to In Progress (it is ${now ?? "unknown"}).`);
  console.log(`${TICKET} moved from Ready to In Progress.`);
} catch (error) {
  stop(`claim-ticket: ${error.message}`);
}
