// Ropa de Ohara chan: ranuras, piezas y trajes. El cuerpo es UNO (ohara-avatar.glb) y todo se combina.
//   tipo "malla"  = viene dentro de ohara-avatar.glb, ya pegada al esqueleto (se dobla con ella). La hace blender/avatar.py.
//   tipo "pieza"  = un modelo aparte (Meshy) que se pega a un hueso con pieza.js (pelo, armas).
//   tipo "dibujo" = se pinta sobre la cara (cicatrices, maquillaje, barba): `dibuja(g, on)` con on(x, y) de la cara (−1…1, y hacia arriba).
// Una ranura lleva UNA pieza a la vez. Lo de los juegos (el malo, los jugadores) y el perfil usan los mismos ids.

export const RANURAS = [
  { id: "cabeza", es: "Sombrero", en: "Hat" },
  { id: "pelo", es: "Pelo", en: "Hair" },
  { id: "cara", es: "Cara", en: "Face" },
  { id: "nariz", es: "Nariz", en: "Nose" },
  { id: "torso", es: "Pecho", en: "Chest" },
  { id: "abrigo", es: "Ropa de arriba", en: "Top" },
  { id: "cuello", es: "Cuello", en: "Neck" },
  { id: "cintura", es: "Cintura", en: "Waist" },
  { id: "piernas", es: "Piernas", en: "Legs" },
  { id: "pies", es: "Pies", en: "Feet" },
  { id: "orejas", es: "Orejas", en: "Ears" },
  { id: "cadera", es: "Espadas", en: "Swords" },
];

const P = (id, ranura, es, en, extra = {}) => ({ id, ranura, es, en, tipo: "malla", ...extra });
const ink = "#0a0909";
export const PIEZAS = [
  // Luffy
  P("luffy_sombrero", "cabeza", "Sombrero de paja", "Straw hat"),
  P("luffy_chaleco", "abrigo", "Chaleco rojo", "Red vest"),
  P("luffy_cicatriz", "torso", "Cicatriz en X", "X scar"),
  P("faja_amarilla", "cintura", "Fajín amarillo", "Yellow sash"),
  P("luffy_short", "piernas", "Short con pelusa", "Fluffy shorts"),
  P("luffy_sandalias", "pies", "Sandalias", "Sandals"),
  // Buggy
  P("buggy_camisa", "torso", "Camisa de rayas", "Striped shirt"),
  P("buggy_abrigo", "abrigo", "Abrigo de capitán", "Captain coat"),
  P("buggy_panuelo", "cuello", "Pañuelo rojo", "Red scarf"),
  P("buggy_pantalon", "piernas", "Pantalón bombacho", "Baggy pants"),
  P("buggy_zapatos", "pies", "Zapatos de payaso", "Clown shoes"),
  P("buggy_nariz", "nariz", "Nariz roja", "Red nose"),
  { id: "pelo_buggy", ranura: "pelo", es: "Pelo azul", en: "Blue hair", tipo: "pieza", url: "../piezas/pelo_buggy.glb", hueso: "head", size: 2.05, at: [0, 1.2, 0] },
  {
    id: "buggy_maquillaje", ranura: "cara", es: "Maquillaje de payaso", en: "Clown makeup", tipo: "dibujo",
    dibuja(g, on) {
      const path = (pts) => { g.beginPath(); pts.forEach((p) => g.lineTo(...on(...p))); };
      g.lineCap = g.lineJoin = "round";
      for (const s of [-1, 1]) { path([[s * 0.62, 0.42], [s * 0.66, 0.1], [s * 0.63, -0.2]]); g.strokeStyle = "#c8263a"; g.lineWidth = 9; g.stroke(); path([[s * 0.27, 0.42], [s * 0.44, 0.5], [s * 0.64, 0.42]]); g.strokeStyle = "#6a4fd0"; g.lineWidth = 6; g.stroke(); }
      for (const s of [-1, 1]) { path([[s * -0.2, 0.86], [s * 0.2, 0.62]]); g.strokeStyle = ink; g.lineWidth = 15; g.stroke(); g.strokeStyle = "#fff"; g.lineWidth = 9; g.stroke(); } // huesos cruzados en la frente
    },
  },
  // Zoro
  P("zoro_cicatriz", "torso", "Cicatriz del pecho", "Chest scar"),
  P("zoro_bata", "abrigo", "Bata verde", "Green robe"),
  P("faja_roja", "cintura", "Fajín rojo", "Red sash"),
  P("zoro_pantalon", "piernas", "Pantalón negro", "Black pants"),
  P("botas_negras", "pies", "Botas negras", "Black boots"),
  P("zoro_aretes", "orejas", "Aretes dorados", "Gold earrings"),
  { id: "pelo_zoro", ranura: "pelo", es: "Pelo verde con pañoleta", en: "Green hair with bandana", tipo: "pieza", url: "../piezas/pelo_zoro.glb", hueso: "head", size: 1.5, at: [0, 1.45, 0.0] },
  {
    id: "zoro_espadas", ranura: "cadera", es: "Tres espadas", en: "Three swords", tipo: "pieza", // a la cadera izquierda, el mango hacia adelante
    partes: [
      { url: "../piezas/katana_wado.glb", hueso: "spine", size: 1.0, at: [0.55, 0.12, 0.26], rot: [0.45, 0, 0.72] },
      { url: "../piezas/katana_shusui.glb", hueso: "spine", size: 1.0, at: [0.6, 0.09, 0.18], rot: [0.4, 0, 0.84] },
      { url: "../piezas/katana_kitetsu.glb", hueso: "spine", size: 1.0, at: [0.64, 0.06, 0.1], rot: [0.35, 0, 0.96] },
    ],
  },
  {
    id: "zoro_cicatriz_ojo", ranura: "cara", es: "Cicatriz del ojo", en: "Eye scar", tipo: "dibujo",
    dibuja(g, on) { g.beginPath(); [[0.43, 0.5], [0.47, 0.2], [0.44, -0.2]].forEach((p) => g.lineTo(...on(...p))); g.lineCap = "round"; g.strokeStyle = "#b8283a"; g.lineWidth = 8; g.stroke(); },
  },
  // Garp
  P("garp_traje", "torso", "Traje de la Marina", "Marine suit"),
  P("garp_capa", "abrigo", "Capa de vicealmirante", "Vice admiral coat"),
  P("garp_cinturon", "cintura", "Cinturón", "Belt"),
  P("garp_pantalon", "piernas", "Pantalón azul", "Navy pants"),
  P("zapatos_cafes", "pies", "Zapatos cafés", "Brown shoes"),
  { id: "pelo_garp", ranura: "pelo", es: "Pelo y barba gris", en: "Grey hair and beard", tipo: "pieza", url: "../piezas/pelo_garp.glb", hueso: "head", size: 1.6, at: [0, 1.3, 0.02] },
  {
    id: "garp_cicatriz", ranura: "cara", es: "Cejas y cicatriz", en: "Brows and scar", tipo: "dibujo", // la barba ya viene con el pelo
    dibuja(g, on) {
      const fill = (pts, c) => { g.beginPath(); pts.forEach((p) => g.lineTo(...on(...p))); g.closePath(); g.fillStyle = c; g.fill(); g.lineWidth = 5; g.strokeStyle = ink; g.stroke(); };
      for (const s of [-1, 1]) fill([[s * 0.26, 0.34], [s * 0.45, 0.42], [s * 0.64, 0.33], [s * 0.45, 0.33]], "#d5d8dd");
      g.beginPath(); [[0.52, 0.5], [0.6, 0.22], [0.58, -0.1]].forEach((p) => g.lineTo(...on(...p))); g.lineCap = "round"; g.strokeStyle = "#e58a98"; g.lineWidth = 9; g.stroke();
    },
  },
];
export const pieza = (id) => PIEZAS.find((p) => p.id === id);

/** Trajes completos (lo que se pone de un toque). Luffy = la Ohara chan de siempre. */
export const TRAJES = {
  luffy: { es: "Luffy", en: "Luffy", ropa: ["luffy_sombrero", "luffy_chaleco", "luffy_cicatriz", "faja_amarilla", "luffy_short", "luffy_sandalias"] },
  buggy: { es: "Buggy", en: "Buggy", ropa: ["pelo_buggy", "buggy_maquillaje", "buggy_nariz", "buggy_camisa", "buggy_abrigo", "buggy_panuelo", "faja_amarilla", "buggy_pantalon", "buggy_zapatos"] },
  zoro: { es: "Zoro", en: "Zoro", ropa: ["pelo_zoro", "zoro_cicatriz_ojo", "zoro_cicatriz", "zoro_bata", "faja_roja", "zoro_pantalon", "botas_negras", "zoro_aretes", "zoro_espadas"] },
  garp: { es: "Garp", en: "Garp", ropa: ["pelo_garp", "garp_cicatriz", "garp_traje", "garp_capa", "garp_cinturon", "garp_pantalon", "zapatos_cafes"] },
  nada: { es: "Sin ropa", en: "No clothes", ropa: [] },
};

/** Deja una pieza por ranura (la última gana). */
export function combina(ids) {
  const by = new Map(); for (const id of ids) { const p = pieza(id); if (p) by.set(p.ranura, id); } return [...by.values()];
}
