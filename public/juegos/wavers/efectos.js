// Lo que se ve al derrapar, como en el original: humo blanco de las dos llantas → aro y chispas largas a los dos lados cuando ya hay turbo → aro al soltarlo.
import * as THREE from "three";
import { calm } from "../motor/escena.js";
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), oculto = new THREE.Matrix4().makeScale(0, 0, 0), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), d = V(), l = V(), c = V(), n = V(), s = V(), tono = new THREE.Color(), CERO = V();
export function crearEfectos(scene, camera) {
  const RA = 220, HU = 120, AR = 8, rayas = Array.from({ length: RA }, () => ({ t: 0 })), humos = Array.from({ length: HU }, () => ({ t: 0 })), aros = []; let ir = 0, ih = 0, ia = 0;
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute([0, -0.5, 0, 0.5, 0.12, 0, 0, 0.5, 0, -0.5, 0.12, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
  const mr = new THREE.InstancedMesh(g, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, transparent: true, depthWrite: false, fog: false }), RA); mr.setColorAt(0, tono.set("#fff")); mr.frustumCulled = false; mr.renderOrder = 4; scene.add(mr);
  const lz = Object.assign(document.createElement("canvas"), { width: 64, height: 64 }), x = lz.getContext("2d"), gr = x.createRadialGradient(32, 32, 4, 32, 32, 31); gr.addColorStop(0, "#fff"); gr.addColorStop(0.55, "#ffffffc0"); gr.addColorStop(1, "#ffffff00"); x.fillStyle = gr; x.fillRect(0, 0, 64, 64);
  const mh = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(lz), transparent: true, depthWrite: false, opacity: 0.38 }), HU); mh.frustumCulled = false; mh.renderOrder = 3; scene.add(mh);
  for (let i = 0; i < RA; i++) mr.setMatrixAt(i, oculto); for (let i = 0; i < HU; i++) mh.setMatrixAt(i, oculto);
  for (let i = 0; i < AR; i++) { const m = new THREE.Mesh(new THREE.RingGeometry(0.86, 1, 40), new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false })); m.visible = false; m.renderOrder = 4; scene.add(m); aros.push({ m, t: 0 }); }
  return {
    raya(at, v, color, largo = 0.09, vida = 0.28, ancho = 0.09, con = null) { const r = rayas[(ir = (ir + 1) % RA)]; r.t = r.de = vida * (0.7 + Math.random() * 0.6); r.p = at.clone(); r.v = v; r.largo = largo; r.ancho = ancho; r.con = con; mr.setColorAt(ir, tono.set(color)); mr.instanceColor.needsUpdate = true; },
    humo(at, v, talla = 0.9) { const h = humos[(ih = (ih + 1) % HU)]; h.t = h.de = 0.3 + Math.random() * 0.16; h.p = at.clone(); h.v = v; h.talla = talla * (0.8 + Math.random() * 0.5); },
    /** `sigue` = a quién acompaña el aro. */
    aro(sigue, color, hasta = 2.6, vida = 0.38) { if (calm) return; const a = aros[(ia = (ia + 1) % AR)]; a.t = a.de = vida; a.sigue = sigue; a.hasta = hasta; a.m.material.color.set(color); },
    mueve(dt) {
      for (let i = 0; i < RA; i++) { const r = rayas[i]; if (r.t <= 0) continue; if ((r.t -= dt) <= 0) { mr.setMatrixAt(i, oculto); continue; } r.v.y -= 13 * dt; r.p.addScaledVector(r.v, dt); const rel = c.copy(r.v).sub(r.con ?? CERO), lar = Math.max(0.12, rel.length() * r.largo), k = Math.min(1, (r.t / r.de) * 1.8); d.copy(rel).normalize(); l.subVectors(camera.position, r.p).normalize(); s.crossVectors(d, l).normalize(); n.crossVectors(s, d); m4.makeBasis(s.multiplyScalar(r.ancho * k), d.multiplyScalar(lar * k), n).setPosition(r.p); mr.setMatrixAt(i, m4); }
      for (let i = 0; i < HU; i++) { const h = humos[i]; if (h.t <= 0) continue; if ((h.t -= dt) <= 0) { mh.setMatrixAt(i, oculto); continue; } h.p.addScaledVector(h.v, dt); const k = h.t / h.de, t = h.talla * (k > 0.75 ? (1 - k) * 2.4 + 0.4 : 1) * Math.min(1, k * 1.7); m4.compose(h.p, q.copy(camera.quaternion), s.set(t, t, t)); mh.setMatrixAt(i, m4); }
      for (const a of aros) { if (a.t <= 0) { a.m.visible = false; continue; } a.t -= dt; const k = 1 - Math.max(0, a.t / a.de), e = 1 - (1 - k) ** 2; a.m.visible = true; a.m.position.copy(a.sigue.position); a.m.position.y += 0.8; a.m.quaternion.copy(camera.quaternion); a.m.scale.setScalar(0.5 + e * a.hasta); a.m.material.opacity = (1 - k) * 0.85; }
      mr.instanceMatrix.needsUpdate = mh.instanceMatrix.needsUpdate = true;
    },
  };
}
