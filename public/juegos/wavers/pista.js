// Una pista de «Carrera de wavers» (dueño 2026-12-31): de los puntos por donde pasa saca el camino completo, metro por metro. Sin nada de dibujo: la usan el manejo, los que
// corren solos y la pantalla, así que lo que se ve es por donde se corre.
// Medidas en metros. Un rumbo `a` ve hacia (cos a, sin a) en (x, z): dar vuelta a la derecha = `a` crece. `lat` = qué tan a la derecha del centro vas.
export const TAU = Math.PI * 2;
/** La diferencia más corta entre dos rumbos. */
export const gira = (d) => { d %= TAU; return d > Math.PI ? d - TAU : d < -Math.PI ? d + TAU : d; };

/** Cada punto: [x, z, altura, orilla]. orilla: "p" = pasto y luego barda (se puede cortar camino, pero frena) · "b" = barda luego luego · "n" = nada: te caes. */
export const PRUEBA = {
  nombre: "Pista de prueba", ancho: 6.6, escala: 0.8, pasto: 7.5,
  puntos: [
    [-20, 0, 6, "p"], [60, 0, 6, "p"], [140, 0, 6, "p"], [205, 22, 6.5, "p"], [232, 80, 8, "p"], [210, 140, 9, "p"], [150, 160, 9, "b"], [110, 195, 9, "b"], [120, 245, 10, "n"], [175, 270, 11, "n"],
    [230, 285, 12, "p"], [262, 330, 12.5, "p"], [235, 375, 13, "p"], [175, 370, 14, "b"], [110, 345, 13, "b"], [40, 330, 6, "b"], [-30, 325, 5, "p"], [-90, 300, 5, "p"], [-115, 240, 5.5, "p"], [-95, 180, 6, "p"],
    [-50, 150, 7, "p"], [-40, 105, 7.5, "b"], [-85, 75, 7, "b"], [-110, 35, 6.5, "p"], [-80, 3, 6, "p"],
  ],
  /** En qué punto (y fracción) está cada cosa. rampa: `planea` = te avienta y vuelas; `hueco` = metros sin piso después. */
  rampas: [{ en: 13.55, largo: 9, planea: true, hueco: 26 }, { en: 1.9, largo: 5 }],
  cajas: [2.5, 9.5, 18.4], chorros: [{ en: 0.9, lat: -3.2 }, { en: 16.6, lat: 3 }, { en: 21.5, lat: 0 }],
};

const cr = (a, b, c, d, t) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
export function arma(def) {
  const P = def.puntos, n = P.length, at = (i) => P[(i + n * 9) % n], fino = [], k = def.escala;
  for (let i = 0; i < n; i++) for (let q = 0; q < 60; q++) { const t = q / 60, [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)]; fino.push({ x: cr(a[0], b[0], c[0], d[0], t) * k, z: cr(a[1], b[1], c[1], d[1], t) * k, y: cr(a[2], b[2], c[2], d[2], t), p: i + t, o: t < 0.5 ? b[3] : c[3] }); }
  const acum = [0]; for (let i = 1; i <= fino.length; i++) { const a = fino[i - 1], b = fino[i % fino.length]; acum.push(acum[i - 1] + Math.hypot(b.x - a.x, b.z - a.z)); }
  const largo = acum[fino.length], N = Math.round(largo), paso = largo / N, m = [];
  for (let i = 0, j = 0; i < N; i++) { const s = i * paso; while (acum[j + 1] < s) j++; const a = fino[j], b = fino[(j + 1) % fino.length], t = (s - acum[j]) / (acum[j + 1] - acum[j] || 1); m.push({ x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, y: a.y + (b.y - a.y) * t, p: a.p, o: a.o, piso: true, rampa: 0 }); }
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
