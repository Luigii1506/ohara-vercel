// Las computadoras de «Escondidos en Dressrosa»: la prueba (#prueba=1) y la sala privada («Invitar a jugar»). Caminan con el MISMO mapa que un teléfono y mandan lo mismo que él.
//   Escondida: escoge un rincón al que alcance a llegar, copia algo que ahí se vea normal y, si nadie la ve, de vez en cuando se cambia de lugar.
//   Buscando: recorre las zonas, se para junto a los objetos y toca alguno; va hacia donde oyó silbar y persigue lo que ve moverse. No sabe quién es qué: a todos los trata igual.
import * as R from "./dressrosa-reglas.js";
import { LISTA, TIPOS } from "./tipos.js";
import { ZONAS, RADIO, caminos, lugar, mueve, rejilla, seVe } from "./mapa.js";
const azar = Math.random, PASITO = 50, dist = (a, b) => Math.hypot(a.x - b.x, (a.y - b.y) * 1.4, a.z - b.z), corre = (a, b, k) => { let d = (b - a) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return a + d * k; };
/** Los caminos de una ronda (tardan ~40 ms): se guardan. */
const redes = new Map(); function redDe(s) { const k = `${s.mapa % 24}|${s.tope}`; if (!redes.has(k)) { if (redes.size > 3) redes.clear(); const l = R.cosasDe(s.mapa, s.tope), grid = rejilla(l); redes.set(k, { l, grid, red: caminos(grid, s.tope) }); } return redes.get(k); }
const amplias = ZONAS.filter((z) => z.n > 4 && !/puesto|repisa|mesa|mostrador|barra/.test(z.id));
/** Un lugar para esconderse a no más de `max` metros, con un objeto que ahí se ve normal y que se puede copiar cerca. */
function escondite(s, W, de, max, k0 = null, min = 3) {
  const Z = amplias.filter((z) => z.x0 < s.tope); for (let n = 0; n < 160; n++) {
    const z = Z[Math.floor(azar() * Z.length)], k = k0 ?? z.k[Math.floor(azar() * z.k.length)]; if (!z.k.includes(k)) continue; const T = TIPOS[k], x = z.x0 + azar() * (z.x1 - z.x0), q = z.z0 + azar() * (z.z1 - z.z0), L = Math.hypot(x - de.x, q - de.z); if (L > max || L < min) continue;
    const d = lugar(x, q, z.y, T.r, T.h, W.l); if (d === null || (z.orilla > 0.6 && d > 0.4) || !W.l.some((o) => o.k === k && Math.abs(o.y - z.y) < 1 && Math.hypot(o.x - x, o.z - q) < R.COPIA)) continue; return { x, y: z.y, z: q, k: LISTA.indexOf(k), g: Math.floor(azar() * 8) * (Math.PI / 4) };
  } return null;
}
export function crearBots(lugares) {
  const bots = lugares.map((i) => ({ i, p: null, c: -1, ronda: -1, plan: null, ruta: null, cara: 0, antes: 0, mando: 0, ult: "", atora: 0, espera: 0, ojo: 0, visto: 0, oyo: null, oido: 0, ya: new Set(), toco: 0, giro: 0 }));
  return (s, t, juega) => {
    if (s.over || t < s.wait || (s.phase !== "esconde" && s.phase !== "busca")) return; let W = null;
    for (const b of bots) {
      const yo = s.players[b.i]; if (!yo || t - b.antes < PASITO) continue; const dt = Math.min(0.12, (t - (b.antes || t - PASITO)) / 1000); b.antes = t; W ??= redDe(s);
      if (b.c !== yo.c || b.ronda !== s.ronda || !b.p) { Object.assign(b, { p: { x: yo.x, y: yo.y, z: yo.z, vy: 0, piso: true }, c: yo.c, ronda: s.ronda, plan: null, ruta: null, cara: yo.g / 100, espera: 0.3 + azar(), visto: 0, oyo: null, ya: new Set(), rol: yo.rol }); } if (b.rol !== yo.rol) { b.rol = yo.rol; b.plan = b.ruta = null; b.p.x = yo.x; b.p.y = yo.y; b.p.z = yo.z; }
      const otros = s.players.filter((q, j) => j !== b.i && R.oculto(q) && q.k !== null).map((q) => ({ x: q.x, y: q.y, z: q.z, r: TIPOS[LISTA[q.k]].r, h: TIPOS[LISTA[q.k]].h, o: q.o })), objs = (x, z) => { const l = W.grid(x, z); return otros.length ? [...l, ...otros] : l; }, manda = (d) => juega(b.i, { q: yo.q + 1, t, ...d });
      /** Un pedacito de camino a `v` metros por segundo; true = llegó. */
      const sigue = (v) => {
        const r = b.ruta; if (!r?.length) return true; const n = r[0], dx = n.x - b.p.x, dz = n.z - b.p.z, d = Math.hypot(dx, dz), cerca = r.length > 1 ? 0.42 : 0.14; if (d < cerca || (r.length > 1 && Math.hypot(r[1].x - b.p.x, r[1].z - b.p.z) < 0.55)) { r.shift(); return !r.length; }
        const k = Math.min(d, v * dt), x0 = b.p.x, z0 = b.p.z; b.cara = corre(b.cara, Math.atan2(dx, dz), Math.min(1, dt * 11)); const T = yo.k === null ? null : TIPOS[LISTA[yo.k]]; mueve(b.p, (dx / d) * k, (dz / d) * k, dt, { r: T ? Math.min(0.36, T.r) : RADIO * 0.9, alto: T ? T.h : 1.9, objs, tope: s.tope }); const real = Math.hypot(b.p.x - x0, b.p.z - z0);
        b.atora = real < k * 0.35 ? b.atora + dt : 0; if (b.atora > 0.5 && b.p.piso) { b.p.vy = R.BOTE; b.p.piso = false; } if (b.atora > 1.3) { b.atora = 0; b.ruta = null; b.plan = null; return false; } b.anda = 1; return false;
      };
      const va = (a) => { b.ruta = W.red.ruta(b.p, a)?.slice(1) ?? null; return Boolean(b.ruta); }; b.anda = 0; if (t < yo.cast || R.clavado(s, yo)) continue;
      if (R.oculto(yo)) escondida(b, yo); else buscando(b, yo);
      if (!b.p.piso || b.p.vy) mueve(b.p, 0, 0, b.anda ? 0 : dt, { objs, tope: s.tope }); const fin = [b.p.x, b.p.y, b.p.z].map((v) => Math.round(v * 100)), g = ((Math.round(b.cara * 100) % 628) + 628) % 628, m = b.p.piso ? b.anda : 2, clave = `${fin}|${g}|${m}`; if (t - b.mando >= 95 && clave !== b.ult && yo.rol === b.rol) { b.mando = t; b.ult = clave; manda({ p: fin, g, a: 0, m, c: yo.c }); }

      function escondida() {
        const falta = (s.until - t) / 1000, cazan = s.players.filter((q) => R.busca(q)); if (b.espera > 0) { b.espera -= dt; return; }
        if (s.phase === "esconde" || yo.k === null) {
          if (!b.plan) { const e = escondite(s, W, b.p, Math.max(5, (falta - 4) * R.VEL_GENTE * 0.62)); if (!e || !va(e)) { b.espera = 0.2; if (falta < 3 && yo.k === null) copia(); return; } b.plan = e; b.ruta.push({ x: e.x, y: e.y, z: e.z }); return; }
          if (yo.k === null && s.phase === "busca" && b.ruta?.length > 8) { copia(); return; } if (sigue(yo.k === null ? R.VEL_GENTE : R.VEL_OBJETO)) { if (yo.k !== b.plan.k) manda({ k: b.plan.k }); b.cara = b.plan.g; b.anda = 0; b.espera = s.phase === "esconde" ? 99 : 8 + azar() * 10; if (s.phase === "esconde") b.espera = falta + 8 + azar() * 12; b.plan = null; b.ruta = null; } return;
        }
        // Ya buscan: si no la ven y anda alguien cerca (o por aburrida), se cambia de rincón. Si la ven a medio camino, se congela.
        const ven = cazan.some((q) => mira(q, b.p)); if (b.ruta?.length) { if (ven && Math.min(...cazan.map((q) => dist(q, b.p))) > 3.2) { b.quieta = (b.quieta ?? 0) + dt; if (b.quieta > 5) { b.ruta = b.plan = null; b.espera = 6; b.quieta = 0; } return; } b.quieta = 0; if (sigue(R.VEL_OBJETO)) { if (b.plan) b.cara = b.plan.g; b.ruta = b.plan = null; b.espera = 10 + azar() * 14; } return; }
        b.espera = 2 + azar() * 3; const d = Math.min(...cazan.map((q) => dist(q, b.p))); if (!ven && (d < 9 || azar() < 0.18)) { const e = escondite(s, W, b.p, 15, LISTA[yo.k], 4); if (e && Math.min(...cazan.map((q) => dist(q, e))) > d - 1 && va(e)) { b.plan = e; b.ruta.push({ x: e.x, y: e.y, z: e.z }); b.espera = 0; } }
        function copia() { const o = W.l.filter((q) => Math.hypot(q.x - b.p.x, q.z - b.p.z) < R.COPIA && Math.abs(q.y - b.p.y) < 2).sort((a, c) => dist(a, b.p) - dist(c, b.p))[0]; if (o) manda({ k: LISTA.indexOf(o.k) }); }
      }
      /** ¿`q` tiene a la vista ese lugar? */
      function mira(q, p) { const d = dist(p, q); if (d > 26) return false; const a = Math.atan2(p.x - q.x, p.z - q.z), e = Math.abs(((a - q.g / 100 + Math.PI * 5) % (Math.PI * 2)) - Math.PI); return (d < 1.6 || e < 1) && seVe({ x: q.x, y: q.y + 1.62, z: q.z }, { x: p.x, y: p.y + 0.5, z: p.z }); }
      function buscando() {
        if (s.phase !== "busca") return; const v = yo.rol === "busca" ? R.VEL * 0.92 : R.VEL_AYUDA * 0.88, ojos = { x: b.p.x, y: b.p.y, z: b.p.z, g: b.cara * 100 };
        // Lo que se mueve (o alguien sin disfraz) se nota
        b.ojo -= dt; if (b.ojo <= 0) { b.ojo = 0.18; let pilla = null; s.players.forEach((q, j) => { if (!R.oculto(q) || dist(q, b.p) > (q.k === null ? 24 : 16) || !(q.k === null || (q.m === 1 && t - q.t < 260)) || !mira(ojos, q)) return; if (!pilla || dist(q, b.p) < dist(pilla, b.p)) pilla = { x: q.x, y: q.y, z: q.z, id: q.k === null ? -1 - j : q.o, j }; }); if (pilla) { b.visto += 0.18; if (b.visto > 0.45) { b.plan = { t: "caza", a: pilla, hasta: t + 4200 }; b.ruta = null; } } else b.visto = Math.max(0, b.visto - 0.06); }
        const silba = s.hechos.find((h) => h.h === "silba" && h.n > b.oido); if (silba) { b.oido = silba.n; const c = silba.l.map(([x, y, z]) => ({ x, y, z })).sort((a, c2) => dist(a, b.p) - dist(c2, b.p))[0]; if (c && dist(c, b.p) < 30 && b.plan?.t !== "caza") { b.plan = { t: "ve", a: c, n: 3 }; b.ruta = null; b.ya = new Set(); } }
        if (b.espera > 0) { b.espera -= dt; if (b.fija) b.cara = corre(b.cara, Math.atan2(b.fija.x - b.p.x, b.fija.z - b.p.z), Math.min(1, dt * 9)); return; }
        const P = b.plan; if (P?.t === "caza") { if (t > P.hasta) { b.plan = null; return; } const q = s.players[P.a.j], a = R.oculto(q) && mira(ojos, q) ? q : P.a; P.a = { ...P.a, x: a.x, y: a.y, z: a.z }; if (dist(a, b.p) < 2.4) { da({ ...P.a, id: q.k === null ? -1 - P.a.j : q.o }); return; } b.re = (b.re ?? 0) - dt; if (b.re <= 0 || !b.ruta) { b.re = 0.4; va(a); } sigue(v); return; }
        if (!P) { const Z = amplias.filter((z) => z.x0 < s.tope && z.id !== b.zona), z = Z[Math.floor(azar() * Z.length)]; b.zona = z.id; b.plan = { t: "zona", a: { x: z.x0 + azar() * (z.x1 - z.x0), y: z.y, z: z.z0 + azar() * (z.z1 - z.z0) }, n: 2 + Math.floor(azar() * 3) }; b.ruta = null; return; }
        if (b.fija) { const o = b.fija; b.fija = null; if (azar() < (o.o ? (P.t === "ve" ? 0.3 : 0.17) : 0.1)) da(o); else b.espera = 0.15; return; }
        if (!P.fue) { if (!b.ruta && !va(P.a)) { b.plan = null; return; } if (sigue(v)) P.fue = true; return; }
        if (b.ruta?.length) { if (sigue(v) || dist(b.va, b.p) < 1.6) { b.ruta = null; b.fija = b.va; b.espera = 0.35 + azar() * 0.5; } return; }
        if (P.n-- <= 0) { b.plan = null; return; } const c = [...W.l, ...otros].filter((o) => !b.ya.has(o.o ?? o.id) && dist(o, b.p) < 7).map((o) => [o, P.t === "ve" ? dist(o, P.a) + azar() * 3 : azar()]).sort((a, e) => a[1] - e[1])[0]?.[0]; if (!c) { b.plan = null; return; } b.ya.add(c.o ?? c.id); b.va = c; if (!va(c)) b.plan = null; else while (b.ruta.length && Math.hypot(b.ruta.at(-1).x - c.x, b.ruta.at(-1).z - c.z) < 1.3) b.ruta.pop(); if (b.plan && !b.ruta.length) { b.fija = c; b.espera = 0.5; b.ruta = null; }
        function da(o) { b.cara = Math.atan2(o.x - b.p.x, o.z - b.p.z); if (R.toque(s, yo, t)) manda({ x: o.o ?? o.id }); b.espera = 0.6; }
      }
    }
  };
}
