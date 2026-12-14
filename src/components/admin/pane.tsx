import type { ElementType, ReactNode } from "react";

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
  children,
}: {
  as?: ElementType;
  label: string;
  className?: string;
  /** The overflow classes, from 900 px. A folded list (HSA-439) replaces them, so its overlay is not clipped. */
  scroll?: string;
  id?: string;
  children: ReactNode;
}) {
  return (
    <Tag id={id} tabIndex={0} aria-label={label} className={`relative min-h-0 min-w-0 bg-editing split:rounded-admin-card split:shadow-soft ${scroll} ${className}`}>
      {children}
    </Tag>
  );
}

/** What the record pane shows while a page loads. The rail and the header stay. */
export function RecordLoading() {
  return (
    <Pane as="main" id="record" label="Record" className="p-8">
      <p>Loading…</p>
    </Pane>
  );
}
