// Generates PWA icons from an inline SVG mark. Run: node scripts/generate-icons.mjs
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import sharp from "sharp";

const BRAND = "#3b4fc4";
const OUT_DIR = join(process.cwd(), "public", "icons");

// A simple "person" mark: head circle above a shoulders arc.
const mark = (scale) => `
  <g transform="translate(256 256) scale(${scale}) translate(-256 -256)" fill="#fff">
    <circle cx="256" cy="184" r="66"/>
    <path d="M 124 408 C 124 316 186 278 256 278 C 326 278 388 316 388 408 Z"/>
  </g>`;

const svg = ({ rounded, scale }) => `
<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512">
  <rect width="512" height="512" ${rounded ? 'rx="112"' : ""} fill="${BRAND}"/>
  ${mark(scale)}
</svg>`;

const targets = [
    { file: "icon-192.png", size: 192, rounded: true, scale: 1 },
    { file: "icon-512.png", size: 512, rounded: true, scale: 1 },
    // Maskable icons need the glyph inside the central 80% safe zone and a full-bleed background.
    { file: "icon-maskable-512.png", size: 512, rounded: false, scale: 0.78 },
    { file: "apple-touch-icon.png", size: 180, rounded: false, scale: 0.9 },
];

await mkdir(OUT_DIR, { recursive: true });
for (const { file, size, rounded, scale } of targets) {
    await sharp(Buffer.from(svg({ rounded, scale })))
        .resize(size, size)
        .png()
        .toFile(join(OUT_DIR, file));
    console.log(`generated public/icons/${file}`);
}
