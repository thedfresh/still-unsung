import { Suspense } from "react";
import { signOut } from "@/auth";
import { RecordLoading } from "@/components/admin/pane";
import { requireAdminPage } from "@/components/admin/admin-shell";
import { JobCard } from "@/components/admin/job-page";
import { PasskeyButton } from "@/components/admin/passkey-button";
import { SettingsShell } from "@/components/admin/settings-shell";
import { Button, Message } from "@/components/admin/ui/components";

export const metadata = { title: "Your account" };

async function Account({ added }: { added: Promise<boolean> }) {
  // Sign-in first: nothing is read before this call.
  const user = await requireAdminPage();
  const passkeyAdded = await added;
  return (
    <SettingsShell href="/admin/account" intro={`Signed in as ${user.email}.`}>
      {passkeyAdded ? <Message tone="success">The passkey is added. You can now sign in with it.</Message> : null}
      <div className="grid items-start gap-3 lg:grid-cols-2">
        <JobCard id="passkey" title="Passkey">
          <p>Add a passkey to this account. Then you can sign in without Google.</p>
          <PasskeyButton action="register" redirectTo="/admin/account?passkey=added">Add a passkey</PasskeyButton>
        </JobCard>
        <JobCard id="sign-out" title="Sign out">
          <form
            action={async () => {
              "use server";
              await signOut({ redirectTo: "/admin/sign-in" });
            }}
          >
            <Button type="submit">Sign out</Button>
          </form>
        </JobCard>
      </div>
    </SettingsShell>
  );
}

export default function AccountPage({ searchParams }: PageProps<"/admin/account">) {
  const added = searchParams.then((p) => p.passkey === "added");
  return (
    <Suspense fallback={<RecordLoading />}>
      <Account added={added} />
    </Suspense>
  );
}
