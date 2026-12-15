import { Suspense } from "react";
import { RecordLoading } from "@/components/admin/pane";
import { requireAdminPage } from "@/components/admin/admin-shell";
import { IndexGrid, ROW_ABOVE_CLASS, type GridColumn } from "@/components/admin/index/index-grid";
import { JobCard } from "@/components/admin/job-page";
import { Button, Field } from "@/components/admin/ui/components";
import { SettingsShell } from "@/components/admin/settings-shell";
import { UserRemove } from "@/components/admin/user-remove";
import { INPUT_CLASS } from "@/components/admin/ui/styles";
import { listUsers } from "@/lib/data/users";
import { ROLES } from "@/lib/roles";
import { addUserAction, removeUserAction } from "./actions";

export const metadata = { title: "Users" };

const ERRORS: Record<string, string> = {
  invalid_input: "Check the email and the role.",
  conflict: "This email is taken, the user has recorded changes, or you tried to remove the last admin or yourself.",
  forbidden: "You do not have permission to do this.",
  unauthorized: "Sign in again.",
};

/** The users' columns (HSA-541): the email, the role, and Remove. */
const COLUMNS: readonly GridColumn[] = [
  { key: "email", label: "Email", width: "minmax(0px, 1fr)" },
  { key: "role", label: "Role", width: "8rem" },
  { key: "remove", label: "Remove", width: "5rem" },
];

async function Users({ error }: { error: Promise<string | undefined> }) {
  // Sign-in first: nothing is read before this call.
  await requireAdminPage();
  const code = await error;
  const users = await listUsers();
  return (
    <SettingsShell href="/admin/users" intro="Only these users can sign in. Sign-up is closed." code={code} messages={ERRORS}>
      <IndexGrid
        label="Users"
        columns={COLUMNS}
        current={null}
        // A user's place in the list is its row's id: the grid needs a number, and a user's ID is text.
        rows={users.map((user, at) => ({
          id: at,
          cells: {
            email: <span className="block truncate">{user.email}</span>,
            role: user.role,
            remove: (
              <span className={ROW_ABOVE_CLASS}>
                <UserRemove userId={user.id} email={user.email ?? "this user"} action={removeUserAction} />
              </span>
            ),
          },
        }))}
      />
      <JobCard id="add-user" title="Add a user">
        <form action={addUserAction} className="flex flex-wrap items-end gap-3">
          <Field label="Email">
            <input name="email" type="email" required autoComplete="off" className={INPUT_CLASS} />
          </Field>
          <Field label="Role">
            <select name="role" required className={INPUT_CLASS}>
              {ROLES.map((role) => (
                <option key={role} value={role}>
                  {role}
                </option>
              ))}
            </select>
          </Field>
          <Button type="submit" variant="primary">
            Add user
          </Button>
        </form>
      </JobCard>
    </SettingsShell>
  );
}

export default function UsersPage({ searchParams }: PageProps<"/admin/users">) {
  const error = searchParams.then((p) => (typeof p.error === "string" ? p.error : undefined));
  return (
    <Suspense fallback={<RecordLoading />}>
      <Users error={error} />
    </Suspense>
  );
}
