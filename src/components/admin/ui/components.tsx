import { AdminLink } from "@/components/admin/ui/admin-link";
import type { ButtonHTMLAttributes, ComponentProps, ReactNode } from "react";
import {
  BADGE_CLASS,
  BUTTON_CLASS,
  type BadgeTone,
  type ButtonVariant,
  ERROR_CLASS,
  FIELD_CLASS,
  HINT_CLASS,
  LABEL_CLASS,
  LINK_CLASS,
  MESSAGE_CLASS,
  type MessageTone,
} from "@/components/admin/ui/styles";

function join(...parts: Array<string | undefined | false>): string {
  return parts.filter(Boolean).join(" ");
}

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant;
  /** Shows the busy state: the button stays in place and ignores clicks. */
  busy?: boolean;
};

/** A button: primary, secondary, quiet or danger, with disabled and busy states. */
export function Button({ variant = "secondary", busy = false, className, disabled, type = "button", ...rest }: ButtonProps) {
  return (
    <button
      {...rest}
      type={type}
      disabled={disabled || busy}
      aria-busy={busy || undefined}
      className={join(BUTTON_CLASS[variant], className)}
    />
  );
}

/** A link that looks like a button. */
export function ButtonLink({ variant = "secondary", className, ...rest }: ComponentProps<typeof AdminLink> & { variant?: ButtonVariant }) {
  return <AdminLink {...rest} className={join(BUTTON_CLASS[variant], className)} />;
}

/** A plain text link with the admin link style. */
export function TextLink({ className, ...rest }: ComponentProps<typeof AdminLink>) {
  return <AdminLink {...rest} className={join(LINK_CLASS, className)} />;
}

/**
 * The name of a record as a link to its page, or as plain text while it has no page
 * (docs/CONVENTIONS.md, section 14). Give it the address from `src/lib/record-links.ts`.
 */
export function RecordLink({ href, children, ...rest }: { href: string | null | undefined; children: ReactNode } & Omit<ComponentProps<typeof AdminLink>, "href" | "children">) {
  return href ? (
    <TextLink href={href} {...rest}>
      {children}
    </TextLink>
  ) : (
    <>{children}</>
  );
}

/** A field: the label, the control, then the hint and the error. The control comes as children. */
export function Field({
  label,
  hint,
  error,
  className,
  children,
}: {
  label: ReactNode;
  hint?: ReactNode;
  error?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  return (
    <label className={join(FIELD_CLASS, className)}>
      <span className={LABEL_CLASS}>{label}</span>
      {children}
      {hint ? <span className={HINT_CLASS}>{hint}</span> : null}
      {error ? <span className={ERROR_CLASS}>{error}</span> : null}
    </label>
  );
}

/** A pill for a state: "private", "in use by 3", a certainty. */
export function Badge({ tone = "neutral", children }: { tone?: BadgeTone; children: ReactNode }) {
  return <span className={BADGE_CLASS[tone]}>{children}</span>;
}

/** A message: saved (success), refused (error) or a note (info). Errors use role alert, the others role status. */
export function Message({ tone = "info", children, className }: { tone?: MessageTone; children: ReactNode; className?: string }) {
  return (
    <div role={tone === "error" ? "alert" : "status"} className={join(MESSAGE_CLASS[tone], className)}>
      {children}
    </div>
  );
}
