import type { ElementType, ReactNode } from "react";

/**
 * One scrolling pane of the admin frame (HSA-434): the list, the record, the side column. From 900 px
 * a pane scrolls on its own, so it takes the keyboard (`tabIndex`) and a name. Every pane is this
 * component, so none misses either.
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
    <Tag id={id} tabIndex={0} aria-label={label} className={`min-h-0 min-w-0 ${scroll} ${className}`}>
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
