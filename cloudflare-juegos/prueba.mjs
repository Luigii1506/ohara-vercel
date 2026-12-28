// Prueba de la sala sin navegador: 4 jugadores por WebSocket contra `npm run dev` y un Ohara de mentiritas.
//   npm run dev   (otra ventana)   →   node prueba.mjs
import { createHmac } from "node:crypto";
import { createServer } from "node:http";
const BASE = process.env.SALA || "http://127.0.0.1:8788", SECRET = "secreto-local", PORT = Number(process.env.PUERTO) || 8799;
const key = `t${Date.now()}`, calls = [], ends = {};
let failFinish = 1; // La primera vez Ohara «se cae»: el resultado no se pierde.
createServer((req, res) => {
  let body = "";
  req.on("data", (c) => (body += c)).on("end", () => {
    const b = JSON.parse(body);
    calls.push(b.op); if (b.op === "finish") ends[b.id] = b;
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
const setup = { id: 1, game: "dice", seats, seed: 7, hook: `http://127.0.0.1:${PORT}/hook`, options: { mode: "facil", lives: 2 }, auto: false };
const post = (what, body) => fetch(`${BASE}/mesa/${key}/${what}`, { method: "POST", headers: auth, body: JSON.stringify(body ?? {}) });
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
ok("con los 4 adentro sigue esperando al dueño", last.status === "waiting" && !calls.length && last.auto === false);
ok("no se puede pausar lo que no ha empezado", (await post("pause")).status === 409);
await post("start", { options: { mode: "facil", lives: 1 } });
await new Promise((r) => setTimeout(r, 400));
ok("empieza cuando él dice, con lo último que eligió", last.status === "playing" && calls[0] === "begin" && last.view.mode === "facil" && last.view.vidas === 1);
ok("ya no se cambia", (await put(setup)).status === 409);
ok("aviso de la sala de espera", lobbyHits === 1);
ws[1].close(); await new Promise((r) => setTimeout(r, 500));
ok("se ve quién se fue", last.seats[1].here === false);
ws[1] = player("b", 1); await new Promise((r) => setTimeout(r, 500));
ok("puede regresar", last.seats[1].here === true);
const until = async (test) => { for (let i = 0; i < 300 && !test(); i++) await new Promise((r) => setTimeout(r, 50)); return test(); };
await until(() => last.view.phase === "play" && last.view.round === 1);
await post("pause"); await new Promise((r) => setTimeout(r, 300));
const frozen = JSON.stringify(last.view); await new Promise((r) => setTimeout(r, 6000));
ok("en pausa nada se mueve", Boolean(last.pausedAt) && JSON.stringify(last.view) === frozen);
await post("resume"); await new Promise((r) => setTimeout(r, 300));
ok("al seguir cuenta y repite la ronda", !last.pausedAt && last.view.phase === "intro" && last.view.level === 1 && last.view.players.every((p) => p.step === 0));
const t0 = Date.now();
while (last.status !== "done" && Date.now() - t0 < 240e3) await new Promise((r) => setTimeout(r, 300));
ok(`termina (${Math.round((Date.now() - t0) / 1000)} s, ronda ${last.view.level}, desempates ${last.view.heat}, ${msgs} mensajes)`, last.status === "done" && last.places.length === 4 && last.view.players.filter((p) => p.lives > 0).length <= 1);
await new Promise((r) => setTimeout(r, 8000));
ok("insiste hasta que Ohara guarda", calls.filter((c) => c === "finish").length === 2);
// Otra mesa: se termina a medias y una que empieza sola.
const other = `${key}b`, call = (what, body, method = "POST") => fetch(`${BASE}/mesa/${other}${what}`, { method, headers: auth, body: method === "GET" ? undefined : JSON.stringify(body ?? {}) });
await call("", { ...setup, id: 2, seats: seats.slice(0, 2), auto: true }, "PUT");
const two = seats.slice(0, 2).map((s) => new WebSocket(`${BASE.replace("http", "ws")}/mesa/${other}/ws?t=${sign({ r: other, k: s.k, e: Date.now() + 6e5 })}`));
await new Promise((r) => setTimeout(r, 1000));
ok("«Empezar sola» empieza al estar todos", (await (await call("", null, "GET")).json()).status === "playing");
ok("se termina a medias sin ganador", (await call("/end")).ok && (await (await call("", null, "GET")).json()).status === "cancelled" && calls.filter((c) => c === "finish").length === 2);
two.forEach((w) => w.close());
// Un link, un teléfono: el primero que entra se queda con el lugar.
const third = `${key}c`, at = (what, body, method = "POST") => fetch(`${BASE}/mesa/${third}${what}`, { method, headers: auth, body: method === "GET" ? undefined : JSON.stringify(body ?? {}) });
await at("", { ...setup, id: 3 }, "PUT");
const phone = (k, d, own) => new Promise((r) => { const w = new WebSocket(`${BASE.replace("http", "ws")}/mesa/${third}/ws?t=${sign({ r: third, k, e: Date.now() + 6e5, ...(own ? { o: 1 } : {}) })}&d=${d}`); w.closed = 0; w.onclose = (e) => (w.closed = e.code); setTimeout(() => r(w), 500); });
const seatA = async () => (await (await at("", null, "GET")).json()).seats[0];
const first = await phone("a", "tel1"), second = await phone("a", "tel2");
ok("el segundo teléfono no entra y el primero sigue", second.closed === 4003 && !first.closed && (await seatA()).here);
ok("ni con una página vieja que no dice qué teléfono es", (await phone("a", "")).closed === 4003 && !first.closed);
first.close(); await new Promise((r) => setTimeout(r, 400));
const safari = await phone("a", "tel2"); ok("si se salió, antes de empezar entra desde otro navegador", !safari.closed && (await seatA()).here);
ok("y si ahí sigue abierto, el de antes no se lo quita", (await phone("a", "tel1")).closed === 4003 && !safari.closed);
safari.close(); await new Promise((r) => setTimeout(r, 400));
const again = await phone("a", "tel1"); ok("el primero regresa", !again.closed);
await new Promise((r) => setTimeout(r, 21_000));
const zombie = await phone("a", "tel2"); ok("una pestaña dormida (20 s sin dar señales) no estorba", !zombie.closed);
zombie.close(); await new Promise((r) => setTimeout(r, 400)); const back = await phone("a", "tel1"); ok("y vuelve a entrar", !back.closed);
await at("", { ...setup, id: 3, seats: [{ ...seats[0], name: "@otro" }, ...seats.slice(1)] }, "PUT");
ok("cambiar el nombre no suelta el lugar", (await phone("a", "tel2")).closed === 4003 && !back.closed);
const mine = await phone("a", "tel3", true); ok("con su cuenta sí se pasa de teléfono", !mine.closed && (await phone("a", "tel1")).closed === 4003);
await at("/free", { k: "a" }); await new Promise((r) => setTimeout(r, 400));
ok("liberar saca al que estaba", !(await seatA()).taken && !(await seatA()).here); // el cierre 4004 llega al navegador; Node no lo avisa
const next = await phone("a", "tel2"); ok("y entra el primero que abra el link", !next.closed && (await phone("a", "tel1")).closed === 4003);
const rival = await phone("b", "tel9"); await at("/start", {}); await new Promise((r) => setTimeout(r, 500)); next.close(); await new Promise((r) => setTimeout(r, 400));
ok("ya jugando, el lugar es del teléfono que entró aunque se le vaya el internet", !rival.closed && (await (await at("", null, "GET")).json()).status === "playing" && (await phone("a", "tel1")).closed === 4003 && !(await phone("a", "tel2")).closed);
const juega = await phone("a", "tel2"); juega.close(); await new Promise((r) => setTimeout(r, 8600));
ok("y si de plano ya no está ahí, entra desde otro navegador a media partida", !(await phone("a", "tel1")).closed);
// Salirse un momento nunca deja fuera a quien ya había entrado (dueño 2026-12-26).
const mesa = (id) => { const room = `${key}m${id}`, to = (what, body, method = "POST") => fetch(`${BASE}/mesa/${room}${what}`, { method, headers: auth, body: method === "GET" ? undefined : JSON.stringify(body ?? {}) }); return { to, see: async () => (await to("", null, "GET")).json(), in: (k, d = k) => new Promise((r) => { const w = new WebSocket(`${BASE.replace("http", "ws")}/mesa/${room}/ws?t=${sign({ r: room, k, e: Date.now() + 6e5 })}&d=${d}`); w.closed = 0; w.onclose = (e) => (w.closed = e.code); w.onmessage = (e) => { const m = JSON.parse(e.data); if (m.t === "s") w.last = m; }; setTimeout(() => r(w), 400); }) }; };
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
const m1 = mesa(11); await m1.to("", { ...setup, id: 11, game: "domino", options: { level: 1 }, seats: seats.slice(0, 3) }, "PUT");
await m1.in("a"); const b1 = await m1.in("b"); b1.close(); await pause(300);
ok("se ve que se salió pero su lugar lo espera", await m1.see().then((r) => !r.seats[1].here && r.seats[1].taken && !r.seats[2].taken));
ok("Ohara puede comparar los lugares", (await m1.see()).keys.join() === "a,b,c" && !JSON.stringify((await m1.in("a")).last).includes("keys"));
await m1.to("/start", {}); await pause(300);
ok("si empieza mientras está afuera, sigue en la partida; quien nunca entró, no", await m1.see().then((r) => r.status === "playing" && r.seats.map((s) => s.name).join() === "@a,@b"));
const b2 = await m1.in("b", "otro"); ok("regresa a media partida, también desde otro navegador, a su mismo lugar", !b2.closed || (await pause(8000), !(await m1.in("b", "otro")).closed));
const m2 = mesa(12); await m2.to("", { ...setup, id: 12, game: "domino", options: { level: 1 }, seats: seats.slice(0, 3) }, "PUT");
await m2.in("a"); await m2.in("b"); (await m2.in("c")).close(); await pause(300); await m2.to("/start", {});
const m3 = mesa(13); await m3.to("", { ...setup, id: 13, seats: seats.slice(0, 2) }, "PUT"); const [x, y] = [await m3.in("a"), await m3.in("b")]; x.close(); y.close(); await pause(300);
ok("con todos afuera no empieza, y sigue esperando", (await m3.to("/start", {})).status === 409 && (await m3.see()).status === "waiting" && !(await m3.in("a")).closed);
for (let i = 0; i < 200 && !(ends[11] && ends[12]); i++) await pause(500);
ok("quien regresó cuenta; quien no estuvo ni un momento se avisa para regresarle su ficha", ends[11]?.places.every((p) => !p.out) && ends[12]?.places.filter((p) => p.out).map((p) => ends[12].seats[p.seat]).join() === "c");
process.exit();
