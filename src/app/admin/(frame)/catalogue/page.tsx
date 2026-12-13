import { AdminForward } from "@/components/admin/admin-forward";

export const metadata = { title: "Admin" };

/** The Catalogue step is gone (HSA-502): `/admin/catalogue` opens the first catalogue index. */
export default function CataloguePage() {
  return <AdminForward from="/admin/catalogue" />;
}
