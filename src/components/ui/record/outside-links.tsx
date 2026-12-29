import { SectionHeading } from "@/components/ui/section-heading";
import { LINK } from "@/components/ui/styles";
import { OUTSIDE_LINK } from "@/lib/outside-link";

/** A verified page about the record on another site. */
export interface OutsideLink {
  url: string;
  label: string;
}

/** Pages about the record elsewhere: verified outside IDs with a web address. */
export function OutsideLinks({ links, about }: { links: OutsideLink[]; about: string }) {
  if (links.length === 0) return null;
  return (
    <section aria-labelledby="outside-links">
      <SectionHeading id="outside-links" look="band">
        Elsewhere
      </SectionHeading>
      <ul role="list" className="flex flex-col gap-1">
        {links.map((link) => (
          <li key={link.url}>
            <a href={link.url} {...OUTSIDE_LINK} className={LINK}>
              {link.label}
              <span className="sr-only"> (opens a page about {about} on another site, in a new window)</span>
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}
