import { AdminLink } from "@/components/admin/ui/admin-link";
import { IndexGrid, ROW_LINK_CLASS, type GridColumn } from "@/components/admin/index/index-grid";
import { jobPage } from "@/components/admin/job-page";
import { SettingsShell } from "@/components/admin/settings-shell";
import { countLists } from "@/lib/data/lists";

export const metadata = { title: "Lists" };

const COLUMNS: readonly GridColumn[] = [
  { key: "list", label: "List", width: "minmax(0px, 1fr)" },
  { key: "values", label: "Values", width: "6rem", numeric: true },
];

/** The Lists page of Settings (HSA-435, HSA-541): each short list on the index grid, with how many values it holds. */
export default jobPage(async function Lists() {
  const lists = await countLists();
  return (
    <SettingsShell href="/admin/lists" intro="Short lists that other records pick from. Open one to add, rename, reorder or remove its values. Each change saves at once.">
      <IndexGrid
        label="Lists"
        columns={COLUMNS}
        current={null}
        // A list has no number of its own: its place in the list is its row's id.
        rows={lists.map(({ config, count }, at) => ({
          id: at,
          cells: {
            list: (
              <AdminLink href={`/admin/lists/${config.slug}`} className={ROW_LINK_CLASS}>
                {config.plural}
              </AdminLink>
            ),
            values: count,
          },
        }))}
      />
    </SettingsShell>
  );
});
