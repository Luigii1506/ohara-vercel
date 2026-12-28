// Prueba de «Haki de armadura» en la sala sin navegador: 4 jugadores por WebSocket contra `npm run dev` y un Ohara de mentiritas.
//   npm run dev   (otra ventana)   →   node prueba-haki.mjs
import { createHmac } from "node:crypto";
import { createServer } from "node:http";
import { INTRO } from "../public/juegos/haki/haki-reglas.js";
const BASE = process.env.SALA || "http://127.0.0.1:8788", SECRET = "secreto-local", PORT = Number(process.env.PUERTO) || 8799, key = `h${Date.now()}`;
let result = null;
createServer((req, res) => { let body = ""; req.on("data", (c) => (body += c)).on("end", () => { const b = JSON.parse(body); if (b.op === "finish") result = b; res.writeHead(200, { "content-type": "application/json" }).end("{}"); }); }).listen(PORT);
const sign = (d) => { const b = Buffer.from(JSON.stringify(d)).toString("base64url"); return `${b}.${createHmac("sha256", SECRET).update(`mesa:${b}`).digest("hex")}`; };
const auth = { Authorization: `Bearer ${SECRET}`, "Content-Type": "application/json" };
const ok = (name, v) => { console.log(v ? "✓" : "✗ FALLA", name); if (!v) process.exitCode = 1; };
const seats = ["a", "b", "c", "d"].map((k, i) => ({ k, name: `@${k}`, avatar: null, color: i }));
ok("arma la mesa", (await fetch(`${BASE}/mesa/${key}`, { method: "PUT", headers: auth, body: JSON.stringify({ id: 1, game: "haki", seats, seed: 7, hook: `http://127.0.0.1:${PORT}/hook`, options: { level: 3 }, auto: false }) })).ok);
// 0 = perfecto (en lo verde) · 1 = bien (en lo amarillo) · 2 = siempre prendido · 3 = nunca
const style = [{ lead: 80 }, { lead: 240 }, "always", "never"];
let last = null, offset = 0;
const ws = seats.map((s, i) => {
  const w = new WebSocket(`${BASE.replace("http", "ws")}/mesa/${key}/ws?t=${sign({ r: key, k: s.k, e: Date.now() + 6e5 })}&d=tel${i}`);
  let view = null, me = i, sent = 0;
  w.onmessage = (e) => { const m = JSON.parse(e.data); if (m.t !== "s") return; if (i === 0) last = m; offset = m.now - Date.now(); view = m.view; me = m.me; };
  setInterval(() => {
    if (!view || view.phase !== "play" || style[i] === "never") return;
    const t = Date.now() + offset;
    const want = style[i] === "always" ? 1 : view.shots.some((d) => t >= d.at - style[i].lead && t <= d.at + 90) ? 1 : 0;
    // lo que la sala dice que tengo manda: si rechazó un toque (aturdida, cuenta 3-2-1), se vuelve a mandar
    if (want !== (view.players[me].on ? 1 : 0) && t >= (view.wait || 0) && t - sent > 150) { sent = t; w.send(JSON.stringify({ t: "m", d: { h: want, t } })); }
  }, 25);
  return w;
});
await new Promise((r) => setTimeout(r, 900));
ok("los 4 adentro", last?.seats.every((s) => s.here));
await fetch(`${BASE}/mesa/${key}/start`, { method: "POST", headers: auth, body: JSON.stringify({ options: { level: 3 }, auto: false }) });
await new Promise((r) => setTimeout(r, INTRO + 1500));
ok("empezó con el nivel elegido", last.status === "playing" && last.view.level === 3 && last.view.phase === "play");
ok("no manda el azar, la fila de balas ni el historial", !("rng" in last.view) && !("queue" in last.view) && !("hist" in last.view.players[0]));
ok("nunca enseña balas que aún no se encienden", last.view.shots.every((d) => d.at - d.f - 300 <= last.now + 50));
await fetch(`${BASE}/mesa/${key}/pause`, { method: "POST", headers: auth }); await new Promise((r) => setTimeout(r, 1500));
const frozen = JSON.stringify(last.view.players.map((p) => p.vida)); await new Promise((r) => setTimeout(r, 1500));
ok("en pausa nada cambia", JSON.stringify(last.view.players.map((p) => p.vida)) === frozen && last.pausedAt);
await fetch(`${BASE}/mesa/${key}/resume`, { method: "POST", headers: auth });
await new Promise((r) => setTimeout(r, 500)); ok("sigue con cuenta 3, 2, 1", last.view.wait > last.now);
const deadline = Date.now() + 150000; while (!result && Date.now() < deadline) await new Promise((r) => setTimeout(r, 500));
ok("terminó y Ohara recibió los lugares", result?.places?.length === 4);
ok("los del verde son perfectos y los del amarillo no", last.view.players[0].perf > last.view.players[0].blocks * 0.8 && last.view.players[1].perf < last.view.players[1].blocks * 0.3);
console.log("lugares", JSON.stringify(result?.places), "vida/paradas/golpes", last.view.players.map((p) => `${Math.round(p.vida)}/${p.blocks}/${p.hits}`).join(" "));
ok("gana quien se endurece al último segundo", result?.places?.[0]?.seat === 0);
ok("siempre prendido y nunca quedan al final", [2, 3].every((s) => result?.places?.findIndex((p) => p.seat === s) >= 2));
ws.forEach((w) => w.close()); process.exit();
