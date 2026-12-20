// Stand-in for "next/image" in the plain public server: a plain `<img>` of the file itself. The
// images are small files of our own (`public/images/`), so they need no resizing service. It writes
// the attributes Next.js writes, in its order. Its `srcset` lists the sized copies the build wrote
// (HSA-616); an image with no copies, or with no `sizes`, has none.
import type { CSSProperties, ImgHTMLAttributes } from "react";
import { srcSetText, type ImageCopy } from "@/public-server/static-files";

let copiesByImage: Readonly<Record<string, readonly ImageCopy[]>> = {};

/** Give the stand-in the build's sized copies (`assets.json`). The server calls it once, at start. */
export function setImageCopies(copies: Readonly<Record<string, readonly ImageCopy[]>>): void {
  copiesByImage = copies;
}

type Props = Omit<ImgHTMLAttributes<HTMLImageElement>, "src"> & {
  src: string | { src: string };
  alt: string;
  // Next.js image props: what to load first, and how to resize. A plain `<img>` has none.
  preload?: boolean;
  priority?: boolean;
  quality?: unknown;
  placeholder?: unknown;
  blurDataURL?: unknown;
  fill?: boolean;
  loader?: unknown;
  unoptimized?: unknown;
  overrideSrc?: unknown;
  onLoadingComplete?: unknown;
};

/** Next.js's style of an image with `fill`: it covers its parent, which the page positions. */
const FILL_STYLE: CSSProperties = { position: "absolute", height: "100%", width: "100%", left: 0, top: 0, right: 0, bottom: 0, color: "transparent" };
/** Next.js's style of any other image. */
const PLAIN_STYLE: CSSProperties = { color: "transparent" };

export default function Image({ src, alt, preload, priority, quality, placeholder, blurDataURL, fill, loader, unoptimized, overrideSrc, onLoadingComplete, sizes, width, height, decoding, className, style, ...rest }: Props) {
  void [quality, placeholder, blurDataURL, loader, unoptimized, overrideSrc, onLoadingComplete];
  const address = typeof src === "string" ? src : src.src;
  const copies = copiesByImage[address];
  const sized = sizes !== undefined && copies !== undefined && copies.length > 1;
  // An image Next.js would preload shows at once; any other image loads when it nears the screen.
  const eager = preload === true || priority === true;
  return (
    // eslint-disable-next-line @next/next/no-img-element -- this is the stand-in for next/image.
    <img
      alt={alt}
      loading={eager ? undefined : "lazy"}
      width={fill ? undefined : width}
      height={fill ? undefined : height}
      decoding={decoding ?? "async"}
      data-nimg={fill ? "fill" : "1"}
      className={className}
      style={{ ...(fill ? FILL_STYLE : PLAIN_STYLE), ...style }}
      {...rest}
      sizes={sized ? sizes : undefined}
      srcSet={sized ? srcSetText(copies) : undefined}
      src={address}
    />
  );
}
