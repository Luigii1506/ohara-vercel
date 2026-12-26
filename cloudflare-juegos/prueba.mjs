// Prueba de la sala sin navegador: 4 jugadores por WebSocket contra `npm run dev` y un Ohara de mentiritas.
//   npm run dev   (otra ventana)   →   node prueba.mjs
import { createHmac } from "node:crypto";
import { createServer } from "node:http";
const BASE = "http://127.0.0.1:8788", SECRET = "secreto-local", PORT = 8799;
const key = `t${Date.now()}`, calls = [];
let failFinish = 1; // La primera vez Ohara «se cae»: el resultado no se pierde.
createServer((req, res) => {
  let body = "";
  req.on("data", (c) => (body += c)).on("end", () => {
    const b = JSON.parse(body);
    calls.push(b.op);
    const bad = req.headers.authorization !== `Bearer ${SECRET}` || (b.op === "finish" && failFinish-- > 0);
    if (b.op === "finish" && !bad) console.log("resultado", JSON.stringify(b.places), b.seats);
    res.writeHead(bad ? 500 : 200, { "content-type": "application/json" }).end("{}");
  });
}).listen(PORT);
const sign = (d) => { const b = Buffer.from(JSON.stringify(d)).toString("base64url"); return `${b}.${createHmac("sha256", SECRET).update(`mesa:${b}`).digest("hex")}`; };
const auth = { Authorization: `Bearer ${SECRET}`, "Content-Type": "application/json" };
const seats = ["a", "b", "c", "d"].map((k, i) => ({ k, name: `@${k}`, avatar: null, color: i }));
const ok = (name, v) => { console.log(v ? "✓" : "✗ FALLA", name); if (!v) process.exitCode = 1; };
const put = (body) => fetch(`${BASE}/mesa/${key}`, { method: "PUT", headers: auth, body: JSON.stringify(body) });
const setup = { id: 1, game: "dice", seats, seed: 7, hook: `http://127.0.0.1:${PORT}/hook` };
ok("sin llave no arma", (await fetch(`${BASE}/mesa/${key}`, { method: "PUT", body: "{}" })).status === 403);
ok("arma la mesa", (await put(setup)).ok);
const skill = [0.99, 0.9, 0.8, 0.6];
const lobby = new WebSocket(`${BASE.replace("http", "ws")}/lobby/ws`); let lobbyHits = 0; lobby.onmessage = () => lobbyHits++;
const badWs = await new Promise((r) => { const w = new WebSocket(`${BASE.replace("http", "ws")}/mesa/${key}/ws?t=x.y`); w.onopen = () => r(false); w.onerror = () => r(true); });
ok("firma falsa no entra", badWs);
let last = null, msgs = 0;
function player(k, i) {
  const w = new WebSocket(`${BASE.replace("http", "ws")}/mesa/${key}/ws?t=${sign({ r: key, k, e: Date.now() + 6e5 })}`);
  let done = -1;
  w.onmessage = (e) => {
    const m = JSON.parse(e.data); msgs++;
    if (m.t !== "s") return;
    if (i === 0) last = m;
    const v = m.view;
    if (!v || v.phase !== "play" || done === v.round || m.me < 0) return;
    done = v.round;
    (async () => { for (let n = 0; n < v.seq.length; n++) { await new Promise((r) => setTimeout(r, 120 + Math.random() * 120)); const right = Math.random() < skill[i]; w.send(JSON.stringify({ t: "m", d: { r: v.round, i: n, m: right ? v.seq[n] : (v.seq[n] + 1) % 4 } })); if (!right) break; } })();
  };
  return w;
}
const ws = seats.slice(0, 3).map((s, i) => player(s.k, i));
await new Promise((r) => setTimeout(r, 800));
ok("espera a que lleguen todos", last?.status === "waiting" && last.seats.filter((s) => s.here).length === 3);
await fetch(`${BASE}/lobby`, { method: "POST", headers: auth });
ws.push(player("d", 3));
await new Promise((r) => setTimeout(r, 800));
ok("empieza sola con los 4", last.status === "playing" && calls[0] === "begin");
ok("ya no se cambia", (await put(setup)).status === 409);
ok("aviso de la sala de espera", lobbyHits === 1);
ws[1].close(); await new Promise((r) => setTimeout(r, 500));
ok("se ve quién se fue", last.seats[1].here === false);
ws[1] = player("b", 1); await new Promise((r) => setTimeout(r, 500));
ok("puede regresar", last.seats[1].here === true);
const t0 = Date.now();
while (last.status !== "done" && Date.now() - t0 < 240e3) await new Promise((r) => setTimeout(r, 300));
ok(`termina (${Math.round((Date.now() - t0) / 1000)} s, ronda ${last.view.round}, ${msgs} mensajes)`, last.status === "done" && last.places.length === 4);
await new Promise((r) => setTimeout(r, 8000));
ok("insiste hasta que Ohara guarda", calls.filter((c) => c === "finish").length === 2);
process.exit();
