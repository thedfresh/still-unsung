import { CreditsArticle, creditsPageMetadata } from "@/components/ui/text-pages/credits-page";

export const generateMetadata = creditsPageMetadata;

/** Credits and rights: the guide page `credits`, or the plain first text. */
export default function CreditsPage() {
  return <CreditsArticle />;
}
