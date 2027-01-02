// El sacrificio en la sala de verdad, en los 5 juegos a la vez, con 4 y con 3 personas por WebSocket y un Ohara de mentiritas.
//   npm run dev   (otra ventana)   →   node prueba-sacrificio.mjs
import { createHmac } from "node:crypto";
import { createServer } from "node:http";
const BASE = process.env.SALA || "http://127.0.0.1:8788", SECRET = "secreto-local", PORT = Number(process.env.PUERTO) || 8798, fin = {};
createServer((req, res) => { let body = ""; req.on("data", (c) => (body += c)).on("end", () => { const b = JSON.parse(body); if (b.op === "finish") fin[req.url.slice(1)] = b; res.writeHead(200, { "content-type": "application/json" }).end("{}"); }); }).listen(PORT);
const sign = (d) => { const b = Buffer.from(JSON.stringify(d)).toString("base64url"); return `${b}.${createHmac("sha256", SECRET).update(`mesa:${b}`).digest("hex")}`; };
const auth = { Authorization: `Bearer ${SECRET}`, "Content-Type": "application/json" }, espera = (ms) => new Promise((r) => setTimeout(r, ms));
const hasta = async (fn, ms) => { const f = Date.now() + ms; while (!fn() && Date.now() < f) await espera(50); return Boolean(fn()); };
const sigue = (v) => v.players.filter((p) => (p.lives !== undefined ? p.lives > 0 : p.in && p.out == null)).length;
async function partida(game, n) {
  const sac = n === 3 ? { on: true, sec: game === "dice" ? 9 : 4 } : undefined, key = `${game}${n}x${Date.now()}`, bad = [], ok = (name, v) => v || bad.push(name), seats = ["a", "b", "c", "d"].slice(0, n).map((k, i) => ({ k, name: `@${k}`, avatar: null, color: i })), ve = []; let dif = 0;
  const manda = (op, method = "POST", body = "{}") => fetch(`${BASE}/mesa/${key}${op}`, { method, headers: auth, body });
  ok("arma la mesa", (await manda("", "PUT", JSON.stringify({ id: 1, game, seats, seed: 7, hook: `http://127.0.0.1:${PORT}/${key}`, options: { level: 1, lives: 3, sac }, auto: false }))).ok);
  const ws = seats.map((s, i) => { const w = new WebSocket(`${BASE.replace("http", "ws")}/mesa/${key}/ws?t=${sign({ r: key, k: s.k, e: Date.now() + 6e5 })}&d=${key}${i}`); w.onmessage = (e) => { const m = JSON.parse(e.data); if (m.t === "s") { ve[i] = m; dif = m.now - Date.now(); } }; return w; }), jugada = (i, d) => ws[i].send(JSON.stringify({ t: "m", d }));
  await hasta(() => ve.length === n && ve[0]?.seats.every((s) => s.here), 5000); await manda("/start", "POST", JSON.stringify({ options: { level: 1, lives: 3, sac }, auto: false }));
  // En la cuerda todos saltan (si no, a los 10 s ya no queda nadie); después del sacrificio salta uno solo. En los demás nadie hace nada.
  if (game === "cuerda") { const dio = {}; let j = 0; setInterval(() => { const t = Date.now() + dif; for (const v of ve[0]?.view?.vueltas ?? []) if (!v.r && !dio[v.at] && t >= v.at - 220 && t < v.at - 60) { dio[v.at] = 1; j += 1; seats.forEach((_, i) => { if (ve[0].view.sac?.fin && i !== ve[0].view.sac.vivos[0]) return; jugada(i, { j, a: v.at - 220 }); jugada(i, { j, h: 260 }); }); } }, 15); }
  jugada(1, { x: 1 }); await espera(300); ok("antes de empezar no se puede", !ve[0].view?.sac);
  ok("empieza", await hasta(() => ve[0].view?.phase === "play", 25000)); await espera(500);
  jugada(1, { x: 1 }); await espera(300); ok("los primeros segundos tampoco", ve[0].view.libre > ve[0].now && !ve[0].view.sac); await espera(ve[0].view.libre - Date.now() - dif + 60);
  ok("a los segundos que eligió el dueño", ve[0].view.espera === (n === 3 ? sac.sec * 1000 : game === "domino" ? 5000 : 10000));
  jugada(1, { x: 1 }); ok("sale a la primera", await hasta(() => ve.slice(0, n).every((m) => m.view.sac), 1500)); const s = ve[0].view.sac; if (!s) return console.log("✗ FALLA", game, n, bad);
  ok("todos ven lo mismo", ve.every((m) => JSON.stringify(m.view.sac) === JSON.stringify(s)) && s.a === 1 && s.b !== 1 && s.vivos.length === n - 2);
  jugada(s.vivos[0], { x: 1 }); await espera(300); ok("nadie más mientras vuelan", ve[0].view.sac.a === 1);
  await manda("/pause"); await espera(1200); await manda("/resume"); await espera(300); const end = ve[0].view.sac.end; ok("la pausa corre la animación", end - s.end > 1000 && end - s.end < 2500);
  ok("a su hora salen los dos", await hasta(() => ve[0].view.sac.fin, 9000) && ve[0].now >= end && ve[0].now < end + 700);
  if (n === 3) ok("con 3 gana quien queda, al instante", ve[0].status === "done");
  else { ok("quedan 2 y sigue", sigue(ve[0].view) === 2 && ve[0].status === "playing"); jugada(s.vivos[0], { x: 1 }); await espera(4500); ok("con 2 ya no hay sacrificio", ve[0].view.sac.a === 1); }
  ok("Ohara recibe los lugares", await hasta(() => fin[key], 200000)); const p = fin[key]?.places?.map((x) => x.seat) ?? [];
  ok("en orden", p.length === n && p.slice(0, n - 2).every((x) => s.vivos.includes(x)) && p[n - 2] === s.b && p[n - 1] === s.a);
  if (bad.length) process.exitCode = 1; console.log(bad.length ? "✗ FALLA" : "✓", game, `con ${n}`, bad.join(" · ") || `lugares ${p.map((x) => seats[x].name).join(" ")}`); ws.forEach((w) => w.close());
}
// En TODOS los juegos con sacrificio: apenas alguien se sacrifica, a todos (y a quien solo mira) les llega que está volando. En La carta y Bombazo llegaba hasta que ya no
// estaban y nadie veía la animación (dueño 2026-12-30).
async function avisa(game) {
  const key = `av${game}x${Date.now()}`, seats = ["a", "b", "c", "d"].map((k, i) => ({ k, name: `@${k}`, avatar: null, color: i })), ve = [], options = { level: 1, lives: 3, sac: { on: true, sec: 1 } }; let dif = 0;
  const manda = (op, method = "POST", body = "{}") => fetch(`${BASE}/mesa/${key}${op}`, { method, headers: auth, body }); await manda("", "PUT", JSON.stringify({ id: 1, game, seats, seed: 7, hook: `http://127.0.0.1:${PORT}/${key}`, options, auto: false }));
  const ws = [...seats, {}].map((s, i) => { const w = new WebSocket(`${BASE.replace("http", "ws")}/mesa/${key}/ws?t=${sign({ r: key, ...(s.k ? { k: s.k } : {}), e: Date.now() + 6e5 })}&d=${key}${i}`); w.onmessage = (e) => { const m = JSON.parse(e.data); if (m.t === "s") { ve[i] = m; dif = m.now - Date.now(); } }; return w; });
  await hasta(() => ve.filter(Boolean).length === 5 && ve[0].seats.every((s) => s.here), 8000); await manda("/start", "POST", JSON.stringify({ options, auto: false }));
  let bien = await hasta(() => ve[0].view?.phase === "play" && ve[0].view.libre && Date.now() + dif > Math.max(ve[0].view.libre, ve[0].view.wait || 0) + 60, 60000); ws[1].send(JSON.stringify({ t: "m", d: { x: 1 } }));
  bien &&= await hasta(() => ve.every((m) => m.view?.sac && !m.view.sac.fin && m.view.sac.a === 1), 1500); if (!bien) process.exitCode = 1; console.log(bien ? "✓" : "✗ FALLA", game, "todos ven que alguien se sacrifica, al instante"); ws.forEach((w) => w.close()); await manda("", "DELETE");
}
await Promise.all(["dice", "domino", "lluvia", "haki", "cuerda", "carta", "bombas", "puente", "kaido", "caceria", "saqueo", "foto", "colores", "plaga", "crocodile", "estampida", "libro", "castillo", "banquete", "pajaros", "bandera", "buggy", "jaula", "sumo", "pica", "bigmom", "hielo", "impel", "katakuri", "puertas"].map(avisa));
if (process.argv.includes("--avisa")) process.exit();
await Promise.all(["dice", "domino", "lluvia", "haki", "cuerda"].flatMap((g) => [partida(g, 4), partida(g, 3)])); process.exit();
