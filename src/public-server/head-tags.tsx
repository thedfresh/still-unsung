import type { Metadata } from "next";
import { APP_ICONS } from "@/public-server/static-files";

type Title = Metadata["title"];
type Address = string | URL | { url: string | URL } | null | undefined;

/** The words of a title, as Next.js writes them; a template's default when no page title is set. */
function titleText(title: Title): string | null {
  if (!title) return null;
  if (typeof title === "string") return title;
  if ("absolute" in title && title.absolute) return title.absolute;
  return "default" in title ? title.default : null;
}

function addressText(address: Address): string | null {
  if (!address) return null;
  if (typeof address === "string") return address;
  return address instanceof URL ? address.href : addressText(address.url);
}

/** The picture of a link card: the first of a list. Our pages set one, with an address, a size and an alt text. */
function pictureOf(images: NonNullable<Metadata["openGraph"]>["images"] | NonNullable<Metadata["twitter"]>["images"]) {
  const first = Array.isArray(images) ? images[0] : images;
  if (!first) return null;
  if (typeof first === "string" || first instanceof URL) return { url: addressText(first), width: null, height: null, alt: null };
  return { url: addressText(first.url), width: first.width?.toString(), height: first.height?.toString(), alt: first.alt };
}

/** The robots line: "noindex, follow" for `{ index: false, follow: true }`, as Next.js writes it. */
function robotsText(robots: Metadata["robots"]): string | null {
  if (!robots) return null;
  if (typeof robots === "string") return robots;
  const parts: string[] = [];
  if (robots.index !== undefined) parts.push(robots.index ? "index" : "noindex");
  if (robots.follow !== undefined) parts.push(robots.follow ? "follow" : "nofollow");
  return parts.length > 0 ? parts.join(", ") : null;
}

/** The `<meta>` lines of a list of [name, value] pairs; a pair with no value draws nothing. */
function metaLines(attribute: "name" | "property", pairs: [string, string | null | undefined][]) {
  return pairs.filter((pair): pair is [string, string] => typeof pair[1] === "string" && pair[1] !== "").map(([key, value]) => <meta key={key} {...{ [attribute]: key }} content={value} />);
}

/**
 * The `<head>` tags of a page from its metadata (the result of `pageMetadata` or `metadataFor`,
 * over `ROOT_METADATA`): the character set, the viewport, the title, the description, the robots
 * line, the canonical link, the Open Graph and Twitter card lines, and the root layout's icons.
 * It writes what Next.js writes for the fields our pages set; other fields are not drawn.
 */
export function HeadTags({ metadata }: { metadata: Metadata }) {
  const title = titleText(metadata.title);
  const og = metadata.openGraph;
  const twitter = metadata.twitter;
  const picture = pictureOf(og?.images);
  const twitterPicture = pictureOf(twitter?.images);
  const canonical = addressText(metadata.alternates?.canonical);
  const copy = metadata.alternates?.types?.["text/markdown"];
  const markdown = typeof copy === "string" || copy instanceof URL ? addressText(copy) : null;
  const feedCopy = metadata.alternates?.types?.["application/rss+xml"];
  const feed = typeof feedCopy === "string" || feedCopy instanceof URL ? addressText(feedCopy) : null;
  return (
    <>
      <meta charSet="utf-8" />
      <meta name="viewport" content="width=device-width, initial-scale=1" />
      {title !== null && <title>{title}</title>}
      {metaLines("name", [
        ["description", metadata.description],
        ["robots", robotsText(metadata.robots)],
      ])}
      {canonical && <link rel="canonical" href={canonical} />}
      {feed && <link rel="alternate" type="application/rss+xml" href={feed} />}
      {markdown && <link rel="alternate" type="text/markdown" href={markdown} />}
      {og &&
        metaLines("property", [
          ["og:title", titleText(og.title)],
          ["og:description", og.description],
          ["og:url", addressText(og.url)],
          ["og:site_name", og.siteName],
          ["og:locale", og.locale],
          ["og:image", picture?.url],
          ["og:image:width", picture?.width],
          ["og:image:height", picture?.height],
          ["og:image:alt", picture?.alt],
          ["og:type", "type" in og ? og.type : null],
        ])}
      {twitter &&
        metaLines("name", [
          ["twitter:card", "card" in twitter ? twitter.card : null],
          ["twitter:title", titleText(twitter.title)],
          ["twitter:description", twitter.description],
          ["twitter:image", twitterPicture?.url],
          ["twitter:image:alt", twitterPicture?.alt],
        ])}
      {APP_ICONS.map((icon) => (
        <link key={icon.file} rel={icon.rel} href={`/${icon.file}`} type={icon.type} sizes={icon.sizes} />
      ))}
    </>
  );
}
