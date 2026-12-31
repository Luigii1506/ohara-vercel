// Los objetos en los que te puedes disfrazar: cómo se llaman y cuánto ocupan (`r` radio, `h` alto). Sin dibujos: lo usan la sala, los teléfonos y las computadoras. Cómo se ven está en objetos.js.
// El orden NO se cambia: la sala manda el número de cada uno (`LISTA`). Uno nuevo va al final.
export const TIPOS = {
  barril: { es: "Barril", en: "Barrel", r: 0.42, h: 1.05 },
  caja: { es: "Caja", en: "Crate", r: 0.45, h: 0.8 },
  maceta: { es: "Girasol", en: "Sunflower", r: 0.36, h: 1.55 },
  silla: { es: "Silla", en: "Chair", r: 0.36, h: 1.05 },
  cubeta: { es: "Cubeta", en: "Bucket", r: 0.28, h: 0.45 },
  canasta: { es: "Canasta", en: "Basket", r: 0.4, h: 0.5 },
  jarron: { es: "Jarrón", en: "Vase", r: 0.28, h: 0.7 },
  sandia: { es: "Sandía", en: "Watermelon", r: 0.28, h: 0.45 },
  costal: { es: "Costal", en: "Sack", r: 0.4, h: 0.72 },
  cofre: { es: "Cofre", en: "Chest", r: 0.45, h: 0.65 },
  soldado: { es: "Soldadito de cuerda", en: "Toy soldier", r: 0.35, h: 1.35 },
  oso: { es: "Oso de peluche", en: "Teddy bear", r: 0.38, h: 0.85 },
  caballito: { es: "Caballito", en: "Rocking horse", r: 0.45, h: 1.1 },
  tambor: { es: "Tambor", en: "Drum", r: 0.4, h: 0.62 },
  pelota: { es: "Pelota", en: "Ball", r: 0.32, h: 0.64 },
  bloques: { es: "Bloques", en: "Blocks", r: 0.34, h: 0.95 },
  ancla: { es: "Ancla", en: "Anchor", r: 0.42, h: 1.1 },
  pescado: { es: "Caja de pescado", en: "Fish crate", r: 0.45, h: 0.52 },
  timon: { es: "Timón", en: "Ship wheel", r: 0.4, h: 1.2 },
};
export const LISTA = Object.keys(TIPOS);
