// Quien corre, ya dibujado: su waver, Ohara chan manejando, el derrape con sus chispas, las alas al volar, los golpes, el aura del Mantra y Pierre. Nada de reglas: se dibuja lo que diga `v`.
// `v` = { x, y, z, a, v, om, pat, der, nivel, turbo, hop, aire, planea, vy, cae, saca, golpe, gk, mantra, pierre, chico, i, lat, giro, ramal } sale de manejo.js (tú y quien ya llegó) o de lo que mandan los demás (`siguelo`, abajo).
import * as THREE from "three";
import { calm } from "../motor/escena.js";
import { TRAJES } from "../motor/ropa.js";
import * as M from "./manejo.js";
import { B } from "./wavers-reglas.js";
import { gira } from "./pista.js";
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), PI = Math.PI, clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), mix = (a, b, k) => a + (b - a) * k, suave = (k) => { const t = clamp(k); return t * t * (3 - 2 * t); }, X = V(1), Y = V(0, 1), Z = V(0, 0, 1);
export const CHISPA = ["#dfe9f3", "#4fd2ff", "#ff9a2e", "#c66bff"], ang = (a, b, k) => a + gira(b - a) * k;
const q0 = new THREE.Quaternion(), q1 = new THREE.Quaternion(), spin = new THREE.Quaternion();
/** Gira un hueso visto desde su cuerpo (se suma a la animación; va después de `update`). */
export function turn(g, bone, axis, angle) { const b = g.bones[bone]; if (!b || !angle) return; q0.identity(); for (let o = b.parent; o && o !== g.root; o = o.parent) q0.premultiply(q1.copy(o.quaternion)); spin.setFromAxisAngle(axis, angle); b.quaternion.premultiply(q1.copy(q0).invert().multiply(spin).multiply(q0)); }

export function crearCorredores(stage, crew, modelos, fx) {
  const { scene, brillos } = stage, sombraM = new THREE.MeshBasicMaterial({ color: "#1c2a4c", transparent: true, opacity: 0.3, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3 }), sombraG = new THREE.CircleGeometry(1, 20).rotateX(-PI / 2).scale(0.78, 1, 1.5), auras = [], pierres = [];
  /** De los que salen de vez en cuando hay pocos y se prestan. */
  const presta = (lista, hace, n, g) => { let q = lista.find((o) => o.de === g); if (!q) q = lista.find((o) => !o.de); if (!q && lista.length < n) { q = { o: hace(), de: null }; lista.push(q); scene.add(q.o); } if (q) { q.de = g; q.o.visible = true; } return q?.o ?? null; }, regresa = (lista, g) => { const q = lista.find((o) => o.de === g); if (q) { q.de = null; q.o.visible = false; } };
  for (let i = 0; i < 2; i++) { presta(auras, modelos.aura, 4, i + 1); presta(pierres, modelos.pierre, 3, i + 1); } for (const l of [auras, pierres]) for (const q of l) { q.de = null; q.o.visible = false; }

  function corredor(k, { color, traje }) {
    const root = new THREE.Group(), cuerpo = new THREE.Group(), nave = modelos.waver(color), chan = crew.crear({ color, ropa: TRAJES.cielo.ropa, traje }); chan.root.scale.setScalar(0.62); chan.root.position.set(0, 0.5, -0.3); chan.anima("stand"); cuerpo.add(nave, chan.root); root.add(cuerpo); scene.add(root);
    const llama = [-1, 1].map((s) => { const m = modelos.llama(); m.position.set(s * 0.36, 0.26, -1.6); cuerpo.add(m); return m; }), sombra = new THREE.Mesh(sombraG, sombraM); sombra.renderOrder = 1; scene.add(sombra);
    return { k, color, root, cuerpo, nave, chan, llama, sombra, yaw: 0, vyaw: 0, lado: 0, pitch: 0, da: 0, ds: 1, talla: 1, alas: 0, antesGolpe: 0, tg: 0, cara: "", v: null };
  }
  const llanta = (g, s) => V(s * 0.56, 0.16, -1.05).applyAxisAngle(Y, g.root.rotation.y - g.yaw).add(g.root.position);
  function chispea(g, color, s, f) { const v = g.v, r = Math.random, fuera = s * (2.5 + r() * 5.5) * f, d = V(fuera, (1.6 + r() * 3.4) * f, -1 - r() * 3).applyAxisAngle(Y, g.root.rotation.y - g.yaw), lleva = V(Math.cos(v.a - v.pat) * v.v * 0.94, 0, Math.sin(v.a - v.pat) * v.v * 0.94); fx.raya(llanta(g, s), d.add(lleva), r() < 0.3 ? "#ffffff" : color, 0.1 + r() * 0.07, 0.24, 0.1, lleva); }
  const cara = (g, c, s = 1.2) => { if (g.cara === c && g.caraT > 0) return; g.cara = c; g.caraT = s; g.chan.cara(c, s); };
  /** Una cosa que dura: el trompo, el brinco de gusto… */
  function dibuja(g, v, P, dt, t, { cerca = true, mio = false } = {}) {
    g.v = v; g.caraT = Math.max(0, (g.caraT ?? 0) - dt); const e = (r) => 1 - Math.exp(-dt * r), C = v.ramal >= 0 && P.ramales[v.ramal] ? P.ramales[v.ramal] : P, n = v.ramal >= 0 ? v.j : v.i, q = C.M(n), salto = v.hop > 0 ? Math.sin((v.hop / M.BRINCO) * PI) * 0.26 : 0, flota = Math.sin(t * 5 + g.k * 2) * 0.035; g.root.visible = true;
    g.root.position.set(v.x, v.y + salto + flota, v.z); g.root.rotation.y = PI / 2 - v.a; g.talla += ((v.chico > 0 ? 0.5 : 1) - g.talla) * e(7); g.root.scale.setScalar(g.talla);
    // El cuerpo se ladea ≈27° más que la cámara (medido del video) y llega con un rebotito.
    const abre = v.der && v.hop <= 0 ? v.der * (0.1 + 0.9 * clamp(Math.abs(v.pat) / M.PATINA.de)) * (0.4 + 0.13 * clamp((Math.abs(v.om) - 0.5) / 0.8)) : v.om * 0.22; for (let r = Math.min(dt, 0.05); r > 0; r -= 0.008) { const h = Math.min(r, 0.008); g.vyaw += ((abre - g.yaw) * (v.der ? 150 : 95) - g.vyaw * (v.der ? 17 : 15)) * h; g.yaw += g.vyaw * h; }
    g.lado += (v.om * 0.16 + v.der * 0.07 - g.lado) * e(9); const d = C.M(n + 4), cuesta = v.aire ? clamp((v.vy ?? 0) / Math.max(12, v.v), -0.4, 0.5) * 0.8 : Math.atan2(d.y + d.rampa - q.y - q.rampa, 4 * C.paso); g.pitch += (-cuesta - (v.turbo > 0 ? 0.09 : 0) - g.pitch) * e(8);
    let gy = -g.yaw, gx = g.pitch, gz = g.lado, sube = 0;
    if (v.golpe > 0) { const k = 1 - clamp(v.golpe / M.GOLPE[v.gk || "gira"]), s = 1 - (1 - k) ** 2; gy += s * PI * 2 * (v.gk === "vuela" ? 3 : 2); sube = Math.sin(k * PI) * (v.gk === "vuela" ? 1.2 : 0.45); if (v.gk === "vuela") { gx += s * PI * 2; gz += Math.sin(s * PI * 2) * 0.5; } cara(g, "stars", 1); }
    const pir = v.gracia > 0 ? 1 - clamp(v.gracia / M.TRUCO.gira) : 0; if (pir) { const s = suave(pir); gy += s * PI * 2; gx -= Math.sin(pir * PI) * 0.5; sube += Math.sin(pir * PI) * 0.5; cara(g, "happy", 1); } // el truco: una vuelta completa con los brazos arriba
    if (v.cae > 0) { gx += (M.CAIDA - v.cae) * 2.2; cara(g, "cry", 1.2); } g.cuerpo.rotation.set(gx, gy, gz, "YXZ"); g.cuerpo.position.y = sube;
    // Las alas se abren al volar
    g.alas += ((v.planea ? 1 : 0) - g.alas) * e(v.planea ? 9 : 14); g.nave.userData.alas.forEach((a, i) => { a.visible = g.alas > 0.03; a.scale.setScalar(Math.max(0.01, g.alas * 1.25)); a.rotation.z = (i ? -1 : 1) * (Math.sin(t * 7) * 0.1 - 0.12); });
    // Pierre la carga (silbato) o la trae de regreso después de caerse
    const pi = v.pierre > 0 || v.saca > 0 ? presta(pierres, modelos.pierre, 3, g) : (regresa(pierres, g), null); g.nave.visible = !(v.pierre > 0 && pi); let arriba = 0;
    if (pi) { const s = v.saca > 0, k = s ? clamp(v.saca / M.REGRESA) : 0; if (s) { arriba = 1.5 + Math.max(0, v.saca - 0.5) * 3.2; g.root.position.y += arriba; } pi.position.copy(g.root.position); pi.position.y += s ? 2 : -1.1; if (s && v.saca < 0.22) pi.position.y += (0.22 - v.saca) * 26; pi.rotation.set(0, g.root.rotation.y, s ? 0 : g.lado); pi.scale.setScalar(s ? 0.9 : 0.95); pi.userData.mueve(t); void k; }
    if (v.pierre > 0 && pi) g.cuerpo.position.y = 0.75; if (v.mantra > 0) { const a = presta(auras, modelos.aura, 4, g); if (a) { a.position.copy(g.root.position); a.rotation.y = g.root.rotation.y - g.yaw; const k = 1 + Math.sin(t * 9) * 0.04; a.scale.setScalar(k * g.talla); } if (cerca && Math.random() < dt * 22) brillos(V(v.x, v.y + 0.5 + Math.random(), v.z), 1, ["#ffe066", "#fff8d0"], { up: 2, spread: 2, size: 0.3, life: 0.5, grav: 0 }); } else regresa(auras, g);
    const f = v.turbo > 0 || v.mantra > 0, anda = v.cae <= 0 && v.saca <= 0 && v.pierre <= 0; g.llama.forEach((m, i) => { m.visible = anda && (f || v.v > 4); m.scale.set(f ? 1.25 : 0.5, 1, (f ? 1.3 : 0.38) * (0.85 + 0.3 * Math.sin(t * 43 + i * 2))); m.material.color.set(v.mantra > 0 ? "#ffe066" : f ? "#ff9326" : "#ffffff"); m.material.opacity = f ? 0.95 : 0.35; });
    if (cerca) {
      g.chan.update(dt); const suelto = v.golpe > 0 || v.cae > 0;
      if (pir) { for (const s of [[1, "L"], [-1, "R"]]) turn(g.chan, `upper${s[1]}`, Z, s[0] * 2.3 * Math.sin(pir * PI)); } else if (suelto) { for (const s of [[1, "L"], [-1, "R"]]) { turn(g.chan, `upper${s[1]}`, Z, s[0] * 1.9 + Math.sin(t * 30 + s[0]) * 0.3); } } else { for (const s of [[1, "L"], [-1, "R"]]) { turn(g.chan, `upper${s[1]}`, X, -0.82); turn(g.chan, `upper${s[1]}`, Y, s[0] * -0.2); } turn(g.chan, "spine", Z, -g.lado * 0.6); turn(g.chan, "head", Y, -(v.giro ?? clamp(v.om, -1, 1)) * 0.35); turn(g.chan, "spine", X, 0.13 + (f ? 0.12 : 0)); }
      if (f && !(g.antesF > 0)) cara(g, "happy", 1.1); g.antesF = f ? 1 : 0;
      if (v.der && v.hop <= 0 && !v.aire && v.v > 6 && !calm) { g.da += Math.min(dt, 0.05); while (g.da > 0.016) { g.da -= 0.016; g.ds = -g.ds; if (!mio && Math.random() > 0.4) continue; if (v.nivel) { chispea(g, CHISPA[v.nivel], g.ds, 1); if (mio) chispea(g, CHISPA[v.nivel], -g.ds, 1); } if (Math.random() < (v.nivel ? 0.15 : 0.55)) fx.humo(llanta(g, g.ds), V(Math.cos(v.a - v.pat) * v.v * 0.91, 0.9, Math.sin(v.a - v.pat) * v.v * 0.91), 0.85); } }
      if (v.frena && v.v > 5 && Math.random() < dt * 30) fx.humo(llanta(g, Math.random() < 0.5 ? 1 : -1), V(0, 2.4, 0), 1.3);
    }
    // La sombra: pegada al piso, aunque vaya volando
    const s = g.sombra, sy = C.alto(v.x, v.z, n); s.visible = q.piso && v.cae <= 0 && v.saca <= 0; s.position.set(v.x, sy + 0.1, v.z); s.rotation.y = g.root.rotation.y - g.yaw; s.scale.setScalar(clamp(1 - (v.y - sy) * 0.07, 0.4, 1) * g.talla);
  }
  const esconde = (g) => { g.root.visible = g.sombra.visible = false; regresa(auras, g); regresa(pierres, g); };
  /** De lejos no se nota el contorno negro: sin él cuesta la mitad. */
  const contorno = (g, on) => { if (g.linea === on) return; g.linea = on; if (on) { for (const o of g.sinLinea ?? []) o.visible = true; g.sinLinea = null; } else { g.sinLinea = []; g.chan.root.traverse((o) => { if (o.isMesh && o.visible && o.material?.side === THREE.BackSide) { o.visible = false; g.sinLinea.push(o); } }); } };
  return { corredor, dibuja, esconde, contorno, chispea, llanta, cara, calienta: [...auras, ...pierres].map((q) => q.o), quita(g) { esconde(g); scene.remove(g.root, g.sombra); } };
}

/** La vista de quien sí simulamos aquí (tú, y quien ya llegó): entre el pasito de antes y el de ahora. */
export function deWaver(w, b, k, v = {}) { const lejos = Math.hypot(b.x - w.x, b.z - w.z) > 5; return Object.assign(v, { x: lejos ? w.x : mix(b.x, w.x, k), y: lejos ? w.y : mix(b.y, w.y, k), z: lejos ? w.z : mix(b.z, w.z, k), a: ang(b.a, w.a, k), v: w.v, om: w.om, pat: w.pat, der: w.der, nivel: w.nivel, turbo: w.turbo, hop: w.hop, gracia: w.gracia, aire: w.aire, planea: w.planea, vy: w.vy, cae: w.cae, saca: w.saca, golpe: w.golpe, gk: w.gk, mantra: w.mantra, pierre: w.pierre, chico: w.chico, frena: w.frena, i: w.i, j: w.j, lat: w.lat, giro: w.giro, ramal: w.r, rec: w.recorre, inm: w.inm }); }

/**
 * La vista de los demás: dónde van AHORITA según lo último que mandaron (rumbo, velocidad y qué tanto van girando). Cuando llega algo nuevo, lo que no cuadraba se reparte en unos cuadros: nadie brinca.
 * `s` = lo que se acuerda de esa persona.
 */
export function siguelo(s, p, P, t, dt, gira0 = 0) {
  const f = p.m, edad = clamp((t - p.t) / 1000, 0, 0.55), tiene = (b) => Boolean(f & b), der = tiene(B.der) ? (tiene(B.derecha) ? 1 : -1) : 0;
  s.pat = (s.pat ?? 0) + (der * (M.PATINA.de + 0.04) * (tiene(B.hop) ? 0 : 1) - (s.pat ?? 0)) * (1 - Math.exp(-dt * 7)); const quieto = tiene(B.saca), va = (e) => { const a = p.a + p.o * e, r = p.a + (p.o * e) / 2 - der * M.PATINA.de, d = quieto ? 0 : p.v * e * (tiene(B.cae) ? 0.5 : 1); return [p.x + Math.cos(r) * d, p.z + Math.sin(r) * d, a]; };
  if (s.t !== p.t) { // llegó algo nuevo
    if (s.t !== undefined && p.t > s.t) s.vy = clamp(((p.y - s.y0) / (p.t - s.t)) * 1000, -40, 48); else s.vy = 0; const [x, z, a] = va(edad); if (s.x !== undefined) { s.ex = s.x - x; s.ez = s.z - z; s.ey = s.y - p.y; s.ea = gira(s.a - a); if (Math.hypot(s.ex, s.ez) > 14 || tiene(B.saca)) s.ex = s.ez = s.ey = s.ea = 0; } s.t = p.t; s.y0 = p.y;
  }
  const baja = Math.exp(-dt * 9); s.ex = (s.ex ?? 0) * baja; s.ez = (s.ez ?? 0) * baja; s.ey = (s.ey ?? 0) * baja; s.ea = (s.ea ?? 0) * Math.exp(-dt * 12); let [x, z, a] = va(edad); const i = P.busca(x, z, p.i, 30), q = P.M(i); let lat = P.lat(x, z, i), ramal = -1, j = 0, y;
  if (tiene(B.ramal)) { let b = Infinity; P.ramales.forEach((C, n) => { for (let k = 0; k < C.N; k += 1) { const m = C.M(k), d = (m.x - x) ** 2 + (m.z - z) ** 2; if (d < b) { b = d; ramal = n; j = k; } } }); y = ramal >= 0 ? P.ramales[ramal].alto(x, z, j) : p.y; }
  else { const W = q.w + q.g - 0.4; if (q.o !== "n" && Math.abs(lat) > W && !q.abre) { const m = lat - Math.sign(lat) * W; x += q.tz * m; z -= q.tx * m; lat -= m; } y = P.alto(x, z, i); }
  const aire = tiene(B.aire) || tiene(B.planea) || tiene(B.cae); if (aire || !q.piso && ramal < 0) { s.ys = p.y + (s.vy ?? 0) * edad; if (!tiene(B.cae) && q.piso) s.ys = Math.max(y, s.ys); y = s.ys; } else if (tiene(B.pierre) || quieto) y = p.y;
  const nivel = (f >> 2) & 3; for (const [k, b, d] of [["hop", B.hop, M.BRINCO], ["gracia", B.truco, M.TRUCO.gira], ["golpe", B.golpe, tiene(B.vuela) ? M.GOLPE.vuela : M.GOLPE.gira], ["cae", B.cae, M.CAIDA], ["saca", B.saca, M.REGRESA]]) { if (!tiene(b)) s[k] = 0; else if (!s[k]) s[k] = d; else s[k] = Math.max(0.01, s[k] - dt); }
  void gira0; s.x = x + s.ex; s.z = z + s.ez; s.a = a + s.ea; s.y = y + (Math.abs(s.ey) > 6 ? 0 : s.ey * (aire ? 1 : 0.4));
  return Object.assign(s, { v: p.v, om: p.o, der, nivel, turbo: tiene(B.turbo) ? 1 : 0, aire, planea: tiene(B.planea), gk: tiene(B.vuela) ? "vuela" : "gira", mantra: tiene(B.mantra) ? 1 : 0, pierre: tiene(B.pierre) ? 1 : 0, chico: tiene(B.chico) ? 1 : 0, frena: tiene(B.frena), inm: tiene(B.inm) ? 1 : 0, i, lat, ramal, j, giro: clamp(p.o, -1, 1), rec: p.e + (p.fin === null ? p.v * edad * 0.97 : 0) });
}
