// Los dibujos de «El Mantra de Enel»: se bajan cifrados antes de tiempo, cada etapa se abre cuando la sala suelta su llave, y aquí se pinta cómo se destapa
// (nube, cerca, pedazos o relámpago). El teléfono no sabe qué carta es hasta el final.
import { calm } from "../motor/escena.js";

/** ChaCha20 (la llave de 32 bytes se usa una sola vez: contador y nonce en cero). Con código porque `crypto.subtle` no existe en http. */
export function abre(key, data) {
  const K = new Uint32Array(16), S = new Uint32Array(16), out = new Uint8Array(data.length), b = new Uint8Array(64), dv = new DataView(b.buffer), kv = new DataView(key.buffer, key.byteOffset, 32); K.set([0x61707865, 0x3320646e, 0x79622d32, 0x6b206574]); for (let i = 0; i < 8; i++) K[4 + i] = kv.getUint32(i * 4, true);
  const Q = (a, c, d, e) => { S[a] += S[c]; let x = S[e] ^ S[a]; S[e] = (x << 16) | (x >>> 16); S[d] += S[e]; x = S[c] ^ S[d]; S[c] = (x << 12) | (x >>> 20); S[a] += S[c]; x = S[e] ^ S[a]; S[e] = (x << 8) | (x >>> 24); S[d] += S[e]; x = S[c] ^ S[d]; S[c] = (x << 7) | (x >>> 25); };
  for (let at = 0; at < data.length; at += 64) {
    S.set(K); for (let r = 0; r < 10; r++) { Q(0, 4, 8, 12); Q(1, 5, 9, 13); Q(2, 6, 10, 14); Q(3, 7, 11, 15); Q(0, 5, 10, 15); Q(1, 6, 11, 12); Q(2, 7, 8, 13); Q(3, 4, 9, 14); }
    for (let i = 0; i < 16; i++) dv.setUint32(i * 4, (S[i] + K[i]) >>> 0, true); const n = Math.min(64, data.length - at); for (let i = 0; i < n; i++) out[at + i] = data[at + i] ^ b[i]; K[12]++;
  }
  return out;
}
const bytes = (b64) => { const s = atob(b64.replaceAll("-", "+").replaceAll("_", "/")); return Uint8Array.from(s, (c) => c.charCodeAt(0)); };
const imagen = async (data) => { const blob = new Blob([data], { type: "image/webp" }); if (globalThis.createImageBitmap) try { return await createImageBitmap(blob); } catch { /* sigue abajo */ } const img = new Image(); img.src = URL.createObjectURL(blob); await img.decode(); return img; };

/** Las cartas de la partida: `pide(lista, i)` baja la que va y las que siguen; `llaves(i, k)` abre lo que ya se puede. */
export function crearCartas(url) {
  const cartas = new Map(); let fila = [], bajando = 0;
  const de = (u) => { if (!cartas.has(u)) cartas.set(u, { u, partes: null, k: [], img: [], pide: false, falla: 0 }); return cartas.get(u); };
  async function baja(c) {
    bajando++; try { const r = await fetch(url(c.u)); if (!r.ok) throw new Error(r.status); const raw = new Uint8Array(await r.arrayBuffer()), v = new DataView(raw.buffer), n = v.getUint32(0); let at = 4 + n * 4; c.partes = Array.from({ length: n }, (_, i) => { const len = v.getUint32(4 + i * 4), p = raw.subarray(at, at + len); at += len; return p; }); resuelve(c); }
    catch { c.falla++; setTimeout(() => { c.pide = false; fila.unshift(c.u); sigue(); }, Math.min(6000, 500 * 2 ** c.falla)); } finally { bajando--; sigue(); }
  }
  function sigue() { while (bajando < 2 && fila.length) { const c = de(fila.shift()); if (!c.pide) { c.pide = true; baja(c); } } }
  function resuelve(c) { if (!c.partes) return; c.k.forEach((k, j) => { if (c.img[j] !== undefined || !c.partes[j]) return; c.img[j] = null; imagen(abre(bytes(k), c.partes[j])).then((img) => (c.img[j] = img), () => (c.img[j] = undefined)); }); }
  return {
    pide(lista, i) { fila = lista.slice(Math.max(0, i)).filter((u) => !de(u).pide); sigue(); },
    llaves(u, k) { const c = de(u); if (k.length > c.k.length) { c.k = k.slice(); resuelve(c); } return c; },
    get listas() { return [...cartas.values()].filter((c) => c.partes).length; },
  };
}

const COLS = 6, ROWS = 4, sale = (x) => 1 - (1 - Math.min(1, Math.max(0, x))) ** 3;
/** Lo que se ve en el marco. `pinta(carta, modo, etapa, ms desde que empezó la etapa, fin)` regresa true si cambió algo. */
export function crearLienzo(lona, truena) {
  const g = lona.getContext("2d"), W = lona.width, H = lona.height, tw = W / COLS, th = H / ROWS; let fondo = null, antes = "", brillo = 0; const mascaras = new WeakMap(); g.imageSmoothingQuality = "high";
  /** Las lozetas de oro de «pedazos», con su nubecita. */
  function lozetas() { if (fondo) return fondo; fondo = Object.assign(document.createElement("canvas"), { width: W, height: H }); const x = fondo.getContext("2d"); for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) { x.save(); x.translate(c * tw, r * th); x.fillStyle = (r + c) % 2 ? "#5a3f98" : "#4a3285"; x.fillRect(0, 0, tw, th); x.strokeStyle = "#ffc93c"; x.lineWidth = 5; x.strokeRect(4, 4, tw - 8, th - 8); x.translate(tw / 2, th / 2); x.fillStyle = "#ffc93c"; for (let n = 0; n < 3; n++) { x.save(); x.rotate((n / 3) * 6.2832); for (let i = 0; i < 14; i++) { const k = i / 13, a = -k * 2.05, d = 17 + k * 15; x.beginPath(); x.arc(Math.cos(a) * d, Math.sin(a) * d, 11 * (1 - k) ** 0.75 + 0.5, 0, 7); x.fill(); } x.restore(); } x.restore(); } return fondo; }
  const mascara = (img) => { if (!mascaras.has(img)) { const c = Object.assign(document.createElement("canvas"), { width: COLS * 4, height: ROWS * 4 }), x = c.getContext("2d", { willReadFrequently: true }); x.drawImage(img, 0, 0, COLS * 4, ROWS * 4); const d = x.getImageData(0, 0, COLS * 4, ROWS * 4).data; mascaras.set(img, Array.from({ length: COLS * ROWS }, (_, i) => d[((Math.floor(i / COLS) * 4 + 2) * COLS * 4 + (i % COLS) * 4 + 2) * 4 + 3] > 120)); } return mascaras.get(img); };
  return {
    limpia() { antes = ""; g.fillStyle = "#1a1030"; g.fillRect(0, 0, W, H); },
    pinta(c, modo, etapa, ms, fin = false) {
      let n = Math.min(etapa, 5); while (n >= 0 && !c.img[n]) n--; if (n < 0) return false; const img = c.img[n], prev = n ? c.img[n - 1] : null; if (n < etapa) ms = 9999;
      const vivo = modo === "relampago" && !fin ? 1e9 : modo === "pedazos" ? 900 : 700, key = `${c.u}${n}${fin}`; if (key === antes && ms > vivo) return false; if (ms > vivo) antes = key;
      g.globalAlpha = 1; g.fillStyle = "#120a24"; if (calm) ms = 9999;
      if (modo === "nube") { if (prev && ms < 480) { g.drawImage(prev, 0, 0, W, H); g.globalAlpha = sale(ms / 480); } g.drawImage(img, 0, 0, W, H); }
      else if (modo === "cerca") { const z = 1 + 0.42 * (1 - sale(ms / 640)); if (prev && ms < 180) { g.drawImage(prev, 0, 0, W, H); g.globalAlpha = ms / 180; } g.drawImage(img, (W - W * z) / 2, (H - H * z) / 2, W * z, H * z); }
      else if (modo === "pedazos") {
        g.drawImage(lozetas(), 0, 0); const on = mascara(img), was = prev ? mascara(prev) : []; let j = 0; const sw = img.width / COLS, sh = img.height / ROWS;
        on.forEach((v, i) => { if (!v) return; const x = (i % COLS) * tw, y = Math.floor(i / COLS) * th; let k = 1; if (!was[i]) k = Math.min(1, Math.max(0, (ms - j++ * 55) / 300)); if (k <= 0) return; if (k < 0.5) { const q = 1 - k * 2; g.fillStyle = "#120a24"; g.fillRect(x, y, tw, th); g.drawImage(lozetas(), x, y, tw, th, x + (tw * (1 - q)) / 2, y, tw * q, th); return; } const q = (k - 0.5) * 2; g.fillStyle = "#120a24"; g.fillRect(x, y, tw, th); g.drawImage(img, (i % COLS) * sw, Math.floor(i / COLS) * sh, sw, sh, x + (tw * (1 - q)) / 2, y, tw * q + 0.6, th + 0.6); if (q < 1) { g.globalAlpha = (1 - q) * 0.7; g.fillStyle = "#fff6c8"; g.fillRect(x, y, tw, th); g.globalAlpha = 1; } });
      } else { // relámpago: se ve lo que dura el destello; cada uno dura más
        const D = [420, 480, 640, 900, 1300, 99999][n], k = fin ? 1 : ms < 60 ? ms / 60 : Math.max(0, 1 - (ms - 60) / D) ** 0.6, dos = !fin && n < 5 && ms > D + 250 && ms < D + 420 ? 0.7 : 0, v = Math.max(k, dos, 0.045); if (!fin && n === etapa && ms < 200 && brillo !== key) { brillo = key; truena(); }
        g.fillRect(0, 0, W, H); g.globalAlpha = v; g.drawImage(img, 0, 0, W, H); if (!fin && ms < 130) { g.globalAlpha = (1 - ms / 130) * 0.8; g.fillStyle = "#fff"; g.fillRect(0, 0, W, H); }
      }
      g.globalAlpha = 1; return true;
    },
  };
}
