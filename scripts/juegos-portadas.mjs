// La portada chica de cada juego (la que se ve en /juegos y en Studio). Correrlo al agregar un juego o cambiar su portada:  node scripts/juegos-portadas.mjs
import { existsSync, readdirSync, statSync } from "node:fs";
import sharp from "sharp";
let antes = 0, despues = 0;
for (const j of readdirSync("public/juegos")) {
  const de = `public/juegos/${j}/portada.webp`, a = `public/juegos/${j}/portada-chica.webp`; if (!existsSync(de)) continue;
  await sharp(de).resize({ width: 640 }).webp({ quality: 72, effort: 6, smartSubsample: true }).toFile(a); antes += statSync(de).size; despues += statSync(a).size;
}
console.log(`${Math.round(antes / 1024)} KB → ${Math.round(despues / 1024)} KB`);
