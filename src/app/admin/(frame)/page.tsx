import { AdminForward } from "@/components/admin/admin-forward";

export const metadata = { title: "Admin" };

/** Home is gone (HSA-502): `/admin` opens Shows. */
export default function AdminHomePage() {
  return <AdminForward from="/admin" />;
}
