import { Suspense } from "react";
import { RecordLoading } from "@/components/admin/pane";
import { requireAdminPage } from "@/components/admin/admin-shell";
import { IndexGrid, ROW_ABOVE_CLASS, type GridColumn } from "@/components/admin/index/index-grid";
import { JobCard } from "@/components/admin/job-page";
import { SettingsShell } from "@/components/admin/settings-shell";
import { TokenForm } from "@/components/admin/token-form";
import { Badge, Button } from "@/components/admin/ui/components";
import { listAgentTokens } from "@/lib/data/agent-tokens";
import { listUsers } from "@/lib/data/users";
import { createTokenAction, revokeTokenAction } from "./actions";

export const metadata = { title: "Agent tokens" };

const ERRORS: Record<string, string> = {
  not_found: "That token does not exist.",
  forbidden: "You do not have permission to do this.",
  unauthorized: "Sign in again.",
};

function formatDate(date: Date | null): string {
  return date ? date.toISOString().slice(0, 16).replace("T", " ") + " UTC" : "never";
}

/** The tokens' columns (HSA-541): the label, the agent user, when it was last used, and Revoke. */
const COLUMNS: readonly GridColumn[] = [
  { key: "label", label: "Label", width: "minmax(0px, 1fr)" },
  { key: "user", label: "Agent user", width: "minmax(0px, 1fr)" },
  { key: "used", label: "Last used", width: "11rem" },
  { key: "status", label: "Status", width: "8rem" },
];

async function Tokens({ error }: { error: Promise<string | undefined> }) {
  // Sign-in first: nothing is read before this call.
  await requireAdminPage();
  const code = await error;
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
}

export default function TokensPage({ searchParams }: PageProps<"/admin/tokens">) {
  const error = searchParams.then((p) => (typeof p.error === "string" ? p.error : undefined));
  return (
    <Suspense fallback={<RecordLoading />}>
      <Tokens error={error} />
    </Suspense>
  );
}
