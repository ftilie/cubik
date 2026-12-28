// Renders every raster icon from public/logo.svg. Run with `pnpm icons`.
import { readFile, writeFile } from "node:fs/promises";
import sharp from "sharp";

const logo = await readFile("public/logo.svg");
const mark = (px) => sharp(logo, { density: 1200 }).resize(px, px).png().toBuffer();
const tile = async (px, scale) =>
  sharp({ create: { width: px, height: px, channels: 4, background: "#1b1b1b" } })
    .composite([{ input: await mark(Math.round(px * scale)) }])
    .png()
    .toBuffer();

/** An .ico is a small directory followed by PNG files. */
function ico(images) {
  const head = Buffer.alloc(6 + images.length * 16);
  head.writeUInt16LE(1, 2);
  head.writeUInt16LE(images.length, 4);
  let offset = head.length;
  images.forEach(({ px, png }, i) => {
    const at = 6 + i * 16;
    head.writeUInt8(px, at);
    head.writeUInt8(px, at + 1);
    head.writeUInt16LE(1, at + 4);
    head.writeUInt16LE(32, at + 6);
    head.writeUInt32LE(png.length, at + 8);
    head.writeUInt32LE(offset, at + 12);
    offset += png.length;
  });
  return Buffer.concat([head, ...images.map((i) => i.png)]);
}

await writeFile("src/app/favicon.ico", ico(await Promise.all([16, 32, 48].map(async (px) => ({ px, png: await mark(px) })))));
await writeFile("src/app/icon.svg", logo);
await writeFile("src/app/apple-icon.png", await tile(180, 0.7));
await writeFile("public/icon-192.png", await tile(192, 0.6));
await writeFile("public/icon-512.png", await tile(512, 0.6));
