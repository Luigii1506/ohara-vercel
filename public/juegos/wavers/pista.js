// Una pista de «Carrera de wavers» (dueño 2026-12-31): de los puntos por donde pasa saca el camino completo, metro por metro. Sin nada de dibujo: la usan el manejo, los que
// corren solos y la pantalla, así que lo que se ve es por donde se corre.
// Medidas en metros. Un rumbo `a` ve hacia (cos a, sin a) en (x, z): dar vuelta a la derecha = `a` crece. `lat` = qué tan a la derecha del centro vas.
export const TAU = Math.PI * 2;
/** La diferencia más corta entre dos rumbos. */
export const gira = (d) => { d %= TAU; return d > Math.PI ? d - TAU : d < -Math.PI ? d + TAU : d; };

/**
 * Cada tramo: [grados (derecha +, izquierda −) o 0 si es recto, radio o largo en metros, altura a la que llega, orilla].
 * Las curvas son de radio parejo, como en Mario Kart: en el video del dueño se derrapa a 0.45–0.6 rad por segundo y a 0.95 lo más cerrado. A 24 m/s eso es un radio de 40 a 53 y de 25:
 * nada más cerrado que 32, o el derrape se siente brusco. Los rectos con `*` se estiran lo necesario para que la vuelta cierre.
 * orilla: "p" = pasto y luego barda (se puede cortar camino, pero frena) · "b" = barda luego luego · "n" = nada: te caes.
 */
export const PRUEBA = {
  nombre: "Pista de prueba", ancho: 6.8, pasto: 7.5,
  tramos: [
    [0, 150, 6, "p", "*"], [90, 50, 7, "p"], [0, 60, 8.5, "p", "*"], [75, 40, 9, "b"], [-95, 46, 10, "n"], [0, 34, 11, "n"], [-65, 62, 12, "p"], [155, 36, 13, "p"],
    [0, 110, 7, "b", "*"], [55, 58, 6, "p"], [-60, 42, 5, "p"], [115, 48, 5.5, "b"], [0, 70, 6, "p", "*"], [90, 42, 6, "p"],
  ],
  /** En qué tramo (y fracción) está cada cosa. rampa: `planea` = te avienta y vuelas; `hueco` = metros sin piso después. */
  rampas: [{ en: 8.38, largo: 9, planea: true, hueco: 26 }, { en: 2.45, largo: 5 }],
  cajas: [2.05, 5.9, 12.3], chorros: [{ en: 0.72, lat: -3.2 }, { en: 6.5, lat: 3 }, { en: 12.75, lat: 0 }],
};

/** Recorre los tramos de medio en medio metro, con las entradas y salidas de curva suavizadas. */
function traza(tramos) {
  const D = 0.5, k = [], de = []; tramos.forEach(([g, r, , o], i) => { const l = g ? (Math.abs(g) * Math.PI * r) / 180 : r, n = Math.max(1, Math.round(l / D)), q = g ? (g * Math.PI) / 180 / (n * D) : 0; for (let j = 0; j < n; j++) { k.push(q); de.push({ p: i + j / n, o }); } });
  const n = k.length, S = 18; let suma = 0; for (let j = -S; j <= S; j++) suma += k[(j + n) % n]; let x = 0, z = 0, a = 0; const fino = [];
  for (let i = 0; i < n; i++) { const c = suma / (2 * S + 1); suma += k[(i + S + 1) % n] - k[(i - S + n) % n]; fino.push({ x, z, ...de[i] }); a += (c * D) / 2; x += Math.cos(a) * D; z += Math.sin(a) * D; a += (c * D) / 2; }
  return { fino, x, z };
}
export function arma(def) {
  // Que cierre: se estiran los rectos marcados hasta que el final caiga en el principio.
  const T = def.tramos.map((t) => [...t]), libres = T.map((t, i) => (t[4] ? i : -1)).filter((i) => i >= 0); let c = traza(T);
  for (let v = 0; v < 12 && Math.hypot(c.x, c.z) > 0.3; v++) { const J = libres.map((i) => { const q = T.map((t) => [...t]); q[i][1] += 8; const e = traza(q); return [(e.x - c.x) / 8, (e.z - c.z) / 8]; }); let aa = 0, ab = 0, bb = 0; for (const [p, q] of J) { aa += p * p; ab += p * q; bb += q * q; } const det = aa * bb - ab * ab, u = (-c.x * bb + c.z * ab) / det, w = (-c.z * aa + c.x * ab) / det; libres.forEach((i, n) => { T[i][1] = Math.max(12, T[i][1] + J[n][0] * u + J[n][1] * w); }); c = traza(T); }
  const fino = c.fino, F = fino.length; fino.forEach((q, i) => { q.x -= (c.x * i) / F; q.z -= (c.z * i) / F; const n = Math.floor(q.p), t = q.p - n, e = t * t * (3 - 2 * t), h = T[(n - 1 + T.length) % T.length][2]; q.y = h + (T[n][2] - h) * e; });
  const acum = [0]; for (let i = 1; i <= F; i++) { const a = fino[i - 1], b = fino[i % F]; acum.push(acum[i - 1] + Math.hypot(b.x - a.x, b.z - a.z)); }
  const largo = acum[F], N = Math.round(largo), paso = largo / N, m = [];
  for (let i = 0, j = 0; i < N; i++) { const s = i * paso; while (acum[j + 1] < s) j++; const a = fino[j], b = fino[(j + 1) % F], t = (s - acum[j]) / (acum[j + 1] - acum[j] || 1); m.push({ x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, y: a.y + (b.y - a.y) * t, p: a.p, o: a.o, piso: true, rampa: 0 }); }
  const M = (i) => m[((i % N) + N) % N]; for (let i = 0; i < N; i++) { const a = M(i - 1), b = M(i + 1), l = Math.hypot(b.x - a.x, b.z - a.z); m[i].tx = (b.x - a.x) / l; m[i].tz = (b.z - a.z) / l; m[i].a = Math.atan2(m[i].tz, m[i].tx); }
  for (let i = 0; i < N; i++) m[i].curva = gira(M(i + 5).a - M(i - 5).a) / (10 * paso);
  const donde = (p) => { let best = 0; for (let i = 0; i < N; i++) if (m[i].p <= p) best = i; return best; };
  const rampas = def.rampas.map((r) => { const fin = donde(r.en), q = { ...r, fin, ini: fin - Math.round(r.largo / paso), alto: r.planea ? 2.6 : 0.95 }; for (let i = q.ini; i <= fin; i++) M(i).rampa = q.alto * Math.pow((i - q.ini) / (fin - q.ini), 1.5); for (let i = 1; i <= (r.hueco ?? 0) / paso; i++) M(fin + i).piso = false; return q; });
  const cajas = def.cajas.flatMap((p, f) => [-4.4, -2.2, 0, 2.2, 4.4].map((lat) => { const i = donde(p), c = M(i); return { fila: f, i, lat, x: c.x - c.tz * lat, z: c.z + c.tx * lat, y: c.y, vuelve: 0 }; }));
  const chorros = def.chorros.map((c) => ({ ...c, i: donde(c.en) }));
  return { def, m, M, N, paso, largo, ancho: def.ancho, pasto: def.pasto, rampas, cajas, chorros, donde,
    /** En qué metro va alguien, buscando cerca de donde iba. */
    busca(x, z, i, r = 9) { let b = i, d = Infinity; for (let j = i - r; j <= i + r; j++) { const c = M(j), q = (c.x - x) ** 2 + (c.z - z) ** 2; if (q < d) { d = q; b = j; } } return ((b % N) + N) % N; },
    lat(x, z, i) { const c = M(i); return (x - c.x) * -c.tz + (z - c.z) * c.tx; },
    /** Qué tan adelante del metro `i` (para que el piso no vaya a brincos). */
    resto(x, z, i) { const c = M(i); return ((x - c.x) * c.tx + (z - c.z) * c.tz) / paso; },
    alto(x, z, i) { const r = this.resto(x, z, i), c = M(i), d = M(r > 0 ? i + 1 : i - 1), k = Math.min(1, Math.abs(r)), y = (q) => q.y + q.rampa; return y(c) + (Math.abs(y(d) - y(c)) > 0.8 ? 0 : (y(d) - y(c)) * k); } };
}
