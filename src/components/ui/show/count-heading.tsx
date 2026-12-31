import type { ReactNode } from "react";

/**
 * A heading of a list page: the serif title at 22 px, its count in grey, then the gold rule to the
 * right edge (`line-group` in `globals.css`), as the show list draws its years (HSA-671). The
 * search results draw their sections with it (HSA-678). It needs a band theme class above it.
 */
export function CountHeading({ id, level = 2, count = null, children }: { id?: string; level?: 2 | 3; count?: string | null; children: ReactNode }) {
  const Tag = level === 2 ? "h2" : "h3";
  return (
    <div className="line-group">
      <Tag id={id}>{children}</Tag>
      {count && <span>{count}</span>}
    </div>
  );
}
