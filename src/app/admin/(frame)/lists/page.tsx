import Link from "next/link";
import { Suspense } from "react";
import { RecordLoading } from "@/components/admin/pane";
import { requireAdminPage } from "@/components/admin/admin-shell";
import { IndexGrid, ROW_LINK_CLASS, type GridColumn } from "@/components/admin/index/index-grid";
import { SettingsShell } from "@/components/admin/settings-shell";
import { countLists } from "@/lib/data/lists";

export const metadata = { title: "Lists" };

const COLUMNS: readonly GridColumn[] = [
  { key: "list", label: "List", width: "minmax(0px, 1fr)" },
  { key: "values", label: "Values", width: "6rem", numeric: true },
];

/** The Lists page of Settings (HSA-435, HSA-541): each short list on the index grid, with how many values it holds. */
async function Lists() {
  // Sign-in first: nothing is read before this call.
  await requireAdminPage();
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
              <Link href={`/admin/lists/${config.slug}`} className={ROW_LINK_CLASS}>
                {config.plural}
              </Link>
            ),
            values: count,
          },
        }))}
      />
    </SettingsShell>
  );
}

export default function ListsPage() {
  return (
    <Suspense fallback={<RecordLoading />}>
      <Lists />
    </Suspense>
  );
}
