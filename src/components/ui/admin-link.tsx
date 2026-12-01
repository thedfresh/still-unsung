import Link from "next/link";
import { getCurrentUser } from "@/lib/current-user";

/** The "Admin" link (A6.9). It shows only for a signed-in admin. It reads the session, so it needs a request. */
export async function AdminLink() {
  const user = await getCurrentUser();
  if (user?.role !== "ADMIN") return null;
  return (
    <Link href="/admin" className="inline-flex min-h-6 items-center text-small font-medium text-ink hover:text-gold-darker">
      Admin
    </Link>
  );
}
