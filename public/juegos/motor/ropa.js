// Ropa de Ohara chan: ranuras, piezas y trajes. El cuerpo es UNO (ohara-avatar.glb) y todo se combina.
//   tipo "malla"  = viene dentro de ohara-avatar.glb, ya pegada al esqueleto (se dobla con ella). La hace blender/avatar.py.
//   tipo "pieza"  = un modelo aparte (Meshy) que se pega a un hueso con pieza.js (pelo, armas).
//   tipo "codigo" = hecha con código en motor/ropa-codigo.js (sombreros, pelo, collares): no se baja nada.
//   `malla` + `tono` = una malla de ohara-avatar.glb con otro nombre y otro color (el saco de Sabo es la capa blanca teñida de azul).
//     `tono: "jugador"` = del color de quien juega (la chaqueta de los samuráis).
//     `partes` = varias piezas de código, cada una en su hueso (los brazaletes) · `lunares` / `rayas` / `aros` = la tela lleva círculos, rayas a lo largo o aros de ese color.
//   tipo "dibujo" = se pinta sobre la cara (cicatrices, maquillaje, barba): `dibuja(g, on, cara)` con on(x, y) de la cara (−1…1, y hacia arriba).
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
  { id: "cadera", es: "Espadas y espalda", en: "Swords and back" },
];

const P = (id, ranura, es, en, extra = {}) => ({ id, ranura, es, en, tipo: "malla", ...extra });
const ink = "#0a0909";
/** El maquillaje de Mr. 2. `labio` y `fino` = los colores de la boca (sin rosa para lo que sale en OBS). */
function caraMr2(g, on, cara, labio = "#ff3f7f", fino = "#e8326e") {
  const path = (pts, cierra) => { g.beginPath(); pts.forEach((p) => g.lineTo(...on(...p))); if (cierra) g.closePath(); }, arco = (x, y, w, h, n = 14) => Array.from({ length: n + 1 }, (_, i) => { const t = i / n; return [x + (t - 0.5) * 2 * w, y + h * (1 - (2 * t - 1) ** 2)]; }); g.lineCap = g.lineJoin = "round";
  for (const s of [-1, 1]) {
    if (cara !== "stars" && cara !== "ouch") { path([...arco(s * 0.455, 0.27, 0.21, 0.2), ...arco(s * 0.455, 0.27, 0.15, 0.05).reverse()], true); g.fillStyle = "#38b6e0"; g.fill(); g.strokeStyle = ink; g.lineWidth = 4; g.stroke(); for (const [a, b] of [[0.18, 0.33], [0.22, 0.24], [0.2, 0.14]]) { path([[s * (0.455 + a - 0.06), b - 0.03], [s * (0.455 + a + 0.09), b + 0.07]]); g.lineWidth = 7; g.stroke(); } }
    path([[s * 0.26, 0.55], [s * 0.46, 0.66], [s * 0.68, 0.58]]); g.strokeStyle = ink; g.lineWidth = 8; g.stroke();
  }
  if (cara === "cat") { path(arco(0, -0.36, 0.17, -0.13)); g.strokeStyle = fino; g.lineWidth = 15; g.stroke(); g.strokeStyle = ink; g.lineWidth = 4; g.stroke(); }
  else if (cara !== "ouch" && cara !== "cry") { const w = cara === "happy" || cara === "stars" ? 0.33 : 0.31; for (const dy of [0]) { path([[-w, -0.31 + dy], [-w * 0.55, -0.225], [-0.05, -0.25], [0, -0.262], [0.05, -0.25], [w * 0.55, -0.225], [w, -0.31], [w * 0.5, -0.335], [0, -0.34], [-w * 0.5, -0.335]], true); g.fillStyle = labio; g.fill(); g.strokeStyle = ink; g.lineWidth = 3.5; g.stroke(); } }
  g.fillStyle = "#7b8198"; for (let i = 0; i < 13; i++) { const x = (i - 6) * 0.085, y = -0.885 + 0.012 * Math.abs(i - 6) + (i % 2) * 0.035; const [a, b] = on(x, y); g.beginPath(); g.arc(a, b, 2.1, 0, 7); g.fill(); } // la barba rasurada
}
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
  { id: "zoro_aretes", ranura: "orejas", es: "Aretes dorados", en: "Gold earrings", tipo: "codigo", hueso: "head" },
  { id: "zoro_bandana", ranura: "cabeza", es: "Bandana de Zoro", en: "Zoro's bandana", tipo: "codigo", hueso: "head" },
  { id: "zoro_espadas", ranura: "cadera", es: "Tres espadas", en: "Three swords", tipo: "codigo", hueso: "spine" }, // dos envainadas y la vaina de la que trae en la mano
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
  { id: "pelo_garp_corto", ranura: "pelo", es: "Pelo y barba de Garp, limpio", en: "Garp's hair and beard, clean", tipo: "codigo", hueso: "head" },
  // Ace
  { id: "pelo_ace", ranura: "pelo", es: "Pelo negro ondulado", en: "Wavy black hair", tipo: "codigo", hueso: "head" },
  { id: "ace_sombrero", ranura: "cabeza", es: "Sombrero naranja", en: "Orange hat", tipo: "codigo", hueso: "head" },
  { id: "ace_collar", ranura: "cuello", es: "Collar de cuentas", en: "Bead necklace", tipo: "codigo", hueso: "chest" },
  P("ace_short", "piernas", "Short negro", "Black shorts", { malla: "luffy_short", tono: "#3a3644" }),
  {
    id: "ace_pecas", ranura: "cara", es: "Pecas", en: "Freckles", tipo: "dibujo",
    dibuja(g, on) { g.fillStyle = "#b5643c"; for (const s of [-1, 1]) for (const [x, y] of [[0.36, -0.1], [0.46, -0.04], [0.56, -0.1], [0.41, -0.2], [0.51, -0.2]]) { const [a, b] = on(s * x, y); g.beginPath(); g.arc(a, b, 3.6, 0, 7); g.fill(); } },
  },
  // Sabo
  { id: "pelo_sabo", ranura: "pelo", es: "Pelo rubio", en: "Blond hair", tipo: "codigo", hueso: "head" },
  { id: "sabo_sombrero", ranura: "cabeza", es: "Sombrero de copa", en: "Top hat", tipo: "codigo", hueso: "head" },
  { id: "sabo_corbata", ranura: "cuello", es: "Corbata de encaje", en: "Lace cravat", tipo: "codigo", hueso: "chest" },
  P("sabo_saco", "abrigo", "Saco azul", "Blue coat", { malla: "garp_capa", tono: "#3f6fd6" }),
  {
    id: "sabo_cicatriz", ranura: "cara", es: "Cicatriz de quemadura", en: "Burn scar", tipo: "dibujo",
    dibuja(g, on) { const pts = [[0.3, 0.42], [0.45, 0.5], [0.62, 0.42], [0.7, 0.2], [0.66, -0.06], [0.56, -0.2], [0.44, -0.14], [0.52, 0.06], [0.46, 0.28]]; g.save(); g.globalCompositeOperation = "multiply"; g.beginPath(); pts.forEach((p) => g.lineTo(...on(...p))); g.closePath(); g.fillStyle = "#f0a08a"; g.fill(); g.restore(); },
  },
  // Gladiador del Coliseo Corrida
  { id: "glad_casco", ranura: "cabeza", es: "Casco de gladiador", en: "Gladiator helmet", tipo: "codigo", hueso: "head" },
  // Doflamingo
  { id: "pelo_doffy", ranura: "pelo", es: "Pelo rubio corto", en: "Short blond hair", tipo: "codigo", hueso: "head" },
  { id: "doffy_lentes", ranura: "nariz", es: "Lentes de Doflamingo", en: "Doflamingo's glasses", tipo: "codigo", hueso: "head" },
  { id: "doffy_abrigo", ranura: "abrigo", es: "Abrigo de plumas rosas", en: "Pink feather coat", tipo: "codigo", hueso: "chest" },
  P("doffy_pantalon", "piernas", "Pantalón rosa", "Pink pants", { malla: "garp_pantalon", tono: "#ff9fc4" }),
  // Buscador de tesoros
  { id: "panuelo_pirata", ranura: "cabeza", es: "Pañoleta pirata", en: "Pirate bandana", tipo: "codigo", hueso: "head" },
  // Nico Robin
  { id: "pelo_robin", ranura: "pelo", es: "Pelo negro largo", en: "Long black hair", tipo: "codigo", hueso: "head" },
  { id: "robin_sombrero", ranura: "cabeza", es: "Sombrero morado", en: "Purple hat", tipo: "codigo", hueso: "head" },
  P("robin_abrigo", "abrigo", "Abrigo morado", "Purple coat", { malla: "garp_capa", tono: "#b98cf0" }),
  P("robin_pantalon", "piernas", "Pantalón morado", "Purple pants", { malla: "garp_pantalon", tono: "#8f78d8" }),
  // Alabasta: el manto del desierto (del color de quien juega: desde arriba se sabe quién es quién)
  { id: "alabasta_manto", ranura: "cabeza", es: "Manto del desierto", en: "Desert headscarf", tipo: "codigo", hueso: "head" },
  // Mr. 5
  { id: "pelo_mr5", ranura: "pelo", es: "Pelo negro de picos", en: "Spiky black hair", tipo: "codigo", hueso: "head" },
  { id: "mr5_lentes", ranura: "nariz", es: "Lentes redondos", en: "Round sunglasses", tipo: "codigo", hueso: "head" },
  P("mr5_abrigo", "abrigo", "Gabardina café", "Brown trench coat", { malla: "garp_capa", tono: "#a8693a" }),
  P("mr5_pantalon", "piernas", "Pantalón café", "Brown pants", { malla: "garp_pantalon", tono: "#7a5236" }),
  // Nami
  { id: "pelo_nami", ranura: "pelo", es: "Pelo naranja", en: "Orange hair", tipo: "codigo", hueso: "head" },
  { id: "nami_falda", ranura: "piernas", es: "Falda naranja", en: "Orange skirt", tipo: "codigo", hueso: "spine" },
  // Mihawk
  { id: "pelo_mihawk", ranura: "pelo", es: "Pelo negro con patillas", en: "Black hair with sideburns", tipo: "codigo", hueso: "head" },
  { id: "mihawk_sombrero", ranura: "cabeza", es: "Sombrero de pluma", en: "Plumed hat", tipo: "codigo", hueso: "head" },
  { id: "mihawk_cruz", ranura: "cuello", es: "Cruz dorada", en: "Golden cross", tipo: "codigo", hueso: "chest" },
  P("mihawk_abrigo", "abrigo", "Abrigo negro", "Black coat", { malla: "garp_capa", tono: "#5a4470" }),
  P("mihawk_pantalon", "piernas", "Pantalón morado oscuro", "Dark purple pants", { malla: "garp_pantalon", tono: "#7d6a9c" }),
  {
    id: "mihawk_ojos", ranura: "cara", es: "Ojos de halcón, bigote y barba", en: "Hawk eyes, mustache and beard", tipo: "dibujo",
    dibuja(g, on) {
      const path = (pts) => { g.beginPath(); pts.forEach((p) => g.lineTo(...on(...p))); }; g.lineCap = g.lineJoin = "round";
      for (const s of [-1, 1]) {
        path([[s * 0.2, 0.33], [s * 0.42, 0.44], [s * 0.7, 0.5]]); g.strokeStyle = ink; g.lineWidth = 14; g.stroke(); // cejas de halcón
        path([[s * 0.05, -0.2], [s * 0.2, -0.245], [s * 0.36, -0.2], [s * 0.44, -0.1]]); g.lineWidth = 9; g.stroke(); // bigote con la punta hacia arriba
      }
      g.beginPath(); [[-0.12, -0.8], [0.12, -0.8], [0, -1]].forEach((p) => g.lineTo(...on(...p))); g.closePath(); g.fillStyle = ink; g.fill(); g.lineWidth = 6; g.stroke();
      for (const s of [-1, 1]) { const [x, y] = on(s * 0.455, 0.075); g.beginPath(); g.ellipse(x, y, 7.5, 11, 0, 0, 7); g.strokeStyle = "#ffc21f"; g.lineWidth = 5; g.stroke(); } // el anillo amarillo
    },
  },
  // Enel
  { id: "enel_gorro", ranura: "cabeza", es: "Gorro de Enel", en: "Enel's cap", tipo: "codigo", hueso: "head" },
  { id: "enel_orejas", ranura: "orejas", es: "Orejas largas con oro", en: "Long golden earlobes", tipo: "codigo", hueso: "head" },
  { id: "enel_tambores", ranura: "cadera", es: "Tambores del trueno", en: "Thunder drums", tipo: "codigo", hueso: "chest" },
  { id: "enel_brazaletes", ranura: "abrigo", es: "Brazaletes dorados", en: "Golden bracelets", tipo: "codigo", partes: [{ id: "enel_brazo", hueso: "foreL" }, { id: "enel_brazo_d", hueso: "foreR" }] },
  { id: "enel_faja", ranura: "cintura", es: "Tela azul cielo", en: "Sky blue cloth", tipo: "codigo", hueso: "spine" },
  P("enel_pantalon", "piernas", "Pantalón de lunares", "Dotted pants", { malla: "buggy_pantalon", tono: "#ff9a2e", lunares: "#2a1a30" }),
  {
    id: "enel_cara", ranura: "cara", es: "Mirada de dios", en: "God's gaze", tipo: "dibujo",
    dibuja(g, on, cara) {
      const path = (pts) => { g.beginPath(); pts.forEach((p) => g.lineTo(...on(...p))); }, oval = (x, y, rx, ry) => path(Array.from({ length: 41 }, (_, i) => [x + Math.cos((i / 40) * 6.2832) * rx, y + Math.sin((i / 40) * 6.2832) * ry])); g.lineCap = g.lineJoin = "round";
      if (cara === "ouch") { // la cara de susto más famosa de One Piece: los ojos salidos y la boca hasta el piso
        for (const s of [-1, 1]) { oval(s * 0.4, 0.2, 0.25, 0.36); g.fillStyle = "#fff"; g.fill(); g.strokeStyle = ink; g.lineWidth = 9; g.stroke(); oval(s * 0.36, 0.17, 0.035, 0.05); g.fillStyle = ink; g.fill(); path([[s * 0.2, 0.68], [s * 0.42, 0.75], [s * 0.6, 0.66]]); g.lineWidth = 8; g.stroke(); }
        oval(0, -0.6, 0.29, 0.36); g.fillStyle = "#8f1526"; g.fill(); g.save(); oval(0, -0.6, 0.29, 0.36); g.clip(); oval(0, -0.92, 0.24, 0.27); g.fillStyle = "#ff7f8c"; g.fill(); path([[-0.3, -0.24], [0.3, -0.24], [0.26, -0.35], [-0.26, -0.35]]); g.fillStyle = "#fff"; g.fill(); g.restore(); oval(0, -0.6, 0.29, 0.36); g.strokeStyle = ink; g.lineWidth = 10; g.stroke();
        path([[0.07, -0.12], [0.1, -0.3], [0.075, -0.5], [0.05, -0.3]]); g.fillStyle = "#c8ecff"; g.fill(); g.lineWidth = 4; g.stroke(); return;
      }
      for (const s of [-1, 1]) {
        path([[s * 0.24, 0.4], [s * 0.44, 0.47], [s * 0.66, 0.42]]); g.strokeStyle = "#5b4636"; g.lineWidth = 8; g.stroke(); // cejas delgadas
        if (cara === "open" || cara === "cat" || (cara === "wink" && s < 0)) { path([[s * 0.3, 0.33], [s * 0.61, 0.33], [s * 0.61, 0.115], [s * 0.3, 0.135]]); g.closePath(); g.fillStyle = "#fff"; g.fill(); path([[s * 0.29, 0.13], [s * 0.45, 0.15], [s * 0.63, 0.105]]); g.strokeStyle = ink; g.lineWidth = 10; g.stroke(); } // los ojos a medio cerrar
      }
    },
  },
  // Bartolomeo
  { id: "pelo_barto", ranura: "pelo", es: "Cresta verde", en: "Green cockscomb", tipo: "codigo", hueso: "head" },
  { id: "barto_arete", ranura: "nariz", es: "Argolla de la nariz", en: "Nose ring", tipo: "codigo", hueso: "head" },
  { id: "barto_cuello", ranura: "cuello", es: "Cuello de piel", en: "Fur collar", tipo: "codigo", hueso: "chest" },
  P("barto_abrigo", "abrigo", "Abrigo morado oscuro", "Dark purple coat", { malla: "garp_capa", tono: "#6f4a92" }),
  P("barto_pantalon", "piernas", "Pantalón de rayas", "Striped pants", { malla: "buggy_pantalon", tono: "#ffd257", rayas: "#8a4a22" }),
  {
    id: "barto_cara", ranura: "cara", es: "Colmillos y lágrimas de fan", en: "Fangs and fan tears", tipo: "dibujo",
    dibuja(g, on, cara) {
      const path = (pts) => { g.beginPath(); pts.forEach((p) => g.lineTo(...on(...p))); }; g.lineCap = g.lineJoin = "round";
      for (const s of [-1, 1]) { path([[s * 0.22, 0.36], [s * 0.44, 0.5], [s * 0.68, 0.44]]); g.strokeStyle = "#1c6b36"; g.lineWidth = 11; g.stroke(); }
      if (cara === "cry" || cara === "stars") { // la emoción de ver a Luffy: ríos de lágrimas y la boca temblando
        for (const s of [-1, 1]) { path([[s * 0.3, 0.02], [s * 0.6, 0.02], [s * 0.64, -0.45], [s * 0.58, -0.86], [s * 0.36, -0.88], [s * 0.3, -0.45]]); g.closePath(); g.fillStyle = "#9fe2ff"; g.fill(); g.strokeStyle = "#3f8fd0"; g.lineWidth = 5; g.stroke(); path([[s * 0.42, -0.08], [s * 0.45, -0.46], [s * 0.45, -0.74]]); g.strokeStyle = "#ffffff"; g.lineWidth = 8; g.stroke(); }
        path([[-0.24, -0.28], [0, -0.2], [0.24, -0.28], [0.2, -0.6], [0, -0.68], [-0.2, -0.6]]); g.closePath(); g.fillStyle = "#8f1526"; g.fill(); g.strokeStyle = ink; g.lineWidth = 8; g.stroke();
        for (const s of [-1, 1]) { path([[s * 0.2, -0.27], [s * 0.1, -0.24], [s * 0.14, -0.42]]); g.closePath(); g.fillStyle = "#fff"; g.fill(); g.lineWidth = 4; g.stroke(); }
      } else for (const s of [-1, 1]) { path([[s * 0.19, -0.2], [s * 0.07, -0.21], [s * 0.13, -0.4]]); g.closePath(); g.fillStyle = "#fff"; g.fill(); g.strokeStyle = ink; g.lineWidth = 5; g.stroke(); }
    },
  },
  // Usopp
  { id: "pelo_usopp", ranura: "pelo", es: "Pelo chino negro", en: "Curly black hair", tipo: "codigo", hueso: "head" },
  { id: "usopp_panuelo", ranura: "cabeza", es: "Pañoleta con goggles", en: "Bandana with goggles", tipo: "codigo", hueso: "head" },
  { id: "cazador_panuelo", ranura: "cabeza", es: "Pañoleta de cazador", en: "Hunter bandana", tipo: "codigo", hueso: "head" },
  { id: "usopp_nariz", ranura: "nariz", es: "Nariz larga", en: "Long nose", tipo: "codigo", hueso: "head" },
  { id: "usopp_tirantes", ranura: "torso", es: "Tirantes cafés", en: "Brown suspenders", tipo: "codigo", hueso: "chest" },
  P("usopp_pantalon", "piernas", "Pantalón café claro", "Tan pants", { malla: "buggy_pantalon", tono: "#c79a58" }),
  // Isla del Cielo
  { id: "alas_cielo", ranura: "cadera", es: "Alitas del cielo", en: "Sky wings", tipo: "codigo", hueso: "chest" },
  // Shanks
  { id: "pelo_shanks", ranura: "pelo", es: "Pelo rojo", en: "Red hair", tipo: "codigo", hueso: "head" },
  P("shanks_capa", "abrigo", "Capa negra", "Black cape", { malla: "garp_capa", tono: "#4a4660" }),
  P("shanks_pantalon", "piernas", "Pantalón café claro", "Light brown pants", { malla: "garp_pantalon", tono: "#d8a878" }),
  {
    id: "shanks_cicatriz", ranura: "cara", es: "Las tres cicatrices", en: "The three scars", tipo: "dibujo",
    dibuja(g, on) {
      g.lineCap = "round"; g.strokeStyle = "#c33a48"; g.lineWidth = 7; for (const d of [0, 0.1, 0.2]) { g.beginPath(); [[0.32 + d, 0.52 - d * 0.3], [0.38 + d, 0.2], [0.4 + d, -0.16 + d * 0.3]].forEach((p) => g.lineTo(...on(...p))); g.stroke(); }
      g.fillStyle = "#c9b4b4"; for (let i = 0; i < 26; i++) { const a = -1.1 + (i / 25) * 2.2, k = i % 2 ? 0.9 : 0.8, [x, y] = on(Math.sin(a) * 0.55 * k, -0.42 - Math.cos(a) * 0.48 * k); g.beginPath(); g.arc(x, y, 2.4, 0, 7); g.fill(); }
    },
  },
  // Gecko Moria
  { id: "pelo_moria", ranura: "pelo", es: "Pelo morado en picos", en: "Spiky purple hair", tipo: "codigo", hueso: "head" },
  { id: "moria_cuernos", ranura: "cabeza", es: "Cuernos de Moria", en: "Moria's horns", tipo: "codigo", hueso: "head" },
  { id: "moria_orejas", ranura: "orejas", es: "Orejas puntiagudas", en: "Pointy ears", tipo: "codigo", hueso: "head" },
  { id: "moria_cuello", ranura: "cuello", es: "Cuello alto y cruz", en: "High collar and cross", tipo: "codigo", hueso: "chest" },
  P("moria_abrigo", "abrigo", "Abrigo gótico", "Gothic coat", { malla: "garp_capa", tono: "#4d3a6b" }),
  P("moria_pantalon", "piernas", "Pantalón de rayas moradas", "Purple striped pants", { malla: "buggy_pantalon", tono: "#6d55a0", rayas: "#3c2b60" }),
  {
    id: "moria_cara", ranura: "cara", es: "Cara cosida y colmillos", en: "Stitched face and fangs", tipo: "dibujo",
    dibuja(g, on, cara) {
      const path = (pts) => { g.beginPath(); pts.forEach((p) => g.lineTo(...on(...p))); }, fill = (pts, c, w = 6) => { path(pts); g.closePath(); g.fillStyle = c; g.fill(); if (w) { g.strokeStyle = ink; g.lineWidth = w; g.stroke(); } }; g.lineCap = g.lineJoin = "round";
      path([[0, 0.98], [0.012, 0.7], [-0.01, 0.42], [0, 0.16]]); g.strokeStyle = "#5b3f86"; g.lineWidth = 6; g.stroke(); for (let i = 0; i < 6; i++) { const y = 0.9 - i * 0.135; path([[-0.075, y + 0.015], [0.075, y - 0.015]]); g.lineWidth = 5; g.stroke(); } // la cosida de la frente
      for (const s of [-1, 1]) { path([[s * 0.2, 0.36], [s * 0.42, 0.52], [s * 0.7, 0.56]]); g.strokeStyle = "#5b2f8f"; g.lineWidth = 14; g.stroke(); path([[s * 0.24, 0.0], [s * 0.45, -0.1], [s * 0.66, 0.0]]); g.strokeStyle = "#a98bd6"; g.lineWidth = 8; g.stroke(); } // cejas y ojeras
      const dientes = (n, w, arriba, abajo, boca, y0) => { const m = []; for (let i = 0; i <= 14; i++) { const u = -1 + i / 7; m.push([u * w, arriba(u)]); } for (let i = 14; i >= 0; i--) { const u = -1 + i / 7; m.push([u * w, abajo(u)]); } fill(m, boca, 0); g.save(); path(m); g.closePath(); g.clip(); for (let i = 0; i < n; i++) { const u = -1 + ((i + 0.5) / n) * 2, d = 1 / n; fill([[(u - d) * w, arriba(u - d) + 0.03], [(u + d) * w, arriba(u + d) + 0.03], [u * w, arriba(u) - y0]], "#fff", 3); fill([[(u - d) * w, abajo(u - d) - 0.03], [(u + d) * w, abajo(u + d) - 0.03], [u * w, abajo(u) + y0 * 0.8]], "#fff", 3); } g.restore(); path([...m, m[0]]); g.strokeStyle = ink; g.lineWidth = 9; g.stroke(); };
      if (cara === "blink") { fill([[-0.19, -0.27], [0, -0.2], [0.19, -0.27], [0.18, -0.5], [0.09, -0.65], [0, -0.68], [-0.09, -0.65], [-0.18, -0.5]], "#7a1f3c"); for (const s of [-1, 1]) fill([[s * 0.16, -0.26], [s * 0.05, -0.215], [s * 0.1, -0.4]], "#fff", 3); fill([[0.15, -0.5], [0.2, -0.68], [0.165, -0.82], [0.12, -0.68]], "#bfe6ff", 4); } // dormido, con la baba
      else if (cara === "ouch") dientes(7, 0.5, (u) => -0.12 - 0.1 * u * u, (u) => -0.86 + 0.42 * u * u, "#8f1526", 0.17); // el grito
      else if (cara === "wink") dientes(7, 0.4, (u) => -0.22 + 0.07 * u * u, (u) => -0.65 + 0.3 * u * u, "#7a1f3c", 0.12);
      else dientes(9, 0.55, (u) => -0.19 + 0.12 * u * u, (u) => -0.7 + 0.46 * u * u, "#8f1526", 0.13);
    },
  },
  // Perona
  { id: "pelo_perona", ranura: "pelo", es: "Coletas rosas de caireles", en: "Pink ringlet pigtails", tipo: "codigo", hueso: "head" },
  { id: "perona_corona", ranura: "cabeza", es: "Coronita dorada", en: "Little gold crown", tipo: "codigo", hueso: "head" },
  { id: "perona_capa", ranura: "abrigo", es: "Capita roja", en: "Little red cape", tipo: "codigo", hueso: "chest" },
  { id: "perona_falda", ranura: "piernas", es: "Falda negra con encaje", en: "Black lace skirt", tipo: "codigo", hueso: "spine" },
  { id: "perona_sombrilla", ranura: "cadera", es: "Sombrilla roja", en: "Red parasol", tipo: "codigo", hueso: "chest" },
  {
    id: "perona_cara", ranura: "cara", es: "Pestañas y chapitas", en: "Lashes and blush", tipo: "dibujo",
    dibuja(g, on, cara) {
      g.lineCap = "round"; for (const s of [-1, 1]) { if (cara !== "ouch" && cara !== "stars") for (const [a, b] of [[[0.58, 0.28], [0.74, 0.4]], [[0.62, 0.2], [0.8, 0.26]], [[0.52, 0.34], [0.62, 0.5]]]) { g.beginPath(); g.lineTo(...on(s * a[0], a[1])); g.lineTo(...on(s * b[0], b[1])); g.strokeStyle = ink; g.lineWidth = 6; g.stroke(); } const [x, y] = on(s * 0.58, -0.17); g.beginPath(); g.ellipse(x, y, 13, 7.5, 0, 0, 7); g.fillStyle = "#ff9fb8b8"; g.fill(); }
    },
  },
  // Kaido
  { id: "pelo_kaido", ranura: "pelo", es: "Pelo negro larguísimo", en: "Very long black hair", tipo: "codigo", hueso: "head" },
  { id: "kaido_cuernos", ranura: "cabeza", es: "Cuernos de Kaido", en: "Kaido's horns", tipo: "codigo", hueso: "head" },
  { id: "kaido_bigote", ranura: "nariz", es: "Bigotes largos", en: "Long mustache", tipo: "codigo", hueso: "head" },
  { id: "kaido_cuello", ranura: "cuello", es: "Cuello de piel rosa", en: "Pink fur collar", tipo: "codigo", hueso: "chest" },
  { id: "kaido_cuerda", ranura: "cintura", es: "Cuerda trenzada", en: "Braided rope", tipo: "codigo", hueso: "spine" },
  P("kaido_abrigo", "abrigo", "Abrigo morado", "Violet coat", { malla: "garp_capa", tono: "#6d4bb8" }),
  P("kaido_pantalon", "piernas", "Pantalón azul grisáceo", "Slate pants", { malla: "buggy_pantalon", tono: "#7f8fc8" }),
  {
    id: "kaido_cara", ranura: "cara", es: "Mirada de dragón", en: "Dragon's glare", tipo: "dibujo",
    dibuja(g, on, cara) {
      const path = (pts) => { g.beginPath(); pts.forEach((p) => g.lineTo(...on(...p))); }, oval = (x, y, rx, ry) => path(Array.from({ length: 41 }, (_, i) => [x + Math.cos((i / 40) * 6.2832) * rx, y + Math.sin((i / 40) * 6.2832) * ry])); g.lineCap = g.lineJoin = "round";
      /** El ojo abierto: amarillo, con la pupila de dragón y el párpado enojado encima. */
      const ojo = (s, k = 1) => {
        oval(s * 0.455, 0.06, 0.225, 0.27 * k); g.fillStyle = "#fff6dc"; g.fill(); g.save(); oval(s * 0.455, 0.06, 0.225, 0.27 * k); g.clip();
        oval(s * 0.435, 0.04, 0.165, 0.21); g.fillStyle = "#ffb000"; g.fill(); g.strokeStyle = "#d2451e"; g.lineWidth = 8; g.stroke(); oval(s * 0.435, 0.04, 0.046, 0.185); g.fillStyle = ink; g.fill(); oval(s * 0.435 - 0.06, 0.13, 0.035, 0.045); g.fillStyle = "#fff"; g.fill();
        path([[s * 0.16, 0.13], [s * 0.72, 0.42], [s * 0.72, 0.6], [s * 0.16, 0.6]]); g.closePath(); g.fillStyle = "#cfcfdb"; g.fill(); g.restore(); oval(s * 0.455, 0.06, 0.225, 0.27 * k); g.strokeStyle = ink; g.lineWidth = 9; g.stroke(); path([[s * 0.2, 0.15], [s * 0.7, 0.4]]); g.lineWidth = 15; g.stroke();
      };
      const enojada = cara === "open" || cara === "wink" || cara === "stars" || cara === "cat";
      for (const s of [-1, 1]) { path(enojada ? [[s * 0.14, 0.25], [s * 0.4, 0.42], [s * 0.72, 0.56]] : cara === "ouch" ? [[s * 0.18, 0.26], [s * 0.42, 0.32], [s * 0.66, 0.44]] : [[s * 0.22, 0.4], [s * 0.45, 0.45], [s * 0.68, 0.38]]); g.strokeStyle = "#2a2440"; g.lineWidth = 19; g.stroke(); }
      if (enojada && cara !== "cat") ojo(-1); if (cara === "open" || cara === "stars") ojo(1);
      if (enojada) for (const s of [-1, 1]) { path([[s * 0.2, -0.33], [s * 0.1, -0.33], [s * 0.15, -0.47]]); g.closePath(); g.fillStyle = "#fff"; g.fill(); g.strokeStyle = ink; g.lineWidth = 4; g.stroke(); } // colmillos
      if (cara === "blink") { oval(0.12, -0.62, 0.05, 0.05); g.fillStyle = "#bfe6ff"; g.fill(); g.strokeStyle = ink; g.lineWidth = 4; g.stroke(); } // la babita
      if (cara !== "open") { path([[-0.7, -0.02], [-0.6, -0.1]]); g.strokeStyle = "#ff7f93"; g.lineWidth = 7; g.stroke(); path([[0.7, -0.02], [0.6, -0.1]]); g.stroke(); } // chapeado de tanto sake
    },
  },
  // Ladrones de Wano
  { id: "ladron_panuelo", ranura: "cabeza", es: "Pañuelo de ladrón", en: "Thief's headscarf", tipo: "codigo", hueso: "head" },
  { id: "ladron_bulto", ranura: "cadera", es: "Bulto con tesoro", en: "Bundle of treasure", tipo: "codigo", hueso: "chest" },
  // Foxy
  { id: "pelo_foxy", ranura: "pelo", es: "Pelo de zorro", en: "Fox hair", tipo: "codigo", hueso: "head" },
  { id: "pelo_foxy_box", ranura: "pelo", es: "Pelo de zorro azul", en: "Blue fox hair", tipo: "codigo", hueso: "head" },
  { id: "foxy_nariz", ranura: "nariz", es: "Nariz de Foxy", en: "Foxy's nose", tipo: "codigo", hueso: "head" },
  { id: "foxy_cuello", ranura: "cuello", es: "Cuello de feria", en: "Carnival collar", tipo: "codigo", hueso: "chest" },
  P("foxy_abrigo", "abrigo", "Abrigo rosa mexicano", "Magenta coat", { malla: "garp_capa", tono: "#d8477c" }),
  P("foxy_pantalon", "piernas", "Pantalón de rayas de feria", "Carnival striped pants", { malla: "buggy_pantalon", tono: "#ffcf3f", rayas: "#7a4fc4" }),
  {
    id: "foxy_cara", ranura: "cara", es: "Sonrisa tramposa", en: "Cheater's grin", tipo: "dibujo",
    dibuja(g, on, cara) {
      const path = (pts) => { g.beginPath(); pts.forEach((p) => g.lineTo(...on(...p))); }; g.lineCap = g.lineJoin = "round";
      for (const s of [-1, 1]) { path(cara === "ouch" || cara === "cry" ? [[s * 0.2, 0.5], [s * 0.44, 0.46], [s * 0.66, 0.34]] : [[s * 0.2, 0.34], [s * 0.42, 0.5], [s * 0.7, 0.56]]); g.strokeStyle = "#3d3160"; g.lineWidth = 13; g.stroke(); for (const d of [0, 0.075]) { path([[s * 0.66, -0.12 - d], [s * 0.82, -0.09 - d * 1.5]]); g.strokeStyle = ink; g.lineWidth = 5; g.stroke(); } } // cejas y bigotes de zorro
      if (cara === "ouch" || cara === "cry" || cara === "blink") return;
      const w = 0.5, m = []; for (let i = 0; i <= 14; i++) { const u = -1 + i / 7; m.push([u * w, -0.24 + 0.13 * u * u]); } for (let i = 14; i >= 0; i--) { const u = -1 + i / 7; m.push([u * w, -0.82 + 0.7 * u * u]); } path(m); g.closePath(); g.fillStyle = "#fff"; g.fill(); g.strokeStyle = ink; g.lineWidth = 8; g.stroke(); g.save(); path(m); g.closePath(); g.clip(); path([[-0.6, -0.5], [0.6, -0.5]]); g.lineWidth = 5; g.stroke(); for (let i = -3; i <= 3; i++) { path([[i * 0.12, -0.1], [i * 0.12, -0.8]]); g.stroke(); } g.restore();
    },
  },
  // Boa Hancock
  { id: "pelo_boa", ranura: "pelo", es: "Pelo negro de princesa", en: "Long black princess hair", tipo: "codigo", partes: [{ id: "boa_pelo", hueso: "head" }, { id: "boa_melena", hueso: "chest" }] },
  { id: "boa_aretes", ranura: "orejas", es: "Aretes de serpiente", en: "Snake earrings", tipo: "codigo", hueso: "head" },
  { id: "boa_blusa", ranura: "torso", es: "Blusa de emperatriz", en: "Empress blouse", tipo: "codigo", hueso: "chest" },
  { id: "boa_falda", ranura: "piernas", es: "Falda larga con serpiente", en: "Long skirt with snake belt", tipo: "codigo", hueso: "spine" },
  P("boa_capa", "abrigo", "Capa blanca de Shichibukai", "White Warlord cape", { malla: "garp_capa", tono: "#ffffff" }),
  P("boa_zapatos", "pies", "Zapatos rojos", "Red shoes", { malla: "zapatos_cafes", tono: "#ff4f78" }),
  {
    id: "boa_cara", ranura: "cara", es: "Mirada de emperatriz", en: "Empress gaze", tipo: "dibujo",
    dibuja(g, on, cara) {
      const path = (pts) => { g.beginPath(); pts.forEach((p) => g.lineTo(...on(...p))); }; g.lineCap = g.lineJoin = "round";
      for (const s of [-1, 1]) {
        if (cara !== "ouch" && cara !== "stars") for (const [a, b] of [[[0.6, 0.2], [0.8, 0.3]], [[0.56, 0.29], [0.72, 0.43]]]) { path([[s * a[0], a[1]], [s * b[0], b[1]]]); g.strokeStyle = ink; g.lineWidth = 7; g.stroke(); }
        path(cara === "ouch" || cara === "cry" ? [[s * 0.24, 0.5], [s * 0.44, 0.47], [s * 0.64, 0.38]] : [[s * 0.22, 0.38], [s * 0.44, 0.5], [s * 0.68, 0.5]]); g.strokeStyle = "#2a2342"; g.lineWidth = 8; g.stroke();
        const [x, y] = on(s * 0.6, -0.17); g.beginPath(); g.ellipse(x, y, 14, 8, 0, 0, 7); g.fillStyle = "#ff7fa866"; g.fill();
      }
    },
  },
  // Las Kuja: las que se salvan de su mirada
  { id: "pelo_kuja", ranura: "pelo", es: "Pelo castaño corto", en: "Short brown hair", tipo: "codigo", hueso: "head" },
  { id: "kuja_tocado", ranura: "cabeza", es: "Tocado de plumas", en: "Feather headband", tipo: "codigo", hueso: "head" },
  { id: "kuja_falda", ranura: "piernas", es: "Falda de leopardo", en: "Leopard skirt", tipo: "codigo", hueso: "spine" },
  {
    id: "flechazo", ranura: "cara", es: "Ojos de corazón", en: "Heart eyes", tipo: "dibujo", // solo con la cara «stars»: así se queda quien la mira
    dibuja(g, on, cara) {
      if (cara !== "stars") return; g.lineJoin = "round"; for (const s of [-1, 1]) { const [x, y] = on(s * 0.455, 0.06), r = 38; g.beginPath(); g.moveTo(x, y + r * 1.05); g.bezierCurveTo(x - r * 1.75, y - r * 0.15, x - r * 0.85, y - r * 1.35, x, y - r * 0.45); g.bezierCurveTo(x + r * 0.85, y - r * 1.35, x + r * 1.75, y - r * 0.15, x, y + r * 1.05); g.fillStyle = "#ff3f86"; g.fill(); g.strokeStyle = ink; g.lineWidth = 7; g.stroke(); g.beginPath(); g.ellipse(x - r * 0.48, y - r * 0.4, 5, 7, 0.5, 0, 7); g.fillStyle = "#fff"; g.fill(); }
    },
  },
  // Los que saquean (Davy Back)
  { id: "saqueo_panuelo", ranura: "cabeza", es: "Pañoleta de lunares", en: "Polka dot bandana", tipo: "codigo", hueso: "head" },
  { id: "saqueo_parche", ranura: "nariz", es: "Parche", en: "Eye patch", tipo: "codigo", hueso: "head" },
  // Conis (Skypiea)
  { id: "pelo_conis", ranura: "pelo", es: "Pelo rubio con antenas", en: "Blonde hair with antennae", tipo: "codigo", hueso: "head" },
  { id: "pelo_sugar", ranura: "pelo", es: "Pelo aguamarina corto", en: "Short aqua hair", tipo: "codigo", hueso: "head" },
  { id: "sugar_vestido", ranura: "abrigo", es: "Vestido azul con cuello blanco", en: "Blue dress with white collar", tipo: "codigo", hueso: "chest" },
  { id: "sugar_falda", ranura: "piernas", es: "Falda azul de lunares", en: "Blue polka-dot skirt", tipo: "codigo", hueso: "spine" },
  { id: "conis_vestido", ranura: "abrigo", es: "Vestido coral", en: "Coral dress", tipo: "codigo", hueso: "chest" },
  { id: "conis_falda", ranura: "piernas", es: "Falda coral", en: "Coral skirt", tipo: "codigo", hueso: "spine" },
  P("conis_zapatos", "pies", "Zapatos blancos", "White shoes", { malla: "zapatos_cafes", tono: "#ffffff" }),
  // Miss Goldenweek
  { id: "pelo_semana", ranura: "pelo", es: "Trenzas de bolitas", en: "Beaded braids", tipo: "codigo", hueso: "head" },
  { id: "semana_sombrero", ranura: "cabeza", es: "Sombrero de Miss Goldenweek", en: "Miss Goldenweek's hat", tipo: "codigo", hueso: "head" },
  P("semana_camisa", "abrigo", "Camisa azul de flores", "Blue floral shirt", { malla: "garp_capa", tono: "#4aa6f2", lunares: "#ffffff" }),
  { id: "semana_falda", ranura: "piernas", es: "Falda blanca", en: "White skirt", tipo: "codigo", hueso: "spine" },
  { id: "semana_pincel", ranura: "cadera", es: "Pincel gigante", en: "Giant paintbrush", tipo: "codigo", hueso: "chest" },
  {
    id: "semana_cara", ranura: "cara", es: "Chapitas redondas", en: "Round blush", tipo: "dibujo",
    dibuja(g, on) { g.lineCap = "round"; for (const s of [-1, 1]) { const [x, y] = on(s * 0.6, -0.26); g.beginPath(); g.arc(x, y, 34, 0, 7); g.fillStyle = "#ff9a90"; g.fill(); g.beginPath(); [[s * 0.28, 0.42], [s * 0.45, 0.46], [s * 0.6, 0.42]].forEach((p) => g.lineTo(...on(...p))); g.strokeStyle = "#7a2a24"; g.lineWidth = 9; g.stroke(); } },
  },
  // Los que pintan (La trampa de colores)
  { id: "pelo_pintor", ranura: "pelo", es: "Pelo corto café", en: "Short brown hair", tipo: "codigo", hueso: "head" },
  { id: "pintor_boina", ranura: "cabeza", es: "Boina de pintor", en: "Painter's beret", tipo: "codigo", hueso: "head" },
  { id: "pintor_overol", ranura: "abrigo", es: "Overol manchado", en: "Paint-splashed overalls", tipo: "codigo", hueso: "chest" },
  P("pintor_pantalon", "piernas", "Pantalón de pintor", "Painter's pants", { malla: "buggy_pantalon", tono: "#ffedd0" }),
  // Queen
  { id: "pelo_queen", ranura: "pelo", es: "Trenza rubia larguísima", en: "Very long blond braid", tipo: "codigo", hueso: "head" },
  { id: "queen_lentes", ranura: "nariz", es: "Lentes oscuros de Queen", en: "Queen's sunglasses", tipo: "codigo", hueso: "head" },
  { id: "queen_bigote", ranura: "cuello", es: "Bigote y puro", en: "Mustache and cigar", tipo: "codigo", hueso: "head" },
  { id: "queen_tirantes", ranura: "torso", es: "Tirantes con calavera", en: "Skull suspenders", tipo: "codigo", hueso: "chest" },
  { id: "queen_brazo", ranura: "abrigo", es: "Brazo de máquina", en: "Mechanical arm", tipo: "codigo", hueso: "foreL" },
  P("queen_pantalon", "piernas", "Pantalón bombacho morado", "Purple baggy pants", { malla: "buggy_pantalon", tono: "#54407c" }),
  // Samuráis de Wano (La plaga de Queen): el sombrero y la chaqueta son del color de quien juega
  { id: "samurai_kasa", ranura: "cabeza", es: "Sombrero de samurái", en: "Samurai hat", tipo: "codigo", hueso: "head" },
  { id: "pelo_samurai", ranura: "pelo", es: "Pelo negro con colita", en: "Black hair with ponytail", tipo: "codigo", hueso: "head" },
  P("samurai_haori", "abrigo", "Chaqueta de samurái", "Samurai jacket", { malla: "garp_capa", tono: "jugador" }),
  // Discípulos de Kung-Fu de los dugongos (La estampida): la cinta y la chaqueta son del color de quien juega
  { id: "discipulo_cinta", ranura: "cabeza", es: "Gorra y cinta de Kung-Fu", en: "Kung Fu cap and headband", tipo: "codigo", hueso: "head" },
  { id: "pelo_discipulo", ranura: "pelo", es: "Pelo negro cortito", en: "Short black hair", tipo: "codigo", hueso: "head" },
  P("discipulo_faja", "cintura", "Cinta negra", "Black belt", { malla: "faja_amarilla", tono: "#3a3344" }),
  P("discipulo_pantalon", "piernas", "Pantalón de Kung-Fu", "Kung Fu pants", { malla: "buggy_pantalon", tono: "#fff1d6" }),
  // Crocodile
  { id: "pelo_croc", ranura: "pelo", es: "Pelo negro hacia atrás", en: "Slicked-back black hair", tipo: "codigo", hueso: "head" },
  { id: "croc_puro", ranura: "nariz", es: "Puro", en: "Cigar", tipo: "codigo", hueso: "head" },
  { id: "croc_arete", ranura: "orejas", es: "Arete de oro", en: "Gold earring", tipo: "codigo", hueso: "head" },
  { id: "croc_piel", ranura: "cuello", es: "Cuello de piel y pañuelo", en: "Fur collar and scarf", tipo: "codigo", hueso: "chest" },
  { id: "croc_garfio", ranura: "cadera", es: "Garfio de oro", en: "Gold hook", tipo: "codigo", hueso: "foreL" },
  P("croc_abrigo", "abrigo", "Abrigo de piel", "Fur coat", { malla: "garp_capa", tono: "#575063" }),
  P("croc_chaleco", "torso", "Chaleco naranja de rayas", "Striped orange vest", { malla: "buggy_camisa", tono: "#e2913f" }),
  P("croc_pantalon", "piernas", "Pantalón café oscuro", "Dark brown pants", { malla: "garp_pantalon", tono: "#6b5148" }),
  {
    id: "croc_cara", ranura: "cara", es: "Cicatriz cosida", en: "Stitched scar", tipo: "dibujo",
    dibuja(g, on, cara) {
      const path = (pts) => { g.beginPath(); pts.forEach((p) => g.lineTo(...on(...p))); }; g.lineCap = g.lineJoin = "round"; const abre = cara !== "blink" && cara !== "happy" && cara !== "ouch" && cara !== "cry";
      const linea = Array.from({ length: 25 }, (_, i) => { const x = -0.86 + (i / 24) * 1.72; return [x, -0.13 + Math.sin(i * 1.3) * 0.012 - x * x * 0.03]; }); path(linea); g.strokeStyle = "#7a4a3c"; g.lineWidth = 9; g.stroke(); for (let i = 0; i < 11; i++) { const x = -0.78 + i * 0.156, y = -0.13 - x * x * 0.03; path([[x - 0.012, y + 0.075], [x + 0.012, y - 0.075]]); g.lineWidth = 6; g.stroke(); }
      for (const s of [-1, 1]) { if (abre) { path([[s * 0.14, 0.16], [s * 0.74, 0.22], [s * 0.76, 0.5], [s * 0.14, 0.46]]); g.closePath(); g.fillStyle = "#fdf0e6"; g.fill(); path([[s * 0.2, 0.16], [s * 0.44, 0.2], [s * 0.7, 0.21]]); g.strokeStyle = ink; g.lineWidth = 11; g.stroke(); } path([[s * 0.18, 0.3], [s * 0.42, 0.4], [s * 0.7, 0.42]]); g.strokeStyle = "#2a2734"; g.lineWidth = 14; g.stroke(); } // mirada de sueño, cejas pesadas
    },
  },
  // La foto de SE BUSCA
  // La ruta del Grand Line: Gol D. Roger y el abrigo de capitán de quien juega
  { id: "pelo_roger", ranura: "pelo", es: "Pelo negro de Roger", en: "Roger's black hair", tipo: "codigo", hueso: "head" },
  { id: "roger_bigote", ranura: "nariz", es: "Bigote del Rey de los Piratas", en: "Pirate King's moustache", tipo: "codigo", hueso: "head" },
  P("roger_abrigo", "abrigo", "Abrigo rojo de capitán", "Red captain coat", { malla: "garp_capa", tono: "#c9302c" }),
  P("capitan_abrigo", "abrigo", "Abrigo de capitán de tu color", "Captain coat in your color", { malla: "garp_capa", tono: "jugador" }),
  { id: "novato_sombrero", ranura: "cabeza", es: "Tricornio pirata", en: "Pirate tricorn", tipo: "codigo", hueso: "head" },
  { id: "attachan_gorra", ranura: "cabeza", es: "Gorra de fotógrafo de la Marina", en: "Marine photographer cap", tipo: "codigo", hueso: "head" },
  // Con la plaga: cuernos de hielo y ojos rojos
  { id: "plaga_cuernos", ranura: "orejas", es: "Cuernos de hielo", en: "Ice horns", tipo: "codigo", hueso: "head" },
  {
    id: "plaga_cara", ranura: "cara", es: "Ojos rojos de la plaga", en: "Red plague eyes", tipo: "dibujo",
    dibuja(g, on, cara) {
      const path = (pts) => { g.beginPath(); pts.forEach((p) => g.lineTo(...on(...p))); }, oval = (x, y, rx, ry) => path(Array.from({ length: 41 }, (_, i) => [x + Math.cos((i / 40) * 6.2832) * rx, y + Math.sin((i / 40) * 6.2832) * ry])); g.lineCap = g.lineJoin = "round"; const abre = cara !== "blink" && cara !== "happy" && cara !== "ouch" && cara !== "cry";
      for (const s of [-1, 1]) {
        if (abre) { oval(s * 0.44, 0.09, 0.2, 0.26); g.fillStyle = "#fff"; g.fill(); g.save(); oval(s * 0.44, 0.09, 0.2, 0.26); g.clip(); oval(s * 0.42, 0.06, 0.135, 0.18); g.fillStyle = "#ff1f3a"; g.fill(); oval(s * 0.42, 0.06, 0.05, 0.075); g.fillStyle = "#5a0012"; g.fill(); path([[s * 0.12, 0.2], [s * 0.72, 0.42], [s * 0.72, 0.6], [s * 0.12, 0.6]]); g.closePath(); g.fillStyle = "#7fb6e0"; g.fill(); g.restore(); oval(s * 0.44, 0.09, 0.2, 0.26); g.strokeStyle = ink; g.lineWidth = 8; g.stroke(); }
        path([[s * 0.16, 0.24], [s * 0.42, 0.37], [s * 0.7, 0.5]]); g.strokeStyle = "#1d3f78"; g.lineWidth = 15; g.stroke();
        path([[s * 0.52, -0.2], [s * 0.6, -0.12], [s * 0.68, -0.2]]); g.strokeStyle = "#ffffff"; g.lineWidth = 6; g.stroke(); path([[s * 0.6, -0.12], [s * 0.6, -0.32]]); g.stroke(); // escarcha en los cachetes
      }
      if (cara === "ouch" || cara === "cry") return; oval(0, -0.42, 0.26, 0.17); g.fillStyle = "#5a0f2c"; g.fill(); g.save(); oval(0, -0.42, 0.26, 0.17); g.clip(); for (const x of [-0.19, -0.065, 0.065, 0.19]) { path([[x - 0.065, -0.22], [x + 0.065, -0.22], [x, -0.42]]); g.closePath(); g.fillStyle = "#fff"; g.fill(); path([[x - 0.02, -0.62], [x + 0.1, -0.62], [x + 0.04, -0.46]]); g.closePath(); g.fill(); } g.restore(); oval(0, -0.42, 0.26, 0.17); g.strokeStyle = ink; g.lineWidth = 8; g.stroke();
    },
  },
  // Franky
  { id: "pelo_franky", ranura: "pelo", es: "Copete azul", en: "Blue pompadour", tipo: "codigo", hueso: "head" },
  { id: "franky_lentes", ranura: "cabeza", es: "Lentes en la frente", en: "Sunglasses on forehead", tipo: "codigo", hueso: "head" },
  { id: "franky_nariz", ranura: "nariz", es: "Nariz de metal", en: "Metal nose", tipo: "codigo", hueso: "head" },
  { id: "franky_cadena", ranura: "cuello", es: "Cadena de oro", en: "Gold chain", tipo: "codigo", hueso: "chest" },
  { id: "franky_brazos", ranura: "cadera", es: "Brazotes con estrellas", en: "Big star arms", tipo: "codigo", partes: [{ id: "franky_brazo", hueso: "foreL" }, { id: "franky_brazo_d", hueso: "foreR" }] },
  P("franky_short", "piernas", "Short azul", "Blue shorts", { malla: "luffy_short", tono: "#4f7fd0" }),
  {
    id: "franky_cara", ranura: "cara", es: "Cejas y barba de Franky", en: "Franky's brows and beard", tipo: "dibujo",
    dibuja(g, on, cara) {
      const path = (pts) => { g.beginPath(); pts.forEach((p) => g.lineTo(...on(...p))); }; g.lineCap = g.lineJoin = "round"; const susto = cara === "ouch" || cara === "cry";
      for (const s of [-1, 1]) { path(susto ? [[s * 0.22, 0.5], [s * 0.44, 0.45], [s * 0.66, 0.34]] : [[s * 0.2, 0.32], [s * 0.44, 0.46], [s * 0.7, 0.46]]); g.strokeStyle = "#1f8fc4"; g.lineWidth = 15; g.stroke(); }
      path([[-0.07, -0.72], [0.07, -0.72], [0.045, -0.92], [0, -0.98], [-0.045, -0.92]]); g.closePath(); g.fillStyle = "#38c6f0"; g.fill(); g.strokeStyle = "#1f8fc4"; g.lineWidth = 5; g.stroke();
    },
  },
  // Rob Lucci
  { id: "pelo_lucci", ranura: "pelo", es: "Melena negra", en: "Long black hair", tipo: "codigo", hueso: "head" },
  { id: "lucci_sombrero", ranura: "cabeza", es: "Sombrero de copa negro", en: "Black top hat", tipo: "codigo", hueso: "head" },
  { id: "lucci_corbata", ranura: "cuello", es: "Corbata del CP9", en: "CP9 tie", tipo: "codigo", hueso: "chest" },
  { id: "lucci_hattori", ranura: "cadera", es: "Hattori, la paloma", en: "Hattori the pigeon", tipo: "codigo", hueso: "head" },
  P("lucci_saco", "abrigo", "Saco negro", "Black jacket", { malla: "garp_capa", tono: "#57506a" }),
  P("lucci_pantalon", "piernas", "Pantalón negro de vestir", "Black dress pants", { malla: "garp_pantalon", tono: "#6d6784" }),
  {
    id: "lucci_cara", ranura: "cara", es: "Mirada de leopardo", en: "Leopard's glare", tipo: "dibujo",
    dibuja(g, on, cara) {
      const path = (pts) => { g.beginPath(); pts.forEach((p) => g.lineTo(...on(...p))); }; g.lineCap = g.lineJoin = "round"; const susto = cara === "ouch" || cara === "cry";
      for (const s of [-1, 1]) { path(susto ? [[s * 0.22, 0.5], [s * 0.44, 0.46], [s * 0.64, 0.34]] : [[s * 0.18, 0.3], [s * 0.36, 0.42], [s * 0.52, 0.42], [s * 0.7, 0.54]]); g.strokeStyle = ink; g.lineWidth = 10; g.stroke(); }
      path([[-0.1, -0.76], [0.1, -0.76], [0.06, -0.9], [0, -0.99], [-0.06, -0.9]]); g.closePath(); g.fillStyle = ink; g.fill(); for (const s of [-1, 1]) { path([[s * 0.1, -0.78], [s * 0.22, -0.7]]); g.lineWidth = 6; g.stroke(); }
    },
  },
  // El CP9 (La cuerda de Enies Lobby): Kaku, Jabra y Kalifa
  { id: "kaku_pelo", ranura: "pelo", es: "Pelo naranja corto", en: "Short orange hair", tipo: "codigo", hueso: "head" },
  { id: "kaku_gorra", ranura: "cabeza", es: "Gorra negra de Kaku", en: "Kaku's black cap", tipo: "codigo", hueso: "head" },
  { id: "kaku_nariz", ranura: "nariz", es: "Nariz cuadrada", en: "Square nose", tipo: "codigo", hueso: "head" },
  { id: "kaku_cuello", ranura: "cuello", es: "Cuello alto con cierre", en: "Zip-up collar", tipo: "codigo", hueso: "chest" },
  P("kaku_chamarra", "torso", "Chamarra negra", "Black jacket", { malla: "garp_traje", tono: "#57506a" }),
  { id: "jabra_pelo", ranura: "pelo", es: "Trenza negra hasta las rodillas", en: "Knee-length black braid", tipo: "codigo", partes: [{ id: "jabra_pelo", hueso: "head" }, { id: "jabra_trenza", hueso: "chest" }] },
  { id: "jabra_bigote", ranura: "nariz", es: "Bigote largo y delgado", en: "Long thin moustache", tipo: "codigo", hueso: "head" },
  P("jabra_saco", "abrigo", "Saco vino", "Wine coat", { malla: "garp_capa", tono: "#b8455f" }),
  {
    id: "jabra_cara", ranura: "cara", es: "Mirada de lobo", en: "Wolf's glare", tipo: "dibujo",
    dibuja(g, on, cara) {
      const path = (pts) => { g.beginPath(); pts.forEach((p) => g.lineTo(...on(...p))); }; g.lineCap = g.lineJoin = "round"; const susto = cara === "ouch" || cara === "cry"; g.strokeStyle = ink; g.lineWidth = 11;
      for (const s of [-1, 1]) { path(susto ? [[s * 0.2, 0.52], [s * 0.44, 0.48], [s * 0.66, 0.36]] : [[s * 0.17, 0.3], [s * 0.4, 0.44], [s * 0.7, 0.58]]); g.stroke(); } path([[0.3, 0.72], [0.4, 0.3], [0.44, -0.12]]); g.strokeStyle = "#b5564a"; g.lineWidth = 7; g.stroke(); // la cicatriz del ojo
    },
  },
  { id: "kalifa_pelo", ranura: "pelo", es: "Pelo rubio largo", en: "Long blonde hair", tipo: "codigo", partes: [{ id: "kalifa_pelo", hueso: "head" }, { id: "kalifa_melena", hueso: "chest" }] },
  { id: "kalifa_lentes", ranura: "nariz", es: "Lentes de secretaria", en: "Secretary glasses", tipo: "codigo", hueso: "head" },
  { id: "kalifa_vestido", ranura: "abrigo", es: "Vestido negro", en: "Black dress", tipo: "codigo", hueso: "chest" },
  { id: "kalifa_falda", ranura: "piernas", es: "Falda negra", en: "Black skirt", tipo: "codigo", hueso: "spine" },
  // Spandam
  { id: "pelo_spandam", ranura: "pelo", es: "Pelo lila despeinado", en: "Messy lilac hair", tipo: "codigo", hueso: "head" },
  { id: "spandam_mascara", ranura: "nariz", es: "Máscara de cuero", en: "Leather face brace", tipo: "codigo", hueso: "head" },
  P("spandam_saco", "abrigo", "Saco morado de Spandam", "Spandam's purple coat", { malla: "garp_capa", tono: "#8d74bd" }),
  P("spandam_pantalon", "piernas", "Pantalón gris", "Grey pants", { malla: "garp_pantalon", tono: "#9a94ad" }),
  // Mr. 2 Bon Clay (La cara de Mr. 2)
  { id: "pelo_mr2", ranura: "pelo", es: "Pelo negro de bailarín", en: "Dancer's black hair", tipo: "codigo", hueso: "head" },
  { id: "mr2_cara", ranura: "cara", es: "Maquillaje de Mr. 2", en: "Mr. 2's makeup", tipo: "dibujo", dibuja: (g, on, cara) => caraMr2(g, on, cara) },
  { id: "mr2_cara_roja", ranura: "cara", es: "Maquillaje de Mr. 2 (rojo)", en: "Mr. 2's makeup (red)", tipo: "dibujo", dibuja: (g, on, cara) => caraMr2(g, on, cara, "#ee3a2c", "#d9301f") },
  P("mr2_abrigo", "abrigo", "Abrigo rosa de Mr. 2", "Mr. 2's pink coat", { malla: "garp_capa", tono: "#ff8fc0" }),
  { id: "mr2_cisnes", ranura: "cuello", es: "Los dos cisnes", en: "The two swans", tipo: "codigo", hueso: "chest" },
  { id: "mr2_tutu", ranura: "piernas", es: "Tutú de ballet", en: "Ballet tutu", tipo: "codigo", hueso: "spine" },
  { id: "bailarina_tutu", ranura: "piernas", es: "Tutú de tu color", en: "Tutu in your color", tipo: "codigo", hueso: "spine" },
  { id: "mr2_zapatillas", ranura: "pies", es: "Zapatillas de ballet", en: "Ballet slippers", tipo: "codigo", partes: [{ id: "mr2_zapatillaL", hueso: "footL" }, { id: "mr2_zapatillaR", hueso: "footR" }] },
  // Mr. 2 sin nada rosa (Duelo de patadas): el recorte de OBS se lo llevaría
  P("mr2_abrigo_coral", "abrigo", "Abrigo coral de Mr. 2", "Mr. 2's coral coat", { malla: "garp_capa", tono: "#ff8450" }),
  { id: "mr2_holanes", ranura: "cuello", es: "Cuello de holanes", en: "Ruffled collar", tipo: "codigo", hueso: "chest" },
  { id: "mr2_tutu_crema", ranura: "piernas", es: "Tutú crema", en: "Cream tutu", tipo: "codigo", hueso: "spine" },
  { id: "mr2_zapatillas_coral", ranura: "pies", es: "Zapatillas coral", en: "Coral slippers", tipo: "codigo", partes: [{ id: "mr2_zapatilla_coralL", hueso: "footL" }, { id: "mr2_zapatilla_coralR", hueso: "footR" }] },
  // Nefertari Vivi
  { id: "pelo_vivi", ranura: "pelo", es: "Pelo celeste con cola", en: "Sky-blue ponytail", tipo: "codigo", hueso: "head" },
  { id: "vivi_aretes", ranura: "orejas", es: "Aretes dorados", en: "Golden earrings", tipo: "codigo", hueso: "head" },
  { id: "vivi_vestido", ranura: "abrigo", es: "Vestido de princesa", en: "Princess dress", tipo: "codigo", hueso: "chest" },
  { id: "vivi_falda", ranura: "piernas", es: "Falda larga", en: "Long skirt", tipo: "codigo", hueso: "spine" },
  // Sanji
  { id: "pelo_sanji", ranura: "pelo", es: "Pelo rubio de lado", en: "Side-swept blond hair", tipo: "codigo", hueso: "head" },
  { id: "sanji_cigarro", ranura: "nariz", es: "Cigarro", en: "Cigarette", tipo: "codigo", hueso: "head" },
  { id: "sanji_corbata", ranura: "cuello", es: "Corbata negra", en: "Black tie", tipo: "codigo", hueso: "chest" },
  P("sanji_saco", "abrigo", "Traje negro", "Black suit", { malla: "garp_capa", tono: "#4a4560" }),
  {
    id: "sanji_ceja", ranura: "cara", es: "Ceja en espiral", en: "Swirly eyebrow", tipo: "dibujo",
    dibuja(g, on, cara) { // la ceja que se enrosca y su barbita
      const susto = cara === "ouch" || cara === "cry" ? 0.05 : 0; g.lineCap = g.lineJoin = "round"; g.strokeStyle = "#a8680f"; g.lineWidth = 9;
      g.beginPath(); for (let i = 0; i <= 10; i++) g.lineTo(...on(-0.17 - i * 0.038, 0.38 + susto + Math.sin((i / 10) * 1.9) * 0.075)); for (let i = 0; i <= 30; i++) { const a = 1.35 - (i / 30) * 9.4, r = 0.115 * (1 - (i / 30) * 0.82); g.lineTo(...on(-0.6 - Math.cos(a) * r, 0.335 + susto + Math.sin(a) * r)); } g.stroke();
      g.fillStyle = "#e0a93a"; g.beginPath(); [[-0.09, -0.74], [0.09, -0.74], [0.05, -0.88], [0, -0.96], [-0.05, -0.88]].forEach((p) => g.lineTo(...on(...p))); g.closePath(); g.fill();
    },
  },
  // Cocineros del Baratie
  // El libro de Mont-d'Or
  { id: "pelo_montdor", ranura: "pelo", es: "Pelo rubio disparado", en: "Flared blond hair", tipo: "codigo", hueso: "head" },
  { id: "montdor_sombrero", ranura: "cabeza", es: "Sombrero de copa con listón rosa", en: "Top hat with pink ribbon", tipo: "codigo", hueso: "head" },
  { id: "montdor_nariz", ranura: "nariz", es: "Nariz larga y puntiaguda", en: "Long pointed nose", tipo: "codigo", hueso: "head" },
  { id: "montdor_huesos", ranura: "cuello", es: "Traje de esqueleto", en: "Skeleton suit", tipo: "codigo", partes: [{ id: "montdor_huesos", hueso: "chest" }, { id: "montdor_brazo", hueso: "upperL" }, { id: "montdor_brazo_d", hueso: "upperR" }] },
  P("montdor_traje", "abrigo", "Traje negro abierto", "Open black suit", { malla: "garp_capa", tono: "#3a3f45" }),
  P("montdor_pantalon", "piernas", "Pantalón de huesos", "Bone pants", { malla: "buggy_pantalon", tono: "#41464c", rayas: "#f3eedd" }),
  {
    id: "montdor_cara", ranura: "cara", es: "Maquillaje de Mont-d'Or", en: "Mont-d'Or's makeup", tipo: "dibujo",
    dibuja(g, on, cara) {
      const path = (pts) => { g.beginPath(); pts.forEach((p) => g.lineTo(...on(...p))); }; g.lineCap = g.lineJoin = "round";
      for (const s of [-1, 1]) { path([[s * 0.42, 0.56], [s * 0.42, 0.4]]); g.strokeStyle = "#7a2f8a"; g.lineWidth = 9; g.stroke(); path([[s * 0.42, -0.02], [s * 0.42, -0.2], [s * 0.415, -0.34]]); g.stroke(); path(cara === "ouch" || cara === "cry" ? [[s * 0.2, 0.62], [s * 0.46, 0.58], [s * 0.7, 0.46]] : [[s * 0.18, 0.5], [s * 0.42, 0.66], [s * 0.7, 0.66]]); g.strokeStyle = "#c98a1e"; g.lineWidth = 11; g.stroke(); }
      if (cara === "ouch" || cara === "cry") return; const m = [], w = 0.36; for (let i = 0; i <= 14; i++) { const u = -1 + i / 7; m.push([u * w, -0.36 + 0.1 * u * u - 0.03 * Math.exp(-u * u * 40)]); } for (let i = 14; i >= 0; i--) { const u = -1 + i / 7; m.push([u * w, -0.56 + 0.3 * u * u]); } path(m); g.closePath(); g.fillStyle = "#b3173f"; g.fill(); g.strokeStyle = "#5c0a22"; g.lineWidth = 5; g.stroke(); path([[-w * 0.9, -0.29], [-w * 0.4, -0.4], [w * 0.4, -0.4], [w * 0.9, -0.29]]); g.lineWidth = 4; g.stroke(); // la boca pintada, siempre sonriendo
    },
  },
  { id: "pelo_pudding", ranura: "pelo", es: "Pelo chocolate con dos coletas", en: "Chocolate-brown twin tails", tipo: "codigo", hueso: "head" },
  { id: "pudding_ojo", ranura: "cara", es: "Tercer ojo", en: "Third eye", tipo: "codigo", hueso: "head" },
  { id: "pudding_vestido", ranura: "abrigo", es: "Vestido de la chocolatería", en: "Chocolate shop dress", tipo: "codigo", hueso: "chest" },
  { id: "pudding_falda", ranura: "piernas", es: "Falda con mandil", en: "Skirt with apron", tipo: "codigo", hueso: "spine" },
  { id: "bombon_gorro", ranura: "cabeza", es: "Bombón de tu color", en: "Bonbon in your color", tipo: "codigo", hueso: "head" },
  { id: "pastelito_gorro", ranura: "cabeza", es: "Pastelito de tu color", en: "Cupcake in your color", tipo: "codigo", hueso: "head" },
  P("pastelito_pantalon", "piernas", "Pantalón de rayas de dulce", "Candy-striped pants", { malla: "buggy_pantalon", tono: "#fff6e6", rayas: "#ff9fc0" }),
  { id: "pastelito_mono", ranura: "cuello", es: "Moño de fiesta", en: "Party bow tie", tipo: "codigo", hueso: "chest" },
  // El berrinche de Big Mom. Su cara con todas sus caras grandes la pinta el juego (bigmom/cara.js); esta es la de siempre.
  { id: "pelo_bigmom", ranura: "pelo", es: "Melena rosa", en: "Pink mane", tipo: "codigo", partes: [{ id: "bigmom_pelo", hueso: "head" }] },
  { id: "bigmom_sombrero", ranura: "cabeza", es: "Napoleón", en: "Napoleon hat", tipo: "codigo", hueso: "head" },
  { id: "bigmom_vestido", ranura: "torso", es: "Vestido de bolas", en: "Polka-dot dress", tipo: "codigo", hueso: "chest" },
  { id: "bigmom_capa", ranura: "abrigo", es: "Capa de emperatriz", en: "Empress cape", tipo: "codigo", hueso: "chest" },
  { id: "bigmom_brazos", ranura: "cuello", es: "Brazos de Big Mom", en: "Big Mom's arms", tipo: "codigo", partes: [{ id: "bigmom_brazo", hueso: "upperL" }, { id: "bigmom_brazo_d", hueso: "upperR" }, { id: "bigmom_mano", hueso: "foreL" }, { id: "bigmom_mano_d", hueso: "foreR" }] },
  P("bigmom_zapatos", "pies", "Zapatillas guindas", "Burgundy shoes", { malla: "zapatos_cafes", tono: "#b0224c" }),
  {
    id: "bigmom_cara", ranura: "cara", es: "Labios de Big Mom", en: "Big Mom's lips", tipo: "dibujo",
    dibuja(g, on, cara) {
      const path = (pts, cierra) => { g.beginPath(); pts.forEach((p) => g.lineTo(...on(...p))); if (cierra) g.closePath(); }; g.lineCap = g.lineJoin = "round"; g.strokeStyle = ink;
      for (const s of [-1, 1]) { g.lineWidth = 7; for (const [a, b, c, d] of [[0.56, 0.24, 0.72, 0.34], [0.58, 0.14, 0.76, 0.18]]) { path([[s * a, b], [s * c, d]]); g.stroke(); } path([[s * 0.28, 0.42], [s * 0.46, 0.53], [s * 0.66, 0.47]]); g.lineWidth = 8; g.stroke(); }
      if (cara === "cat") { path([[-0.24, -0.4], [-0.1, -0.33], [0, -0.36], [0.1, -0.33], [0.24, -0.4], [0.1, -0.5], [-0.1, -0.5]], true); g.fillStyle = "#e0322f"; g.fill(); g.lineWidth = 4; g.stroke(); }
    },
  },
  P("goloso_pantalon", "piernas", "Pantalón de rayas de caramelo", "Caramel-striped pants", { malla: "buggy_pantalon", tono: "#fff6e6", rayas: "#e09a3c" }),
  { id: "cocinero_gorro", ranura: "cabeza", es: "Gorro de chef", en: "Chef hat", tipo: "codigo", hueso: "head" },
  { id: "cocinero_filipina", ranura: "cuello", es: "Pañuelo de chef", en: "Chef neckerchief", tipo: "codigo", hueso: "chest" },
  { id: "cocinero_punos", ranura: "cadera", es: "Puños de color", en: "Colored cuffs", tipo: "codigo", partes: [{ id: "cocinero_puno", hueso: "foreL" }, { id: "cocinero_puno_d", hueso: "foreR" }] },
  { id: "cocinero_mandil", ranura: "cintura", es: "Mandil", en: "Apron", tipo: "codigo", hueso: "spine" },
  P("cocinero_pantalon", "piernas", "Pantalón de cocina", "Kitchen pants", { malla: "garp_pantalon", tono: "#8b93ad" }),
  // Guerra de nieve en Drum: Wapol, la doctora Kureha, los soldados y los que van con gorro de Chopper
  { id: "pelo_wapol", ranura: "pelo", es: "Picos morados", en: "Purple spikes", tipo: "codigo", hueso: "head" },
  { id: "wapol_capucha", ranura: "cabeza", es: "Capucha de White Walkie", en: "White Walkie hood", tipo: "codigo", hueso: "head" },
  { id: "wapol_mandibula", ranura: "nariz", es: "Quijada de hojalata", en: "Tin jaw", tipo: "codigo", hueso: "head" },
  { id: "wapol_armadura", ranura: "torso", es: "Armadura de hojalata", en: "Tin armor", tipo: "codigo", hueso: "chest" },
  P("wapol_capa", "abrigo", "Capa de piel blanca", "White fur cape", { malla: "garp_capa", tono: "#eef1fb" }),
  { id: "pelo_luffy", ranura: "pelo", es: "Pelo de Luffy", en: "Luffy's hair", tipo: "codigo", hueso: "head" },
  { id: "comelon_sombrero", ranura: "cabeza", es: "Sombrero de paja en la espalda", en: "Straw hat on the back", tipo: "codigo", hueso: "chest" },
  { id: "comelon_babero", ranura: "cuello", es: "Servilleta amarrada", en: "Tied napkin", tipo: "codigo", hueso: "chest" },
  { id: "wapol_mono", ranura: "cuello", es: "Moño de rey", en: "King's bow", tipo: "codigo", hueso: "chest" },
  { id: "wapol_zigzag", ranura: "cintura", es: "Cinturón con picos", en: "Zigzag belt", tipo: "codigo", hueso: "spine" },
  P("wapol_short", "piernas", "Short anaranjado", "Orange shorts", { malla: "luffy_short", tono: "#f09a3e" }),
  { id: "pelo_kureha", ranura: "pelo", es: "Melena blanca", en: "White mane", tipo: "codigo", hueso: "head" },
  { id: "kureha_melena", ranura: "cadera", es: "Lo largo de la melena", en: "Long mane", tipo: "codigo", hueso: "chest" },
  { id: "kureha_lentes", ranura: "cabeza", es: "Lentes en la frente", en: "Glasses on forehead", tipo: "codigo", hueso: "head" },
  P("kureha_blusa", "torso", "Blusa rosa", "Pink top", { malla: "buggy_camisa", tono: "#ff8fc2" }),
  { id: "kureha_huesos", ranura: "cuello", es: "Huesos cruzados", en: "Crossbones", tipo: "codigo", hueso: "chest" },
  P("kureha_chamarra", "abrigo", "Chamarra morada", "Purple jacket", { malla: "garp_capa", tono: "#5a359e" }),
  { id: "kureha_flamas", ranura: "cintura", es: "Llamas", en: "Flames", tipo: "codigo", hueso: "spine" },
  P("kureha_pantalon", "piernas", "Pantalón morado", "Purple pants", { malla: "buggy_pantalon", tono: "#5a359e" }),
  {
    id: "kureha_cara", ranura: "cara", es: "Arrugas y labios", en: "Wrinkles and lipstick", tipo: "dibujo",
    dibuja(g, on) { const path = (pts) => { g.beginPath(); pts.forEach((p) => g.lineTo(...on(...p))); }; g.lineCap = g.lineJoin = "round"; g.strokeStyle = "#b98a8a"; g.lineWidth = 5; for (const s of [-1, 1]) { path([[s * 0.7, 0.02], [s * 0.79, 0.06]]); g.stroke(); path([[s * 0.69, -0.06], [s * 0.79, -0.05]]); g.stroke(); path([[s * 0.3, -0.24], [s * 0.36, -0.36]]); g.stroke(); path([[s * 0.24, 0.44], [s * 0.44, 0.53], [s * 0.62, 0.45]]); g.strokeStyle = "#8a86a6"; g.lineWidth = 9; g.stroke(); g.strokeStyle = "#b98a8a"; g.lineWidth = 5; } },
  },
  { id: "drum_casco", ranura: "cabeza", es: "Casco de soldado de Drum", en: "Drum soldier helmet", tipo: "codigo", hueso: "head" },
  { id: "drum_panuelo", ranura: "nariz", es: "Cara tapada", en: "Covered face", tipo: "codigo", hueso: "head" },
  P("drum_abrigo", "abrigo", "Abrigo de soldado", "Soldier coat", { malla: "garp_capa", tono: "#5f7060" }),
  { id: "chopper_sombrero", ranura: "cabeza", es: "Gorro de Chopper", en: "Chopper's hat", tipo: "codigo", hueso: "head" },
  P("nieve_abrigo", "abrigo", "Abrigo de nieve", "Snow coat", { malla: "garp_capa", tono: "jugador" }),
  { id: "nieve_bufanda", ranura: "cuello", es: "Peluche y bufanda", en: "Fur and scarf", tipo: "codigo", hueso: "chest" },
  { id: "nieve_guantes", ranura: "cadera", es: "Guantes", en: "Mittens", tipo: "codigo", partes: [{ id: "nieve_guante", hueso: "foreL" }, { id: "nieve_guante_d", hueso: "foreR" }] },
  // La luz de Imu: Imu y los revolucionarios que se cuelan en la Sala del Trono Vacío
  { id: "pelo_imu", ranura: "pelo", es: "Pelo larguísimo de Imu", en: "Imu's very long hair", tipo: "codigo", partes: [{ id: "imu_pelo", hueso: "head" }, { id: "imu_melena", hueso: "chest" }] },
  { id: "imu_corona", ranura: "cabeza", es: "Corona de Imu", en: "Imu's crown", tipo: "codigo", hueso: "head" },
  { id: "imu_cuello", ranura: "cuello", es: "Cuello alto con oro", en: "High golden collar", tipo: "codigo", hueso: "chest" },
  { id: "imu_tunica", ranura: "piernas", es: "Túnica hasta el piso", en: "Floor-length robe", tipo: "codigo", hueso: "spine" },
  P("imu_manto", "abrigo", "Manto de Imu", "Imu's mantle", { malla: "garp_capa", tono: "#3f567b" }),
  P("imu_camisa", "torso", "Blusa oscura", "Dark top", { malla: "buggy_camisa", tono: "#4f6487" }),
  {
    id: "imu_ojos", ranura: "cara", es: "Ojos de anillos", en: "Ringed eyes", tipo: "dibujo",
    dibuja(g, on, cara) {
      const path = (pts) => { g.beginPath(); pts.forEach((p) => g.lineTo(...on(...p))); }, oval = (x, y, rx, ry) => path(Array.from({ length: 41 }, (_, i) => [x + Math.cos((i / 40) * 6.2832) * rx, y + Math.sin((i / 40) * 6.2832) * ry])); g.lineCap = g.lineJoin = "round";
      const ojo = (s) => {
        oval(s * 0.45, 0.07, 0.2, 0.27); g.fillStyle = "#fff4ea"; g.fill(); g.save(); oval(s * 0.45, 0.07, 0.2, 0.27); g.clip(); for (const [r, c] of [[0.19, "#e84918"], [0.148, "#ffe7d4"], [0.112, "#e84918"], [0.074, "#ffe7d4"], [0.044, "#5c1904"]]) { oval(s * 0.44, 0.06, r, r * 1.22); g.fillStyle = c; g.fill(); } path([[s * 0.2, 0.29], [s * 0.45, 0.33], [s * 0.7, 0.31], [s * 0.7, 0.6], [s * 0.2, 0.6]]); g.closePath(); g.fillStyle = "#243145"; g.fill(); g.restore();
        path([[s * 0.24, 0.2], [s * 0.34, 0.3], [s * 0.5, 0.33], [s * 0.66, 0.24], [s * 0.76, 0.3]]); g.strokeStyle = ink; g.lineWidth = 11; g.stroke(); path([[s * 0.65, 0.1], [s * 0.76, 0.12]]); g.lineWidth = 6; g.stroke();
      };
      if (cara === "open" || cara === "cat" || cara === "stars") { ojo(-1); ojo(1); } if (cara === "wink") ojo(-1);
      for (const s of [-1, 1]) { path(cara === "ouch" || cara === "cry" ? [[s * 0.22, 0.52], [s * 0.44, 0.5], [s * 0.64, 0.4]] : [[s * 0.2, 0.42], [s * 0.42, 0.54], [s * 0.68, 0.55]]); g.strokeStyle = "#243145"; g.lineWidth = 8; g.stroke(); }
      if (cara === "blink") for (const s of [-1, 1]) { path([[s * 0.62, 0.02], [s * 0.74, -0.02]]); g.strokeStyle = ink; g.lineWidth = 7; g.stroke(); }
    },
  },
  { id: "revo_capucha", ranura: "cabeza", es: "Capucha revolucionaria", en: "Revolutionary hood", tipo: "codigo", hueso: "head" },
  { id: "revo_broche", ranura: "cuello", es: "Broche del dragón", en: "Dragon brooch", tipo: "codigo", hueso: "chest" },
  P("revo_capa", "abrigo", "Capa revolucionaria", "Revolutionary cape", { malla: "garp_capa", tono: "jugador" }),
  // Carrera de wavers: Gan Fall, el Caballero del Cielo
  { id: "gan_casco", ranura: "cabeza", es: "Casco de caballero", en: "Knight helmet", tipo: "codigo", hueso: "head" },
  { id: "gan_barba", ranura: "nariz", es: "Barba blanca larga", en: "Long white beard", tipo: "codigo", hueso: "head" },
  { id: "gan_hombros", ranura: "cuello", es: "Hombreras de armadura", en: "Armor pauldrons", tipo: "codigo", hueso: "chest" },
  P("gan_coraza", "torso", "Armadura", "Armor", { malla: "garp_traje", tono: "#d3dde8" }),
  P("gan_piernas", "piernas", "Piernas de armadura", "Armor legs", { malla: "garp_pantalon", tono: "#b4c2d2" }),
  P("gan_botas", "pies", "Botas de armadura", "Armor boots", { malla: "zapatos_cafes", tono: "#c2cedb" }),
  // Kizaru dispara: el almirante y los visitantes de Sabaody Park
  // Sogeking contra Van Augur
  { id: "soge_mascara", ranura: "cabeza", es: "Máscara de Sogeking", en: "Sogeking's mask", tipo: "codigo", hueso: "head" },
  { id: "soge_rizos", ranura: "pelo", es: "Pelo chino en la nuca", en: "Curls at the nape", tipo: "codigo", hueso: "head" },
  { id: "soge_nariz", ranura: "nariz", es: "Nariz con anillos", en: "Ringed long nose", tipo: "codigo", hueso: "head" },
  P("soge_camisa", "torso", "Camisa de vendas", "Bandage shirt", { malla: "buggy_camisa", tono: "#fbf5e8", aros: "#e0d4bb" }),
  { id: "soge_capa", ranura: "cadera", es: "Capa vino", en: "Crimson cape", tipo: "codigo", hueso: "chest" },
  { id: "pelo_augur", ranura: "pelo", es: "Melena cobriza", en: "Copper curls", tipo: "codigo", hueso: "head" },
  { id: "augur_sombrero", ranura: "cabeza", es: "Sombrero de media luna", en: "Crescent hat", tipo: "codigo", hueso: "head" },
  { id: "augur_lente", ranura: "nariz", es: "Monóculo de francotirador", en: "Sniper's monocle", tipo: "codigo", hueso: "head" },
  { id: "chopper_nariz", ranura: "nariz", es: "Nariz azul de Chopper", en: "Chopper's blue nose", tipo: "codigo", hueso: "head" },
  P("chopper_camisa", "torso", "Camisa de rayas amarillas", "Yellow striped shirt", { malla: "buggy_camisa", tono: "#f7c63e", aros: "#fff4d2" }),
  P("chopper_short", "piernas", "Short café", "Brown shorts", { malla: "garp_pantalon", tono: "#7a4a2c" }),
  P("augur_camisa", "torso", "Camisa clara", "Pale shirt", { malla: "buggy_camisa", tono: "#eef1f4", aros: "#eef1f4" }),
  { id: "augur_capa", ranura: "cadera", es: "Capa negra con balas", en: "Black cape with bullets", tipo: "codigo", hueso: "chest" },
  P("augur_faja", "cintura", "Fajín verde", "Green sash", { malla: "faja_amarilla", tono: "#4a9a62" }),
  P("augur_pantalon", "piernas", "Pantalón gris", "Gray pants", { malla: "garp_pantalon", tono: "#6b7280" }),
  { id: "pelo_kizaru", ranura: "pelo", es: "Pelo chino corto", en: "Short curly hair", tipo: "codigo", hueso: "head" },
  { id: "kizaru_lentes", ranura: "nariz", es: "Lentes ámbar", en: "Amber sunglasses", tipo: "codigo", hueso: "head" },
  { id: "kizaru_corbata", ranura: "cuello", es: "Camisa verde y corbata naranja", en: "Green shirt and orange tie", tipo: "codigo", hueso: "chest" },
  P("kizaru_camisa", "torso", "Camisa verde", "Green shirt", { malla: "buggy_camisa", tono: "#3c9a6c" }),
  P("kizaru_saco", "abrigo", "Saco amarillo de rayas", "Yellow striped jacket", { malla: "garp_capa", tono: "#ffd95e" }),
  { id: "kizaru_capa", ranura: "cadera", es: "Abrigo de almirante en los hombros", en: "Admiral coat on the shoulders", tipo: "codigo", hueso: "chest" },
  P("kizaru_pantalon", "piernas", "Pantalón amarillo de rayas", "Yellow striped pants", { malla: "buggy_pantalon", tono: "#ffdf6e", rayas: "#e2a01f" }),
  {
    id: "kizaru_cara", ranura: "cara", es: "Cejas y barba de Kizaru", en: "Kizaru's brows and beard", tipo: "dibujo",
    dibuja(g, on) {
      const path = (pts) => { g.beginPath(); pts.forEach((p) => g.lineTo(...on(...p))); }; g.lineCap = g.lineJoin = "round"; for (const s of [-1, 1]) { path([[s * 0.2, 0.52], [s * 0.42, 0.6], [s * 0.62, 0.52]]); g.strokeStyle = "#2b2530"; g.lineWidth = 10; g.stroke(); }
      g.fillStyle = "#3a3038"; for (let f = 0; f < 3; f++) for (let i = 0; i < 15; i++) { const x = (i - 7 + (f % 2) * 0.5) * 0.066, y = -0.83 - f * 0.05 + 0.004 * (i - 7) ** 2 * 0.6; const [a, b] = on(x, y); g.beginPath(); g.arc(a, b, 2.6, 0, 7); g.fill(); }
    },
  },
  { id: "sabaody_gorra", ranura: "cabeza", es: "Gorra de Sabaody Park", en: "Sabaody Park cap", tipo: "codigo", hueso: "head" },
  // La subida de Katakuri: el comandante de los dulces y los conejos mink
  { id: "pelo_katakuri", ranura: "pelo", es: "Pelo rojo vino", en: "Crimson hair", tipo: "codigo", hueso: "head" },
  { id: "kata_bufanda", ranura: "cuello", es: "Bufanda de Katakuri", en: "Katakuri's scarf", tipo: "codigo", hueso: "chest" },
  P("kata_chaleco", "abrigo", "Chaleco de cuero negro", "Black leather vest", { malla: "luffy_chaleco", tono: "#3a3542" }),
  { id: "kata_tatuajes", ranura: "torso", es: "Tatuajes de Katakuri", en: "Katakuri's tattoos", tipo: "codigo", hueso: "chest" },
  P("kata_pantalon", "piernas", "Pantalón de cuero negro", "Black leather pants", { malla: "buggy_pantalon", tono: "#46404f", aros: "#46404f" }),
  { id: "kata_tridente", ranura: "cadera", es: "Tridente Mogura", en: "Mogura trident", tipo: "codigo", hueso: "chest" },
  {
    id: "kata_cara", ranura: "cara", es: "Mirada de Katakuri", en: "Katakuri's glare", tipo: "dibujo",
    dibuja(g, on, cara) { const path = (pts, c, w) => { g.beginPath(); pts.forEach((p) => g.lineTo(...on(...p))); g.strokeStyle = c; g.lineWidth = w; g.stroke(); }; g.lineCap = g.lineJoin = "round"; const e = cara === "happy" ? 0.1 : 0; for (const s of [-1, 1]) { path([[s * 0.16, 0.3 + e * 1.6], [s * 0.4, 0.44 + e], [s * 0.7, 0.47 - e * 0.4]], "#6e1b28", 17); path([[s * 0.36, -0.3], [s * 0.56, -0.16], [s * 0.72, -0.12]], "#8a4a3a", 5); for (const [x, y] of [[0.43, -0.24], [0.54, -0.17], [0.65, -0.13]]) path([[s * (x - 0.03), y + 0.06], [s * (x + 0.03), y - 0.06]], "#8a4a3a", 4.5); } },
  },
  { id: "conejo_orejas", ranura: "cabeza", es: "Orejas de conejo", en: "Bunny ears", tipo: "codigo", hueso: "head" },
  { id: "conejo_pelo", ranura: "pelo", es: "Pelo de conejo mink", en: "Mink bunny hair", tipo: "codigo", hueso: "head" },
  { id: "conejo_cuello", ranura: "cuello", es: "Cuello de peluche", en: "Fluffy collar", tipo: "codigo", hueso: "chest" },
  { id: "conejo_cola", ranura: "cadera", es: "Cola de conejo", en: "Bunny tail", tipo: "codigo", hueso: "spine" },
  P("conejo_camisa", "torso", "Blusa de conejo", "Bunny top", { malla: "buggy_camisa", tono: "jugador", aros: "jugador" }),
  P("conejo_pantalon", "piernas", "Pantalón de conejo", "Bunny pants", { malla: "buggy_pantalon", tono: "jugador", aros: "jugador" }),
  { id: "conejo_mono", ranura: "orejas", es: "Moño de conejo", en: "Bunny bow", tipo: "codigo", hueso: "head" },
  // Akainu en Marineford: el almirante y los piratas de Barbablanca que suben por Ace
  { id: "akainu_gorra", ranura: "cabeza", es: "Gorra de almirante", en: "Admiral's cap", tipo: "codigo", hueso: "head" },
  { id: "pelo_akainu", ranura: "pelo", es: "Pelo negro muy corto", en: "Cropped black hair", tipo: "codigo", hueso: "head" },
  { id: "akainu_solapa", ranura: "cuello", es: "Solapas con su rosa", en: "Lapels with his rose", tipo: "codigo", hueso: "chest" },
  P("akainu_camisa", "torso", "Camisa oscura", "Dark shirt", { malla: "buggy_camisa", tono: "#5a2024", aros: "#5a2024" }),
  P("akainu_saco", "abrigo", "Traje rojo vino", "Crimson suit", { malla: "garp_capa", tono: "#c23a30" }),
  P("akainu_pantalon", "piernas", "Pantalón rojo vino", "Crimson pants", { malla: "garp_pantalon", tono: "#e0564a" }),
  {
    id: "akainu_cara", ranura: "cara", es: "Ceño de Akainu", en: "Akainu's scowl", tipo: "dibujo",
    dibuja(g, on) { const path = (pts, c, w) => { g.beginPath(); pts.forEach((p) => g.lineTo(...on(...p))); g.strokeStyle = c; g.lineWidth = w; g.stroke(); }; g.lineCap = g.lineJoin = "round"; for (const s of [-1, 1]) { path([[s * 0.13, 0.29], [s * 0.38, 0.41], [s * 0.7, 0.47]], "#1d1a20", 18); path([[s * 0.2, -0.16], [s * 0.3, -0.27], [s * 0.33, -0.4]], "#a4664c", 4.5); } path([[-0.045, 0.42], [-0.06, 0.3]], "#a4664c", 4); path([[0.045, 0.42], [0.06, 0.3]], "#a4664c", 4); },
  },
  { id: "aliado_sombrero", ranura: "cabeza", es: "Sombrero de la flota", en: "Fleet hat", tipo: "codigo", hueso: "head" },
  { id: "aliado_collar", ranura: "cuello", es: "Paliacate y collar", en: "Bandana and beads", tipo: "codigo", hueso: "chest" },
  P("aliado_camisa", "torso", "Camisa de rayas de la flota", "Fleet striped shirt", { malla: "buggy_camisa", tono: "#fff6e6", aros: "jugador" }),
  P("aliado_pantalon", "piernas", "Pantalón azul marino", "Navy pants", { malla: "garp_pantalon", tono: "#6f8fc8" }),
  // Barbanegra en Banaro: Teach y los vaqueros del pueblo
  { id: "pelo_teach", ranura: "pelo", es: "Melena china negra", en: "Long black curls", tipo: "codigo", hueso: "head" },
  { id: "teach_sombrero", ranura: "cabeza", es: "Sombrero de Barbanegra", en: "Blackbeard's hat", tipo: "codigo", hueso: "head" },
  { id: "teach_barba", ranura: "nariz", es: "Barba negra", en: "Black beard", tipo: "codigo", hueso: "head" },
  { id: "teach_cuello", ranura: "cuello", es: "Cuello del abrigo y perlas", en: "Coat collar and pearls", tipo: "codigo", hueso: "chest" },
  P("teach_camisa", "torso", "Camisa blanca abierta", "Open white shirt", { malla: "buggy_camisa", tono: "#fff6e6", aros: "#fff6e6" }),
  P("teach_abrigo", "abrigo", "Abrigo negro de capitán", "Black captain's coat", { malla: "garp_capa", tono: "#3a3946" }),
  P("teach_pantalon", "piernas", "Pantalón verde olivo", "Olive pants", { malla: "buggy_pantalon", tono: "#7c8a45", aros: "#7c8a45" }),
  {
    id: "teach_cara", ranura: "cara", es: "Cejas de Barbanegra", en: "Blackbeard's brows", tipo: "dibujo",
    dibuja(g, on) { const path = (pts, c, w) => { g.beginPath(); pts.forEach((p) => g.lineTo(...on(...p))); g.strokeStyle = c; g.lineWidth = w; g.stroke(); }; g.lineCap = g.lineJoin = "round"; for (const s of [-1, 1]) { path([[s * 0.14, 0.42], [s * 0.4, 0.58], [s * 0.68, 0.56]], "#26232d", 15); path([[s * 0.7, 0.04], [s * 0.8, 0.0]], "#a07a68", 3.6); path([[s * 0.7, -0.03], [s * 0.79, -0.09]], "#a07a68", 3.6); } },
  },
  { id: "vaquero_sombrero", ranura: "cabeza", es: "Sombrero vaquero", en: "Cowboy hat", tipo: "codigo", hueso: "head" },
  { id: "vaquero_paliacate", ranura: "cuello", es: "Paliacate vaquero", en: "Cowboy bandana", tipo: "codigo", hueso: "chest" },
  P("vaquero_camisa", "torso", "Camisa vaquera", "Cowboy shirt", { malla: "buggy_camisa", tono: "#fff6e6", aros: "#fff6e6" }),
  P("vaquero_pantalon", "piernas", "Pantalón de mezclilla", "Jeans", { malla: "buggy_pantalon", tono: "#5a7ca6", aros: "#5a7ca6" }),
  // Barbablanca y los comandantes de su flota (La bandera de Barbablanca)
  { id: "barba_bigote", ranura: "nariz", es: "Bigote de media luna", en: "Crescent mustache", tipo: "codigo", hueso: "head" },
  { id: "barba_panuelo", ranura: "cabeza", es: "Pañoleta negra de capitán", en: "Captain's black bandana", tipo: "codigo", hueso: "head" },
  { id: "barba_cuello", ranura: "cuello", es: "Cuello de capitán con oro", en: "Captain's collar with gold", tipo: "codigo", hueso: "chest" },
  P("barba_abrigo", "abrigo", "Abrigo blanco de capitán", "White captain's coat", { malla: "garp_capa", tono: "#dbe5f5" }),
  P("barba_pantalon", "piernas", "Pantalón claro", "Light pants", { malla: "buggy_pantalon", tono: "#8d8a9c" }),
  {
    id: "barba_cara", ranura: "cara", es: "Cejas y arrugas de Barbablanca", en: "Whitebeard's brows and wrinkles", tipo: "dibujo",
    dibuja(g, on) {
      const linea = (pts, c, w) => { g.beginPath(); pts.forEach((p) => g.lineTo(...on(...p))); g.lineCap = g.lineJoin = "round"; g.strokeStyle = c; g.lineWidth = w; g.stroke(); };
      for (const s of [-1, 1]) { linea([[s * 0.22, 0.32], [s * 0.42, 0.44], [s * 0.64, 0.42]], ink, 13); linea([[s * 0.22, 0.32], [s * 0.42, 0.44], [s * 0.64, 0.42]], "#f4f1ea", 8); linea([[s * 0.66, 0.12], [s * 0.76, 0.16]], "#c98a6a", 3.4); linea([[s * 0.66, 0.02], [s * 0.76, 0.0]], "#c98a6a", 3.4); }
    },
  },
  { id: "flota_panuelo", ranura: "cabeza", es: "Pañoleta de la flota", en: "Fleet bandana", tipo: "codigo", hueso: "head" },
  P("flota_capa", "abrigo", "Capa de comandante", "Commander's cape", { malla: "garp_capa", tono: "jugador" }),
  // Las manos de Buggy: los payasos de su tripulación, cada quien de su color
  { id: "payaso_gorro", ranura: "cabeza", es: "Gorro de payaso pirata", en: "Pirate clown hat", tipo: "codigo", hueso: "head" },
  { id: "payaso_pelo", ranura: "pelo", es: "Bolitas de pelo de payaso", en: "Clown hair puffs", tipo: "codigo", hueso: "head" },
  { id: "payaso_cuello", ranura: "cuello", es: "Cuello de olanes", en: "Ruffled collar", tipo: "codigo", hueso: "chest" },
  P("payaso_pantalon", "piernas", "Pantalón de rayas de circo", "Circus striped pants", { malla: "buggy_pantalon", tono: "jugador", rayas: "#fff3dc" }),
  // La jaula de Doflamingo: Doflamingo en coral (OBS borra el rosa) y los soldados de juguete, cada quien de su color
  { id: "doffy_plumas", ranura: "abrigo", es: "Abrigo de plumas coral", en: "Coral feather coat", tipo: "codigo", hueso: "chest" },
  { id: "doffy_lentes_naranja", ranura: "nariz", es: "Lentes naranjas de Doflamingo", en: "Doflamingo's orange glasses", tipo: "codigo", hueso: "head" },
  P("doffy_pantalon_coral", "piernas", "Pantalón coral", "Coral pants", { malla: "garp_pantalon", tono: "#ffb59c" }),
  { id: "juguete_chaco", ranura: "cabeza", es: "Gorro de soldado de juguete", en: "Toy soldier hat", tipo: "codigo", hueso: "head" },
  P("juguete_casaca", "abrigo", "Casaca de soldado de juguete", "Toy soldier jacket", { malla: "luffy_chaleco" }),
  { id: "juguete_bandas", ranura: "cuello", es: "Bandas y charreteras", en: "Belts and epaulettes", tipo: "codigo", hueso: "chest" },
  { id: "juguete_llave", ranura: "cadera", es: "Llave de cuerda", en: "Wind-up key", tipo: "codigo", hueso: "chest" },
  // Los pájaros del sur: Montblanc Cricket (como en sus cartas EB01-058 y OP08-108) y los cazadores de pájaros
  { id: "pelo_cricket", ranura: "pelo", es: "Pelo rubio de Cricket", en: "Cricket's blond hair", tipo: "codigo", hueso: "head" },
  { id: "cricket_castana", ranura: "cabeza", es: "Castaña de Montblanc", en: "Montblanc chestnut", tipo: "codigo", hueso: "head" },
  { id: "cricket_soga", ranura: "cintura", es: "Faja con soga", en: "Rope sash", tipo: "codigo", hueso: "spine" },
  P("cricket_pantalon", "piernas", "Pantalón de buzo", "Diver's pants", { malla: "buggy_pantalon", tono: "#3c4668" }),
  {
    id: "cricket_cara", ranura: "cara", es: "Cejas rubias y barba de tres días", en: "Blond brows and stubble", tipo: "dibujo",
    dibuja(g, on) {
      const linea = (pts, c, w) => { g.beginPath(); pts.forEach((p) => g.lineTo(...on(...p))); g.lineCap = g.lineJoin = "round"; g.strokeStyle = c; g.lineWidth = w; g.stroke(); };
      for (const s of [-1, 1]) { linea([[s * 0.17, 0.3], [s * 0.4, 0.46], [s * 0.68, 0.48]], ink, 15); linea([[s * 0.18, 0.31], [s * 0.4, 0.46], [s * 0.67, 0.48]], "#ffd23f", 9); }
      g.fillStyle = "#b98a4a"; for (let f = 0; f < 3; f++) for (let i = 0; i < 13; i++) { const [a, b] = on((i - 6 + (f % 2) * 0.5) * 0.07, -0.8 - f * 0.06 + 0.003 * (i - 6) ** 2); g.beginPath(); g.arc(a, b, 2.3, 0, 7); g.fill(); }
    },
  },
  { id: "nido_gorro", ranura: "cabeza", es: "Gorro de nido", en: "Nest hat", tipo: "codigo", hueso: "head" },
  // La fuga de Impel Down: Magellan (como en sus cartas OP02-071 y OP16-074) y los presos de rayas (OP16-042), cada quien de su color
  { id: "pelo_magellan", ranura: "pelo", es: "Pelo negro de Magellan", en: "Magellan's black hair", tipo: "codigo", hueso: "head" },
  { id: "magellan_gorra", ranura: "cabeza", es: "Gorra de alcaide", en: "Warden's cap", tipo: "codigo", hueso: "head" },
  { id: "magellan_cuernos", ranura: "orejas", es: "Cuernos y orejas de Magellan", en: "Magellan's horns and ears", tipo: "codigo", hueso: "head" },
  { id: "magellan_barba", ranura: "nariz", es: "Barba cerrada", en: "Full beard", tipo: "codigo", hueso: "head" },
  { id: "magellan_cuello", ranura: "cuello", es: "Cuello alto con vuelta roja", en: "High collar with red lining", tipo: "codigo", hueso: "chest" },
  { id: "magellan_alas", ranura: "cadera", es: "Alas y guantes de Magellan", en: "Magellan's wings and gloves", tipo: "codigo", partes: [{ id: "magellan_ala", hueso: "chest" }, { id: "magellan_guante", hueso: "foreL" }, { id: "magellan_guante_d", hueso: "foreR" }] },
  P("magellan_abrigo", "abrigo", "Abrigo negro de alcaide", "Warden's black coat", { malla: "garp_capa", tono: "#474250" }),
  P("magellan_pantalon", "piernas", "Pantalón negro de alcaide", "Warden's black pants", { malla: "buggy_pantalon", tono: "#4b4655" }),
  {
    id: "magellan_cara", ranura: "cara", es: "Mirada de Magellan", en: "Magellan's glare", tipo: "dibujo",
    dibuja(g, on) {
      const linea = (pts, c, w) => { g.beginPath(); pts.forEach((p) => g.lineTo(...on(...p))); g.lineCap = g.lineJoin = "round"; g.strokeStyle = c; g.lineWidth = w; g.stroke(); };
      for (const s of [-1, 1]) { linea([[s * 0.16, 0.36], [s * 0.4, 0.52], [s * 0.7, 0.6]], ink, 15); linea([[s * 0.24, -0.2], [s * 0.42, -0.27], [s * 0.6, -0.2]], "#8f6a74", 5); linea([[s * 0.72, 0.16], [s * 0.82, 0.2]], "#b98672", 3.4); }
    },
  },
  { id: "preso_gorra", ranura: "cabeza", es: "Gorra de preso", en: "Prisoner's cap", tipo: "codigo", hueso: "head" },
  P("preso_camisa", "torso", "Camisa de preso", "Prisoner's shirt", { malla: "buggy_camisa", tono: "#fffaf0", aros: "jugador" }),
  P("preso_pantalon", "piernas", "Pantalón de preso", "Prisoner's pants", { malla: "buggy_pantalon", tono: "#fffaf0", aros: "#2a2632" }),
  { id: "preso_grilletes", ranura: "cadera", es: "Grilletes rotos", en: "Broken shackles", tipo: "codigo", partes: [{ id: "preso_grillete", hueso: "foreL" }, { id: "preso_grillete_d", hueso: "foreR" }] },
  // Boxeo pirata: Luffy con afro contra Foxy
  { id: "luffy_afro", ranura: "pelo", es: "Afro de Luffy", en: "Luffy's afro", tipo: "codigo", hueso: "head" },
  // Futbol pirata
  { id: "koby_pelo", ranura: "pelo", es: "Pelo de Koby", en: "Koby's hair", tipo: "codigo", hueso: "head" },
  { id: "marina_gorra", ranura: "cabeza", es: "Gorra de la Marina", en: "Marine cap", tipo: "codigo", hueso: "head" },
  { id: "koby_lentes", ranura: "nariz", es: "Lentes de Koby", en: "Koby's glasses", tipo: "codigo", hueso: "head" },
  P("koby_camisa", "torso", "Camisa de marinero", "Sailor shirt", { malla: "buggy_camisa", tono: "#ffffff", aros: "#5f93d8" }),
  { id: "marinero_cuello", ranura: "cuello", es: "Pañuelo de marinero", en: "Sailor scarf", tipo: "codigo", hueso: "chest" },
  { id: "portero_guantes", ranura: "cadera", es: "Guantes de portero", en: "Goalkeeper gloves", tipo: "codigo", partes: [{ id: "portero_guanteL", hueso: "foreL" }, { id: "portero_guanteR", hueso: "foreR" }] },
  { id: "helmeppo_pelo", ranura: "pelo", es: "Pelo de Helmeppo", en: "Helmeppo's hair", tipo: "codigo", hueso: "head" },
  { id: "helmeppo_visor", ranura: "cabeza", es: "Visor y audífonos", en: "Visor and headphones", tipo: "codigo", hueso: "head" },
  { id: "helmeppo_silbato", ranura: "cuello", es: "Silbato", en: "Whistle", tipo: "codigo", hueso: "chest" },
  {
    id: "helmeppo_barbilla", ranura: "cara", es: "Barbilla partida", en: "Cleft chin", tipo: "dibujo",
    dibuja(g, on) { g.strokeStyle = "#8a5a3c"; g.lineWidth = 7; g.lineCap = "round"; g.beginPath(); g.moveTo(...on(0, -0.76)); g.lineTo(...on(0, -0.9)); g.stroke(); },
  },
  P("helmeppo_camisa", "torso", "Playera de árbitro", "Referee shirt", { malla: "buggy_camisa", tono: "#ffffff", aros: "#3a4254" }),
  P("helmeppo_pantalon", "piernas", "Pantalón de árbitro", "Referee pants", { malla: "buggy_pantalon", tono: "#3f4a63", aros: "#3f4a63" }),
  P("crack_playera", "abrigo", "Playera lisa", "Plain jersey", { malla: "buggy_camisa", tono: "jugador", aros: "jugador" }),
  P("crack_rayas", "torso", "Playera de rayas", "Striped jersey", { malla: "buggy_camisa", tono: "#fff6e6", aros: "jugador" }),
  { id: "crack_tacos", ranura: "pies", es: "Tacos de futbol", en: "Football boots", tipo: "codigo", partes: [{ id: "crack_tacoL", hueso: "footL" }, { id: "crack_tacoR", hueso: "footR" }] },
  { id: "box_short", ranura: "piernas", es: "Short de boxeo", en: "Boxing trunks", tipo: "codigo", partes: [{ id: "box_cintura", hueso: "spine" }, { id: "box_piernaL", hueso: "thighL" }, { id: "box_piernaR", hueso: "thighR" }] },
  { id: "box_botas", ranura: "pies", es: "Botas de boxeo", en: "Boxing boots", tipo: "codigo", partes: [{ id: "box_botaL", hueso: "footL" }, { id: "box_botaR", hueso: "footR" }] },
  { id: "box_campeon", ranura: "cintura", es: "Cinturón de campeón", en: "Champion belt", tipo: "codigo", hueso: "spine" },
  // El hielo de Aokiji: el almirante y el gorro de Camel, su pingüino
  { id: "pelo_aokiji", ranura: "pelo", es: "Pelo chino al cuello", en: "Neck-length curly hair", tipo: "codigo", hueso: "head" },
  { id: "aokiji_antifaz", ranura: "cabeza", es: "Antifaz para dormir", en: "Sleep mask", tipo: "codigo", hueso: "head" },
  P("aokiji_camisa", "torso", "Camisa azul marino", "Navy shirt", { malla: "buggy_camisa", tono: "#34548c" }),
  { id: "aokiji_chaleco", ranura: "cuello", es: "Chaleco blanco y corbata amarilla", en: "White vest and yellow tie", tipo: "codigo", hueso: "chest" },
  P("aokiji_pantalon", "piernas", "Pantalón blanco", "White pants", { malla: "buggy_pantalon", tono: "#eef4fb" }),
  { id: "camel_gorro", ranura: "cabeza", es: "Gorro de pingüino", en: "Penguin hat", tipo: "codigo", hueso: "head" },
  { id: "camel_patas", ranura: "pies", es: "Patas de pingüino", en: "Penguin feet", tipo: "codigo", partes: [{ id: "camel_pataL", hueso: "footL" }, { id: "camel_pataR", hueso: "footR" }] },
  // Los muros de Pica: Pica y los enanitos Tontatta
  { id: "pica_pelo", ranura: "pelo", es: "Pelo largo de Pica", en: "Pica's long hair", tipo: "codigo", hueso: "head" },
  { id: "pica_casco", ranura: "cabeza", es: "Yelmo dorado de Pica", en: "Pica's golden helmet", tipo: "codigo", hueso: "head" },
  { id: "pica_pecho", ranura: "torso", es: "Costillas doradas de Pica", en: "Pica's golden ribs", tipo: "codigo", hueso: "chest" },
  // Las puertas de Enies Lobby
  { id: "pelo_blueno", ranura: "pelo", es: "Cuernos de Blueno", en: "Blueno's horned hair", tipo: "codigo", hueso: "head" },
  { id: "blueno_guantes", ranura: "cadera", es: "Guantes negros", en: "Black gloves", tipo: "codigo", partes: [{ id: "blueno_guante", hueso: "foreL" }, { id: "blueno_guante_d", hueso: "foreR" }] },
  {
    id: "blueno_cara", ranura: "cara", es: "Cara de Blueno", en: "Blueno's face", tipo: "dibujo",
    dibuja(g, on, cara) {
      const path = (pts) => { g.beginPath(); pts.forEach((p) => g.lineTo(...on(...p))); }; g.lineCap = g.lineJoin = "round"; const susto = cara === "ouch" || cara === "cry";
      for (const s of [-1, 1]) { path(susto ? [[s * 0.2, 0.5], [s * 0.42, 0.46], [s * 0.62, 0.34]] : [[s * 0.18, 0.36], [s * 0.4, 0.42], [s * 0.64, 0.38]]); g.strokeStyle = ink; g.lineWidth = 15; g.stroke(); }
      path([[-0.09, -0.74], [0, -0.78], [0.09, -0.74]]); g.strokeStyle = ink; g.lineWidth = 9; g.stroke();
    },
  },
  { id: "ariete_casco", ranura: "cabeza", es: "Casco de ariete", en: "Battering helmet", tipo: "codigo", hueso: "head" },
  { id: "ariete_hombros", ranura: "cadera", es: "Hombreras de hierro", en: "Iron shoulder pads", tipo: "codigo", partes: [{ id: "ariete_hombro", hueso: "upperL" }, { id: "ariete_hombro_d", hueso: "upperR" }] },
  P("ariete_pantalon", "piernas", "Pantalón de trabajo", "Work pants", { malla: "garp_pantalon", tono: "#8fa3c8" }),
  { id: "oimo_gorra", ranura: "cabeza", es: "Gorro de Oimo", en: "Oimo's cap", tipo: "codigo", hueso: "head" },
  { id: "oimo_barba", ranura: "nariz", es: "Barba de Oimo", en: "Oimo's beard", tipo: "codigo", hueso: "head" },
  { id: "kashii_casco", ranura: "cabeza", es: "Casco de Kashii", en: "Kashii's helmet", tipo: "codigo", hueso: "head" },
  { id: "kashii_barba", ranura: "nariz", es: "Barba de Kashii", en: "Kashii's beard", tipo: "codigo", hueso: "head" },
  { id: "gigante_piel", ranura: "cuello", es: "Cuello de piel", en: "Fur collar", tipo: "codigo", hueso: "chest" },
  { id: "pica_brazos", ranura: "abrigo", es: "Hombros y guantes de Pica", en: "Pica's shoulders and gloves", tipo: "codigo", partes: [{ id: "pica_hombro", hueso: "upperL" }, { id: "pica_hombro_d", hueso: "upperR" }, { id: "pica_guante", hueso: "foreL" }, { id: "pica_guante_d", hueso: "foreR" }] },
  P("pica_short", "piernas", "Short azul noche", "Midnight blue shorts", { malla: "luffy_short", tono: "#2b3a6b" }),
  { id: "pica_botas", ranura: "pies", es: "Grebas doradas", en: "Golden greaves", tipo: "codigo", partes: [{ id: "pica_bota", hueso: "footL" }, { id: "pica_bota_d", hueso: "footR" }] },
  { id: "pica_cara", ranura: "cara", es: "Ceño de Pica", en: "Pica's scowl", tipo: "codigo", partes: [{ id: "pica_cejas", hueso: "head" }] },
  { id: "tonta_gorro", ranura: "cabeza", es: "Gorro Tontatta", en: "Tontatta hat", tipo: "codigo", hueso: "head" },
  { id: "tonta_pelo", ranura: "pelo", es: "Pelo de Tontatta", en: "Tontatta hair", tipo: "codigo", hueso: "head" },
  { id: "tonta_nariz", ranura: "nariz", es: "Nariz picuda", en: "Pointy nose", tipo: "codigo", hueso: "head" },
  { id: "tonta_cola", ranura: "cadera", es: "Cola esponjada", en: "Fluffy tail", tipo: "codigo", hueso: "spine" },
  // El sumo de Wano: los luchadores, cada quien de su color, y Urashima
  { id: "sumo_chongo", ranura: "pelo", es: "Chongo de sumo con cinta", en: "Sumo topknot with headband", tipo: "codigo", hueso: "head" },
  { id: "sumo_panza", ranura: "torso", es: "Panza de sumo", en: "Sumo belly", tipo: "codigo", hueso: "spine" },
  { id: "sumo_mawashi", ranura: "cintura", es: "Mawashi", en: "Mawashi", tipo: "codigo", hueso: "spine" },
  { id: "urashima_pelo", ranura: "pelo", es: "Pelo y chongo de Urashima", en: "Urashima's hair and topknot", tipo: "codigo", hueso: "head" },
  { id: "urashima_panza", ranura: "torso", es: "Panzota de Urashima", en: "Urashima's big belly", tipo: "codigo", hueso: "spine" },
  { id: "urashima_mawashi", ranura: "cintura", es: "Mawashi de Urashima", en: "Urashima's mawashi", tipo: "codigo", hueso: "spine" },
  { id: "urashima_cuerda", ranura: "cadera", es: "Cuerda de yokozuna", en: "Yokozuna rope", tipo: "codigo", hueso: "spine" },
  {
    id: "urashima_cara", ranura: "cara", es: "Cejotas de Urashima", en: "Urashima's big brows", tipo: "dibujo",
    dibuja(g, on) {
      const linea = (pts, c, w) => { g.beginPath(); pts.forEach((p) => g.lineTo(...on(...p))); g.lineCap = g.lineJoin = "round"; g.strokeStyle = c; g.lineWidth = w; g.stroke(); };
      for (const s of [-1, 1]) { linea([[s * 0.17, 0.27], [s * 0.36, 0.4], [s * 0.64, 0.38]], ink, 21); linea([[s * 0.12, -0.62], [s * 0.2, -0.68]], ink, 4); }
    },
  },
  // Verdusaurio y la cabra demonio: los trajes de una sola persona (lib/chests/trajes.ts dice de quién)
  { id: "verdu_casco", ranura: "cabeza", es: "Casco de Verdusaurio", en: "Veggiesaur helmet", tipo: "codigo", hueso: "head" },
  P("verdu_mono", "torso", "Mono verde", "Green bodysuit", { malla: "buggy_camisa", tono: "#6bbf48", aros: "#6bbf48" }),
  { id: "verdu_panza", ranura: "cintura", es: "Pancita clara", en: "Light belly", tipo: "codigo", hueso: "chest" },
  { id: "verdu_bufanda", ranura: "cuello", es: "Paliacate con rábano", en: "Bandana with radish", tipo: "codigo", hueso: "chest" },
  P("verdu_pantalon", "piernas", "Pantalón verde", "Green pants", { malla: "buggy_pantalon", tono: "#6bbf48", aros: "#6bbf48" }),
  { id: "verdu_garras", ranura: "pies", es: "Garras de Verdusaurio", en: "Veggiesaur claws", tipo: "codigo", partes: [{ id: "verdu_pataL", hueso: "footL" }, { id: "verdu_pataR", hueso: "footR" }] },
  { id: "verdu_espalda", ranura: "cadera", es: "Cola y mazo de zanahoria", en: "Tail and carrot mallet", tipo: "codigo", partes: [{ id: "verdu_cola", hueso: "spine" }, { id: "verdu_mazo", hueso: "chest" }] },
  { id: "cabra_pelo", ranura: "pelo", es: "Pelo de cabra", en: "Goat hair", tipo: "codigo", hueso: "head" },
  { id: "cabra_cuernos", ranura: "orejas", es: "Cuernos y orejas de cabra", en: "Goat horns and ears", tipo: "codigo", hueso: "head" },
  { id: "cabra_llama", ranura: "cabeza", es: "Llama entre los cuernos", en: "Flame between the horns", tipo: "codigo", hueso: "head" },
  { id: "cabra_barba", ranura: "nariz", es: "Barbita de chivo", en: "Goatee", tipo: "codigo", hueso: "head" },
  {
    id: "cabra_cara", ranura: "cara", es: "Marcas de demonio", en: "Demon markings", tipo: "dibujo",
    dibuja(g, on) {
      const path = (pts, color) => { g.beginPath(); pts.forEach((p) => g.lineTo(...on(...p))); g.closePath(); g.fillStyle = color; g.fill(); };
      path([[0, 0.66], [0.07, 0.53], [0, 0.38], [-0.07, 0.53]], "#d8321f"); // el rombo de la frente
      for (const s of [-1, 1]) { path([[s * 0.5, -0.12], [s * 0.6, -0.12], [s * 0.55, -0.42]], "#d8321f"); path([[s * 0.66, -0.08], [s * 0.74, -0.08], [s * 0.7, -0.28]], "#d8321f"); }
    },
  },
  P("cabra_mono", "torso", "Pecho negro", "Black top", { malla: "buggy_camisa", tono: "#45424e", aros: "#45424e" }),
  P("cabra_capa", "abrigo", "Capa de demonio", "Demon cape", { malla: "garp_capa", tono: "jugador" }),
  { id: "cabra_cuello", ranura: "cuello", es: "Lana y cencerro", en: "Wool and cowbell", tipo: "codigo", hueso: "chest" },
  P("cabra_pantalon", "piernas", "Patas lanudas", "Woolly legs", { malla: "buggy_pantalon", tono: "#45424e", aros: "#45424e" }),
  { id: "cabra_pezunas", ranura: "pies", es: "Pezuñas", en: "Hooves", tipo: "codigo", partes: [{ id: "cabra_lanaL", hueso: "footL" }, { id: "cabra_lanaR", hueso: "footR" }, { id: "cabra_pezunaL", hueso: "footL" }, { id: "cabra_pezunaR", hueso: "footR" }] },
  { id: "cabra_alas", ranura: "cadera", es: "Alas y colita", en: "Wings and tail", tipo: "codigo", partes: [{ id: "cabra_ala", hueso: "chest" }, { id: "cabra_cola", hueso: "spine" }] },
  // Póker en el Gran Tesoro
  { id: "pelo_tesoro", ranura: "pelo", es: "Pelo verde hacia atrás", en: "Slicked-back green hair", tipo: "codigo", hueso: "head" },
  { id: "tesoro_aretes", ranura: "orejas", es: "Aretes de estrella", en: "Star earrings", tipo: "codigo", hueso: "head" },
  { id: "tesoro_solapa", ranura: "cuello", es: "Solapas y cadenas de oro", en: "Lapels and gold chains", tipo: "codigo", hueso: "chest" },
  { id: "tesoro_botones", ranura: "cintura", es: "Botones cruzados", en: "Double-breasted buttons", tipo: "codigo", hueso: "chest" },
  P("tesoro_camisa", "torso", "Camisa negra", "Black shirt", { malla: "buggy_camisa", tono: "#3a3646", aros: "#3a3646" }),
  P("tesoro_saco", "abrigo", "Saco de oro", "Golden jacket", { malla: "garp_capa", tono: "#ffcf4a" }),
  P("tesoro_pantalon", "piernas", "Pantalón de oro", "Golden pants", { malla: "buggy_pantalon", tono: "#ffcf4a", rayas: "#ffcf4a" }),
  {
    id: "tesoro_cara", ranura: "cara", es: "Sonrisa de dueño del casino", en: "Casino owner's smirk", tipo: "dibujo",
    dibuja(g, on) { const path = (pts, c, w) => { g.beginPath(); pts.forEach((p) => g.lineTo(...on(...p))); g.strokeStyle = c; g.lineWidth = w; g.stroke(); }; g.lineCap = g.lineJoin = "round"; for (const s of [-1, 1]) path([[s * 0.17, 0.33], [s * 0.38, 0.45], [s * 0.66, 0.44]], "#3f8a5c", 13); },
  },
  // El Nervioso de Hawkins
  { id: "pelo_hawkins", ranura: "pelo", es: "Pelo rubio larguísimo", en: "Very long blond hair", tipo: "codigo", partes: [{ id: "hawkins_pelo", hueso: "head" }, { id: "hawkins_melena", hueso: "chest" }] },
  { id: "hawkins_paja", ranura: "cuello", es: "Hombros de paja y cruz", en: "Straw shoulders and cross", tipo: "codigo", hueso: "chest" },
  P("hawkins_camisa", "torso", "Camisa oscura", "Dark shirt", { malla: "buggy_camisa", tono: "#4a4360", aros: "#4a4360" }),
  P("hawkins_abrigo", "abrigo", "Abrigo claro", "Pale coat", { malla: "garp_capa", tono: "#f7f1e2" }),
  P("hawkins_pantalon", "piernas", "Pantalón oscuro", "Dark pants", { malla: "garp_pantalon", tono: "#5a5070" }),
  {
    id: "hawkins_cara", ranura: "cara", es: "Marcas de Hawkins", en: "Hawkins's marks", tipo: "dibujo",
    dibuja(g, on) { for (const s of [-1, 1]) for (const [x, y, h] of [[0.2, 0.29, 0.12], [0.36, 0.33, 0.13], [0.52, 0.3, 0.12]]) { g.beginPath(); for (const p of [[s * (x - 0.06), y], [s * (x + 0.06), y], [s * (x + 0.01), y + h]]) g.lineTo(...on(...p)); g.closePath(); g.fillStyle = "#3b3550"; g.fill(); } },
  },
  { id: "gala_sombrero", ranura: "cabeza", es: "Sombrero blanco de gala", en: "White gala hat", tipo: "codigo", hueso: "head" },
  { id: "gala_mono", ranura: "cuello", es: "Moño de gala", en: "Gala bow tie", tipo: "codigo", hueso: "chest" },
  P("gala_camisa", "torso", "Camisa de gala", "Gala shirt", { malla: "buggy_camisa", tono: "jugador", aros: "jugador" }),
  P("gala_saco", "abrigo", "Saco blanco", "White jacket", { malla: "garp_capa", tono: "#fffdf6" }),
  P("gala_pantalon", "piernas", "Pantalón blanco", "White pants", { malla: "buggy_pantalon", tono: "#fffdf6", rayas: "#fffdf6" }),
  P("gala_zapatos", "pies", "Zapatos de charol", "Patent shoes", { malla: "zapatos_cafes", tono: "#3a3646" }),
  // El ocho loco de Law
  { id: "pelo_law", ranura: "pelo", es: "Pelo negro corto", en: "Short black hair", tipo: "codigo", partes: [{ id: "law_pelo", hueso: "head" }] },
  { id: "law_gorro", ranura: "cabeza", es: "Gorro con manchas", en: "Spotted hat", tipo: "codigo", hueso: "head" },
  { id: "law_aretes", ranura: "orejas", es: "Aretes dobles", en: "Double hoop earrings", tipo: "codigo", hueso: "head" },
  P("law_sudadera", "torso", "Sudadera amarilla", "Yellow hoodie", { malla: "buggy_camisa", tono: "#ffcb35", aros: "#ffcb35" }),
  P("law_abrigo", "abrigo", "Abrigo largo", "Long coat", { malla: "garp_capa", tono: "#2f3550" }),
  { id: "law_pecho", ranura: "cuello", es: "Bandera en el pecho", en: "Jolly Roger on the chest", tipo: "codigo", hueso: "chest" },
  P("law_pantalon", "piernas", "Pantalón con manchas", "Spotted jeans", { malla: "buggy_pantalon", tono: "#6f9bd1", lunares: "#3c5f92" }),
  { id: "law_kikoku", ranura: "cadera", es: "Kikoku", en: "Kikoku", tipo: "codigo", hueso: "chest" },
  {
    id: "law_cara", ranura: "cara", es: "Ojeras y barbita de Law", en: "Law's eye bags and goatee", tipo: "dibujo",
    dibuja(g, on) { const path = (pts, c, w) => { g.beginPath(); pts.forEach((p) => g.lineTo(...on(...p))); g.strokeStyle = c; g.lineWidth = w; g.stroke(); }; g.lineCap = g.lineJoin = "round"; for (const s of [-1, 1]) { path([[s * 0.2, 0.34], [s * 0.4, 0.43], [s * 0.66, 0.38]], "#2b2f42", 14); path([[s * 0.34, -0.1], [s * 0.45, -0.135], [s * 0.57, -0.1]], "#8d90ab", 7); } g.beginPath(); for (const p of [[-0.13, -0.66], [0, -0.62], [0.13, -0.66], [0.07, -0.84], [0, -0.9], [-0.07, -0.84]]) g.lineTo(...on(...p)); g.closePath(); g.fillStyle = "#2b2f42"; g.fill(); },
  },
  { id: "corazon_gorra", ranura: "cabeza", es: "Gorra de los Piratas de Corazón", en: "Heart Pirates cap", tipo: "codigo", hueso: "head" },
  { id: "corazon_pecho", ranura: "cuello", es: "Overol con su bandera", en: "Jolly Roger boiler suit", tipo: "codigo", hueso: "chest" },
  P("corazon_camisa", "torso", "Overol blanco", "White boiler suit", { malla: "buggy_camisa", tono: "#fffaf0", aros: "#fffaf0" }),
  P("corazon_pantalon", "piernas", "Pantalón del overol", "Boiler suit pants", { malla: "buggy_pantalon", tono: "#fffaf0", rayas: "#fffaf0" }),
];
export const pieza = (id) => PIEZAS.find((p) => p.id === id);

/** Trajes completos (lo que se pone de un toque). Luffy = la Ohara chan de siempre. */
export const TRAJES = {
  luffy: { es: "Luffy", en: "Luffy", ropa: ["luffy_sombrero", "luffy_chaleco", "luffy_cicatriz", "faja_amarilla", "luffy_short", "luffy_sandalias"] },
  buggy: { es: "Buggy", en: "Buggy", ropa: ["pelo_buggy", "buggy_maquillaje", "buggy_nariz", "buggy_camisa", "buggy_abrigo", "buggy_panuelo", "faja_amarilla", "buggy_pantalon", "buggy_zapatos"] },
  zoro: { es: "Zoro", en: "Zoro", ropa: ["zoro_bandana", "zoro_cicatriz_ojo", "zoro_cicatriz", "zoro_bata", "faja_roja", "zoro_pantalon", "botas_negras", "zoro_aretes", "zoro_espadas"] },
  garp: { es: "Garp", en: "Garp", ropa: ["pelo_garp", "garp_cicatriz", "garp_traje", "garp_capa", "garp_cinturon", "garp_pantalon", "zapatos_cafes"] },
  garp_vice: { es: "Garp (vicealmirante)", en: "Garp (vice admiral)", ropa: ["pelo_garp_corto", "garp_cicatriz", "garp_traje", "garp_capa", "garp_cinturon", "garp_pantalon", "zapatos_cafes"] },
  ace: { es: "Ace", en: "Ace", ropa: ["pelo_ace", "ace_sombrero", "ace_pecas", "ace_collar", "garp_cinturon", "ace_short", "botas_negras"] },
  sabo: { es: "Sabo", en: "Sabo", ropa: ["pelo_sabo", "sabo_sombrero", "sabo_cicatriz", "garp_traje", "sabo_saco", "sabo_corbata", "garp_cinturon", "garp_pantalon", "botas_negras"] },
  gladiador: { es: "Gladiador", en: "Gladiator", ropa: ["glad_casco", "luffy_chaleco", "luffy_cicatriz", "faja_amarilla", "luffy_short", "luffy_sandalias"] },
  doflamingo: { es: "Doflamingo", en: "Doflamingo", ropa: ["pelo_doffy", "doffy_lentes", "doffy_abrigo", "faja_amarilla", "doffy_pantalon", "botas_negras"] },
  explorador: { es: "Buscador de tesoros", en: "Treasure hunter", ropa: ["panuelo_pirata", "luffy_chaleco", "luffy_cicatriz", "faja_amarilla", "luffy_short", "luffy_sandalias"] },
  robin: { es: "Nico Robin", en: "Nico Robin", ropa: ["pelo_robin", "robin_sombrero", "robin_abrigo", "garp_cinturon", "robin_pantalon", "botas_negras"] },
  alabasta: { es: "Viajera de Alabasta", en: "Alabasta traveler", ropa: ["alabasta_manto", "luffy_chaleco", "luffy_cicatriz", "faja_amarilla", "luffy_short", "luffy_sandalias"] },
  mr5: { es: "Mr. 5", en: "Mr. 5", ropa: ["pelo_mr5", "mr5_lentes", "garp_traje", "mr5_abrigo", "garp_cinturon", "mr5_pantalon", "botas_negras"] },
  mihawk: { es: "Mihawk", en: "Mihawk", ropa: ["pelo_mihawk", "mihawk_sombrero", "mihawk_ojos", "mihawk_cruz", "mihawk_abrigo", "faja_roja", "mihawk_pantalon", "botas_negras"] },
  shanks: { es: "Shanks", en: "Shanks", ropa: ["pelo_shanks", "shanks_cicatriz", "shanks_capa", "faja_roja", "shanks_pantalon", "luffy_sandalias"] },
  nami: { es: "Nami", en: "Nami", ropa: ["pelo_nami", "buggy_camisa", "nami_falda", "zapatos_cafes"] }, // con la camisa de rayas en azul (color #2f7fe0)
  enel: { es: "Enel", en: "Enel", ropa: ["enel_gorro", "enel_cara", "enel_orejas", "enel_tambores", "enel_brazaletes", "enel_faja", "enel_pantalon"] },
  bartolomeo: { es: "Bartolomeo", en: "Bartolomeo", ropa: ["pelo_barto", "barto_cara", "barto_arete", "barto_cuello", "barto_abrigo", "garp_cinturon", "barto_pantalon", "botas_negras"] },
  cazador: { es: "Cazador de murciélagos", en: "Bat hunter", ropa: ["cazador_panuelo", "luffy_chaleco", "luffy_cicatriz", "usopp_tirantes", "faja_amarilla", "luffy_short", "botas_negras"] },
  usopp: { es: "Usopp", en: "Usopp", ropa: ["pelo_usopp", "usopp_panuelo", "usopp_nariz", "usopp_tirantes", "faja_roja", "usopp_pantalon", "botas_negras"] },
  cielo: { es: "Isla del Cielo", en: "Sky Island", ropa: ["luffy_sombrero", "luffy_chaleco", "luffy_cicatriz", "faja_amarilla", "luffy_short", "luffy_sandalias", "alas_cielo"] },
  moria: { es: "Gecko Moria", en: "Gecko Moria", ropa: ["pelo_moria", "moria_cuernos", "moria_orejas", "moria_cara", "moria_cuello", "moria_abrigo", "faja_roja", "moria_pantalon", "botas_negras"] },
  perona: { es: "Perona", en: "Perona", ropa: ["pelo_perona", "perona_corona", "perona_cara", "perona_capa", "perona_falda", "perona_sombrilla", "botas_negras"] },
  kaido: { es: "Kaido", en: "Kaido", ropa: ["pelo_kaido", "kaido_cuernos", "kaido_cara", "kaido_bigote", "luffy_cicatriz", "kaido_abrigo", "kaido_cuello", "kaido_cuerda", "kaido_pantalon", "botas_negras"] },
  ladron: { es: "Ladrón de Wano", en: "Wano thief", ropa: ["ladron_panuelo", "luffy_chaleco", "luffy_cicatriz", "faja_amarilla", "zoro_pantalon", "luffy_sandalias", "ladron_bulto"] },
  foxy: { es: "Foxy", en: "Foxy", ropa: ["pelo_foxy", "foxy_nariz", "foxy_cara", "buggy_camisa", "foxy_abrigo", "foxy_cuello", "faja_amarilla", "foxy_pantalon", "buggy_zapatos"] },
  saqueador: { es: "Pirata del Davy Back", en: "Davy Back pirate", ropa: ["saqueo_panuelo", "saqueo_parche", "buggy_camisa", "luffy_chaleco", "faja_amarilla", "luffy_short", "botas_negras"] },
  hancock: { es: "Boa Hancock", en: "Boa Hancock", ropa: ["pelo_boa", "boa_cara", "boa_aretes", "boa_blusa", "boa_capa", "boa_falda", "boa_zapatos"] },
  kuja: { es: "Guerrera Kuja", en: "Kuja warrior", ropa: ["pelo_kuja", "kuja_tocado", "flechazo", "luffy_chaleco", "kuja_falda", "luffy_sandalias"] },
  conis: { es: "Conis", en: "Conis", ropa: ["pelo_conis", "conis_vestido", "conis_falda", "alas_cielo", "conis_zapatos"] },
  goldenweek: { es: "Miss Goldenweek", en: "Miss Goldenweek", ropa: ["pelo_semana", "semana_sombrero", "semana_cara", "buggy_camisa", "semana_camisa", "semana_falda", "semana_pincel", "zapatos_cafes"] }, // con las rayas en naranja (color #ff9a3d)
  pintor: { es: "Pintor de Little Garden", en: "Little Garden painter", ropa: ["pelo_pintor", "pintor_boina", "buggy_camisa", "pintor_overol", "pintor_pantalon", "zapatos_cafes"] },
  queen: { es: "Queen", en: "Queen", ropa: ["pelo_queen", "queen_lentes", "queen_bigote", "queen_tirantes", "queen_brazo", "faja_roja", "queen_pantalon", "botas_negras"] },
  samurai: { es: "Samurái de Wano", en: "Wano samurai", ropa: ["samurai_kasa", "pelo_samurai", "samurai_haori", "faja_amarilla", "zoro_pantalon", "luffy_sandalias"] },
  plaga: { es: "Con la plaga", en: "Plagued", ropa: ["plaga_cuernos", "plaga_cara", "pelo_samurai", "samurai_haori", "faja_amarilla", "zoro_pantalon", "luffy_sandalias"] },
  crocodile: { es: "Crocodile", en: "Crocodile", ropa: ["pelo_croc", "croc_cara", "croc_puro", "croc_arete", "croc_chaleco", "croc_abrigo", "croc_piel", "croc_garfio", "garp_cinturon", "croc_pantalon", "zapatos_cafes"] },
  franky: { es: "Franky", en: "Franky", ropa: ["pelo_franky", "franky_lentes", "franky_nariz", "franky_cara", "franky_cadena", "luffy_chaleco", "franky_brazos", "franky_short", "luffy_sandalias"] },
  lucci: { es: "Rob Lucci", en: "Rob Lucci", ropa: ["pelo_lucci", "lucci_sombrero", "lucci_cara", "garp_traje", "lucci_saco", "lucci_corbata", "lucci_hattori", "lucci_pantalon", "botas_negras"] },
  kaku: { es: "Kaku", en: "Kaku", ropa: ["kaku_pelo", "kaku_gorra", "kaku_nariz", "kaku_chamarra", "kaku_cuello", "garp_cinturon", "lucci_pantalon", "botas_negras"] },
  jabra: { es: "Jabra", en: "Jabra", ropa: ["jabra_pelo", "jabra_cara", "jabra_bigote", "jabra_saco", "faja_roja", "lucci_pantalon", "botas_negras"] },
  kalifa: { es: "Kalifa", en: "Kalifa", ropa: ["kalifa_pelo", "kalifa_lentes", "vivi_aretes", "kalifa_vestido", "kalifa_falda", "botas_negras"] },
  spandam: { es: "Spandam", en: "Spandam", ropa: ["pelo_spandam", "spandam_mascara", "garp_traje", "spandam_saco", "garp_cinturon", "spandam_pantalon", "botas_negras"] },
  discipulo: { es: "Discípulo de los dugongos", en: "Kung Fu Dugong disciple", ropa: ["pelo_discipulo", "discipulo_cinta", "samurai_haori", "discipulo_faja", "discipulo_pantalon", "luffy_sandalias"] },
  roger: { es: "Gol D. Roger", en: "Gol D. Roger", ropa: ["pelo_roger", "roger_bigote", "buggy_camisa", "roger_abrigo", "barba_cuello", "faja_amarilla", "zoro_pantalon", "botas_negras"] },
  capitan: { es: "Capitán de la ruta", en: "Captain on the route", ropa: ["novato_sombrero", "buggy_camisa", "capitan_abrigo", "garp_cinturon", "zoro_pantalon", "botas_negras"] },
  novato: { es: "Pirata novato", en: "Rookie pirate", ropa: ["novato_sombrero", "buggy_camisa", "luffy_chaleco", "faja_amarilla", "zoro_pantalon", "botas_negras"] },
  attachan: { es: "Attachan", en: "Attachan", ropa: ["pelo_samurai", "attachan_gorra", "garp_traje", "luffy_chaleco", "garp_cinturon", "garp_pantalon", "botas_negras"] }, // el chaleco en café (color #b98a4a)
  mr2: { es: "Mr. 2 Bon Clay", en: "Mr. 2 Bon Clay", ropa: ["pelo_mr2", "mr2_cara", "buggy_camisa", "mr2_abrigo", "mr2_cisnes", "mr2_tutu", "mr2_zapatillas"] }, // con la camisa en celeste (color #59bdea)
  mr2_coral: { es: "Mr. 2 (coral)", en: "Mr. 2 (coral)", ropa: ["pelo_mr2", "mr2_cara_roja", "buggy_camisa", "mr2_abrigo_coral", "mr2_holanes", "mr2_tutu_crema", "mr2_zapatillas_coral"] },
  vivi: { es: "Vivi", en: "Vivi", ropa: ["pelo_vivi", "vivi_aretes", "vivi_vestido", "vivi_falda", "luffy_sandalias"] },
  bailarina: { es: "Bailarina de Mr. 2", en: "Mr. 2's dancer", ropa: ["luffy_sombrero", "luffy_chaleco", "luffy_cicatriz", "bailarina_tutu", "mr2_zapatillas"] },
  comelon: { es: "Luffy con hambre", en: "Hungry Luffy", ropa: ["pelo_luffy", "comelon_sombrero", "luffy_chaleco", "luffy_cicatriz", "comelon_babero", "faja_amarilla", "luffy_short", "luffy_sandalias"] }, // La mesa de Luffy: la servilleta y el chaleco en su color
  sanji: { es: "Sanji", en: "Sanji", ropa: ["pelo_sanji", "sanji_ceja", "sanji_cigarro", "buggy_camisa", "sanji_saco", "sanji_corbata", "lucci_pantalon", "botas_negras"] }, // la camisa de rayas en azul (color #2f7fe0)
  cocinero: { es: "Cocinero del Baratie", en: "Baratie cook", ropa: ["pelo_pintor", "cocinero_gorro", "cocinero_filipina", "cocinero_punos", "cocinero_mandil", "cocinero_pantalon", "botas_negras"] },
  montdor: { es: "Mont-d'Or", en: "Mont-d'Or", ropa: ["pelo_montdor", "montdor_sombrero", "montdor_cara", "montdor_nariz", "montdor_traje", "montdor_huesos", "montdor_pantalon", "botas_negras"] },
  invitado: { es: "Invitado a la fiesta de té", en: "Tea party guest", ropa: ["pelo_pintor", "pastelito_gorro", "buggy_camisa", "pastelito_mono", "pastelito_pantalon", "zapatos_cafes"] },
  wapol: { es: "Wapol", en: "Wapol", ropa: ["pelo_wapol", "wapol_capucha", "wapol_mandibula", "wapol_armadura", "wapol_capa", "wapol_mono", "wapol_zigzag", "wapol_short", "zapatos_cafes"] },
  kureha: { es: "Doctora Kureha", en: "Dr. Kureha", ropa: ["pelo_kureha", "kureha_melena", "kureha_lentes", "kureha_cara", "kureha_blusa", "kureha_huesos", "kureha_chamarra", "kureha_flamas", "kureha_pantalon", "botas_negras"] },
  drum: { es: "Soldado de Drum", en: "Drum soldier", ropa: ["drum_casco", "drum_panuelo", "garp_traje", "drum_abrigo", "garp_pantalon", "botas_negras"] },
  nieve: { es: "Abrigo y gorro de Chopper", en: "Snow coat and Chopper hat", ropa: ["chopper_sombrero", "buggy_camisa", "nieve_abrigo", "nieve_bufanda", "nieve_guantes", "garp_pantalon", "botas_negras"] },
  imu: { es: "Imu", en: "Imu", ropa: ["pelo_imu", "imu_corona", "imu_ojos", "imu_camisa", "imu_manto", "imu_cuello", "imu_tunica", "botas_negras"] },
  infiltrado: { es: "Revolucionario infiltrado", en: "Undercover revolutionary", ropa: ["revo_capucha", "buggy_camisa", "revo_capa", "revo_broche", "garp_cinturon", "zoro_pantalon", "botas_negras"] },
  sogeking: { es: "Sogeking", en: "Sogeking", ropa: ["soge_mascara", "soge_rizos", "soge_nariz", "soge_camisa", "soge_capa", "garp_cinturon", "usopp_pantalon", "botas_negras"] },
  chopper: { es: "Chopper", en: "Chopper", ropa: ["chopper_sombrero", "chopper_nariz", "chopper_camisa", "chopper_short", "botas_negras"] },
  augur: { es: "Van Augur", en: "Van Augur", ropa: ["augur_sombrero", "pelo_augur", "augur_lente", "augur_camisa", "augur_capa", "augur_faja", "augur_pantalon", "botas_negras"] },
  kizaru: { es: "Kizaru", en: "Kizaru", ropa: ["pelo_kizaru", "kizaru_cara", "kizaru_lentes", "kizaru_camisa", "kizaru_saco", "kizaru_corbata", "kizaru_capa", "kizaru_pantalon", "botas_negras"] },
  visitante: { es: "Visitante de Sabaody", en: "Sabaody visitor", ropa: ["sabaody_gorra", "buggy_camisa", "luffy_chaleco", "faja_amarilla", "luffy_short", "luffy_sandalias"] },
  ganfall: { es: "Gan Fall", en: "Gan Fall", ropa: ["gan_casco", "gan_barba", "gan_coraza", "gan_hombros", "garp_cinturon", "gan_piernas", "gan_botas"] },
  katakuri: { es: "Katakuri", en: "Katakuri", ropa: ["pelo_katakuri", "kata_cara", "kata_tatuajes", "kata_chaleco", "kata_bufanda", "garp_cinturon", "kata_pantalon", "botas_negras", "kata_tridente"] },
  conejo: { es: "Conejo mink", en: "Bunny mink", ropa: ["conejo_pelo", "conejo_orejas", "conejo_mono", "conejo_camisa", "conejo_cuello", "faja_amarilla", "conejo_pantalon", "zapatos_cafes", "conejo_cola"] },
  akainu: { es: "Akainu", en: "Akainu", ropa: ["pelo_akainu", "akainu_gorra", "akainu_cara", "akainu_camisa", "akainu_saco", "akainu_solapa", "kizaru_capa", "akainu_pantalon", "botas_negras"] },
  aliado: { es: "Pirata de Barbablanca", en: "Whitebeard pirate", ropa: ["pelo_pintor", "aliado_sombrero", "aliado_camisa", "aliado_collar", "faja_amarilla", "aliado_pantalon", "botas_negras"] },
  barbanegra: { es: "Barbanegra", en: "Blackbeard", ropa: ["pelo_teach", "teach_sombrero", "teach_cara", "teach_barba", "teach_camisa", "teach_abrigo", "teach_cuello", "faja_amarilla", "teach_pantalon", "botas_negras"] },
  vaquero: { es: "Vaquero de Banaro", en: "Banaro cowboy", ropa: ["pelo_pintor", "vaquero_sombrero", "vaquero_camisa", "luffy_chaleco", "vaquero_paliacate", "garp_cinturon", "vaquero_pantalon", "botas_negras"] },
  barbablanca: { es: "Barbablanca", en: "Whitebeard", ropa: ["barba_panuelo", "barba_cara", "barba_bigote", "zoro_cicatriz", "barba_abrigo", "barba_cuello", "discipulo_faja", "barba_pantalon", "botas_negras"] },
  comandante: { es: "Comandante de Barbablanca", en: "Whitebeard commander", ropa: ["flota_panuelo", "buggy_camisa", "flota_capa", "faja_amarilla", "zoro_pantalon", "botas_negras"] },
  juguete: { es: "Soldado de juguete", en: "Toy soldier", ropa: ["pelo_pintor", "juguete_chaco", "garp_traje", "juguete_casaca", "juguete_bandas", "garp_cinturon", "garp_pantalon", "botas_negras", "juguete_llave"] },
  doflamingo_coral: { es: "Doflamingo (coral)", en: "Doflamingo (coral)", ropa: ["pelo_doffy", "doffy_lentes_naranja", "doffy_plumas", "faja_amarilla", "doffy_pantalon_coral", "botas_negras"] },
  magellan: { es: "Magellan", en: "Magellan", ropa: ["pelo_magellan", "magellan_gorra", "magellan_cuernos", "magellan_cara", "magellan_barba", "garp_traje", "magellan_abrigo", "magellan_cuello", "magellan_alas", "garp_cinturon", "magellan_pantalon", "botas_negras"] },
  preso: { es: "Preso de Impel Down", en: "Impel Down prisoner", ropa: ["preso_gorra", "preso_camisa", "preso_grilletes", "preso_pantalon", "zapatos_cafes"] },
  payaso: { es: "Payaso de Buggy", en: "Buggy's clown", ropa: ["payaso_pelo", "payaso_gorro", "buggy_nariz", "buggy_camisa", "luffy_chaleco", "payaso_cuello", "faja_amarilla", "payaso_pantalon", "buggy_zapatos"] },
  luffy_box: { es: "Luffy boxeador", en: "Boxer Luffy", ropa: ["luffy_afro", "luffy_cicatriz", "luffy_chaleco", "box_short", "box_botas", "box_campeon"] },
  foxy_box: { es: "Foxy boxeador", en: "Boxer Foxy", ropa: ["pelo_foxy_box", "foxy_nariz", "foxy_cara", "foxy_cuello", "box_short", "box_botas", "box_campeon"] },
  sugar: { es: "Sugar", en: "Sugar", ropa: ["pelo_sugar", "sugar_vestido", "sugar_falda", "conis_zapatos"] },
  aokiji: { es: "Aokiji", en: "Aokiji", ropa: ["pelo_aokiji", "aokiji_antifaz", "aokiji_camisa", "aokiji_chaleco", "kizaru_capa", "aokiji_pantalon", "botas_negras"] }, // la camisa lisa (color #ffffff)
  camel: { es: "Pingüino de Aokiji", en: "Aokiji's penguin", ropa: ["camel_gorro", "buggy_camisa", "nieve_abrigo", "nieve_guantes", "garp_pantalon", "camel_patas"] },
  cricket: { es: "Montblanc Cricket", en: "Montblanc Cricket", ropa: ["pelo_cricket", "cricket_castana", "cricket_cara", "zoro_cicatriz", "cricket_soga", "cricket_pantalon", "luffy_sandalias"] },
  pajarero: { es: "Cazador de pájaros", en: "Bird catcher", ropa: ["nido_gorro", "luffy_chaleco", "usopp_tirantes", "faja_amarilla", "luffy_short", "botas_negras"] },
  sumo: { es: "Luchador de sumo", en: "Sumo wrestler", ropa: ["sumo_chongo", "sumo_panza", "sumo_mawashi"] },
  urashima: { es: "Urashima", en: "Urashima", ropa: ["urashima_pelo", "urashima_cara", "urashima_panza", "urashima_mawashi", "urashima_cuerda"] },
  // Futbol pirata: el portero, el árbitro y los dos equipos (rojo = Luffy, azul = Buggy).
  koby: { es: "Koby (portero)", en: "Koby (goalkeeper)", ropa: ["koby_pelo", "marina_gorra", "koby_lentes", "koby_camisa", "marinero_cuello", "portero_guantes", "garp_pantalon", "botas_negras"] },
  helmeppo: { es: "Helmeppo (árbitro)", en: "Helmeppo (referee)", ropa: ["helmeppo_pelo", "helmeppo_visor", "helmeppo_barbilla", "helmeppo_camisa", "helmeppo_silbato", "garp_cinturon", "helmeppo_pantalon", "botas_negras"] },
  crack: { es: "Equipo de Luffy", en: "Team Luffy", ropa: ["luffy_sombrero", "crack_playera", "luffy_cicatriz", "box_short", "crack_tacos"] },
  crack_payaso: { es: "Equipo de Buggy", en: "Team Buggy", ropa: ["payaso_pelo", "payaso_gorro", "buggy_nariz", "crack_rayas", "box_short", "crack_tacos"] },
  pica: { es: "Pica", en: "Pica", ropa: ["pica_pelo", "pica_casco", "pica_cara", "pica_pecho", "pica_brazos", "faja_amarilla", "pica_short", "pica_botas"] },
  // El berrinche de Big Mom: ella, y los invitados a su fiesta (como los de Mont-d'Or, sin nada rosa: OBS lo borra).
  bigmom: { es: "Big Mom", en: "Big Mom", ropa: ["pelo_bigmom", "bigmom_sombrero", "bigmom_cara", "bigmom_vestido", "bigmom_capa", "bigmom_brazos", "bigmom_zapatos"] },
  pudding: { es: "Pudding", en: "Pudding", ropa: ["pelo_pudding", "pudding_ojo", "pudding_vestido", "pudding_falda", "conis_zapatos"] },
  bombon: { es: "Cliente de la chocolatería", en: "Chocolate shop guest", ropa: ["pelo_pintor", "bombon_gorro", "buggy_camisa", "pastelito_mono", "goloso_pantalon", "zapatos_cafes"] },
  goloso: { es: "Invitado de Big Mom", en: "Big Mom's guest", ropa: ["pelo_pintor", "pastelito_gorro", "buggy_camisa", "pastelito_mono", "goloso_pantalon", "zapatos_cafes"] },
  tontatta: { es: "Enanito Tontatta", en: "Tontatta dwarf", ropa: ["tonta_pelo", "tonta_gorro", "tonta_nariz", "buggy_camisa", "luffy_chaleco", "tonta_cola", "garp_cinturon", "luffy_short", "zapatos_cafes"] },
  // Póker en el Gran Tesoro: el dueño del casino, y quienes se sientan a la mesa.
  tesoro: { es: "Gild Tesoro", en: "Gild Tesoro", ropa: ["pelo_tesoro", "tesoro_cara", "tesoro_aretes", "tesoro_camisa", "tesoro_saco", "tesoro_solapa", "tesoro_botones", "tesoro_pantalon", "gala_zapatos"] },
  law: { es: "Trafalgar Law", en: "Trafalgar Law", ropa: ["pelo_law", "law_gorro", "law_cara", "law_aretes", "law_sudadera", "law_abrigo", "law_pecho", "garp_cinturon", "law_pantalon", "botas_negras", "law_kikoku"] },
  corazon: { es: "Pirata de Corazón", en: "Heart Pirate", ropa: ["pelo_pintor", "corazon_gorra", "corazon_camisa", "corazon_pecho", "garp_cinturon", "corazon_pantalon", "botas_negras"] },
  hawkins: { es: "Basil Hawkins", en: "Basil Hawkins", ropa: ["pelo_hawkins", "hawkins_cara", "hawkins_camisa", "hawkins_abrigo", "hawkins_paja", "hawkins_pantalon", "botas_negras"] },
  gala: { es: "Traje blanco de gala", en: "White gala suit", ropa: ["pelo_pintor", "gala_sombrero", "gala_camisa", "gala_saco", "gala_mono", "gala_pantalon", "gala_zapatos"] },
  // Las puertas de Enies Lobby: quien se esconde atrás de las puertas, quienes las rompen y los dos gigantes de la reja.
  blueno: { es: "Blueno", en: "Blueno", ropa: ["pelo_blueno", "blueno_cara", "garp_traje", "lucci_saco", "lucci_corbata", "blueno_guantes", "garp_cinturon", "lucci_pantalon", "botas_negras"] },
  ariete: { es: "Familia Franky", en: "Franky Family", ropa: ["ariete_casco", "buggy_camisa", "luffy_chaleco", "ariete_hombros", "garp_cinturon", "ariete_pantalon", "botas_negras"] },
  oimo: { es: "Oimo", en: "Oimo", ropa: ["oimo_gorra", "oimo_barba", "buggy_camisa", "luffy_chaleco", "gigante_piel", "garp_cinturon", "luffy_short", "botas_negras"] },
  kashii: { es: "Kashii", en: "Kashii", ropa: ["kashii_casco", "kashii_barba", "buggy_camisa", "luffy_chaleco", "gigante_piel", "garp_cinturon", "luffy_short", "botas_negras"] },
  // De una sola persona: lo lleva en TODOS los juegos (lib/chests/trajes.ts). Con algo del color de quien juega, para saber quién es.
  verdusaurio: { es: "Verdusaurio", en: "Veggiesaur", ropa: ["verdu_casco", "verdu_mono", "verdu_panza", "verdu_bufanda", "verdu_pantalon", "verdu_garras", "verdu_espalda"] },
  cabra: { es: "Cabra demonio", en: "Demon goat", ropa: ["cabra_pelo", "cabra_cuernos", "cabra_llama", "cabra_cara", "cabra_barba", "cabra_mono", "cabra_capa", "cabra_cuello", "cabra_pantalon", "cabra_pezunas", "cabra_alas"] },
  nada: { es: "Sin ropa", en: "No clothes", ropa: [] },
};

/** Lo que dice algo del juego (está infectado, trae el tesoro, ganó, es un juguete, es Imu): también se le pone a quien lleva su propio traje. */
export const SEÑALES = new Set(["plaga_cuernos", "plaga_cara", "ladron_bulto", "box_campeon", "juguete_llave", "imu_corona"]);

/** Deja una pieza por ranura (la última gana). */
export function combina(ids) {
  const by = new Map(); for (const id of ids) { const p = pieza(id); if (p) by.set(p.ranura, id); } return [...by.values()];
}
