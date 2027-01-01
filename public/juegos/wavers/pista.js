// Una pista de «Carrera de wavers» (dueño 2026-12-31): de sus tramos (pistas.js) saca el camino completo, metro por metro. Sin nada de dibujo: la usan el manejo, la sala, los que
// corren solos y la pantalla, así que lo que se ve es por donde se corre.
// Medidas en metros. Un rumbo `a` ve hacia (cos a, sin a) en (x, z): dar vuelta a la derecha = `a` crece. `lat` = qué tan a la derecha del centro vas.
export const TAU = Math.PI * 2;
/** La diferencia más corta entre dos rumbos. */
export const gira = (d) => { d %= TAU; return d > Math.PI ? d - TAU : d < -Math.PI ? d + TAU : d; };
const suave = (k) => { const t = Math.min(1, Math.max(0, k)); return t * t * (3 - 2 * t); };

/** Recorre los tramos de medio en medio metro, con las entradas y salidas de curva suavizadas. */
function traza(tramos) {
  const D = 0.5, k = [], de = []; tramos.forEach(([g, r], i) => { const l = g ? (Math.abs(g) * Math.PI * r) / 180 : r, n = Math.max(1, Math.round(l / D)), q = g ? (g * Math.PI) / 180 / (n * D) : 0; for (let j = 0; j < n; j++) { k.push(q); de.push(i + j / n); } });
  const n = k.length, S = 18; let suma = 0; for (let j = -S; j <= S; j++) suma += k[(j + n) % n]; let x = 0, z = 0, a = 0; const fino = [];
  for (let i = 0; i < n; i++) { const c = suma / (2 * S + 1); suma += k[(i + S + 1) % n] - k[(i - S + n) % n]; fino.push({ x, z, p: de[i] }); a += (c * D) / 2; x += Math.cos(a) * D; z += Math.sin(a) * D; a += (c * D) / 2; }
  return { fino, x, z };
}
/** Rumbo y curva de cada metro, sacados de sus vecinos. */
function rumbos(m, M, paso) {
  m.forEach((q, i) => { const a = M(i - 1), b = M(i + 1), l = Math.hypot(b.x - a.x, b.z - a.z) || 1; q.tx = (b.x - a.x) / l; q.tz = (b.z - a.z) / l; q.a = Math.atan2(q.tz, q.tx); });
  m.forEach((q, i) => { q.curva = gira(M(i + 5).a - M(i - 5).a) / (10 * paso); });
}
/** Lo que sabe cualquier camino (la pista o un atajo): dónde está algo y qué tan alto es el piso ahí. */
const camino = (C) => Object.assign(C, {
  /** En qué metro va alguien, buscando cerca de donde iba. */
  busca(x, z, i, r = 9) { let b = i, d = Infinity; for (let j = i - r; j <= i + r; j++) { const c = C.M(j), q = (c.x - x) ** 2 + (c.z - z) ** 2; if (q < d) { d = q; b = j; } } return C.vuelta ? ((b % C.N) + C.N) % C.N : Math.min(C.N - 1, Math.max(0, b)); },
  lat(x, z, i) { const c = C.M(i); return (x - c.x) * -c.tz + (z - c.z) * c.tx; },
  /** Qué tan adelante del metro `i` (para que el piso no vaya a brincos). */
  resto(x, z, i) { const c = C.M(i); return ((x - c.x) * c.tx + (z - c.z) * c.tz) / C.paso; },
  alto(x, z, i) { const r = C.resto(x, z, i), c = C.M(i), d = C.M(r > 0 ? i + 1 : i - 1), k = Math.min(1, Math.abs(r)), y = (q) => q.y + q.rampa; return y(c) + (Math.abs(y(d) - y(c)) > 0.8 ? 0 : (y(d) - y(c)) * k); },
});
/**
 * El vuelo de una rampa: a cuántos metros de la orilla va → a qué altura. Depende SOLO de por dónde va, no de qué tan rápido: encogido, con turbo o golpeado, siempre llega por ENCIMA de la otra orilla y cae en el mismo lugar
 * (dueño 2027-01-01: «parece que llegas debajo de la rampa»). `v` = con cuánto sale para arriba · `g` y `b` = qué tanto lo frena al subir y al bajar. Se cuenta en tramos de 31 m = un segundo en Normal.
 */
export const VUELO = { planea: { v: 8, g: 7, b: 3.1 }, brinca: { v: 7.4, g: 20, b: 20 } };
export function vuelo(r, m) { const q = m / 31, k = r.v / r.g, d = q - k; return d <= 0 ? { y: r.y0 + r.v * q - (r.g * q * q) / 2, dy: (r.v - r.g * q) / 31 } : { y: r.y0 + (r.v * k) / 2 - (r.b * d * d) / 2, dy: (-r.b * d) / 31 }; }
function rampa(C, r, fin) {
  const q = { ...VUELO[r.planea ? "planea" : "brinca"], ...r, fin, ini: fin - Math.round(r.largo / C.paso), alto: r.alto ?? (r.planea ? 2.6 : 0.95) };
  for (let i = q.ini; i <= fin; i++) C.M(i).rampa = q.alto * Math.pow((i - q.ini) / (fin - q.ini), 1.5); for (let i = 1; i <= (r.hueco ?? 0) / C.paso; i++) C.M(fin + i).piso = false; q.y0 = C.M(fin).y + q.alto; if (r.planea) for (let i = 1; i < 200 && vuelo(q, i * C.paso).y > C.M(fin + i).y; i++) C.M(fin + i).vuelo = vuelo(q, i * C.paso).y; return q;
}

/** Arma la pista. `espejo` = al revés: lo que era a la derecha queda a la izquierda. */
export function arma(def, espejo = false) {
  const S = espejo ? -1 : 1, op = (t) => t[4] ?? {}, T = def.tramos.map((t) => [S * t[0], t[1], t[2], t[3], op(t)]), libres = T.map((t, i) => (op(t).libre ? i : -1)).filter((i) => i >= 0); let c = traza(T);
  // Que cierre: se estiran los rectos libres hasta que el final caiga en el principio.
  for (let v = 0; v < 14 && Math.hypot(c.x, c.z) > 0.3; v++) { const J = libres.map((i) => { const q = T.map((t) => [...t]); q[i][1] += 8; const e = traza(q); return [(e.x - c.x) / 8, (e.z - c.z) / 8]; }); let aa = 0, ab = 0, bb = 0; for (const [p, q] of J) { aa += p * p; ab += p * q; bb += q * q; } const det = aa * bb - ab * ab, u = (-c.x * bb + c.z * ab) / det, w = (-c.z * aa + c.x * ab) / det; libres.forEach((i, n) => { T[i][1] = Math.min(300, Math.max(14, T[i][1] + J[n][0] * u + J[n][1] * w)); }); c = traza(T); }
  if (Math.hypot(c.x, c.z) > 1) console.warn("La pista no cierra sola:", def.id, c.x.toFixed(0), c.z.toFixed(0), T.filter((t) => op(t).libre).map((t) => t[1].toFixed(0)).join(" "));
  const fino = c.fino, F = fino.length, ancho = (n) => op(T[n]).w ?? def.ancho; fino.forEach((q, i) => { q.x -= (c.x * i) / F; q.z -= (c.z * i) / F; const n = Math.floor(q.p), b = (n - 1 + T.length) % T.length; q.y = T[b][2] + (T[n][2] - T[b][2]) * suave(q.p - n); });
  const acum = [0]; for (let i = 1; i <= F; i++) { const a = fino[i - 1], b = fino[i % F]; acum.push(acum[i - 1] + Math.hypot(b.x - a.x, b.z - a.z)); }
  const largo = acum[F], N = Math.round(largo), paso = largo / N, m = [], M = (i) => m[((i % N) + N) % N];
  for (let i = 0, j = 0; i < N; i++) { const s = i * paso; while (acum[j + 1] < s) j++; const a = fino[j], b = fino[(j + 1) % F], t = (s - acum[j]) / (acum[j + 1] - acum[j] || 1), n = Math.floor(a.p), o = op(T[n]); m.push({ x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, y: a.y + (b.y - a.y) * t, p: a.p, o: T[n][3], k: o.t ?? def.piso, g: T[n][3] === "p" ? (o.pasto ?? def.pasto) : 0, w0: ancho(n), piso: true, rampa: 0, abre: 0, zonas: null, muros: null }); }
  for (let i = 0; i < N; i++) { let w = 0; for (let j = -9; j <= 9; j++) w += M(i + j).w0; m[i].w = w / 19; } rumbos(m, M, paso);
  const P = camino({ def, m, M, N, paso, largo, vuelta: true, espejo, ancho: def.ancho, pasto: def.pasto }), donde = (p) => { let b = 0; for (let i = 0; i < N; i++) if (m[i].p <= p) b = i; return b; }, lado = (v) => S * v;
  P.donde = donde; P.rampas = (def.rampas ?? []).map((r) => rampa(P, r, donde(r.en)));
  /** Un lugar de la pista: metro y lado → dónde queda. */
  const en = (i, lat, C = P) => { const q = C.M(i); return { i, lat, x: q.x - q.tz * lat, z: q.z + q.tx * lat, y: q.y + q.rampa }; }; P.en = en;

  // ---- Atajos: salen de una orilla y regresan más adelante. Por dentro son un camino igual que la pista, más angosto. ----
  P.ramales = (def.ramales ?? []).map((r, n) => {
    const i0 = donde(r.de), i1 = donde(r.a), s0 = lado(r.lado), s1 = lado(r.ladoA ?? r.lado), A = en(i0, s0 * (M(i0).w - r.ancho * 0.55)), B = en(i1, s1 * (M(i1).w - r.ancho * 0.55)), a = M(i0), b = M(i1), k = r.jala ?? 0.36, L = Math.hypot(B.x - A.x, B.z - A.z), f0 = r.abre ?? 0.5, c1 = { x: A.x + (a.tx - a.tz * s0 * f0) * L * k, z: A.z + (a.tz + a.tx * s0 * f0) * L * k }, c2 = { x: B.x - (b.tx + b.tz * s1 * f0) * L * k, z: B.z - (b.tz - b.tx * s1 * f0) * L * k };
    const f = (t) => { const u = 1 - t; return { x: u ** 3 * A.x + 3 * u * u * t * c1.x + 3 * u * t * t * c2.x + t ** 3 * B.x, z: u ** 3 * A.z + 3 * u * u * t * c1.z + 3 * u * t * t * c2.z + t ** 3 * B.z }; }, pts = Array.from({ length: 401 }, (_, j) => f(j / 400)), ac = [0]; for (let j = 1; j <= 400; j++) ac.push(ac[j - 1] + Math.hypot(pts[j].x - pts[j - 1].x, pts[j].z - pts[j - 1].z));
    const NR = Math.round(ac[400]), q = []; for (let i = 0, j = 0; i < NR; i++) { const s = (i * ac[400]) / (NR - 1); while (j < 399 && ac[j + 1] < s) j++; const t = Math.min(1, (s - ac[j]) / (ac[j + 1] - ac[j] || 1)), u = i / (NR - 1), y = a.y + (b.y - a.y) * u - (r.baja ?? 0) * suave(Math.min(u, 1 - u) * (r.pronto ?? 4)); q.push({ x: pts[j].x + (pts[j + 1].x - pts[j].x) * t, z: pts[j].z + (pts[j + 1].z - pts[j].z) * t, y, o: r.o ?? "b", k: r.t ?? def.piso, g: 0, w: r.ancho, piso: true, rampa: 0, abre: 0, zonas: null, muros: null, u }); }
    const dm = ((i1 - i0) % N + N) % N, MR = (i) => q[Math.min(NR - 1, Math.max(0, i))], C = camino({ def: r, n, m: q, M: MR, N: NR, paso: ac[400] / (NR - 1), largo: ac[400], i0, i1, dm, s0, s1, /** A qué metro de la pista equivale. */ enPista: (j) => (((i0 + Math.round((dm * Math.min(NR - 1, Math.max(0, j))) / (NR - 1))) % N) + N) % N });
    // Mientras va pegado a la pista va a su misma altura; la bajada empieza ya que se separó. Antes al entrar y al salir había un escalón de hasta 1.2 m.
    const sobre = q.map((w, j) => { const h = C.enPista(j); let bi = h, bd = Infinity; for (let e = -60; e <= 60; e++) { const o = M(h + e), d = Math.hypot(o.x - w.x, o.z - w.z); if (d < bd) { bd = d; bi = h + e; } } return { y: M(bi).y, pega: bd < M(bi).w + r.ancho + 1.2 }; }); let j0 = 0, j1 = NR - 1; while (j0 < NR - 2 && sobre[j0 + 1].pega) j0++; while (j1 > 1 && sobre[j1 - 1].pega) j1--;
    if (j0 < j1) q.forEach((w, j) => { const u = (j - j0) / (j1 - j0); w.y = j <= j0 || j >= j1 ? sobre[j].y : sobre[j0].y + (sobre[j1].y - sobre[j0].y) * u - (r.baja ?? 0) * suave(Math.min(u, 1 - u) * (r.pronto ?? 2.6)); });
    rumbos(q, MR, C.paso); C.rampas = (r.rampas ?? []).map((w) => rampa(C, w, Math.round(w.en * NR))); C.chorros = (r.chorros ?? []).map((w) => ({ lat: lado(w.lat ?? 0), i: Math.round(w.en * NR) })); q.forEach((w, j) => Object.assign(w, { lugar: j })); 
    // Donde se juntan con la pista no hay barda ni orilla.
    for (let j = 0; j < NR; j++) { const h = C.enPista(j); let bi = h, bd = Infinity; for (let e = -60; e <= 60; e++) { const w = M(h + e), d = Math.hypot(w.x - q[j].x, w.z - q[j].z); if (d < bd) { bd = d; bi = h + e; } } const w = M(bi), toca = bd < w.w + r.ancho + 1.2 && Math.abs(w.y - q[j].y) < 1.1; q[j].junto = toca; if (toca) for (let e = -2; e <= 2; e++) { const g = M(bi + e); g.abre |= (j < NR / 2 ? s0 : s1) > 0 ? 2 : 1; g.ramal = n; } } return C;
  });

  // ---- Lo que hay encima ----
  const fila = (i, n, C = P) => Array.from({ length: n }, (_, j) => en(i, n < 2 ? 0 : (j / (n - 1) - 0.5) * 2 * (C.M(i).w - 1.7), C));
  P.cajas = (def.cajas ?? []).flatMap((q, f) => fila(donde(q.en ?? q), q.n ?? 6).map((c) => ({ ...c, fila: f }))); for (const C of P.ramales) for (const e of C.def.cajas ?? []) P.cajas.push({ ...en(Math.round(e * C.N), 0, C), i: C.enPista(Math.round(e * C.N)), fila: 90 + C.n });
  P.oros = (def.oros ?? []).flatMap(([p, n, l0, l1 = l0, arco = 0]) => Array.from({ length: n }, (_, j) => { const q = en(donde(p) + Math.round((j * 5) / paso), lado(l0 + (l1 - l0) * (n > 1 ? j / (n - 1) : 0))); const w = M(q.i); return { ...q, y: w.vuelo ? w.vuelo - 0.6 : q.y + Math.sin((j / Math.max(1, n - 1)) * Math.PI) * arco }; })); // las que van en un vuelo quedan justo por donde se pasa
  for (const C of P.ramales) for (let j = 0; j < (C.def.oros ?? 0); j++) { const k = Math.round(C.N * (0.25 + (0.5 * j) / Math.max(1, C.def.oros - 1))), q = en(k, 0, C); P.oros.push({ ...q, i: C.enPista(k) }); }
  P.chorros = (def.chorros ?? []).map((q) => ({ lat: lado(q.lat ?? 0), i: donde(q.en) }));
  // Pedazos que frenan (hilos, pantano) y lo macizo que hay que rodear: apuntados en cada metro para no buscarlos.
  P.zonas = (def.zonas ?? []).map((z) => { const q = { ...z, i0: donde(z.de), i1: donde(z.a), l0: Math.min(lado(z.l0), lado(z.l1)), l1: Math.max(lado(z.l0), lado(z.l1)) }; for (let i = q.i0; i <= q.i1; i++) (M(i).zonas ??= []).push(q); return q; });
  P.muros = (def.muros ?? []).map((w) => { const q = { ...w, ...en(donde(w.en), lado(w.lat)) }; for (let i = -7; i <= 7; i++) (M(q.i + i).muros ??= []).push(q); return q; });
  P.olas = (def.olas ?? []).map((q) => ({ ...q, i0: donde(q.de), i1: donde(q.a) })); P.bolas = (def.bolas ?? []).map((q) => ({ ...q, i: donde(q.en), lat: lado(q.lat ?? 0) })); P.rayos = (def.rayos ?? []).map((q) => ({ ...q, i0: donde(q.de), i1: donde(q.a) })); P.tuneles = (def.tuneles ?? []).map((q) => ({ ...q, i0: donde(q.de), i1: donde(q.a) }));
  return P;
}
