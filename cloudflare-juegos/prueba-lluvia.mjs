// Prueba de «Lluvia de tesoros» en la sala sin navegador: 4 jugadores por WebSocket contra `npm run dev` y un Ohara de mentiritas.
//   npm run dev   (otra ventana)   →   node prueba-lluvia.mjs
import { createHmac } from "node:crypto";
import { createServer } from "node:http";
import { INTRO } from "../public/juegos/lluvia/lluvia-reglas.js";
const BASE = process.env.SALA || "http://127.0.0.1:8788", SECRET = "secreto-local", PORT = Number(process.env.PUERTO) || 8798, key = `l${Date.now()}`;
let result = null;
createServer((req, res) => { let body = ""; req.on("data", (c) => (body += c)).on("end", () => { const b = JSON.parse(body); if (b.op === "finish") result = b; res.writeHead(200, { "content-type": "application/json" }).end("{}"); }); }).listen(PORT);
const sign = (d) => { const b = Buffer.from(JSON.stringify(d)).toString("base64url"); return `${b}.${createHmac("sha256", SECRET).update(`mesa:${b}`).digest("hex")}`; };
const auth = { Authorization: `Bearer ${SECRET}`, "Content-Type": "application/json" };
const ok = (name, v) => { console.log(v ? "✓" : "✗ FALLA", name); if (!v) process.exitCode = 1; };
const seats = ["a", "b", "c", "d"].map((k, i) => ({ k, name: `@${k}`, avatar: null, color: i }));
ok("arma la mesa", (await fetch(`${BASE}/mesa/${key}`, { method: "PUT", headers: auth, body: JSON.stringify({ id: 1, game: "lluvia", seats, seed: 11, hook: `http://127.0.0.1:${PORT}/hook`, options: { level: 3 }, auto: false }) })).ok);
const skill = [0.95, 0.75, 0.5, 0];
let last = null, offset = 0;
const ws = seats.map((s, i) => {
  const w = new WebSocket(`${BASE.replace("http", "ws")}/mesa/${key}/ws?t=${sign({ r: key, k: s.k, e: Date.now() + 6e5 })}&d=tel${i}`);
  let slot = 1, wait = 0;
  w.onmessage = (e) => {
    const m = JSON.parse(e.data); if (m.t !== "s") return; if (i === 0) last = m; offset = m.now - Date.now();
    const v = m.view; if (!v || v.phase !== "play") return; slot = v.players[m.me].slot;
    const t = Date.now() + offset; if (t < wait) return;
    const want = v.drops.filter((d) => !d.r && d.k !== 3 && d.at > t + 150).sort((a, b) => a.at - b.at)[0];
    if (want && want.s !== slot && Math.random() < skill[i]) { slot += Math.sign(want.s - slot); wait = t + 90; w.send(JSON.stringify({ t: "m", d: { s: slot, t: t - 40 } })); }
  };
  return w;
});
await new Promise((r) => setTimeout(r, 900));
ok("los 4 adentro", last?.seats.every((s) => s.here));
await fetch(`${BASE}/mesa/${key}/start`, { method: "POST", headers: auth, body: JSON.stringify({ options: { level: 3 }, auto: false }) });
await new Promise((r) => setTimeout(r, INTRO + 1500));
ok("empezó con el nivel elegido", last.status === "playing" && last.view.level === 3 && last.view.phase === "play");
ok("no manda el azar ni el historial", !("rng" in last.view) && !("hist" in last.view.players[0]));
await fetch(`${BASE}/mesa/${key}/pause`, { method: "POST", headers: auth }); await new Promise((r) => setTimeout(r, 1500));
const frozen = JSON.stringify(last.view.players.map((p) => p.score)); await new Promise((r) => setTimeout(r, 1500));
ok("en pausa nada cambia", JSON.stringify(last.view.players.map((p) => p.score)) === frozen && last.pausedAt);
await fetch(`${BASE}/mesa/${key}/resume`, { method: "POST", headers: auth });
await new Promise((r) => setTimeout(r, 500)); ok("sigue con cuenta 3, 2, 1", last.view.wait > last.now);
const deadline = Date.now() + 120000; while (!result && Date.now() < deadline) await new Promise((r) => setTimeout(r, 500));
ok("terminó y Ohara recibió los lugares", result?.places?.length === 4);
console.log("lugares", JSON.stringify(result?.places), "puntos", last.view.players.map((p) => `${p.score}/${p.caught}/${p.bombs}`).join(" "));
ok("el que no se mueve no gana", result?.places?.[0]?.seat !== 3);
ws.forEach((w) => w.close()); process.exit();
