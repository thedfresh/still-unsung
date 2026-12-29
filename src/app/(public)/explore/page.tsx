import { ExploreArticle, exploreMetadata } from "@/components/ui/text-pages/explore-page";

export const generateMetadata = exploreMetadata;

/** Explore (HSA-667). The page itself is in `explore-page`, which the plain public server draws too. */
export default function ExplorePage() {
  return <ExploreArticle />;
}
