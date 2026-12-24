/**
 * Íconos y pantallas de arranque de la app (PWA). Sale todo del logo transparente `public/icons/icon-512x512.png`
 * sobre el azul marino del Tema Ohara (#102642, el mismo de la barra y de `theme_color`).
 *
 *   npx tsx scripts/pwa-assets.ts            (todo)
 *   npx tsx scripts/pwa-assets.ts --badge    (solo el badge de las notificaciones)
 *
 * - Maskable (Android): el logo dentro de la «zona segura» (círculo del 80 %), así el teléfono lo recorta redondo,
 *   cuadrado o gota sin comerse la orilla.
 * - apple-touch-icon (iPhone): fondo marino (iOS pinta de negro lo transparente).
 * - Badge de las notificaciones (Android, `badge-96x96.png`): la silueta del logo en blanco sobre transparente
 *   (Android solo usa la forma; uno a color sale como un cuadro blanco).
 * - Splash de iPhone/iPad: una por tamaño de pantalla (iOS no la arma solo como Android). Si sale un iPhone nuevo,
 *   agregar su tamaño aquí y su <link> en app/layout.tsx (`APPLE_SPLASH`).
 */
import path from "node:path";
import sharp from "sharp";
import { APPLE_SPLASH } from "../lib/pwa/splash";

const NAVY = "#102642";
const ROOT = path.join(__dirname, "..", "public");
const LOGO = path.join(ROOT, "icons", "icon-512x512.png");

async function onNavy(size: number, logoRatio: number, out: string, height = size) {
  const logoSize = Math.round(Math.min(size, height) * logoRatio);
  const logo = await sharp(LOGO).resize(logoSize, logoSize, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } }).png().toBuffer();
  await sharp({ create: { width: size, height, channels: 4, background: NAVY } })
    .composite([{ input: logo, gravity: "center" }])
    .png({ compressionLevel: 9 })
    .toFile(out);
  console.log("✓", path.relative(ROOT, out), `${size}×${height}`);
}

async function badge(size: number, out: string) {
  const inner = Math.round(size * 0.84);
  // El logo trae relleno blanco: la forma es el TRAZO oscuro (oscuro → opaco), recortado por la transparencia original.
  const flat = sharp(LOGO).resize(inner, inner, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } });
  const { data, info } = await flat.ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const pixels = Buffer.alloc(info.width * info.height * 4);
  for (let i = 0; i < info.width * info.height; i++) {
    const [r, g, b, a] = [data[i * 4], data[i * 4 + 1], data[i * 4 + 2], data[i * 4 + 3]];
    const dark = 255 - Math.round(0.299 * r + 0.587 * g + 0.114 * b);
    pixels.set([255, 255, 255, Math.round((dark * a) / 255)], i * 4);
  }
  const white = await sharp(pixels, { raw: { width: info.width, height: info.height, channels: 4 } }).png().toBuffer();
  await sharp({ create: { width: size, height: size, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
    .composite([{ input: white, gravity: "center" }])
    .png({ compressionLevel: 9 })
    .toFile(out);
  console.log("✓", path.relative(ROOT, out), `${size}×${size}`);
}

async function main() {
  if (process.argv.includes("--badge")) return badge(96, path.join(ROOT, "icons", "badge-96x96.png"));
  await badge(96, path.join(ROOT, "icons", "badge-96x96.png"));
  for (const size of [192, 512]) await onNavy(size, 0.62, path.join(ROOT, "icons", `icon-${size}x${size}-maskable.png`));
  for (const size of [120, 152, 167, 180]) await onNavy(size, 0.78, path.join(ROOT, "icons", `apple-touch-icon-${size}x${size}.png`));
  for (const s of APPLE_SPLASH) {
    const w = s.width * s.ratio;
    const h = s.height * s.ratio;
    await onNavy(w, 0.3, path.join(ROOT, "splash", `apple-splash-${w}-${h}.png`), h);
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
