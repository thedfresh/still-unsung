// Claims the run's ticket: moves it from Ready to In Progress as soon as the run starts (HSA-166).
//
// This runs as an early step of the ticket job in .github/workflows/claude-agent.yml, before the
// app setup and before Claude starts, so a ticket being worked never still shows Ready.
//
// Rules:
//   - It claims the ticket only if it is Ready and assigned to the Jira user it signs in as (Claude).
//   - Any other status or assignee stops the run with a clear message: nothing else is changed.
//
// It calls the Atlassian MCP server, the same server and login as Claude's own Jira tools. The
// Claude token is an MCP token: Jira's REST API does not accept it (it answers 401, or treats the
// call as anonymous).
//
// Needs: JIRA_EMAIL, JIRA_TOKEN, TICKET. Optional: JIRA_SITE, MCP_URL, DRY_RUN=true (check, but do
// not move).
const {
  JIRA_EMAIL,
  JIRA_TOKEN,
  TICKET,
  JIRA_SITE = "dfresh.atlassian.net",
  MCP_URL = "https://mcp.atlassian.com/v2/mcp",
  DRY_RUN = "",
} = process.env;

for (const [name, value] of Object.entries({ JIRA_EMAIL, JIRA_TOKEN, TICKET })) {
  if (!value) {
    console.error(`claim-ticket: ${name} is not set`);
    process.exit(1);
  }
}
if (!/^HSA-\d+$/.test(TICKET)) {
  console.error(`claim-ticket: not a valid Jira key: '${TICKET}'`);
  process.exit(1);
}

const clean = (value) => value.trim().replace(/^["']|["']$/g, "").replace(/[\r\n ]/g, "");
const auth = `Basic ${Buffer.from(`${clean(JIRA_EMAIL)}:${clean(JIRA_TOKEN)}`).toString("base64")}`;

const stop = (message) => {
  console.log(`::error::${message}`);
  process.exit(1);
};

let session = null;
let nextId = 1;

/** One JSON-RPC message to the MCP server. The answer comes as JSON or as an event stream. */
async function rpc(method, params, notification = false) {
  const message = { jsonrpc: "2.0", method, params, ...(notification ? {} : { id: nextId++ }) };
  const response = await fetch(MCP_URL, {
    method: "POST",
    headers: {
      Authorization: auth,
      "Content-Type": "application/json",
      Accept: "application/json, text/event-stream",
      ...(session ? { "Mcp-Session-Id": session } : {}),
    },
    body: JSON.stringify(message),
  });
  if (!response.ok) stop(`claim-ticket: Jira MCP ${method} failed: ${response.status} ${await response.text()}`);
  session = response.headers.get("mcp-session-id") ?? session;
  if (notification) return null;
  const text = await response.text();
  const json = (response.headers.get("content-type") ?? "").includes("text/event-stream")
    ? text
        .split("\n")
        .filter((line) => line.startsWith("data:"))
        .map((line) => JSON.parse(line.slice(5)))
        .find((m) => m.id === message.id)
    : JSON.parse(text);
  if (!json) stop(`claim-ticket: Jira MCP ${method} gave no answer.`);
  if (json.error) stop(`claim-ticket: Jira MCP ${method} failed: ${JSON.stringify(json.error)}`);
  return json.result;
}

/** Call one Jira tool and return its answer as an object. */
async function tool(name, args) {
  const result = await rpc("tools/call", { name, arguments: args });
  const text = (result.content ?? []).map((part) => part.text ?? "").join("");
  if (result.isError) stop(`claim-ticket: ${name} failed: ${text.slice(0, 500)}`);
  try {
    return JSON.parse(text);
  } catch {
    stop(`claim-ticket: ${name} did not answer in JSON: ${text.slice(0, 300)}`);
  }
}

await rpc("initialize", {
  protocolVersion: "2025-06-18",
  capabilities: {},
  clientInfo: { name: "still-unsung-claim-ticket", version: "1" },
});
await rpc("notifications/initialized", {}, true);

const me = await tool("atlassianUserInfo", {});
// The "evidence" view includes the assignee's account ID; the default view leaves it out.
const found = await tool("getJiraIssue", { cloudId: JIRA_SITE, issueIdOrKey: TICKET, fields: ["status", "assignee"], view: "evidence" });
const issue = found.data ?? found.issues?.nodes?.[0] ?? found;
const status = issue.fields?.status?.name ?? "(none)";
const assignee = issue.fields?.assignee;
const myId = me.data?.accountId ?? me.accountId ?? me.account_id;

if (!myId) stop(`claim-ticket: could not read the signed-in Jira user.`);
if (assignee?.accountId !== myId) {
  stop(`${TICKET} is assigned to ${assignee?.displayName ?? "nobody"}, not to the agent. The run stops.`);
}
if (status !== "Ready") stop(`${TICKET} is ${status}, not Ready. Only a Ready ticket starts a run. The run stops.`);

if (DRY_RUN === "true") {
  console.log(`Dry run. Would move ${TICKET} from Ready to In Progress.`);
  process.exit(0);
}

await tool("transitionJiraIssue", { cloudId: JIRA_SITE, issueIdOrKey: TICKET, transitionName: "In Progress" });
const check = await tool("getJiraIssue", { cloudId: JIRA_SITE, issueIdOrKey: TICKET, fields: ["status"] });
const now = (check.data ?? check.issues?.nodes?.[0] ?? check).fields?.status?.name;
if (now !== "In Progress") stop(`claim-ticket: ${TICKET} did not move to In Progress (it is ${now ?? "unknown"}).`);
console.log(`${TICKET} moved from Ready to In Progress.`);
