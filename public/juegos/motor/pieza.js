// Piezas 3D (Meshy o Blender) con el estilo de Ohara chan: sombreado de caricatura + contorno negro.
// Las usan los juegos para escenarios y personajes, y Ohara chan para vestirse (pelo, sombreros, armas).
// Los modelos se preparan en la carpeta aparte «ohara-juego-prototipo/meshy» (meshy.mjs + tools/).
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { insiste } from "./carga.js";

const loader = new GLTFLoader(), INK = 0x0a0909, inks = new Map();
/** Contorno: la misma malla inflada por sus normales y vista por dentro (como Ohara chan). */
function ink(width) {
  const key = width.toFixed(4); if (inks.has(key)) return inks.get(key);
  const m = new THREE.MeshBasicMaterial({ color: INK, side: THREE.BackSide });
  m.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace("#include <begin_vertex>", `#include <begin_vertex>\n transformed += normalize(normal) * ${key};`); };
  m.customProgramCacheKey = () => "tinta" + key; inks.set(key, m); return m;
}

/**
 * size = lo más largo que mide ya puesta · turn = giro en Y (radianes) para que mire a donde toca · line = grosor del contorno
 * La pieza queda centrada en X/Z con la base en y = 0. `recolor(img)` cambia la textura (p. ej. los colores de la Marina).
 */
export async function loadPiece(url, { gradientMap, size = 1, turn = 0, line = 0.03, recolor, color } = {}) {
  const g = await insiste(() => loader.loadAsync(url)), scene = g.scene; scene.rotation.y = turn; scene.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(scene), dim = box.getSize(new THREE.Vector3()), mid = box.getCenter(new THREE.Vector3()), s = size / Math.max(dim.x, dim.y, dim.z);
  const out = new THREE.Group(), body = new THREE.Group(), meshes = []; out.add(body); body.scale.setScalar(s); body.position.set(-mid.x * s, -box.min.y * s, -mid.z * s);
  scene.traverse((o) => {
    if (!o.isMesh) return; const geo = o.geometry.clone().applyMatrix4(o.matrixWorld); geo.computeVertexNormals(); // normales suaves: el contorno no se abre en las orillas
    let map = o.material.map ?? null; if (map && recolor) map = recolor(map);
    const mat = new THREE.MeshToonMaterial({ gradientMap, map }); if (color) mat.color = color; // el mismo objeto Color: si el juego lo cambia (luz de la zona), la pieza también
    const m = new THREE.Mesh(geo, mat); meshes.push(m); body.add(m, new THREE.Mesh(geo, ink(line / s)));
  });
  out.traverse((o) => (o.frustumCulled = false)); out.userData = { size: dim.multiplyScalar(s), meshes }; return out;
}

/** Una copia que comparte geometría y materiales (para tener varias en pantalla sin volver a cargar). */
export const copyPiece = (p) => { const c = p.clone(true); c.userData = p.userData; return c; };

/** Cambia en una textura los colores que cumplan `pick(r,g,b)` por `to(r,g,b)` → [r,g,b]. Para versiones de color de una pieza. */
export function repaint(tex, pick, to) {
  const img = tex.image, c = document.createElement("canvas"); c.width = img.width; c.height = img.height; const g = c.getContext("2d"); g.drawImage(img, 0, 0);
  const d = g.getImageData(0, 0, c.width, c.height), p = d.data;
  for (let i = 0; i < p.length; i += 4) if (pick(p[i], p[i + 1], p[i + 2])) { const [r, gg, b] = to(p[i], p[i + 1], p[i + 2]); p[i] = r; p[i + 1] = gg; p[i + 2] = b; }
  g.putImageData(d, 0, 0); const t = new THREE.CanvasTexture(c); t.flipY = tex.flipY; t.colorSpace = tex.colorSpace; t.wrapS = tex.wrapS; t.wrapT = tex.wrapT; return t;
}

/**
 * Le pone una pieza a Ohara chan pegada a un hueso (pelo y sombreros a la cabeza, armas a la mano).
 * Se acomoda con ella en su pose de descanso: `at` = dónde va el centro de la pieza, en las medidas de Ohara chan.
 */
export function wear(chan, piece, { bone = "head", at = [0, 1.1, 0] } = {}) {
  chan.root.add(piece); piece.position.set(at[0], at[1] - piece.userData.size.y / 2, at[2]); chan.root.updateMatrixWorld(true); chan.bones[bone].attach(piece); return piece;
}
