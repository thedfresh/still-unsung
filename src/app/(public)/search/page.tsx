import { SearchArticle, searchPageMetadata, searchText } from "@/components/ui/search/search-page";

export const generateMetadata = searchPageMetadata;

/** The results page: the searched text is the address's `q`. */
export default function SearchRoute({ searchParams }: PageProps<"/search">) {
  return <SearchArticle text={searchParams.then((params) => searchText(params.q))} params={searchParams} />;
}
