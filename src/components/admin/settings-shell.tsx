import type { ReactNode } from "react";
import { AdminShell } from "@/components/admin/admin-shell";
import { SettingsList } from "@/components/admin/settings-list";
import { Message } from "@/components/admin/ui/components";

/**
 * A settings page (HSA-436): the admin panes with the list of settings on the left. A page that
 * got an error code from a form passes it with its messages, and the shell shows the message.
 */
export function SettingsShell({
  title,
  code,
  messages,
  children,
}: {
  title: string;
  code?: string;
  messages?: Record<string, string>;
  children: ReactNode;
}) {
  return (
    <AdminShell title={title} list={<SettingsList />}>
      {code ? <Message tone="error">{messages?.[code] ?? "Something went wrong."}</Message> : null}
      {children}
    </AdminShell>
  );
}
