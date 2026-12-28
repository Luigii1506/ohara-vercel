// Prueba de «Dominó de recompensas» en la sala sin navegador: 4 jugadores por WebSocket contra `npm run dev` y un Ohara de mentiritas.
//   npm run dev   (otra ventana)   →   node prueba-domino.mjs
import { createHmac } from "node:crypto";
import { createServer } from "node:http";
import { INTRO } from "../public/juegos/domino/domino-reglas.js";
const BASE = process.env.SALA || "http://127.0.0.1:8788", SECRET = "secreto-local", PORT = Number(process.env.PUERTO) || 8799, key = `d${Date.now()}`;
let result = null;
createServer((req, res) => { let body = ""; req.on("data", (c) => (body += c)).on("end", () => { const b = JSON.parse(body); if (b.op === "finish") result = b; res.writeHead(200, { "content-type": "application/json" }).end("{}"); }); }).listen(PORT);
const sign = (d) => { const b = Buffer.from(JSON.stringify(d)).toString("base64url"); return `${b}.${createHmac("sha256", SECRET).update(`mesa:${b}`).digest("hex")}`; };
const auth = { Authorization: `Bearer ${SECRET}`, "Content-Type": "application/json" };
const ok = (name, v) => { console.log(v ? "✓" : "✗ FALLA", name); if (!v) process.exitCode = 1; };
const seats = ["a", "b", "c", "d"].map((k, i) => ({ k, name: `@${k}`, avatar: null, color: i }));
ok("arma la mesa", (await fetch(`${BASE}/mesa/${key}`, { method: "PUT", headers: auth, body: JSON.stringify({ id: 1, game: "domino", seats, seed: 7, hook: `http://127.0.0.1:${PORT}/hook`, options: { level: 3 }, auto: false }) })).ok);
// Toques por segundo de cada quien; la 3 usa un botón turbo que nunca para (también durante los «¡ALTO!»).
const rate = [9, 7, 5, 30];
let last = null, offset = 0;
const ws = seats.map((s, i) => {
  const w = new WebSocket(`${BASE.replace("http", "ws")}/mesa/${key}/ws?t=${sign({ r: key, k: s.k, e: Date.now() + 6e5 })}&d=tel${i}`);
  let view = null, me = i, seq = 0, round = 0, next = 0, log = [], n = 0;
  w.onmessage = (e) => { const m = JSON.parse(e.data); if (m.t !== "s") return; if (i === 0) last = m; offset = m.now - Date.now(); view = m.view; me = m.me; };
  setInterval(() => {
    if (!view || view.phase !== "play" || last?.pausedAt) return; const t = Date.now() + offset; if (round !== view.round) { round = view.round; seq = 0; next = view.at; log = []; }
    const alto = i !== 3 && view.altos.some((a) => t >= a.at + 200 && t < a.end); if (alto || t < view.wait) next = t + 60;
    const first = seq; while (next <= t && t < view.until) { log.push({ i: seq++, t: Math.round(next) }); next += 1000 / rate[i]; }
    if (seq > first && i !== 2) w.send(JSON.stringify({ t: "m", d: { h: first, r: view.round, k: "t", w: 390, a: 760, d: Array.from({ length: seq - first }, () => [Math.round(1000 / rate[i]), 200, 600, 30, 210]).flat() } }));
    log = log.filter((q) => q.i >= view.players[me].seq); const part = log.slice(0, 40); if (!part.length) return;
    if (i === 0 && ++n % 4 === 0) return; // la 0 pierde 1 de cada 4 mensajes: se vuelve a mandar y no cuenta doble
    w.send(JSON.stringify({ t: "m", d: { i: part[0].i, t: part[0].t, d: part.map((q) => q.t - part[0].t) } }));
  }, 120);
  return w;
});
await new Promise((r) => setTimeout(r, 900));
ok("los 4 adentro", last?.seats.every((s) => s.here));
await fetch(`${BASE}/mesa/${key}/start`, { method: "POST", headers: auth, body: JSON.stringify({ options: { level: 3 }, auto: false }) });
await new Promise((r) => setTimeout(r, INTRO + 1500));
ok("empezó con el nivel elegido", last.status === "playing" && last.view.level === 3 && last.view.phase === "play");
ok("no manda el azar ni los altos que vienen", !("rng" in last.view) && !("queue" in last.view));
ok("los altos salen máximo medio segundo antes", last.view.altos.every((a) => a.at - 500 <= last.now));
await fetch(`${BASE}/mesa/${key}/pause`, { method: "POST", headers: auth }); await new Promise((r) => setTimeout(r, 700));
const frozen = JSON.stringify(last.view.players.map((p) => p.n)); await new Promise((r) => setTimeout(r, 1200));
ok("en pausa nada cambia", JSON.stringify(last.view.players.map((p) => p.n)) === frozen && last.pausedAt);
await fetch(`${BASE}/mesa/${key}/resume`, { method: "POST", headers: auth });
await new Promise((r) => setTimeout(r, 500)); ok("sigue con cuenta 3, 2, 1", last.view.wait > last.now);
const deadline = Date.now() + 150000; while (!result && Date.now() < deadline) await new Promise((r) => setTimeout(r, 500));
ok("terminó y Ohara recibió los lugares", result?.places?.length === 4);
const n = Object.fromEntries((result?.places ?? []).map((p) => [p.seat, p.score])); console.log("carteles", JSON.stringify(n), "regaños", last.view.players.map((p) => p.oops).join("/"));
ok("cuentan los toques aunque se pierdan mensajes (9 por segundo ≈ 80–96)", n[0] >= 78 && n[0] <= 97);
ok("el más rápido de los honestos gana a los lentos", n[0] > n[1] && n[1] > n[2]);
ok("el turbo queda topado y lo regañan", n[3] <= 190 && last.view.players[3].oops > 0);
const reg = result?.registro ?? [];
ok("Ohara recibe cómo tocó cada quien, con sus altos", reg.length === 4 && reg[3].level === 3 && reg[3].n > 100 && reg[3].r[0].altos.length === 2 && reg[3].r[0].h.length > 5);
ok("quien no lo mandó llega sin eso", reg[2].r[0].h.length === 0 && reg[2].r[0].t.length > 20);
ok("ningún teléfono lo ve", !("toques" in last.view) && !JSON.stringify(last).includes("registro"));
ws.forEach((w) => w.close()); process.exit();
