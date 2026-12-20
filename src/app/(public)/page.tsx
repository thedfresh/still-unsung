import { HomePage, homePageMetadata } from "@/components/ui/home/home-page";

export const generateMetadata = homePageMetadata;

/** The home page: the hero, the sections that read the archive, the browse links and the newsletter. */
export default function Home() {
  return <HomePage />;
}
