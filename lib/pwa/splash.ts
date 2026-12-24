/**
 * Pantallas de arranque de iPhone/iPad (iOS no las arma solas: necesita una imagen por tamaño de pantalla, en vertical).
 * Las imágenes las genera `npx tsx scripts/pwa-assets.ts` y app/layout.tsx pone un <link> por cada una.
 * `width`/`height` = puntos de CSS del dispositivo · `ratio` = densidad. Un iPhone nuevo = una fila aquí + correr el script.
 */
export const APPLE_SPLASH: { width: number; height: number; ratio: number; devices: string }[] = [
  { width: 320, height: 568, ratio: 2, devices: "iPhone SE (1.ª)" },
  { width: 375, height: 667, ratio: 2, devices: "iPhone 8, SE 2/3" },
  { width: 414, height: 736, ratio: 3, devices: "iPhone 8 Plus" },
  { width: 375, height: 812, ratio: 3, devices: "iPhone X/XS/11 Pro, 12/13 mini" },
  { width: 414, height: 896, ratio: 2, devices: "iPhone XR, 11" },
  { width: 414, height: 896, ratio: 3, devices: "iPhone XS Max, 11 Pro Max" },
  { width: 390, height: 844, ratio: 3, devices: "iPhone 12/13/14, 16e" },
  { width: 428, height: 926, ratio: 3, devices: "iPhone 12/13 Pro Max, 14 Plus" },
  { width: 393, height: 852, ratio: 3, devices: "iPhone 14 Pro, 15, 15 Pro, 16" },
  { width: 430, height: 932, ratio: 3, devices: "iPhone 14 Pro Max, 15/16 Plus, 15 Pro Max" },
  { width: 402, height: 874, ratio: 3, devices: "iPhone 16 Pro, 17, 17 Pro" },
  { width: 440, height: 956, ratio: 3, devices: "iPhone 16 Pro Max, 17 Pro Max" },
  { width: 420, height: 912, ratio: 3, devices: "iPhone Air" },
  { width: 744, height: 1133, ratio: 2, devices: "iPad mini 6/7" },
  { width: 768, height: 1024, ratio: 2, devices: "iPad 9.7\", iPad mini 5" },
  { width: 810, height: 1080, ratio: 2, devices: "iPad 7/8/9" },
  { width: 820, height: 1180, ratio: 2, devices: "iPad Air 4/5, iPad 10/11" },
  { width: 834, height: 1112, ratio: 2, devices: "iPad Air 3, iPad Pro 10.5\"" },
  { width: 834, height: 1194, ratio: 2, devices: "iPad Pro 11\"" },
  { width: 834, height: 1210, ratio: 2, devices: "iPad Pro 11\" (M4)" },
  { width: 1024, height: 1366, ratio: 2, devices: "iPad Pro 12.9\"" },
  { width: 1032, height: 1376, ratio: 2, devices: "iPad Pro 13\" (M4)" },
];

export const appleSplashHref = (s: { width: number; height: number; ratio: number }) =>
  `/splash/apple-splash-${s.width * s.ratio}-${s.height * s.ratio}.png`;

export const appleSplashMedia = (s: { width: number; height: number; ratio: number }) =>
  `(device-width: ${s.width}px) and (device-height: ${s.height}px) and (-webkit-device-pixel-ratio: ${s.ratio}) and (orientation: portrait)`;
