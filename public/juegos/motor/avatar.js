// Ohara chan para los juegos de varios: una sola descarga y las que hagan falta, cada una con su color.
//   const crew = await cargar(degradado) → crew.crear({ color }) → { root, gesto("arriba"), cara("happy"), anima("dance"), update(dt), viste({ color, ropa }) }
// Con ohara-avatar.glb (`cargar(degradado, AVATAR)`) se viste por piezas: `ropa` = ids de motor/ropa.js (null = deja la que tiene).
// Con ohara-chan.glb (la de siempre) la ropa es fija y `viste` solo cambia el color.
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { clone } from "three/addons/utils/SkeletonUtils.js";
import { drawFace2, straw2 } from "../cofres/chan.js";
import { loadPiece, copyPiece, wear } from "./pieza.js";
import { insiste, archivo } from "./carga.js";
import { pieza, combina, TRAJES, SEÑALES } from "./ropa.js";
import { CODIGO } from "./ropa-codigo.js";

export const AVATAR = new URL("./ohara-avatar.glb", import.meta.url).href;
const BASE = new Set(["face", "cuerpo", "cuerpo_det"]);
/** De qué pieza es una malla (sin _det / _paja). */
const pieceOf = (name) => name.replace(/_(det|paja)$/, "");
const onFace = (x, y) => { const t = Math.acos(Math.max(-1, Math.min(1, y))), s = Math.max(1e-3, Math.sin(t)); return [256 + (Math.asin(Math.max(-1, Math.min(1, x / s))) / 6.28319) * 1024, (t / 3.14159) * 512]; };

export const COLORES = ["#e23b32", "#2f7fe0", "#1fa35c", "#e08a00", "#0f9ea3", "#8f5a34", "#4c4a5c", "#83ad14"]; // los mismos de SEAT_COLORS (lib/chests/rules.ts). Nada de morado ni rosa: OBS recorta el magenta y se los lleva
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
  const gltf = await insiste(() => new GLTFLoader().loadAsync(url)), faces = Object.fromEntries(MOODS.map((m) => [m, drawFace2(m)])), toon = (o) => new THREE.MeshToonMaterial({ gradientMap, ...o });
  const straw = toon({ map: straw2(), side: THREE.DoubleSide }), paint = toon({ vertexColors: true }), ink = new THREE.MeshBasicMaterial({ color: INK, side: THREE.BackSide });
  const piezas = !!gltf.scene.getObjectByName("cuerpo"), marked = new Map(), loaded = new Map();
  /** Las caras con lo que se pinta encima (cicatrices, maquillaje, barba), una vez por combinación. */
  function facesWith(ids) {
    const key = ids.join(","); if (!key) return faces; if (marked.has(key)) return marked.get(key);
    const out = Object.fromEntries(MOODS.map((m) => {
      const src = faces[m], c = document.createElement("canvas"); c.width = src.image.width; c.height = src.image.height; const g = c.getContext("2d"); g.drawImage(src.image, 0, 0); g.save(); g.scale(c.width / 512, c.height / 512);
      for (const id of ids) pieza(id).dibuja(g, onFace, m); g.restore();
      const t = new THREE.CanvasTexture(c); for (const k of ["flipY", "colorSpace", "wrapS", "wrapT", "anisotropy", "offset", "repeat"]) if (t[k]?.copy) t[k].copy(src[k]); else t[k] = src[k]; return [m, t];
    }));
    marked.set(key, out); return out;
  }
  /** Un modelo aparte (pelo, espadas): se baja una vez y cada Ohara chan usa su copia. */
  const part = (p) => { if (!loaded.has(p.url)) loaded.set(p.url, loadPiece(new URL(archivo(p.url), import.meta.url).href, { gradientMap, size: p.size, turn: p.turn ?? 0, line: p.line ?? 0.03 })); return loaded.get(p.url); };
  /** Una pieza hecha con código: ya viene en las medidas del modelo. */
  const inks = new Map(), tinta = (w) => { if (!inks.has(w)) { const m = ink.clone(); m.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace("#include <begin_vertex>", `#include <begin_vertex>\n transformed += normalize(normal) * ${w.toFixed(4)};`); }; m.customProgramCacheKey = () => `ropa${w}`; inks.set(w, m); } return inks.get(w); };
  const made = (id) => { if (!loaded.has(id)) { const g = new THREE.Group(); CODIGO[id]((geo, color, line) => { const m = new THREE.Mesh(geo, toon({ color: color === "jugador" ? "#ffffff" : color, side: THREE.DoubleSide })); if (color === "jugador") m.userData.jugador = true; m.castShadow = true; g.add(m); if (line) g.add(new THREE.Mesh(geo, tinta(line))); }); g.traverse((o) => (o.frustumCulled = false)); g.userData = { size: new THREE.Vector3() }; loaded.set(id, Promise.resolve(g)); } return loaded.get(id); };
  /** La misma ropa en otro color. */
  const tonos = new Map(), tono = (c, lunares, rayas, aros) => { const k = `${c}${lunares ?? ""}|${rayas ?? ""}|${aros ?? ""}`; if (!tonos.has(k)) { const m = toon({ vertexColors: true, color: c }); if (lunares || rayas || aros) conDibujo(m, lunares ?? rayas ?? aros, lunares ? "" : rayas ? "rayas" : "aros", c); tonos.set(k, m); } return tonos.get(k); };
  /** Círculos, rayas a lo largo o aros (los de un preso) en la tela, alrededor de cada pierna: se quedan en su lugar aunque se mueva. */
  function conDibujo(m, color, rayas, fondo) {
    m.onBeforeCompile = (s) => {
      s.uniforms.lunar = { value: new THREE.Color(color) }; s.uniforms.fondo = { value: new THREE.Color(fondo) }; s.vertexShader = `varying vec3 vTela;\n${s.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\n vTela = position;")}`;
      s.fragmentShader = `varying vec3 vTela; uniform vec3 lunar, fondo;\n${s.fragmentShader.replace("#include <color_fragment>", `#include <color_fragment>\n ${rayas === "aros" ? "{ float y = vTela.y / .158 + .1; diffuseColor.rgb = mix(fondo, lunar, smoothstep(.22, .27, abs(fract(y) - .5))); }" : rayas ? "{ float a = atan(vTela.z, abs(vTela.x) - .2) / 6.28319 * 9.; diffuseColor.rgb = mix(diffuseColor.rgb, lunar, smoothstep(.25, .29, abs(fract(a) - .5))); }" : "{ float a = atan(vTela.z, abs(vTela.x) - .2) / 6.28319 * 8., y = vTela.y / .165, f = floor(y); a += mod(f, 2.) * .5; vec2 d = vec2(fract(a) - .5, fract(y) - .5) * vec2(.172, .165); diffuseColor.rgb = mix(diffuseColor.rgb, lunar, 1. - smoothstep(.05, .056, length(d))); }"}`)}`;
    }; m.customProgramCacheKey = () => `tela${color}${rayas}`;
  }
  ink.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\n transformed += normalize(normal) * 0.036;"); };
  // Dónde quedan los pies parada: con eso el origen de cada una es el piso.
  const probe = clone(gltf.scene), pose = new THREE.AnimationMixer(probe); pose.clipAction(gltf.animations.find((a) => a.name === "stand")).play(); pose.setTime(0.01); probe.updateMatrixWorld(true);
  const PISO = -new THREE.Box3().setFromObject(probe, true).min.y - 0.02;
  const q = new THREE.Quaternion(), p = new THREE.Quaternion(), spin = new THREE.Quaternion();

  const isRed = (r, g, b) => r > 0.6 && g < 0.15 && b < 0.15;
  const hasRed = (geo) => { const c = geo.attributes.color; if (!c) return false; for (let i = 0; i < c.count; i += 3) if (isRed(c.getX(i), c.getY(i), c.getZ(i))) return true; return false; };
  /** El rojo de la camisa y del listón pasa a ser el color del jugador. */
  function tint(geometry, color) {
    const g = new THREE.BufferGeometry(); for (const [k, a] of Object.entries(geometry.attributes)) if (k !== "color") g.setAttribute(k, a); g.setIndex(geometry.index);
    const from = geometry.attributes.color, to = new Float32Array(from.count * 3), c = new THREE.Color(color);
    for (let i = 0; i < from.count; i++) { const r = from.getX(i), gr = from.getY(i), b = from.getZ(i); (isRed(r, gr, b) ? [c.r, c.g, c.b] : [r, gr, b]).forEach((v, k) => (to[i * 3 + k] = v)); }
    g.setAttribute("color", new THREE.BufferAttribute(to, 3)); return g;
  }

  function crear({ color = COLORES[0], line = true, ropa = TRAJES.luffy.ropa, traje = null } = {}) {
    // `traje` = el de una persona (lib/chests/trajes.ts): se queda puesto aunque el juego la vista de otra cosa; encima solo van las señales del juego.
    const suya = piezas && Object.hasOwn(TRAJES, traje ?? "") ? TRAJES[traje].ropa : null;
    const root = clone(gltf.scene), body = new THREE.Group(), bones = {}, skins = [], tinted = [], face = toon({ map: faces.open }), meshes = new Map(); body.add(root);
    let looks = faces, worn = [], extras = new Map(), suyo = null, miColor = color;
    /** Lo que en `ropa-codigo.js` es de color «jugador» lleva el suyo. */
    const deSuColor = (x) => x.traverse((o) => { if (o.userData.jugador) o.material = suyo; });
    const bonesList = []; root.traverse((o) => { if (o.isBone) { bones[o.name.replace(".", "")] = o; bonesList.push(o); } if (o.isSkinnedMesh) skins.push(o); });
    for (const o of skins) {
      const n = o.name, own = piezas ? (BASE.has(n) ? null : pieceOf(n)) : null; o.frustumCulled = false;
      o.material = n === "face" ? face : n === "straw" || n.endsWith("_paja") ? straw : paint;
      if (n === "red" || n === "base" || (piezas && o.material === paint && hasRed(o.geometry))) tinted.push([o, o.geometry]);
      const group = [o];
      if (!(n.endsWith("_line") || n.endsWith("_det") || !line)) { const out = new THREE.SkinnedMesh(o.geometry, ink); out.frustumCulled = false; out.bind(o.skeleton, o.bindMatrix); out.position.copy(o.position); out.quaternion.copy(o.quaternion); out.scale.copy(o.scale); o.parent.add(out); group.push(out); }
      if (own) meshes.set(own, [...(meshes.get(own) ?? []), ...group]);
    }
    /** Pone la ropa: las mallas se prenden/apagan, lo pintado va a la cara y los modelos aparte se pegan a su hueso. */
    async function dress(ids) {
      const want = suya ? [...suya, ...ids.filter((id) => SEÑALES.has(id))] : combina(ids), on = new Set(want); worn = want;
      const dye = new Map(); for (const id of want) { const p = pieza(id); if (p.malla) { on.add(p.malla); dye.set(p.malla, [p.tono === "jugador" ? miColor : p.tono, p.lunares, p.rayas, p.aros === "jugador" ? miColor : p.aros]); } }
      for (const [id, list] of meshes) for (const m of list) { m.visible = on.has(id); if (m.material.vertexColors) m.material = dye.has(id) && !m.name.endsWith("_det") ? tono(...dye.get(id)) : paint; }
      looks = facesWith(want.filter((id) => pieza(id).tipo === "dibujo"));
      for (const [id, objs] of extras) if (!on.has(id)) { objs.forEach((x) => x.removeFromParent()); extras.delete(id); }
      await Promise.all(want.map(async (id) => {
        const p = pieza(id); if ((p.tipo !== "pieza" && p.tipo !== "codigo") || extras.has(id)) return; const slot = []; extras.set(id, slot);
        const got = await Promise.all(p.tipo === "codigo" ? (p.partes ?? [p]).map((q) => made(q.id).then((src) => [{ hueso: q.hueso, at: [0, 0, 0] }, src])) : (p.partes ?? [p]).map((q) => part(q).then((src) => [q, src])));
        if (extras.get(id) !== slot) return; // se la quitaron mientras bajaba
        // Se pega con ella en su pose de descanso (si no, la pieza queda chueca según la pose en que llegó). `at` = medidas del modelo.
        const saved = bonesList.map((b) => [b.position.clone(), b.quaternion.clone(), b.scale.clone()]), rp = root.position.clone(), rs = root.scale.clone();
        skins[0].skeleton.pose(); root.position.set(0, PISO, 0); root.scale.set(1, 1, 1);
        for (const [q, src] of got) { const x = copyPiece(src); x.name = id; if (q.rot) x.rotation.set(...q.rot); wear(me, x, { bone: q.hueso ?? "head", at: [q.at[0], q.at[1] + PISO, q.at[2]] }); deSuColor(x); slot.push(x); }
        bonesList.forEach((b, i) => { b.position.copy(saved[i][0]); b.quaternion.copy(saved[i][1]); b.scale.copy(saved[i][2]); }); root.position.copy(rp); root.scale.copy(rs); body.updateMatrixWorld(true);
      }));
    }
    const mixer = new THREE.AnimationMixer(root), acts = Object.fromEntries(gltf.animations.map((a) => { const x = mixer.clipAction(a); x.play().setEffectiveWeight(0); x.w = 0; return [a.name, x]; }));
    // El mezclador no vuelve a escribir un hueso que no cambió: se le regresa como lo dejó antes de sumarle el gesto.
    const names = [...new Set(Object.values(GESTOS).flatMap((g) => g.turn.map((t) => t[0])))].filter((n) => bones[n]), rest = Object.fromEntries(names.map((n) => [n, bones[n].quaternion.clone()]));
    let now = null, mood = "open", until = 0, blink = 1 + Math.random() * 4, time = Math.random() * 9, gesture = null, hold = 0, hop = 0; const k = { arriba: 0, abajo: 0, izquierda: 0, derecha: 0 }, v = { ...k };
    const me = {
      root: body, bones,
      viste(look) {
        if (look.color) { miColor = look.color; suyo = toon({ color: look.color, side: THREE.DoubleSide }); for (const list of extras.values()) list.forEach(deSuColor); }
        if (look.color) for (const [o, g] of tinted) { if (o.geometry !== g) o.geometry.dispose(); o.geometry = tint(g, look.color); }
        return piezas && look.ropa ? dress(look.ropa) : Promise.resolve();
      },
      /** Lo que trae puesto (ids de motor/ropa.js). */
      get ropa() { return worn; },
      anima(name) { if (acts[name] && now !== name) { if (acts[name].w < 0.01) acts[name].time = Math.random() * acts[name].getClip().duration; now = name; } },
      cara(m, seconds = Infinity) { mood = m; until = seconds; },
      /** Un paso. `seconds` = cuánto lo sostiene. */
      gesto(name, seconds = 0.42) { if (gesture === name) v[name] = -7; gesture = name; hold = seconds; me.cara(GESTOS[name].mood, seconds + 0.1); },
      /** Un brinquito que no dice qué paso fue. */
      salto() { hop = 1; },
      update(dt) {
        time += dt; if ((hold -= dt) <= 0) gesture = null; if ((until -= dt) <= 0) { mood = "open"; until = Infinity; } if ((blink -= dt) < -0.13) blink = 1.6 + Math.random() * 3.4;
        face.map = looks[blink < 0 && mood === "open" ? "blink" : mood] ?? looks.open;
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
    me.lista = me.viste({ color, ropa }); me.anima("idle"); return me; // `lista` = ya trae todo puesto (hay piezas que se bajan aparte)
  }
  return { crear, piezas, listo: (renderer) => { for (const f of [faces, ...marked.values()]) for (const t of Object.values(f)) renderer.initTexture(t); renderer.initTexture(straw.map); } };
}
