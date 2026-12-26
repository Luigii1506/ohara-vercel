// Ohara chan para los juegos de varios: una sola descarga y las que hagan falta, cada una con su color.
//   const crew = await cargar(degradado) → crew.crear({ color }) → { root, gesto("arriba"), cara("happy"), anima("dance"), update(dt), viste({ color }) }
// `viste` es donde entrará la ropa que se compre con Berries: hoy solo cambia el color.
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { clone } from "three/addons/utils/SkeletonUtils.js";
import { drawFace2, straw2 } from "../cofres/chan.js";

export const COLORES = ["#e23b32", "#2f7fe0", "#1fa35c", "#8a4fd8"]; // los mismos de SEAT_COLORS (lib/chests/rules.ts)
const X = new THREE.Vector3(1, 0, 0), Z = new THREE.Vector3(0, 0, 1), INK = "#14110f", MOODS = ["open", "blink", "cat", "happy", "wink", "ouch", "stars", "cry"];

// Los brazos no pasan de media altura: más arriba los tapa la cabeza.
/** Cada gesto: giros [hueso, eje, ángulo] vistos de frente, más cuánto se mueve el cuerpo. Los cuatro se distinguen hasta de lejos. */
const GESTOS = {
  arriba: { mood: "happy", y: 0.42, sy: 1.06, turn: [["upperL", Z, 1.25], ["upperR", Z, -1.25], ["foreL", Z, 0.35], ["foreR", Z, -0.35], ["thighL", Z, 0.42], ["thighR", Z, -0.42], ["head", X, -0.22]] },
  abajo: { mood: "cat", y: 0, sy: 0.7, turn: [["upperL", Z, 0.9], ["upperR", Z, -0.9], ["foreL", Z, -1.3], ["foreR", Z, 1.3], ["thighL", Z, 0.42], ["thighR", Z, -0.42], ["head", X, 0.3]] },
  izquierda: { mood: "wink", x: -0.2, y: 0.06, turn: [["spine", Z, 0.3], ["head", Z, 0.24], ["upperR", Z, -0.95], ["upperL", Z, 0.95], ["foreL", Z, 0.3], ["thighL", Z, 0.62]] },
  derecha: { mood: "wink", x: 0.2, y: 0.06, turn: [["spine", Z, -0.3], ["head", Z, -0.24], ["upperL", Z, 0.95], ["upperR", Z, -0.95], ["foreR", Z, -0.3], ["thighR", Z, -0.62]] },
};
export const PASOS = ["arriba", "izquierda", "derecha", "abajo"];

export async function cargar(gradientMap, url = new URL("./ohara-chan.glb", import.meta.url).href) {
  const gltf = await new GLTFLoader().loadAsync(url), faces = Object.fromEntries(MOODS.map((m) => [m, drawFace2(m)])), toon = (o) => new THREE.MeshToonMaterial({ gradientMap, ...o });
  const straw = toon({ map: straw2(), side: THREE.DoubleSide }), paint = toon({ vertexColors: true }), ink = new THREE.MeshBasicMaterial({ color: INK, side: THREE.BackSide });
  ink.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\n transformed += normalize(normal) * 0.036;"); };
  // Dónde quedan los pies parada: con eso el origen de cada una es el piso.
  const probe = clone(gltf.scene), pose = new THREE.AnimationMixer(probe); pose.clipAction(gltf.animations.find((a) => a.name === "stand")).play(); pose.setTime(0.01); probe.updateMatrixWorld(true);
  const PISO = -new THREE.Box3().setFromObject(probe, true).min.y - 0.02;
  const q = new THREE.Quaternion(), p = new THREE.Quaternion(), spin = new THREE.Quaternion();

  /** El rojo de la camisa y del listón pasa a ser el color del jugador. */
  function tint(geometry, color) {
    const g = new THREE.BufferGeometry(); for (const [k, a] of Object.entries(geometry.attributes)) if (k !== "color") g.setAttribute(k, a); g.setIndex(geometry.index);
    const from = geometry.attributes.color, to = new Float32Array(from.count * 3), c = new THREE.Color(color);
    for (let i = 0; i < from.count; i++) { const r = from.getX(i), gr = from.getY(i), b = from.getZ(i); (r > 0.6 && gr < 0.15 && b < 0.15 ? [c.r, c.g, c.b] : [r, gr, b]).forEach((v, k) => (to[i * 3 + k] = v)); }
    g.setAttribute("color", new THREE.BufferAttribute(to, 3)); return g;
  }

  function crear({ color = COLORES[0], line = true } = {}) {
    const root = clone(gltf.scene), body = new THREE.Group(), bones = {}, skins = [], tinted = [], face = toon({ map: faces.open }); body.add(root);
    root.traverse((o) => { if (o.isBone) bones[o.name.replace(".", "")] = o; if (o.isSkinnedMesh) skins.push(o); });
    for (const o of skins) {
      o.frustumCulled = false; o.material = o.name === "face" ? face : o.name === "straw" ? straw : paint; if (o.name === "red" || o.name === "base") tinted.push([o, o.geometry]);
      if (o.name.endsWith("_line") || !line) continue; const out = new THREE.SkinnedMesh(o.geometry, ink); out.frustumCulled = false; out.bind(o.skeleton, o.bindMatrix); out.position.copy(o.position); out.quaternion.copy(o.quaternion); out.scale.copy(o.scale); o.parent.add(out);
    }
    const mixer = new THREE.AnimationMixer(root), acts = Object.fromEntries(gltf.animations.map((a) => { const x = mixer.clipAction(a); x.play().setEffectiveWeight(0); x.w = 0; return [a.name, x]; }));
    // El mezclador no vuelve a escribir un hueso que no cambió: se le regresa como lo dejó antes de sumarle el gesto.
    const names = [...new Set(Object.values(GESTOS).flatMap((g) => g.turn.map((t) => t[0])))].filter((n) => bones[n]), rest = Object.fromEntries(names.map((n) => [n, bones[n].quaternion.clone()]));
    let now = null, mood = "open", until = 0, blink = 1 + Math.random() * 4, time = Math.random() * 9, gesture = null, hold = 0, hop = 0; const k = { arriba: 0, abajo: 0, izquierda: 0, derecha: 0 }, v = { ...k };
    const me = {
      root: body, bones,
      viste(look) { for (const [o, g] of tinted) { if (o.geometry !== g) o.geometry.dispose(); o.geometry = tint(g, look.color); } },
      anima(name) { if (acts[name] && now !== name) { if (acts[name].w < 0.01) acts[name].time = Math.random() * acts[name].getClip().duration; now = name; } },
      cara(m, seconds = Infinity) { mood = m; until = seconds; },
      /** Un paso. `seconds` = cuánto lo sostiene. */
      gesto(name, seconds = 0.42) { if (gesture === name) v[name] = -7; gesture = name; hold = seconds; me.cara(GESTOS[name].mood, seconds + 0.1); },
      /** Un brinquito que no dice qué paso fue. */
      salto() { hop = 1; },
      update(dt) {
        time += dt; if ((hold -= dt) <= 0) gesture = null; if ((until -= dt) <= 0) { mood = "open"; until = Infinity; } if ((blink -= dt) < -0.13) blink = 1.6 + Math.random() * 3.4;
        face.map = faces[blink < 0 && mood === "open" ? "blink" : mood] ?? faces.open;
        let all = 0; for (const [n, x] of Object.entries(acts)) all += x.w = Math.min(1, Math.max(0, x.w + (n === now ? 5 : -5) * dt)); if (all) for (const x of Object.values(acts)) x.setEffectiveWeight(x.w / all);
        for (const n of names) bones[n].quaternion.copy(rest[n]); mixer.update(dt); for (const n of names) rest[n].copy(bones[n].quaternion);
        // Resorte: llega rápido, se pasa tantito y se acomoda.
        hop = Math.max(0, hop - dt * 4.5); let x = 0, y = Math.sin(hop * Math.PI) * 0.16, sy = 1; const steps = Math.ceil(dt / 0.012), h = dt / steps;
        for (const n in k) { for (let i = 0; i < steps; i++) { v[n] += ((n === gesture ? 1 : 0) - k[n]) * 420 * h - v[n] * 27 * h; k[n] += v[n] * h; } const g = GESTOS[n]; x += (g.x ?? 0) * k[n]; y += (g.y ?? 0) * k[n]; sy += ((g.sy ?? 1) - 1) * k[n]; }
        root.position.set(x, PISO * sy + y, 0); root.scale.set(1 + (1 - sy) * 0.35, sy, 1 + (1 - sy) * 0.35);
        for (const n in k) if (Math.abs(k[n]) > 0.004) for (const [bone, axis, angle] of GESTOS[n].turn) {
          const b = bones[bone]; if (!b) continue; // el giro se da visto de frente y se pasa al eje del hueso
          p.identity(); for (let o = b.parent; o && o !== body; o = o.parent) p.premultiply(q.copy(o.quaternion)); spin.setFromAxisAngle(axis, angle * k[n]); b.quaternion.premultiply(q.copy(p).invert().multiply(spin).multiply(p));
        }
      },
    };
    me.viste({ color }); me.anima("idle"); return me;
  }
  return { crear, listo: (renderer) => { for (const t of Object.values(faces)) renderer.initTexture(t); renderer.initTexture(straw.map); } };
}
