import { PEOPLE_LIST } from "@/lib/people/person-list";
import type { PersonListQuery } from "@/lib/validation/people-list";
import { BY_NAME_OR_SHOWS, ListForm, SearchField, SelectField, SortField } from "@/components/ui/list/list-form";

/**
 * The search, the sort and the group of the people list. Its props are plain data, so the plain
 * public server sends it as an island (HSA-611): with no script it is a plain GET form; with a
 * script it applies each change as you make it, with a full page load.
 */
export function PersonListForm({ query }: { query: PersonListQuery }) {
  return (
    <ListForm action={PEOPLE_LIST.path} label="People" submit="Show people">
      <SearchField id="person-search" label="Search names, instruments and bands" value={query.q} />
      <SelectField
        id="person-who"
        name="who"
        label="Show"
        value={query.who}
        options={[
          ["musicians", "Musicians"],
          ["all", "Everyone"],
        ]}
      />
      <SortField id="person-sort" value={query.sort} options={BY_NAME_OR_SHOWS} />
    </ListForm>
  );
}
