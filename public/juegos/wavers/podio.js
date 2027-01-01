// El podio en lo más alto del cielo, con Gan Fall y Pierre. Gan Fall también sale en la entrada, en la salida de la pista.
import * as THREE from "three";
import { TRAJES } from "../motor/ropa.js";
import { bola, C, copo, cyl, junta, many, PI, pinta, tronco, TAU } from "./kit.js";
import { turn } from "./corredores.js";
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Y0 = 420, Z = V(0, 0, 1), X = V(1), CONFETI = ["#ffc53a", "#ffffff", "#6ad8ff", "#ff7f56", "#7fe08a"], clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), suave = (k) => { const t = clamp(k); return t * t * (3 - 2 * t); };
export function crearPodio(stage, crew, modelos) {
  const { scene, camera, brillos } = stage, raiz = new THREE.Group(); raiz.position.y = Y0; raiz.visible = false; scene.add(raiz);
  // ---------- El podio: tres tambores de nube con su concha ----------
  const ALTO = [2.1, 1.45, 1], PX = [0, -2.5, 2.5], COL = [["#ffd24a", "#e79a22"], ["#dfe8f4", "#9fb2cc"], ["#e9a268", "#b06a34"]], piezas = [[junta([copo(4.6, 0, -2.3, 0.4, 0.42, 3), copo(3, -4, -1.6, 0.9, 0.42, 2), copo(3, 4, -1.6, 0.9, 0.42, 2), copo(3.2, -2.6, -1.3, -3, 0.42, 2), copo(3.2, 2.6, -1.3, -3, 0.42, 2), copo(3.4, 0, -1.2, -4, 0.42, 2)]), "#ffffff", "#8fb6ee"]];
  ALTO.forEach((h, k) => { const r = k ? 1.05 : 1.2; piezas.push([cyl(r, r * 1.08, h, PX[k], h / 2, 0, 26), ...COL[k]], [cyl(r * 1.1, r * 1.1, 0.2, PX[k], h, 0, 26), "#fff8ea"], [cyl(r * 1.14, r * 1.2, 0.22, PX[k], 0.1, 0, 26), "#fff8ea", "#d7c9b0"], [tronco(many(14, (i) => { const u = i / 13, a = u * TAU * 1.35, d = 0.42 * (1 - u * 0.75); return [PX[k] + Math.cos(a) * d, h * 0.5 + Math.sin(a) * d, r * 1.04]; }), (u) => 0.13 - u * 0.07, 20, 6), "#fff8ea"]); });
  raiz.add(modelos.pieza(pinta(piezas), 0.05)); const grada = modelos.pieza(pinta([[junta([copo(2.4, -3, 0, 0, 0.5, 2), copo(2.4, 0, 0, 0, 0.5, 2), copo(2.4, 3, 0, 0, 0.5, 2)]), "#ffffff", "#a9c6f4"]]), 0.05); grada.position.set(0, 1.35, -3.4); raiz.add(grada); void bola; void C;
  // ---------- Gan Fall ----------
  const gf = new THREE.Group(), pierre = modelos.pierre(), gan = crew.crear({ color: "#4f7fc0", ropa: TRAJES.ganfall.ropa }); gan.root.scale.setScalar(0.72); gan.root.position.set(0, 1.5, -0.1); gan.anima("sit"); gf.add(pierre, gan.root); gf.visible = false; scene.add(gf); let vuela = null, lista = [], tEcho = 0;
  const monta = (dt, t, saluda) => { pierre.userData.mueve(t); gan.update(dt); for (const s of [[1, "L"], [-1, "R"]]) turn(gan, `upper${s[1]}`, s[0] === 1 && saluda ? Z : X, s[0] === 1 && saluda ? 2.3 + Math.sin(t * 8) * 0.25 : -0.7); };
  return {
    gente: [gan], ve(on) { raiz.visible = on; gf.visible = on; },
    /** En la entrada: baja volando a la línea de salida, viendo a la cámara. */
    gan(on, k = 0, P = null, dt = 0, t = 0) {
      if (!on) { if (vuela === "gan") { gf.visible = false; vuela = null; } return; } vuela = "gan"; gf.visible = true; const q = P.M(9), b = suave(k * 2.2), a = -q.a - PI / 2; gf.position.set(q.x + q.tx * (1 - b) * 8, q.y + 1.3 + (1 - b) * 7 + Math.sin(t * 3) * 0.12, q.z + q.tz * (1 - b) * 8); gf.rotation.y = PI / 2 - q.a + 0.95; gf.rotation.x = (1 - b) * 0.4; monta(dt, t, k > 0.35); if (k > 0.35 && k < 0.4) gan.cara("happy", 2);
      const ancho = innerWidth > innerHeight, d = ancho ? 7.8 : 9.4; camera.fov = ancho ? 44 : 60; camera.position.set(q.x + q.tx * d - q.tz * 1.6, q.y + 3.3 - k * 0.3, q.z + q.tz * d + q.tx * 1.6); camera.lookAt(q.x, q.y + 2.9, q.z);
    },
    /** `l` = [{ g, tag }] del primero al último. */
    pon(l) {
      raiz.visible = true; gf.visible = true; vuela = "podio"; lista = l; const n = l.length, atras = Math.max(0, n - 3); grada.visible = atras > 0; l.forEach(({ g, tag }, k) => { const x = k < 3 ? PX[k] : (k % 2 ? -1 : 1) * (1.3 + ((k - 3) >> 1) * 1.75), y = k < 3 ? ALTO[k] + 0.1 : 2.5, z = k < 3 ? 0 : -3.3; g.sombra.visible = false; g.root.visible = false; for (const o of g.sinLinea ?? []) o.visible = true; g.sinLinea = null; const c = g.chan.root; c.visible = true; c.removeFromParent(); scene.add(c); c.position.set(x, Y0 + y, z); c.rotation.set(0, k < 3 ? [0, 0.22, -0.22][k] : 0, 0); c.scale.setScalar(k < 3 ? [1.15, 1, 1][k] : 0.95); g.chan.anima(k === 0 ? "cheer" : k < 3 ? "wave" : k === n - 1 && n > 2 ? "sit" : "idle"); g.chan.cara(k === 0 ? "happy" : k === n - 1 && n > 2 ? "cry" : "open"); tag.className = `tag${l[k].mio ? " me" : ""}`; });
      for (let k = 0; k < 8; k++) setTimeout(() => brillos(V((k % 3) * 2 - 2, Y0 + 5, 1), 26, CONFETI, { up: 5, spread: 5, size: 0.5, life: 1.8 }), k * 400);
    },
    mueve(dt, t) {
      if (!lista.length) return; for (const { g } of lista) g.chan.update(dt); gf.position.set(Math.sin(t * 0.5) * 5.4, Y0 + 6.2 + Math.sin(t * 1.7) * 0.3, -5.2 + Math.cos(t * 0.5) * 1.5); gf.rotation.set(0, Math.cos(t * 0.5) * 0.9, 0); gf.scale.setScalar(0.85); monta(dt, t, true); if ((tEcho += dt) > 2.6) { tEcho = 0; brillos(V(Math.random() * 6 - 3, Y0 + 5.5, 0), 14, CONFETI, { up: 3, spread: 4, size: 0.42, life: 1.8 }); }
      const W = innerWidth, H = innerHeight, p = document.getElementById("panel"), r = p.hidden ? null : p.getBoundingClientRect(), ancho = W >= H, w = ancho && r ? r.left : W, h = !ancho && r ? r.top : H, a = clamp(w / Math.max(80, h), 0.35, 3), fov = 34, muchos = lista.length > 3, alto = Math.max(muchos ? 7 : 5.6, (muchos ? 10.4 : 8.6) / a), d = (alto / 2 / Math.tan((fov * PI) / 360)) * (H / Math.max(80, h)), cy = Y0 + Math.max(2.75, alto / 2 - 0.75); camera.fov = fov; camera.position.set(Math.sin(t * 0.25) * 1.1, cy + 1.5, d); camera.lookAt(0, cy, 0); camera.setViewOffset(W, H, (W - w) / 2, (H - h) / 2, W, H);
    },
    nombres(tags, enPodio, enPantalla) { for (const e of tags) e.hidden = true; for (let k = lista.length; k--; ) { const { g, tag } = lista[k], c = g.chan.root.position, q = k < 3 ? enPantalla(c.x, c.y - 0.1, c.z + 0.6) : enPantalla(c.x, c.y + 2.75 + (k > 4 ? 0.5 : 0), c.z); if (!q) continue; tag.hidden = false; const at = enPodio(tag, q[0], q[1]); if (at) tag.style.setProperty("--at", `translate(${at[0].toFixed(1)}px,${at[1].toFixed(1)}px) translate(-50%,0)`); } },
  };
}
