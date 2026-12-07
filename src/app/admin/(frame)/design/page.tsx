import { Suspense } from "react";
import { RecordLoading } from "@/components/admin/pane";
import { AdminShell } from "@/components/admin/admin-shell";
import { SettingsList } from "@/components/admin/settings-list";
import { DesignGallery } from "@/components/admin/design-gallery";

export default function DesignPage() {
  return (
    <Suspense fallback={<RecordLoading />}>
      <AdminShell title="Design" list={<SettingsList />}>
        <DesignGallery />
      </AdminShell>
    </Suspense>
  );
}
