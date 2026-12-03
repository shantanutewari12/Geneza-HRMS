// Generates the favicon and PWA icons from the Geneza mark in public/brand. Run: node scripts/generate-icons.mjs
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import sharp from "sharp";

const MARK = join(process.cwd(), "public", "brand", "geneza-icon-light.png");
const MARK_DARK = join(process.cwd(), "public", "brand", "geneza-icon-dark.png");
const ICONS_DIR = join(process.cwd(), "public", "icons");
// Height in pixels of public/brand/geneza-icon-light.png.
const SOURCE_HEIGHT = 168;
const WHITE = { r: 255, g: 255, b: 255, alpha: 1 };
const CLEAR = { r: 0, g: 0, b: 0, alpha: 0 };

/**
 * The source mark is small, so enlarging it directly leaves stair-stepped edges. Enlarge it generously, blur away the
 * steps, then pull the soft edge back to a crisp one with a smoothstep on the alpha channel (round dots stay round),
 * and finally scale down to the size needed.
 */
async function smoothMark(size, source = MARK) {
    const big = await sharp(source)
        .resize({ height: size * 4, kernel: "lanczos3" })
        .blur(Math.max(0.5, ((size * 4) / SOURCE_HEIGHT) * 1.1))
        .ensureAlpha()
        .raw()
        .toBuffer({ resolveWithObject: true });
    const { data, info } = big;
    for (let i = 3; i < data.length; i += 4) {
        const t = Math.min(1, Math.max(0, (data[i] / 255 - 0.35) / 0.3));
        data[i] = Math.round(t * t * (3 - 2 * t) * 255);
    }
    return sharp(data, { raw: { width: info.width, height: info.height, channels: 4 } })
        .resize({ width: size, height: size, fit: "inside", kernel: "lanczos3" })
        .png()
        .toBuffer();
}
/** The mark scaled to `fraction` of the canvas, centred, over `background`; `radius` rounds the tile's corners. */
async function render({ size, fraction, background, radius = 0 }) {
    const markSize = Math.round(size * fraction);
    const mark = await smoothMark(markSize);
    const tile = radius
        ? Buffer.from(
              `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}"><rect width="${size}" height="${size}" rx="${radius}" fill="#fff"/></svg>`,
          )
        : null;
    const base = sharp({ create: { width: size, height: size, channels: 4, background } });
    const layers = [{ input: mark, gravity: "center" }];
    const image = tile
        ? sharp({ create: { width: size, height: size, channels: 4, background: CLEAR } }).composite([
              { input: tile },
              ...layers,
          ])
        : base.composite(layers);
    return image.png({ compressionLevel: 9 }).toBuffer();
}

/**
 * The browser-tab icon: the lighter blue mark on a dark, softly lit tile with a drop shadow, so it stands out on light
 * and dark tab bars alike and reads as raised.
 */
async function renderFavicon(size) {
    const radius = Math.round(size * 0.22);
    const tile = Buffer.from(`
<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
  <defs>
    <linearGradient id="face" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#26324f"/>
      <stop offset="1" stop-color="#050a18"/>
    </linearGradient>
    <radialGradient id="glow" cx="0.3" cy="0.2" r="0.8">
      <stop offset="0" stop-color="#ffffff" stop-opacity="0.22"/>
      <stop offset="0.6" stop-color="#ffffff" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect width="${size}" height="${size}" rx="${radius}" fill="url(#face)"/>
  <rect width="${size}" height="${size}" rx="${radius}" fill="url(#glow)"/>
  <rect x="0.5" y="0.5" width="${size - 1}" height="${size - 1}" rx="${radius}" fill="none" stroke="#ffffff" stroke-opacity="0.16"/>
</svg>`);
    const mark = await smoothMark(Math.round(size * 0.76), MARK_DARK);
    const { width, height } = await sharp(mark).metadata();
    const left = Math.round((size - width) / 2);
    const top = Math.round((size - height) / 2);
    const shadow = await sharp(mark)
        .modulate({ brightness: 0 })
        .linear([1, 1, 1, 0.7], [0, 0, 0, 0])
        .blur(Math.max(0.5, size * 0.025))
        .toBuffer();
    return sharp(tile)
        .composite([
            { input: shadow, left, top: top + Math.max(1, Math.round(size * 0.035)) },
            { input: mark, left, top },
        ])
        .png({ compressionLevel: 9 })
        .toBuffer();
}
/** An .ico that embeds PNGs (supported by every current browser). */
function ico(images) {
    const header = Buffer.alloc(6);
    header.writeUInt16LE(1, 2);
    header.writeUInt16LE(images.length, 4);
    let offset = 6 + images.length * 16;
    const entries = images.map(({ size, data }) => {
        const entry = Buffer.alloc(16);
        entry.writeUInt8(size >= 256 ? 0 : size, 0);
        entry.writeUInt8(size >= 256 ? 0 : size, 1);
        entry.writeUInt16LE(1, 4);
        entry.writeUInt16LE(32, 6);
        entry.writeUInt32LE(data.length, 8);
        entry.writeUInt32LE(offset, 12);
        offset += data.length;
        return entry;
    });
    return Buffer.concat([header, ...entries, ...images.map(({ data }) => data)]);
}

await mkdir(ICONS_DIR, { recursive: true });

const targets = [
    // Installed-app icons: the mark on a white rounded tile.
    { file: "icon-192.png", size: 192, fraction: 0.7, background: CLEAR, radius: 44 },
    { file: "icon-512.png", size: 512, fraction: 0.7, background: CLEAR, radius: 112 },
    // Maskable icons are cropped by the OS into its own shape: full-bleed background, mark inside the 80% safe zone.
    { file: "icon-maskable-512.png", size: 512, fraction: 0.58, background: WHITE },
    // iOS rounds the corners itself.
    { file: "apple-touch-icon.png", size: 180, fraction: 0.7, background: WHITE },
];
const favicons = [
    { file: "favicon-32.png", size: 32 },
    { file: "favicon-48.png", size: 48 },
    { file: "favicon-96.png", size: 96 },
];

const rendered = new Map();
for (const target of targets) {
    const data = await render(target);
    rendered.set(target.file, data);
    await writeFile(join(ICONS_DIR, target.file), data);
    console.log(`generated public/icons/${target.file}`);
}

for (const { file, size } of favicons) {
    const data = await renderFavicon(size);
    rendered.set(file, data);
    await writeFile(join(ICONS_DIR, file), data);
    console.log(`generated public/icons/${file}`);
}

await writeFile(
    join(process.cwd(), "public", "favicon.ico"),
    ico([
        { size: 32, data: rendered.get("favicon-32.png") },
        { size: 48, data: rendered.get("favicon-48.png") },
    ]),
);
console.log("generated public/favicon.ico");
