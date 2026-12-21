import type { ElementType, ReactNode } from "react";
import { LoadingBar } from "@/components/admin/ui/loading-bar";

/**
 * One scrolling pane of the admin frame (HSA-434): the list, the record, the side column. From 900 px
 * a pane scrolls on its own, so it takes the keyboard (`tabIndex`) and a name. Every pane is this
 * component, so none misses either. A pane is also a positioned box (`relative`): absolute content in
 * it, such as an `sr-only` label, is clipped by the pane and cannot stretch the page (HSA-498).
 * A pane is a white card (HSA-525): from 900 px it has the admin card's corners and soft shadow, on
 * the sand ground of the frame.
 */
export function Pane({
  as: Tag = "div",
  label,
  className = "",
  scroll = "split:overflow-y-auto",
  id,
  card = true,
  children,
}: {
  as?: ElementType;
  label: string;
  className?: string;
  /** The overflow classes, from 900 px. A folded list (HSA-439) replaces them, so its overlay is not clipped. */
  scroll?: string;
  id?: string;
  /** False: the pane holds cards of its own (the record shell, HSA-527), so it draws no card and does not scroll. */
  card?: boolean;
  children: ReactNode;
}) {
  const look = card ? `bg-editing split:rounded-admin-card split:shadow-soft ${scroll}` : "split:overflow-hidden";
  return (
    <Tag id={id} tabIndex={card ? 0 : undefined} aria-label={label} className={`relative min-h-0 min-w-0 ${look} ${className}`}>
      {children}
    </Tag>
  );
}

/**
 * The area of an index or a record (HSA-502): one column at the full width, on the sand, 12 px from
 * the window's edges from 900 px. No list sits beside a record.
 */
export function RecordArea({ children }: { children: ReactNode }) {
  return <div className="grid min-h-0 flex-1 grid-cols-1 split:grid-rows-[minmax(0,1fr)] split:p-3">{children}</div>;
}

/** What the record pane shows while a page loads, with the loading bar. The top bar stays. */
export function RecordLoading() {
  return (
    <Pane as="main" id="record" label="Record" className="p-8">
      <p role="status">Loading…</p>
      <LoadingBar />
    </Pane>
  );
}
