// Todos los juegos de mesa a la vez en la sala de verdad, con computadoras: npm run dev (otra ventana) → node prueba-mesas.mjs [juego,juego…]
// Revisa que cada partida empiece, corra y le llegue a Ohara. Dice qué tan puntual es el reloj de la sala y cuánto manda a cada teléfono.
//   REINICIA=<segundos> node prueba-mesas.mjs   → a los tantos segundos apaga la sala de golpe y la vuelve a prender (la prende y apaga esta prueba, en el
//   puerto 8789): nadie pierde por el corte, se pierden cuando mucho 10 segundos y todas terminan.
import { execFileSync, spawn } from "node:child_process";
import { createHmac } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
const TODOS = { marineford: 4, dice: 4, domino: 4, lluvia: 4, haki: 4, cuerda: 4, carta: 4, bombas: 4, mantra: 4, puente: 8, kaido: 4, caceria: 4, saqueo: 4, foto: 4, hancock: 4, nieve: 4, mueca: 4, colores: 4, castillo: 4, banquete: 6, pajaros: 6, bandera: 6, buggy: 6, jaula: 6, sumo: 6, pica: 6, bigmom: 6, memorama: 6, hielo: 6, impel: 6, katakuri: 6, puertas: 6, plaga: 6, crocodile: 6, estampida: 6, libro: 6, coliseo: 2, espadas: 2, devuelvela: 2, manotas: 2, boxeo: 2, patadas: 2, sogeking: 2, corte: 4, futbol: 6, jala: 4, imu: 5, kizaru: 5, banaro: 5, dressrosa: 6, wavers: 6, poker: 6, ocho: 6, nervioso: 6, ruta: 4 };
const JUEGOS = process.argv[2] ? process.argv[2].split(",") : Object.keys(TODOS), CORTE = Number(process.env.REINICIA) || 0, SECRET = "secreto-local", PORT = Number(process.env.PUERTO) || 8798, BASE = CORTE ? "http://127.0.0.1:8789" : process.env.SALA || "http://127.0.0.1:8788";
// Quien manda pedacitos (`ligero`) los tiene que mandar de verdad: si unas reglas exportan algo que se llame como lo que usa la sala (`toca`, `para`), nadie los recibe y todos se ven a brincos.
const LIGEROS = Object.fromEntries(await Promise.all(Object.keys(TODOS).map(async (g) => { const R = await import(`../public/juegos/${g}/${g}-reglas.js`); return [g, Boolean(R.ligero && !R.para && g !== "sumo")]; /* en el sumo apuntar es secreto: a propósito no le avisa a nadie */ }))); // con secretos (Imu) puede que a ese lugar no le toque ninguno
const LOTE = Array.from({ length: 9 }, (_, i) => ({ ok: i % 4, n: ["a", "b", "c", "d"], k: Array(6).fill("k"), llaves: Array(6).fill("k") })), pausa = (ms) => new Promise((f) => setTimeout(f, ms));
const guarda = CORTE ? mkdtempSync(join(tmpdir(), "ohara-mesas-")) : null; let dev = null, mal = 0;
const ok = (name, v) => { console.log(v ? "✓" : "✗ FALLA", name); if (!v) mal++; };
const prende = async () => { dev = spawn("node_modules/.bin/wrangler", ["dev", "--port", "8789", "--inspector-port", "9389", "--var", `JUEGOS_SECRET:${SECRET}`, "--persist-to", guarda], { cwd: import.meta.dirname, stdio: "ignore" }); for (let i = 0; i < 80; i++) { await pausa(500); if (await fetch(`${BASE}/health`).then((r) => r.ok, () => false)) return; } throw new Error("la sala no prendió"); };
// Todo lo que wrangler prendió: si se queda un hijo suyo, la sala sigue viva y la prueba no prueba nada.
const apaga = () => { const all = execFileSync("ps", ["-axo", "pid=,ppid="]).toString().trim().split("\n").map((l) => l.trim().split(/\s+/).map(Number)), van = [dev.pid]; for (const p of van) van.push(...all.filter(([, de]) => de === p).map(([pid]) => pid)); for (const p of van) try { process.kill(p, "SIGKILL"); } catch { /* ya */ } };
for (const s of ["SIGINT", "SIGTERM"]) process.on(s, () => process.exit(1));
process.on("exit", () => { if (dev) apaga(); if (guarda) rmSync(guarda, { recursive: true, force: true }); });
const fin = {}; createServer((req, res) => { let b = ""; req.on("data", (c) => (b += c)).on("end", () => { const d = JSON.parse(b); if (d.op === "finish") fin[req.url.slice(1)] = d; res.writeHead(200, { "content-type": "application/json" }).end("{}"); }); }).listen(PORT);
const sign = (d) => { const b = Buffer.from(JSON.stringify(d)).toString("base64url"); return `${b}.${createHmac("sha256", SECRET).update(`mesa:${b}`).digest("hex")}`; }, H = { Authorization: `Bearer ${SECRET}`, "Content-Type": "application/json" };
if (CORTE) await prende();
const mesas = JUEGOS.map((game, i) => ({ game, id: i + 1, key: `p${Date.now()}${game}`, n: TODOS[game], last: null, s: 0, v: 0, bytes: 0, tarde: [], corte: null }));
async function entra(m) {
  const w = new WebSocket(`${BASE.replace("http", "ws")}/mesa/${m.key}/ws?t=${sign({ r: m.key, k: "yo", e: Date.now() + 36e5 })}&d=tel`); m.w = w;
  w.onmessage = (e) => {
    if (e.data === "p") return; const d = JSON.parse(e.data); m.bytes += e.data.length; if (d.t === "v") m.v++; if (d.t !== "s") return; m.s++;
    // Puntualidad: la fase nueva empieza a la hora en que debía acabar la de antes.
    const a = m.last?.view, b = d.view; if (a && b && a.phase !== b.phase && a.until && b.at > a.until && b.at - a.until < 200 && !m.last.pausedAt) m.tarde.push(b.at - a.until);
    if (m.corte && !m.vuelta && d.status === "playing" && !d.pausedAt) { m.vuelta = d; m.volvio = Date.now(); }
    if (m.corte && d.pausedAt && !m.vuelta) m.perdido = m.corte.now - d.pausedAt;
    m.last = d; if (d.status === "playing") m.de ??= Date.now();
  };
  const otra = () => { if (m.w === w && m.last?.status !== "done") { m.w = null; setTimeout(() => entra(m), 400); } }; w.onclose = otra; w.onerror = otra; // igual que el teléfono (motor/sala.js)
}
const reloj = setInterval(() => { for (const m of mesas) if (m.w?.readyState === 1) m.w.send(m.last?.status === "playing" || !m.last?.duerme ? JSON.stringify({ t: "p", c: Date.now() }) : "p"); }, 3000);
for (const m of mesas) {
  const seats = [{ k: "yo", name: "@yo", avatar: null, color: 0 }, ...Array.from({ length: m.n - 1 }, (_, i) => ({ k: `b${i}`, name: `Compu ${i + 1}`, avatar: null, color: i + 1, bot: true }))];
  await fetch(`${BASE}/mesa/${m.key}`, { method: "PUT", headers: H, body: JSON.stringify({ id: m.id, game: m.game, seats, seed: m.id * 7919, hook: `http://127.0.0.1:${PORT}/${m.key}`, options: { level: 2, mode: "normal", lote: LOTE, sac: { on: true, sec: 5 }, dura: 10, ...(m.game === "ruta" ? { rondas: 4, cortos: 1, entradas: 0 } : {}) }, auto: false }) });
  await entra(m);
}
await pausa(1500); await Promise.all(mesas.map((m) => fetch(`${BASE}/mesa/${m.key}/start`, { method: "POST", headers: H, body: "{}" })));
if (CORTE) {
  await pausa(CORTE * 1000); apaga(); const now = Date.now(); await pausa(3000); ok("la sala se apagó de golpe a media partida", await fetch(`${BASE}/health`).then(() => false, () => true));
  for (const m of mesas) if (m.last?.status === "playing") m.corte = { now }; // ya sin lo que venía en camino
  await prende();
}
for (let i = 0; i < 1900 && mesas.some((m) => !fin[m.key]); i++) await pausa(500);
clearInterval(reloj);
const med = (l) => (l.length ? [...l].sort((a, b) => a - b)[Math.floor(l.length / 2)] : 0);
for (const m of mesas) {
  const seg = m.de ? (Date.now() - m.de) / 1000 : 0, quien = fin[m.key]?.places?.length === m.n && (!LIGEROS[m.game] || m.v > 0);
  ok(`${m.game.padEnd(11)} ${m.s} avisos, ${m.v} pedacitos, ${Math.round(m.bytes / 1024)} KB · tarde ${med(m.tarde)} ms (máx ${Math.max(0, ...m.tarde)})${m.corte ? ` · se repitieron ${((m.perdido ?? 0) / 1000).toFixed(1)} s` : ""}`, quien && (!m.corte || (m.vuelta && m.perdido >= 0 && m.perdido < 12_500)));
}
const todos = mesas.flatMap((m) => m.tarde); console.log(`reloj de la sala: ${todos.length} cambios, a la mitad les toca ${med(todos)} ms tarde, el peor ${Math.max(0, ...todos)} ms`);
console.log(mal ? `✗ ${mal} mal` : "✓ todo bien"); process.exit(mal ? 1 : 0);
