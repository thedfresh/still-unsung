import { TabNav } from "@/components/admin/tab-nav";
import { ENTITY_CONFIGS, ENTITY_KINDS, type EntityKind } from "@/lib/entity-lists";

/** The tabs of the catalogue, in order. Sources is a peer of the others; Lists is the last tab. */
export const CATALOGUE_TABS: ReadonlyArray<{ id: EntityKind | "lists"; label: string; href: string }> = [
  ...ENTITY_KINDS.map((kind) => ({ id: kind, label: ENTITY_CONFIGS[kind].plural, href: `/admin/${kind}` })),
  { id: "lists", label: "Lists", href: "/admin/lists" },
];

/** The six tabs at the top of the list pane (HSA-435). The current tab has `aria-current`. */
export function CatalogueTabs({ active }: { active: EntityKind | "lists" }) {
  return <TabNav label="Catalogue" tabs={CATALOGUE_TABS} active={active} />;
}
