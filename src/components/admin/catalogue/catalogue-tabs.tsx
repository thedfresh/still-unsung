import Link from "next/link";
import { ENTITY_CONFIGS, ENTITY_KINDS, type EntityKind } from "@/lib/entity-lists";

/** The tabs of the catalogue, in order. Sources is a peer of the others; Lists is the last tab. */
export const CATALOGUE_TABS: ReadonlyArray<{ id: EntityKind | "lists"; label: string; href: string }> = [
  ...ENTITY_KINDS.map((kind) => ({ id: kind, label: ENTITY_CONFIGS[kind].plural, href: `/admin/${kind}` })),
  { id: "lists", label: "Lists", href: "/admin/lists" },
];

/** The six tabs at the top of the list pane (HSA-435). The current tab has `aria-current`. */
export function CatalogueTabs({ active }: { active: EntityKind | "lists" }) {
  return (
    <nav aria-label="Catalogue" className="-mx-1 flex flex-wrap gap-1">
      {CATALOGUE_TABS.map((tab) => (
        <Link
          key={tab.id}
          href={tab.href}
          aria-current={tab.id === active ? "page" : undefined}
          className={`inline-flex min-h-11 items-center rounded-control px-3 text-small font-semibold ${
            tab.id === active ? "bg-ink text-paper" : "text-body hover:bg-paper hover:text-ink"
          }`}
        >
          {tab.label}
        </Link>
      ))}
    </nav>
  );
}
