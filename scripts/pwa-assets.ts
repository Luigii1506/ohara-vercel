/**
 * Íconos y pantallas de arranque de la app (PWA). Sale todo del logo transparente `public/icons/icon-512x512.png`
 * sobre el azul marino del Tema Ohara (#102642, el mismo de la barra y de `theme_color`).
 *
 *   npx tsx scripts/pwa-assets.ts
 *
 * - Maskable (Android): el logo dentro de la «zona segura» (círculo del 80 %), así el teléfono lo recorta redondo,
 *   cuadrado o gota sin comerse la orilla.
 * - apple-touch-icon (iPhone): fondo marino (iOS pinta de negro lo transparente).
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

async function main() {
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
