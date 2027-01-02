// Las computadoras juegan partidas completas, sin sala ni internet y con el reloj acelerado: node prueba-computadoras.mjs [juego] [partidas]
// Revisa que cada juego empiece, termine y dé lugares, con todas las cantidades de gente y dificultades, y que sus jugadas valgan.
import { conSacrificio } from "../public/juegos/motor/sacrificio-reglas.js";
const JUEGOS = ["marineford", "dice", "domino", "lluvia", "haki", "cuerda", "carta", "bombas", "mantra", "puente", "kaido", "caceria", "saqueo", "foto", "hancock", "nieve", "mueca", "colores", "castillo", "banquete", "pajaros", "bandera", "buggy", "jaula", "sumo", "pica", "bigmom", "memorama", "hielo", "impel", "katakuri", "puertas", "plaga", "crocodile", "estampida", "libro", "coliseo", "espadas", "devuelvela", "manotas", "boxeo", "patadas", "sogeking", "corte", "futbol", "jala", "imu", "kizaru", "banaro", "dressrosa", "wavers", "poker", "ocho", "nervioso"];
/** Los que van sin sacrificio, igual que en src/index.ts. */
const SIN = ["marineford", "coliseo", "espadas", "devuelvela", "manotas", "boxeo", "patadas", "sogeking", "corte", "futbol", "jala", "hancock", "nieve", "mueca", "imu", "kizaru", "banaro", "dressrosa", "wavers", "poker", "ocho", "nervioso", "memorama"];
const [solo, veces = 1] = process.argv.slice(2), PASO = 16, LOTE = Array.from({ length: 9 }, (_, i) => ({ ok: i % 4, n: ["a", "b", "c", "d"], k: Array(6).fill("k"), llaves: Array(6).fill("k") }));
let mal = 0;
for (const juego of solo && solo !== "todos" ? [solo] : JUEGOS) {
  const G = await import(`../public/juegos/${juego}/${juego}-reglas.js`), { crearBots } = await import(`../public/juegos/${juego}/${juego}-bot.js`), R = SIN.includes(juego) ? G : conSacrificio(G), filas = [];
  for (const level of [1, 2, 3, 4]) for (const maldad of ["puente", "mueca", "kaido", "libro", "katakuri", "pica", "puertas", "nervioso"].includes(juego) ? [false, true] : [false]) for (let n = G.MIN; n <= G.MAX; n += G.MAX > 4 ? 2 : 1) for (let k = 0; k < Number(veces); k++) {
    let now = 1_700_000_000_000; const s = R.create(n, (Math.random() * 2 ** 32) >>> 0, now, { level, mode: ["facil", "normal", "dificil", "extremo"][level - 1], lote: LOTE, sac: { on: true, sec: 5 }, ...(maldad ? { maldad } : {}), lugares: Array.from({ length: n }, (_, i) => i) });
    const paso = crearBots([...new Set([...Array.from({ length: n }, (_, i) => i), ...(R.relleno?.(s) ?? [])])]), t0 = now; let vale = 0, no = 0, ms = 0;
    while (!s.over && now - t0 < 20 * 60_000) {
      now += PASO; let w, q = 0; while ((w = R.wakeAt(s)) !== null && w <= now && q++ < 300) R.advance(s, now); if (s.over) break;
      if (k === 0 && n > 2 && s.libre && !s.muertes.length && now >= s.libre) R.move(s, 0, { x: 1 }, now); // también con un sacrificio
      const a = performance.now(); paso(s, now, (i, d) => { const ok = R.move(s, i, d, now); ok ? vale++ : no++; return ok; }); ms += performance.now() - a;
    }
    const lugares = R.places(s); if (!s.over || lugares?.length !== n) { mal++; console.log("✗", juego, { level, n, maldad, fase: s.phase, over: s.over }); }
    filas.push({ level, seg: (now - t0) / 1000, vale: vale / n / ((now - t0) / 1000), no: no / (vale + no || 1), cpu: ms / ((now - t0) / 1000), gana: lugares?.[0].score });
  }
  const m = (a, c) => (a.reduce((x, f) => x + f[c], 0) / a.length), por = [1, 2, 3, 4].map((l) => `${Math.round(m(filas.filter((f) => f.level === l), "seg"))}s`).join(" / ");
  if (m(filas, "no") > 0.25 || !m(filas, "vale")) { mal++; console.log("✗", juego, "casi ninguna jugada vale"); }
  console.log(juego.padEnd(11), `${filas.length} partidas · dura ${por} · jugadas/s c/u ${m(filas, "vale").toFixed(1)} · no valen ${(m(filas, "no") * 100).toFixed(1)}% · ${m(filas, "cpu").toFixed(1)} ms de cálculo por segundo (máx ${Math.max(...filas.map((f) => f.cpu)).toFixed(0)})`);
}
console.log(mal ? `✗ ${mal} mal` : "✓ todo bien"); process.exit(mal ? 1 : 0);
