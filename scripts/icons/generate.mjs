// Builds the site icons from the SVG sources in design/icons/. Run `npm run icons` after you
// change a source. Never edit the generated files by hand.
//
//   favicon.svg          -> src/app/favicon.ico (16, 32, 48 px), src/app/icon.svg (copy)
//   sunburst-square.svg  -> src/app/apple-icon.png (180 px)
//   sunburst-rounded.svg -> public/icon-192.png, public/icon-512.png
import { copyFileSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const at = (path) => fileURLToPath(new URL(`../../${path}`, import.meta.url));
// Render the 32-unit drawing at twice the target size (density 72 = 32 px), then scale down,
// so no icon is ever stretched up from a smaller render.
const png = (source, size) =>
  sharp(readFileSync(at(source)), { density: Math.ceil((72 * size) / 32) * 2 })
    .resize(size, size)
    .png()
    .toBuffer();

/** One ICO file that holds PNG images (the format since Windows Vista). */
function ico(images) {
  const head = Buffer.alloc(6 + 16 * images.length);
  head.writeUInt16LE(1, 2); // type: icon
  head.writeUInt16LE(images.length, 4);
  let offset = head.length;
  images.forEach(({ size, data }, i) => {
    const entry = 6 + 16 * i;
    head.writeUInt8(size, entry); // width
    head.writeUInt8(size, entry + 1); // height
    head.writeUInt16LE(1, entry + 4); // colour planes
    head.writeUInt16LE(32, entry + 6); // bits per pixel
    head.writeUInt32LE(data.length, entry + 8);
    head.writeUInt32LE(offset, entry + 12);
    offset += data.length;
  });
  return Buffer.concat([head, ...images.map((image) => image.data)]);
}

const sizes = [16, 32, 48];
const images = await Promise.all(
  sizes.map(async (size) => ({ size, data: await png("design/icons/favicon.svg", size) })),
);
writeFileSync(at("src/app/favicon.ico"), ico(images));
copyFileSync(at("design/icons/favicon.svg"), at("src/app/icon.svg"));
writeFileSync(at("src/app/apple-icon.png"), await png("design/icons/sunburst-square.svg", 180));
writeFileSync(at("public/icon-192.png"), await png("design/icons/sunburst-rounded.svg", 192));
writeFileSync(at("public/icon-512.png"), await png("design/icons/sunburst-rounded.svg", 512));
console.log("Icons written.");
