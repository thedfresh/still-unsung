import { IndexGrid, ROW_ABOVE_CLASS, type GridColumn } from "@/components/admin/index/index-grid";
import { JobCard, jobPage } from "@/components/admin/job-page";
import { SettingsShell } from "@/components/admin/settings-shell";
import { TokenForm } from "@/components/admin/token-form";
import { Badge, Button } from "@/components/admin/ui/components";
import { listAgentTokens } from "@/lib/data/agent-tokens";
import { listUsers } from "@/lib/data/users";
import { utcMinute } from "@/lib/dates/utc-minute";
import { createTokenAction, revokeTokenAction } from "./actions";

export const metadata = { title: "Agent tokens" };

const ERRORS: Record<string, string> = {
  not_found: "That token does not exist.",
  forbidden: "You do not have permission to do this.",
  unauthorized: "Sign in again.",
};

const formatDate = (date: Date | null): string => (date ? utcMinute(date) : "never");

/** The tokens' columns (HSA-541): the label, the agent user, when it was last used, and Revoke. */
const COLUMNS: readonly GridColumn[] = [
  { key: "label", label: "Label", width: "minmax(0px, 1fr)" },
  { key: "user", label: "Agent user", width: "minmax(0px, 1fr)" },
  { key: "used", label: "Last used", width: "11rem" },
  { key: "status", label: "Status", width: "8rem" },
];

export default jobPage(async function Tokens({ searchParams }: PageProps<"/admin/tokens">) {
  const { error } = await searchParams;
  const code = typeof error === "string" ? error : undefined;
  const [tokens, users] = await Promise.all([listAgentTokens(), listUsers()]);
  const agents = users.filter((user) => user.role === "AGENT").map(({ id, email }) => ({ id, email }));
  return (
    <SettingsShell href="/admin/tokens" intro="An agent signs in with a token. A token acts as its agent user and never as an admin." code={code} messages={ERRORS}>
      <JobCard id="make-token" title="Make a token">
        <TokenForm action={createTokenAction} agents={agents} />
      </JobCard>
      {tokens.length === 0 ? (
        <p>No tokens yet.</p>
      ) : (
        <IndexGrid
          label="Tokens"
          columns={COLUMNS}
          current={null}
          // A token's place in the list is its row's id: the grid needs a number, and a token's ID is text.
          rows={tokens.map((token, at) => ({
            id: at,
            cells: {
              label: <span className="block truncate">{token.label}</span>,
              user: <span className="block truncate">{token.userEmail}</span>,
              used: <span className="tabular-nums">{formatDate(token.lastUsedAt)}</span>,
              status: token.revokedAt ? (
                <Badge tone="warning">Revoked</Badge>
              ) : (
                <form action={revokeTokenAction} className={ROW_ABOVE_CLASS}>
                  <input type="hidden" name="tokenId" value={token.id} />
                  <Button type="submit" variant="danger" className="min-h-9">
                    Revoke<span className="sr-only"> {token.label}</span>
                  </Button>
                </form>
              ),
            },
          }))}
        />
      )}
    </SettingsShell>
  );
});
