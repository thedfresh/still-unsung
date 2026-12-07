import { Suspense } from "react";
import { signOut } from "@/auth";
import { RecordLoading } from "@/components/admin/pane";
import { AdminShell, requireAdminPage } from "@/components/admin/admin-shell";
import { PasskeyButton } from "@/components/admin/passkey-button";
import { SettingsList } from "@/components/admin/settings-list";
import { Button } from "@/components/admin/ui/components";

export const metadata = { title: "Your account" };

async function Account() {
  // Sign-in first: nothing is read before this call.
  const user = await requireAdminPage();
  return (
    <AdminShell title="Your account" list={<SettingsList />}>
      <p>Signed in as {user.email}.</p>
      <section aria-labelledby="passkey" className="flex max-w-md flex-col gap-3">
        <h2 id="passkey" className="text-xl font-semibold">
          Passkey
        </h2>
        <p>Add a passkey to this account. Then you can sign in without Google.</p>
        <PasskeyButton action="register">Add a passkey</PasskeyButton>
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

export default function AccountPage() {
  return (
    <Suspense fallback={<RecordLoading />}>
      <Account />
    </Suspense>
  );
}
