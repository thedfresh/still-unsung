import { Suspense } from "react";
import { RecordLoading } from "@/components/admin/pane";
import { JobCard } from "@/components/admin/job-page";
import { SettingsShell } from "@/components/admin/settings-shell";
import { DesignGallery } from "@/components/admin/design-gallery";

export const metadata = { title: "Design" };

export default function DesignPage() {
  return (
    <Suspense fallback={<RecordLoading />}>
      <SettingsShell href="/admin/design">
        <JobCard id="design" title="Design">
          <DesignGallery />
        </JobCard>
      </SettingsShell>
    </Suspense>
  );
}
