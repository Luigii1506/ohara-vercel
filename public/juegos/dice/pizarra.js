// La pizarra de «Ohara chan dice» (dueño 2026-12-26: «lo único que falta es el pizarrón, donde se ven los patrones»). Las flechas se
// escriben con gis una por una y SE QUEDAN: se ve el patrón completo unos segundos, se borra y a repetirlo. Es un lienzo colgado atrás
// de Ohara chan; `pinta(estado, dt)` se llama en cada cuadro y solo vuelve a dibujar cuando algo cambió.
import * as THREE from "three";

const W = 1440, H = 600, B = 34, F = 40, X0 = B + F, Y0 = B + F, IW = W - 2 * X0, IH = H - 2 * Y0; // B = aire para la sombra · F = marco
export const GIS = ["#ffd54a", "#6cc0ff", "#ff8578", "#7df0a0"]; // los mismos colores de los botones, en gis
const ADELANTE = 0.55;
const GIRO = [0, -Math.PI / 2, Math.PI / 2, Math.PI];
let seedR = 5; const rnd = () => ((seedR = (seedR * 16807) % 2147483647) / 2147483647);
const lienzo = (w, h) => { const c = Object.assign(document.createElement("canvas"), { width: w, height: h }); return [c, c.getContext("2d")]; };

/** Se le quitan motitas para que parezca gis. */
function gastado(x, w, h, n) { x.globalCompositeOperation = "destination-out"; for (let i = 0; i < n; i++) { x.globalAlpha = 0.25 + rnd() * 0.5; x.beginPath(); x.ellipse(rnd() * w, rnd() * h, 0.8 + rnd() * 2.2, 0.6 + rnd() * 1.4, rnd() * 3, 0, 7); x.fill(); } x.globalAlpha = 1; x.globalCompositeOperation = "source-over"; }
function flecha(color) {
  const [c, x] = lienzo(200, 200); x.lineCap = x.lineJoin = "round"; x.strokeStyle = color;
  for (const [w, a, j] of [[30, 0.5, 5], [24, 0.95, 2], [12, 1, 4]]) { x.lineWidth = w; x.globalAlpha = a; const d = () => (rnd() - 0.5) * j; x.beginPath(); x.moveTo(100 + d(), 174 + d()); x.lineTo(100 + d(), 34 + d()); x.stroke(); x.beginPath(); x.moveTo(42 + d(), 92 + d()); x.lineTo(100 + d(), 28 + d()); x.lineTo(158 + d(), 92 + d()); x.stroke(); }
  x.globalAlpha = 1; gastado(x, 200, 200, 260); return c;
}
/** El tablero vacío: marco de madera con esquinas doradas y la pizarra verde con restos de gis. */
function fondo() {
  const [c, x] = lienzo(W, H); x.save(); x.shadowColor = "#0a1a2e88"; x.shadowBlur = 22; x.shadowOffsetY = 12; x.fillStyle = "#8a5228"; x.beginPath(); x.roundRect(B, B, W - 2 * B, H - 2 * B, 30); x.fill(); x.restore();
  x.save(); x.beginPath(); x.roundRect(B, B, W - 2 * B, H - 2 * B, 30); x.clip(); let g = x.createLinearGradient(0, B, 0, H - B); g.addColorStop(0, "#c98546"); g.addColorStop(0.08, "#a8672f"); g.addColorStop(0.92, "#95582a"); g.addColorStop(1, "#5f3517"); x.fillStyle = g; x.fillRect(0, 0, W, H);
  for (let i = 0; i < 90; i++) { x.strokeStyle = rnd() < 0.5 ? "#5f351755" : "#e3a86a44"; x.lineWidth = 1 + rnd() * 2.5; const y = B + rnd() * (H - 2 * B), a = rnd() * W; x.beginPath(); x.moveTo(a, y); x.bezierCurveTo(a + 90, y + rnd() * 6 - 3, a + 180, y + rnd() * 6 - 3, a + 260, y); x.stroke(); } x.restore();
  x.lineWidth = 9; x.strokeStyle = "#e9b04a"; x.beginPath(); x.roundRect(X0 - 7, Y0 - 7, IW + 14, IH + 14, 16); x.stroke();
  x.save(); x.beginPath(); x.roundRect(X0, Y0, IW, IH, 11); x.clip(); g = x.createRadialGradient(W / 2, H * 0.4, 80, W / 2, H / 2, W * 0.6); g.addColorStop(0, "#2b6350"); g.addColorStop(1, "#1b4538"); x.fillStyle = g; x.fillRect(0, 0, W, H);
  for (let i = 0; i < 26; i++) { x.strokeStyle = `rgba(255,255,255,${0.012 + rnd() * 0.025})`; x.lineWidth = 26 + rnd() * 50; x.lineCap = "round"; const y = rnd() * H, a = rnd() * W; x.beginPath(); x.moveTo(a - 200, y); x.quadraticCurveTo(a, y + rnd() * 90 - 45, a + 240, y + rnd() * 40 - 20); x.stroke(); }
  g = x.createLinearGradient(0, Y0, 0, Y0 + 34); g.addColorStop(0, "#00000066"); g.addColorStop(1, "#0000"); x.fillStyle = g; x.fillRect(X0, Y0, IW, 34); x.restore();
  for (const [a, b] of [[B + 21, B + 21], [W - B - 21, B + 21], [B + 21, H - B - 21], [W - B - 21, H - B - 21]]) { g = x.createRadialGradient(a - 4, b - 5, 2, a, b, 15); g.addColorStop(0, "#fff0b0"); g.addColorStop(0.5, "#f0b23c"); g.addColorStop(1, "#9a6414"); x.fillStyle = g; x.beginPath(); x.arc(a, b, 14, 0, 7); x.fill(); }
  return c;
}

export function crearPizarra(scene, { ancho = 7.1, x = 0, y = 4.64, z = -4 } = {}) {
  const [c, g] = lienzo(W, H), base = fondo(), arrows = GIS.map(flecha), tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  const alto = (ancho * H) / W, root = new THREE.Group(); root.position.set(x, y, z); scene.add(root);
  // La vela está inflada hacia enfrente y la taparía: la pizarra se queda en su lugar pero su profundidad se cuenta `ADELANTE` más cerca.
  const delante = (m) => { m.onBeforeCompile = (sh) => { sh.vertexShader = sh.vertexShader.replace("#include <project_vertex>", `#include <project_vertex>\n vec4 cerca = projectionMatrix * (mvPosition + vec4(0., 0., ${ADELANTE.toFixed(2)}, 0.)); gl_Position.z = cerca.z / cerca.w * gl_Position.w;`); }; m.customProgramCacheKey = () => "delante"; return m; };
  root.add(new THREE.Mesh(new THREE.PlaneGeometry(ancho, alto), delante(new THREE.MeshBasicMaterial({ map: tex, transparent: true }))));
  // Cuerdas de las que cuelga y la barra de tiempo (aparte, para no volver a pintar todo el lienzo en cada cuadro).
  const rope = delante(new THREE.MeshBasicMaterial({ color: "#c79a5b" })); for (const s of [-1, 1]) { const m = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 5, 6), rope); m.position.set(s * ancho * 0.4, alto / 2 + 2.4, -0.03); root.add(m); }
  const u = ancho / W, bw = IW * 0.7 * u, by = alto / 2 - (Y0 + 26) * u, bar = (color, dz, w, h) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h).translate(w / 2, 0, 0), delante(new THREE.MeshBasicMaterial({ color }))); m.position.set(-bw / 2 - (w - bw) / 2, by, dz); m.visible = false; root.add(m); return m; };
  const back = bar("#10241f", 0.01, bw + 0.05, 0.17), fill = bar("#ffd23a", 0.02, bw, 0.11);

  /** Casillas: 6 por renglón (como en el original) y más chicas cuando ya no caben en dos renglones. */
  function lugar(i, n) { const cols = n <= 12 ? 6 : n <= 16 ? 8 : n <= 20 ? 10 : 12, rows = Math.max(2, Math.ceil(n / cols)), top = Y0 + 48, cw = (IW - 40) / cols, ch = Math.min(cw, (IH - 62) / rows), size = Math.min(cw, ch) * 0.97, used = Math.min(n, cols), left = X0 + 20 + (IW - 40 - used * cw) / 2; return [left + ((i % cols) + 0.5) * cw, top + (Math.floor(i / cols) + 0.5) * ch, size]; }
  function una(m, i, n, k = 1, alpha = 1) { const [a, b, s] = lugar(i, n); g.save(); g.translate(a, b); g.rotate(GIRO[m]); if (k < 1) { g.beginPath(); g.rect(-s, s / 2 - s * k, s * 2, s * 1.2); g.clip(); } g.globalAlpha = alpha; g.drawImage(arrows[m], -s / 2, -s / 2, s, s); g.restore(); }
  function texto(t, size = 120, color = "#fdf8e8", yy = Y0 + IH * 0.36) { g.save(); g.font = `400 ${size}px "Lilita One"`; g.textAlign = "center"; g.textBaseline = "middle"; g.fillStyle = color; g.globalAlpha = 0.94; while (g.measureText(t).width > IW - 70 && size > 40) g.font = `400 ${(size -= 6)}px "Lilita One"`; g.fillText(t, W / 2, yy); g.restore(); }
  let key = "", wipe = 0, old = null, pulse = 0;
  /**
   * e = { modo: "texto", texto } · { modo: "escribe", seq, n, k } (n escritas, k = avance de la última) · { modo: "repite", seq, n, hechas }
   *   · { modo: "respuesta", seq, mal }   y `tiempo` 0–1 para la barra (null = sin barra).
   */
  function pinta(e, dt) {
    const show = e.tiempo != null; back.visible = fill.visible = show; if (show) { fill.scale.x = Math.max(0.0001, e.tiempo); fill.material.color.set(e.modo === "escribe" ? "#ffffff" : e.tiempo < 0.28 ? "#ff6a5c" : "#ffd23a"); }
    const next = JSON.stringify([e.modo, e.texto, e.seq?.length, e.n, e.k < 1 ? Math.round(e.k * 12) : 1, e.hechas, e.mal]);
    if (next !== key && old === "escribe" && e.modo === "repite") wipe = 1; // se borra de una pasada
    if (next === key && wipe <= 0) return; key = next; old = e.modo; if (wipe > 0) wipe = Math.max(0, wipe - dt * 4);
    g.clearRect(0, 0, W, H); g.drawImage(base, 0, 0);
    if (e.modo === "texto") texto(e.texto);
    if (e.modo === "escribe") for (let i = 0; i < e.n; i++) una(e.seq[i], i, e.seq.length, i === e.n - 1 ? e.k : 1);
    if (e.modo === "respuesta") { e.seq.forEach((m, i) => una(m, i, e.seq.length)); if (e.mal >= 0) { const [a, b, s] = lugar(e.mal, e.seq.length); g.strokeStyle = "#ff5a52"; g.lineWidth = 11; g.lineCap = "round"; g.beginPath(); g.ellipse(a, b, s * 0.56, s * 0.54, -0.2, 0.3, 6.7); g.stroke(); } }
    if (e.modo === "repite") {
      const n = e.seq.length; for (let i = 0; i < n; i++) { if (i < e.hechas) { una(e.seq[i], i, n); continue; } const [a, b, s] = lugar(i, n); g.save(); g.globalAlpha = i === e.hechas && e.mias ? 0.95 : 0.4; g.strokeStyle = "#fdf8e8"; g.lineWidth = i === e.hechas && e.mias ? 9 : 6; g.setLineDash([s * 0.16, s * 0.13]); g.lineCap = "round"; g.beginPath(); g.arc(a, b, s * 0.36, 0, 7); g.stroke(); g.restore(); }
      if (wipe > 0) { const edge = X0 + IW * (1 - wipe); g.save(); g.beginPath(); g.rect(edge, Y0, W, IH); g.clip(); g.drawImage(base, 0, 0); e.seq.forEach((m, i) => una(m, i, n)); g.restore(); g.save(); g.beginPath(); g.roundRect(X0, Y0, IW, IH, 11); g.clip(); g.fillStyle = "#ffffff30"; g.fillRect(edge - 90, Y0, 90, IH); g.fillStyle = "#e9dcc0"; g.fillRect(edge - 26, Y0 + 50, 46, IH - 100); g.fillStyle = "#c0392b"; g.fillRect(edge - 26, Y0 + 50, 18, IH - 100); g.restore(); }
    }
    tex.needsUpdate = true;
  }
  return { root, pinta };
}
