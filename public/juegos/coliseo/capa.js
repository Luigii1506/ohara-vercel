// La capa de «Duelo en el Coliseo»: tela de verdad (puntos unidos que pesan y los mueve el viento). Va pegada a los hombros hasta que se la quita.
//   const c = crearCapa({ grad, color, scene }) → c.mueve(dt, { chest, giro, escala }) · c.suelta(V) · c.pon()
import * as THREE from "three";
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), W = 9, H = 10, ANCHO = [0.66, 1.42], LARGO = 1.02;

function tela(color) {
  const c = Object.assign(document.createElement("canvas"), { width: 512, height: 512 }), x = c.getContext("2d"); x.fillStyle = "#170c12"; x.fillRect(0, 0, 512, 512); x.fillStyle = "#ffcf4a"; x.fillRect(15, 0, 482, 496); x.fillStyle = color; x.fillRect(42, 0, 428, 464); x.fillStyle = "rgba(0,0,0,.16)"; for (let i = 0; i < 5; i++) x.fillRect(70 + i * 88, 0, 22, 464);
  x.translate(256, 262); x.fillStyle = x.strokeStyle = "#fff6e6"; x.lineCap = "round"; for (const s of [-1, 1]) { x.save(); x.rotate(s * 0.7); x.lineWidth = 22; x.beginPath(); x.moveTo(-108, 0); x.lineTo(108, 0); x.stroke(); for (const k of [-1, 1]) for (const q of [-1, 1]) { x.beginPath(); x.arc(k * 114, q * 13, 14, 0, 7); x.fill(); } x.restore(); }
  x.beginPath(); x.ellipse(0, 0, 76, 61, 0, 0, 7); x.fill(); x.strokeStyle = "#2a1620"; x.lineWidth = 6; x.stroke(); x.beginPath(); x.moveTo(-40, -46); x.lineTo(42, 42); x.moveTo(40, -46); x.lineTo(-42, 42); x.stroke(); x.fillStyle = "#2a1620"; for (const s of [-1, 1]) { x.beginPath(); x.ellipse(s * 28, 0, 8, 12, 0, 0, 7); x.fill(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
export function crearCapa({ grad, color, scene }) {
  const n = W * H, p = Array.from({ length: n }, () => V()), q = Array.from({ length: n }, () => V()), g = new THREE.PlaneGeometry(1, 1, W - 1, H - 1), m = new THREE.Mesh(g, new THREE.MeshToonMaterial({ gradientMap: grad, map: tela(color), side: THREE.DoubleSide, transparent: true })); m.castShadow = true; m.frustumCulled = false; scene.add(m);
  const id = (i, j) => j * W + i, ligas = []; const ancho = (j) => ANCHO[0] + (ANCHO[1] - ANCHO[0]) * (j / (H - 1)) ** 0.8, dy = LARGO / (H - 1);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const dx = ancho(j) / (W - 1); if (i < W - 1) ligas.push([id(i, j), id(i + 1, j), dx]); if (j < H - 1) ligas.push([id(i, j), id(i, j + 1), dy]); if (i < W - 1 && j < H - 1) { const d = Math.hypot(dx, dy); ligas.push([id(i, j), id(i + 1, j + 1), d], [id(i + 1, j), id(i, j + 1), d]); } if (j < H - 2) ligas.push([id(i, j), id(i, j + 2), dy * 2]); }
  const d = V(), der = V(), atr = V(); let libre = false, vida = 0, nueva = true, t = Math.random() * 9;
  const me = {
    root: m, get puesta() { return !libre; },
    pon() { libre = false; nueva = true; m.visible = true; m.material.opacity = 1; },
    /** Se la quita: sale volando hacia `v`. */
    suelta(v) { if (libre) return; libre = true; vida = 2.6; for (let k = 0; k < n; k++) q[k].copy(p[k]).addScaledVector(v, -0.016 * (1.15 - Math.floor(k / W) / H * 0.5)); },
    quita() { libre = true; vida = 0; m.visible = false; },
    mueve(dt, { chest, giro, escala = 1, viento = 1 }) {
      if (dt < 0.001 && !nueva) return; // en pausa se queda quieta
      if (libre && (vida -= dt) <= 0) { m.visible = false; return; } der.set(Math.cos(giro), 0, -Math.sin(giro)); atr.set(-Math.sin(giro), 0, -Math.cos(giro));
      const ancla = (i, out) => { const u = (i / (W - 1)) * 2 - 1; return out.copy(chest).addScaledVector(der, u * 0.33 * escala).addScaledVector(atr, (0.2 - u * u * 0.1) * escala).add(d.set(0, (0.2 - Math.abs(u) * 0.05) * escala, 0)); };
      if (nueva) { nueva = false; for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const k = id(i, j); ancla(i, p[k]); p[k].y -= j * dy; p[k].addScaledVector(atr, j * 0.03).addScaledVector(der, ((i / (W - 1)) * 2 - 1) * (ancho(j) - ancho(0)) * 0.5); q[k].copy(p[k]); } }
      const steps = Math.max(1, Math.min(4, Math.round(dt / 0.0125))), h = Math.min(0.0125, dt / steps); for (let s = 0; s < steps; s++) {
        t += h; for (let k = 0; k < n; k++) { const a = p[k], b = q[k], j = Math.floor(k / W), r = Math.sin(t * 5.2 + j * 0.8 + (k % W) * 0.5), damp = libre ? 0.988 : 0.972; d.copy(a).sub(b).multiplyScalar(damp); b.copy(a); a.add(d); a.y -= (libre ? 3.6 : 9) * h * h; a.addScaledVector(atr, (libre ? 3 : 2.3 + r * 2.4) * viento * h * h); a.addScaledVector(der, r * 1.5 * viento * h * h); }
        for (let it = 0; it < 5; it++) { for (const [a, b, L] of ligas) { const l = L * escala; d.copy(p[b]).sub(p[a]); const e = d.length() || 1, f = (e - l) / e / 2; p[a].addScaledVector(d, f); p[b].addScaledVector(d, -f); } if (!libre) for (let i = 0; i < W; i++) ancla(i, p[i]); }
        for (let k = W; k < n; k++) { const a = p[k]; if (a.y < 0.03 && Math.hypot(a.x, a.z) < 9.5) a.y = 0.03; if (libre) continue; d.copy(a).sub(chest); d.y = 0; const z = d.dot(atr), min = (0.19 + 0.05 * Math.min(1, (chest.y - a.y))) * escala; if (z < min) a.addScaledVector(atr, min - z); }
      }
      const pos = g.attributes.position; for (let k = 0; k < n; k++) pos.setXYZ(k, p[k].x, p[k].y, p[k].z); pos.needsUpdate = true; g.computeVertexNormals(); if (libre) m.material.opacity = Math.min(1, vida * 1.4);
    },
  };
  return me;
}
