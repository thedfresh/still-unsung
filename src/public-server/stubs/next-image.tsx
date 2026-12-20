// Stand-in for "next/image" in the plain public server: a plain `<img>` of the file itself. The
// images are small files of our own (`public/images/`), so they need no resizing service.
import type { ImgHTMLAttributes } from "react";

type Props = Omit<ImgHTMLAttributes<HTMLImageElement>, "src"> & {
  src: string | { src: string };
  alt: string;
  // Next.js image props: what to load first, and how to resize. A plain `<img>` has none.
  preload?: boolean;
  priority?: boolean;
  quality?: unknown;
  placeholder?: unknown;
  blurDataURL?: unknown;
  fill?: unknown;
  loader?: unknown;
  unoptimized?: unknown;
  overrideSrc?: unknown;
  onLoadingComplete?: unknown;
};

export default function Image({ src, alt, preload, priority, quality, placeholder, blurDataURL, fill, loader, unoptimized, overrideSrc, onLoadingComplete, sizes, ...rest }: Props) {
  void [quality, placeholder, blurDataURL, fill, loader, unoptimized, overrideSrc, onLoadingComplete, sizes];
  // An image Next.js would preload shows at once; any other image loads when it nears the screen.
  const eager = preload === true || priority === true;
  // eslint-disable-next-line @next/next/no-img-element -- this is the stand-in for next/image.
  return <img src={typeof src === "string" ? src : src.src} alt={alt} loading={eager ? undefined : "lazy"} decoding="async" {...rest} />;
}
