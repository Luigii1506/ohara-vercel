// Lo que anda suelto por la pista, ya dibujado: nubes pantano, bolas de Satori, tiburones, El Thor con su rayo y la onda del Dial de impacto. Por dónde van lo dice objetos.js.
import * as THREE from "three";
import { calm } from "../motor/escena.js";
import { IMPACTO } from "./objetos.js";
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), PI = Math.PI;
const TROZOS = { nube: ["#8fb25a", "#d7e6a4", "#6b8a45"], bola: ["#ffd23c", "#ff7f56", "#ffffff"], tiburon: ["#3f8fe0", "#ffffff", "#9fd0ff"] };
export function crearDibujos(stage, modelos, fx, suena) {
  const { scene, brillos } = stage, libres = { nube: [], bola: [], tiburon: [] }, puestas = new Map(), rayos = [], ondas = [], nubarrones = []; let blanco = 0;
  const toma = (k) => { let o = libres[k].pop(); if (!o) { o = modelos[k](); scene.add(o); } o.visible = true; return o; };
  for (const k in libres) for (let i = 0; i < 3; i++) { const o = modelos[k](); o.visible = false; scene.add(o); libres[k].push(o); }
  const rayo = (at, grande = 1) => { let r = rayos.find((q) => q.t <= 0); if (!r) { if (rayos.length > 9) return; r = { o: modelos.rayo(), t: 0 }; scene.add(r.o); rayos.push(r); } r.t = 0.42; r.o.visible = true; r.o.position.copy(at); r.o.scale.set(grande, 1, grande); r.o.rotation.y = Math.random() * 6; brillos(at.clone().add(V(0, 0.6, 0)), 20, ["#ffe066", "#ffffff", "#9fd0ff"], { up: 6, spread: 7, size: 0.42, life: 0.6 }); };
  for (let i = 0; i < 7; i++) { const o = modelos.rayo(); o.visible = false; scene.add(o); rayos.push({ o, t: 0 }); } for (let i = 0; i < 2; i++) { const o = modelos.onda(); o.visible = false; scene.add(o); ondas.push({ o, t: 0 }); const n = modelos.nubeThor(); n.visible = false; scene.add(n); nubarrones.push(n); }
  return {
    calienta: () => [...Object.values(libres).flat(), ...rayos.map((r) => r.o), ...ondas.map((r) => r.o), ...nubarrones], rayo,
    onda(g) { const r = ondas.find((q) => q.t <= 0) ?? ondas[0]; r.t = 0.55; r.g = g; r.o.visible = true; brillos(g.root.position.clone().add(V(0, 0.8, 0)), 30, ["#7fe0ff", "#ffffff"], { up: 5, spread: 10, size: 0.4, life: 0.6 }); },
    /** `cosas` = crearCosas · `donde(j)` = la vista de ese lugar · `t` = hora de la sala (ms) · `seg` = reloj de la pantalla. */
    mueve(cosas, donde, t, seg, dt) {
      let nb = 0; for (const [id, o] of puestas) { const b = cosas.vivas.get(id); if (b && !b.acabo) continue; puestas.delete(id); o.m.visible = false; libres[o.k].push(o.m); if (o.vio) { brillos(o.m.position.clone().add(V(0, 0.6, 0)), 14, TROZOS[o.k], { up: 4, spread: 6, size: 0.42, life: 0.6 }); } }
      for (const b of cosas.vivas.values()) {
        if (b.acabo) continue;
        if (b.k === "thor") {
          const g = donde(b.j); if (!g) continue; const k = clamp((t - b.t) / (b.t1 - b.t)), n = nubarrones[nb++ % nubarrones.length]; if (t < b.t1 + 500) { n.visible = true; n.position.set(g.x, g.y + 6.4 - k * 1.6 + Math.sin(seg * 9) * 0.1, g.z); n.scale.setScalar(0.45 + k * 0.55); n.rotation.y = seg * 0.7; }
          if (!b.sono) { b.sono = 1; suena("nubarron", g); } if (t >= b.t1 && !b.cayo) { b.cayo = 1; b.donde = { x: g.x, y: g.y, z: g.z }; rayo(V(g.x, g.y, g.z), 2.2); blanco = calm ? 0 : 1; suena("trueno", g); } continue;
        }
        let o = puestas.get(b.id); if (!o) { o = { k: b.k, m: toma(b.k), s: 0, vio: true }; puestas.set(b.id, o); } o.s = Math.min(1, o.s + dt * 6); const m = o.m, s = o.s * (2 - o.s); m.position.set(b.x, b.y + (b.k === "tiburon" ? Math.sin(seg * 8) * 0.1 - 0.2 : 0), b.z); m.rotation.y = PI / 2 - b.a; m.userData.mueve?.(seg, 1.6); if (b.k !== "nube") m.scale.setScalar(s * (b.k === "bola" ? 1.15 : 1)); else if (s < 1) m.scale.setScalar(s);
        if (b.k === "bola" && b.toco && b.toco !== o.toco) { o.toco = b.toco; if (t - b.toco < 200) { suena("pica", b); brillos(m.position.clone().add(V(0, 0.7, 0)), 7, ["#ffd23c", "#fff"], { up: 3, spread: 4 }); } }
        if (b.k === "tiburon" && Math.random() < dt * 30) fx.humo(V(b.x - Math.cos(b.a) * 1.6, b.y + 0.5, b.z - Math.sin(b.a) * 1.6), V(Math.cos(b.a) * 16, 0.6, Math.sin(b.a) * 16), 1.1);
      }
      for (let i = nb; i < nubarrones.length; i++) nubarrones[i].visible = false;
      for (const r of rayos) { if (r.t <= 0) continue; r.t -= dt; r.o.visible = r.t > 0 && !(r.t < 0.24 && r.t > 0.17); } for (const r of ondas) { if (r.t <= 0) { r.o.visible = false; continue; } r.t -= dt; const k = 1 - clamp(r.t / 0.55), e = 1 - (1 - k) ** 3; r.o.position.copy(r.g.root.position); r.o.position.y += 0.6; r.o.scale.setScalar(0.5 + e * IMPACTO.r); r.o.material.uniforms.k.value = (1 - k) * 1.1; }
      blanco = Math.max(0, blanco - dt * 3.2); return blanco;
    },
    destella(k = 1) { if (!calm) blanco = Math.max(blanco, k); },
    limpia() { for (const [id, o] of puestas) { puestas.delete(id); o.m.visible = false; libres[o.k].push(o.m); } for (const r of [...rayos, ...ondas]) { r.t = 0; r.o.visible = false; } for (const n of nubarrones) n.visible = false; blanco = 0; },
  };
}
