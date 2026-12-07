import { Suspense } from "react";
import { signOut } from "@/auth";
import { RecordLoading } from "@/components/admin/pane";
import { AdminShell, requireAdminPage } from "@/components/admin/admin-shell";
import { PasskeyButton } from "@/components/admin/passkey-button";
import { SettingsList } from "@/components/admin/settings-list";
import { Button, Message } from "@/components/admin/ui/components";

export const metadata = { title: "Your account" };

async function Account({ added }: { added: Promise<boolean> }) {
  // Sign-in first: nothing is read before this call.
  const user = await requireAdminPage();
  const passkeyAdded = await added;
  return (
    <AdminShell title="Your account" list={<SettingsList />}>
      {passkeyAdded ? <Message tone="success">The passkey is added. You can now sign in with it.</Message> : null}
      <p>Signed in as {user.email}.</p>
      <section aria-labelledby="passkey" className="flex max-w-md flex-col gap-3">
        <h2 id="passkey" className="text-xl font-semibold">
          Passkey
        </h2>
        <p>Add a passkey to this account. Then you can sign in without Google.</p>
        <PasskeyButton action="register" redirectTo="/admin/account?passkey=added">Add a passkey</PasskeyButton>
      </section>
      <form
        action={async () => {
          "use server";
          await signOut({ redirectTo: "/admin/sign-in" });
        }}
        className="flex flex-col gap-3"
      >
        <h2 className="text-xl font-semibold">Sign out</h2>
        <Button type="submit" className="self-start">
          Sign out
        </Button>
      </form>
    </AdminShell>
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
