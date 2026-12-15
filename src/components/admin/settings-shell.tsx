import type { ReactNode } from "react";
import { JobPage } from "@/components/admin/job-page";

/**
 * A settings page (HSA-436, HSA-541): the Settings title with its pages as chips, then the page's
 * cards. A page that got an error code from a form passes it with its messages, and the shell
 * shows the message. `href` is the page's own address: its chip is the open one.
 */
export function SettingsShell({ href, intro, code, messages, children }: { href: string; intro?: ReactNode; code?: string; messages?: Record<string, string>; children: ReactNode }) {
  return (
    <JobPage job="settings" active={href} title="Settings" intro={intro} error={code ? (messages?.[code] ?? "Something went wrong.") : null}>
      {children}
    </JobPage>
  );
}
