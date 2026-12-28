// Prueba de «Cuerda de fuego» en la sala sin navegador: 4 jugadores por WebSocket contra `npm run dev` y un Ohara de mentiritas.
//   npm run dev   (otra ventana)   →   node prueba-cuerda.mjs
import { createHmac } from "node:crypto";
import { createServer } from "node:http";
const BASE = process.env.SALA || "http://127.0.0.1:8788", SECRET = "secreto-local", PORT = Number(process.env.PUERTO) || 8799, key = `c${Date.now()}`;
let result = null;
createServer((req, res) => { let body = ""; req.on("data", (c) => (body += c)).on("end", () => { const b = JSON.parse(body); if (b.op === "finish") result = b; res.writeHead(200, { "content-type": "application/json" }).end("{}"); }); }).listen(PORT);
const sign = (d) => { const b = Buffer.from(JSON.stringify(d)).toString("base64url"); return `${b}.${createHmac("sha256", SECRET).update(`mesa:${b}`).digest("hex")}`; };
const auth = { Authorization: `Bearer ${SECRET}`, "Content-Type": "application/json" };
const ok = (name, v) => { console.log(v ? "✓" : "✗ FALLA", name); if (!v) process.exitCode = 1; };
const seats = ["a", "b", "c", "d"].map((k, i) => ({ k, name: `@${k}`, avatar: null, color: i }));
ok("arma la mesa", (await fetch(`${BASE}/mesa/${key}`, { method: "PUT", headers: auth, body: JSON.stringify({ id: 1, game: "cuerda", seats, seed: 7, hook: `http://127.0.0.1:${PORT}/hook`, options: { level: 3 }, auto: false }) })).ok);
// En qué vuelta deja de saltar cada quien (0 = nunca salta)
const until = [99, 9, 5, 0];
let last = null, offset = 0, early = 0;
const ws = seats.map((s, i) => {
  const w = new WebSocket(`${BASE.replace("http", "ws")}/mesa/${key}/ws?t=${sign({ r: key, k: s.k, e: Date.now() + 6e5 })}&d=tel${i}`), done = new Set(); let view = null, id = 0;
  w.onmessage = (e) => { const m = JSON.parse(e.data); if (m.t !== "s") return; offset = m.now - Date.now(); view = m.view; if (i === 0) { last = m; if (view?.phase === "play" && m.now > view.wait && view.vueltas.some((v) => v.at - v.d - m.now > 700 && v.n > 1)) early++; } };
  setInterval(() => {
    if (!view || view.phase !== "play" || last.pausedAt) return; const t = Date.now() + offset; if (t < view.wait) return;
    for (const v of view.vueltas) if (!v.r && v.n <= until[i] && !done.has(v.n) && t >= v.at - 200 && t < v.at) { done.add(v.n); const j = ++id; w.send(JSON.stringify({ t: "m", d: { j, a: t } })); setTimeout(() => w.send(JSON.stringify({ t: "m", d: { j, h: 60 } })), 60); }
  }, 10);
  return w;
});
const espera = async (fn, ms) => { const end = Date.now() + ms; while (!fn() && Date.now() < end) await new Promise((r) => setTimeout(r, 40)); return Boolean(fn()); };
await espera(() => last?.seats.every((s) => s.here), 3000); ok("los 4 adentro", last?.seats.every((s) => s.here));
await fetch(`${BASE}/mesa/${key}/start`, { method: "POST", headers: auth, body: JSON.stringify({ options: { level: 3 }, auto: false }) });
ok("empezó con el nivel elegido", await espera(() => last.status === "playing" && last.view?.phase === "play" && last.view.level === 3, 14000));
ok("no manda el azar ni todos los saltos", !("rng" in last.view) && !("saltos" in last.view.players[0]));
ok("quien no salta queda fuera en la primera", await espera(() => last.view.players[3].out === 1, 6000));
await fetch(`${BASE}/mesa/${key}/pause`, { method: "POST", headers: auth }); await new Promise((r) => setTimeout(r, 600));
const frozen = JSON.stringify(last.view.players); await new Promise((r) => setTimeout(r, 2500)); ok("en pausa nada cambia", JSON.stringify(last.view.players) === frozen && last.pausedAt);
await fetch(`${BASE}/mesa/${key}/resume`, { method: "POST", headers: auth }); await new Promise((r) => setTimeout(r, 400)); ok("sigue con cuenta 3, 2, 1", last.view.wait > last.now);
ok("terminó y Ohara recibió los lugares", await espera(() => result?.places?.length === 4, 60000));
console.log("lugares", JSON.stringify(result?.places)); ok("ganan en el orden en que aguantaron", JSON.stringify(result?.places.map((p) => p.seat)) === "[0,1,2,3]"); ok("nunca enseña vueltas de más", early === 0);
ws.forEach((w) => w.close()); process.exit();
