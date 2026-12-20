import { RootDocument } from "@/components/ui/root-document";
import { ROOT_METADATA } from "@/lib/seo/page-metadata";
import { displayFont } from "./display-font";
import "./globals.css";

export const metadata = ROOT_METADATA;

export default function RootLayout({ children }: LayoutProps<"/">) {
  return <RootDocument fontClass={displayFont.variable}>{children}</RootDocument>;
}
