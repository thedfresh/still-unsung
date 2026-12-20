import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it } from "vitest";
import Image, { setImageCopies } from "@/public-server/stubs/next-image";
import { copyWidths } from "@/public-server/static-files";

// The stand-in for next/image lists the build's sized copies in `srcset`. Invented addresses.
const COPIES = {
  "/images/wide.png": [
    { path: "/_public/wide-400.a.webp", width: 400 },
    { path: "/_public/wide-800.b.webp", width: 800 },
  ],
};

afterEach(() => setImageCopies({}));

describe("the next/image stand-in", () => {
  it("writes srcset and sizes from the copies of the image", () => {
    setImageCopies(COPIES);
    const html = renderToStaticMarkup(<Image src="/images/wide.png" alt="A" width={800} height={60} sizes="100vw" />);
    expect(html).toContain('sizes="100vw"');
    expect(html).toContain('srcSet="/_public/wide-400.a.webp 400w, /_public/wide-800.b.webp 800w"');
    expect(html).toContain('src="/images/wide.png"');
  });

  it("writes plain src when the image has no copies or the page gives no sizes", () => {
    setImageCopies(COPIES);
    expect(renderToStaticMarkup(<Image src="/images/other.png" alt="A" width={10} height={10} sizes="100vw" />)).not.toMatch(/srcSet|sizes=/i);
    expect(renderToStaticMarkup(<Image src="/images/wide.png" alt="A" width={10} height={10} />)).not.toMatch(/srcSet|sizes=/i);
  });
});

describe("copyWidths", () => {
  it("lists each fixed width below the image, then the image's own width", () => {
    expect(copyWidths(2400)).toEqual([400, 800, 1200, 2400]);
    expect(copyWidths(496)).toEqual([400, 496]);
    expect(copyWidths(300)).toEqual([300]);
  });
});
