// Póker en la sala de verdad: quién recibe las cartas de todos. npm run dev (otra ventana) → node prueba-poker-sala.mjs [ocho]   (SALA=http://127.0.0.1:8788)
// Solo la llave de OBS que firma Ohara (`c: -2` y sin lugar). Ni quien mira, ni quien juega, ni una llave cambiada a mano.
import { createHmac } from "node:crypto";
import { createServer } from "node:http";
const SECRET = "secreto-local", BASE = process.env.SALA || "http://127.0.0.1:8788", H = { Authorization: `Bearer ${SECRET}`, "Content-Type": "application/json" }; const JUEGO = process.argv[2] ?? "poker"; let mal = 0;
const ok = (name, v) => { console.log(v ? "✓" : "✗ FALLA", name); if (!v) mal++; }, pausa = (ms) => new Promise((f) => setTimeout(f, ms));
const firma = (d, secreto = SECRET) => { const b = Buffer.from(JSON.stringify(d)).toString("base64url"); return `${b}.${createHmac("sha256", secreto).update(`mesa:${b}`).digest("hex")}`; };
// La sala le avisa a «Ohara» antes de empezar y espera a que conteste.
const ohara = createServer((req, res) => req.resume().on("end", () => res.writeHead(200, { "content-type": "application/json" }).end("{}"))); await new Promise((f) => ohara.listen(0, "127.0.0.1", f));
async function mesa(vistas) {
  const key = `poker${Date.now()}${vistas}`, e = Date.now() + 36e5, seats = [{ k: "yo", name: "@yo", avatar: null, color: 0 }, { k: "b", name: "Compu 1", avatar: null, color: 1, bot: true }, { k: "c", name: "Compu 2", avatar: null, color: 2, bot: true }];
  const p = await fetch(`${BASE}/mesa/${key}`, { method: "PUT", headers: H, body: JSON.stringify({ id: 1, game: JUEGO, seats, seed: 7, hook: `http://127.0.0.1:${ohara.address().port}/`, options: { level: 2, vistas, ...(JUEGO === "poker" ? { dura: 10 } : { cartas: 5 }) }, auto: false }) }); if (!p.ok) throw new Error(`no se armó: ${p.status} ${await p.text()}`);
  const abre = (t, di) => new Promise((f) => { const w = new WebSocket(`${BASE.replace("http", "ws")}/mesa/${key}/ws?t=${t}&d=t${Math.random()}`), s = { w, last: null, todas: null, cerrada: false }; w.onopen = () => { if (di) setInterval(() => w.readyState === 1 && w.send(JSON.stringify(di)), 700).unref(); f(s); }; w.onmessage = ({ data }) => { if (data === "p") return; const d = JSON.parse(data); if (d.t === "s") s.last = d; if (d.view?.todas) s.todas = d.view.todas; }; w.onerror = () => { s.cerrada = true; f(s); }; });
  const s = { yo: await abre(firma({ r: key, k: "yo", e })), obs: await abre(firma({ r: key, k: "", e, c: -2 })), mira: await abre(firma({ r: key, k: "", e })), pide: await abre(firma({ r: key, k: "", e }), { t: "o", c: -2 }), lugar: await abre(firma({ r: key, k: "", e, c: 1 })), falsa: await abre(firma({ r: key, k: "", e, c: -2 }, "otra")) };
  await pausa(1200); const r = await fetch(`${BASE}/mesa/${key}/start`, { method: "POST", headers: H, body: "{}" }); if (!r.ok) throw new Error(`no empezó: ${r.status} ${await r.text()}`); return s;
}
const MANO = JUEGO === "poker" ? 2 : 3; const [si, no] = await Promise.all([mesa(1), mesa(0)]); for (let i = 0; i < 80 && !(si.obs.todas?.every((c) => c.length >= MANO) && si.yo.last?.view?.mias?.length); i++) await pausa(400); await pausa(1500);
ok("OBS recibe la mano de las 3 personas", si.obs.todas?.length === 3 && si.obs.todas.every((c) => c.length >= MANO));
ok("a quien juega le llegan las suyas, las mismas que ve OBS", si.yo.last.view.mias.length >= MANO && JSON.stringify(si.yo.last.view.mias) === JSON.stringify(si.obs.last.view.todas[0]));
ok("nunca las de todos a quien juega, a quien mira ni a quien sigue a un lugar", ["yo", "mira", "pide", "lugar"].every((k) => si[k].last && !si[k].todas && !si[k].last.view.sec));
ok("una llave firmada con otra cosa no entra", si.falsa.cerrada);
ok("con «No» tampoco a OBS", no.obs.last?.view && !no.obs.todas && !no.obs.last.view.sec);
console.log(mal ? `✗ ${mal} mal` : "✓ todo bien"); process.exit(mal ? 1 : 0);
