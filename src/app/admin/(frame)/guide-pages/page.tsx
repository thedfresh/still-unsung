import { AdminLink } from "@/components/admin/ui/admin-link";
import { IndexGrid, ROW_LINK_CLASS, type GridColumn } from "@/components/admin/index/index-grid";
import { JobCard, jobPage } from "@/components/admin/job-page";
import { NewGuidePageForm } from "@/components/admin/new-guide-page-form";
import { SettingsShell } from "@/components/admin/settings-shell";
import { ButtonLink } from "@/components/admin/ui/components";
import { recentEvidence } from "@/lib/data/changes/admin-save";
import { listGuidePagesForAdmin } from "@/lib/data/guide-pages";
import { adminHref, GUIDE_PAGES_PATH } from "@/lib/record-links";

export const metadata = { title: "Guide pages" };

const COLUMNS: readonly GridColumn[] = [
  { key: "title", label: "Title", width: "minmax(0px, 1fr)" },
  { key: "slug", label: "Address name", width: "minmax(0px, 14rem)" },
  { key: "shown", label: "Who sees it", width: "8rem" },
];

/**
 * The guide pages of Settings (HSA-629): each page by title, with its address name and whether
 * readers see it. "New guide page" (`?new=1`) opens the form for a new page in place of the list.
 */
export default jobPage(async function GuidePages({ searchParams }: PageProps<"/admin/guide-pages">, user) {
  const adding = (await searchParams).new === "1";
  if (adding) {
    return (
      <SettingsShell href={GUIDE_PAGES_PATH}>
        <JobCard id="new-guide-page" title="New guide page">
          <NewGuidePageForm recent={await recentEvidence(user.id)} />
        </JobCard>
      </SettingsShell>
    );
  }
  const pages = await listGuidePagesForAdmin();
  return (
    <SettingsShell href={GUIDE_PAGES_PATH} intro="The text of About, Credits, the import rules and the other guide pages. Open one to edit its title, its text and who sees it.">
      <p>
        <ButtonLink href={`${GUIDE_PAGES_PATH}?new=1`}>+ New guide page</ButtonLink>
      </p>
      <IndexGrid
        label="Guide pages"
        columns={COLUMNS}
        current={null}
        rows={pages.map((page) => ({
          id: page.id,
          cells: {
            title: (
              <AdminLink href={adminHref("GuidePage", page.id) ?? GUIDE_PAGES_PATH} className={ROW_LINK_CLASS}>
                {page.title}
              </AdminLink>
            ),
            slug: page.slug,
            shown: page.shown ? "Public" : "Not public",
          },
        }))}
      />
    </SettingsShell>
  );
});
