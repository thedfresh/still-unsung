import { AboutArticle, aboutPageMetadata } from "@/components/ui/text-pages/about-page";

export const generateMetadata = aboutPageMetadata;

/** About: the guide page `about`, or the plain first text. */
export default function AboutPage() {
  return <AboutArticle />;
}
