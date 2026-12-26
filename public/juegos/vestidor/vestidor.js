// Vestidor de Ohara chan: prueba todas las piezas de motor/ropa.js sobre el cuerpo único (ohara-avatar.glb).
// Es la base del avatar del perfil y de los malos de los juegos. #traje=buggy abre con ese traje.
import * as THREE from "three";
import { crearEscena } from "../motor/escena.js";
import { cargar, AVATAR, COLORES } from "../motor/avatar.js";
import { RANURAS, PIEZAS, TRAJES, pieza, combina } from "../motor/ropa.js";

const en = /^en/i.test(document.cookie.match(/ohara-lang=(\w+)/)?.[1] ?? navigator.language);
const tx = (es, e) => (en ? e : es), $ = (id) => document.getElementById(id);
document.documentElement.lang = en ? "en" : "es";
$("title").textContent = tx("Vestidor de Ohara chan", "Ohara chan's dressing room");
$("hint").textContent = tx("Combina las piezas como quieras. Arrastra para girarla.", "Mix the pieces any way you like. Drag to spin her.");
$("t-trajes").textContent = tx("Trajes", "Outfits"); $("t-color").textContent = tx("Color", "Color"); $("t-mueve").textContent = tx("Moverse", "Move"); $("t-ropa").textContent = tx("Pieza por pieza", "Piece by piece");

const stage = crearEscena($("c")), { scene, grad, renderer } = stage;
const disc = new THREE.Mesh(new THREE.CylinderGeometry(1.25, 1.35, 0.16, 48), new THREE.MeshToonMaterial({ gradientMap: grad, color: 0xe9b83f })); disc.position.y = -0.08; scene.add(disc);
const rim = new THREE.Mesh(new THREE.CylinderGeometry(1.29, 1.39, 0.17, 48), new THREE.MeshBasicMaterial({ color: 0x102642, side: THREE.BackSide })); rim.position.y = -0.08; scene.add(rim);

const crew = await cargar(grad, AVATAR); crew.listo(renderer);
const start = TRAJES[location.hash.match(/traje=(\w+)/)?.[1]] ?? TRAJES.luffy;
let color = COLORES[0], ropa = [...start.ropa];
const chan = crew.crear({ color, ropa }); scene.add(chan.root); $("loading").remove();
window.__vestidor = { chan, crew };

// ---------- Panel ----------
const btn = (label, on, pressed) => { const b = document.createElement("button"); b.textContent = label; b.onclick = on; b.setAttribute("aria-pressed", String(!!pressed)); return b; };
function paint() {
  const same = (a, b) => a.length === b.length && a.every((x) => b.includes(x));
  $("trajes").replaceChildren(...Object.entries(TRAJES).map(([k, t]) => btn(tx(t.es, t.en), () => { ropa = [...t.ropa]; apply(); }, same(combina(t.ropa), ropa))));
  $("colors").replaceChildren(...COLORES.map((c) => { const b = btn("", () => { color = c; chan.viste({ color }); paint(); }, c === color); b.style.background = c; b.style.setProperty("--c", c); b.setAttribute("aria-label", c); return b; }));
  const moves = [["idle", tx("Quieta", "Idle")], ["dance", tx("Bailar", "Dance")], ["cheer", tx("Festejar", "Cheer")], ["walk", tx("Caminar", "Walk")], ["wave", tx("Saludar", "Wave")], ["fly", tx("Volar", "Fly")]];
  $("moves").replaceChildren(...moves.map(([a, label]) => btn(label, () => { chan.anima(a); chan.cara(a === "idle" ? "open" : "happy", 2.5); move = a; paint(); }, a === move)));
  $("slots").replaceChildren(...RANURAS.map((r) => {
    const items = PIEZAS.filter((p) => p.ranura === r.id); if (!items.length) return document.createTextNode("");
    const row = document.createElement("div"); row.className = "slot"; const name = document.createElement("span"); name.textContent = tx(r.es, r.en);
    const opts = document.createElement("div"); opts.className = "row";
    const worn = ropa.find((id) => pieza(id)?.ranura === r.id);
    opts.append(btn(tx("Nada", "None"), () => { ropa = ropa.filter((id) => pieza(id).ranura !== r.id); apply(); }, !worn));
    for (const p of items) opts.append(btn(tx(p.es, p.en), () => { ropa = combina([...ropa, p.id]); apply(); }, worn === p.id));
    row.append(name, opts); return row;
  }));
}
let move = "idle";
function apply() { ropa = combina(ropa); chan.viste({ ropa }); chan.salto(); paint(); }
paint();

// ---------- Girar con el dedo ----------
let spin = 0.35, target = 0.35, drag = null;
const cv = $("c");
cv.addEventListener("pointerdown", (e) => { drag = { x: e.clientX, t: target }; cv.setPointerCapture(e.pointerId); });
cv.addEventListener("pointermove", (e) => { if (drag) target = drag.t + (e.clientX - drag.x) * 0.012; });
cv.addEventListener("pointerup", () => (drag = null)); cv.addEventListener("pointercancel", () => (drag = null));

const free = () => (innerWidth <= 760 ? { top: 10, bottom: innerHeight * 0.46 + 10, left: 10, right: 10 } : { top: 30, bottom: 30, left: 30, right: 400 });
let last = performance.now();
renderer.setAnimationLoop((t) => {
  const dt = Math.min(0.05, (t - last) / 1000); last = t;
  spin += (target - spin) * Math.min(1, dt * 10); chan.root.rotation.y = spin; chan.update(dt);
  stage.encuadre({ at: new THREE.Vector3(0, 1.05, 0), width: 2.9, height: 2.75, tilt: 0.1, dist: 10 }, free());
  stage.pintar(dt);
});
