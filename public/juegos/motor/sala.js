// Conexión del teléfono con la mesa (cloudflare-juegos/). La usa cualquier juego de varios.
//   const sala = entrar(token, { estado(msg), aviso: avisos({ T, stop, fuera }) })
//   aviso("sin-internet" | "movido" | "ocupado" | "libre" | "viejo" | "sin-lugar" | "no-existe" | null)
//   sala.jugada(datos) · sala.ahora() = la hora de la sala: todos los teléfonos ven lo mismo a la vez
// Qué teléfono es: mientras juega, el lugar es del teléfono que entró (también si recarga o se le va el internet). Antes de empezar se puede
// salir y volver a entrar, también desde otro navegador (dueño 2026-12-26), si en el de antes ya no está abierto.
const telefono = () => { try { let id = localStorage.getItem("ohara-juego-telefono"); if (!id) localStorage.setItem("ohara-juego-telefono", (id = [...crypto.getRandomValues(new Uint8Array(12))].map((b) => b.toString(16).padStart(2, "0")).join(""))); return id; } catch { return ""; } };
const hay = () => fetch("/api/juegos/sala", { cache: "no-store" }).then((r) => r.ok, () => false);
const CIERRES = { 4001: "movido", 4003: "ocupado", 4004: "libre" };
const wait = (ms) => new Promise((f) => setTimeout(f, ms));

/** Qué se le dice a la persona. `stop(texto)` = la pantalla de «ya no» de cada juego (trae «Volver a Ohara»); `fuera` = solo en OBS. */
export const avisos = ({ T, stop, fuera }) => (what) => {
  const net = document.getElementById("net");
  if (!what || what === "sin-internet") { net.hidden = !what; net.textContent = T("Sin internet, reconectando…", "Offline, reconnecting…"); return; }
  if (fuera) return what === "no-existe" && fuera();
  if (what === "sin-lugar") return location.replace("/juegos"); // cambiaron su lugar: ahí le sale el nuevo
  stop({
    movido: T("Abriste el juego en otra pestaña o teléfono. Sigue ahí o tráelo para acá.", "You opened the game in another tab or phone. Keep playing there or bring it here."),
    ocupado: T("Tu lugar está abierto en otro teléfono o navegador. Ciérralo ahí y aquí entras solo. Si la partida ya empezó, avísale a Ohara.", "Your spot is open on another phone or browser. Close it there and you’ll get in here on your own. If the game already started, tell Ohara."),
    libre: T("Ohara liberó este lugar. Si es el tuyo, vuelve a entrar.", "Ohara freed this spot. If it’s yours, get back in."),
    viejo: T("Este link ya no sirve. Pídele a Ohara uno nuevo.", "This link no longer works. Ask Ohara for a new one."),
  }[what] ?? T("Esta mesa ya no existe. Vuelve a entrar desde Ohara.", "This table is gone. Open it again from Ohara."));
  if (!["movido", "ocupado", "libre"].includes(what)) return;
  const again = document.createElement("button"); again.className = "main"; again.type = "button"; again.textContent = T("Entrar aquí", "Get in here"); again.onclick = () => location.reload();
  document.getElementById("back").before(again);
};

export async function entrar(token, { estado, aviso }) {
  let base = null, ws = null, offset = 0, best = Infinity, tries = 0, seen = false, over = false;
  while (!base) { try { base = (await (await fetch("/api/juegos/sala", { cache: "no-store" })).json()).url; if (!base) return aviso("no-existe"); } catch { aviso("sin-internet"); await wait(2000); } }
  let room, prueba, lugar; try { ({ r: room, p: prueba, k: lugar } = JSON.parse(atob(token.split(".")[0].replace(/-/g, "+").replace(/_/g, "/")))); } catch { return aviso("no-existe"); }
  // El reloj: de varias idas y vueltas se queda la más rápida, que es la menos equivocada.
  const ping = () => ws?.readyState === 1 && ws.send(JSON.stringify({ t: "p", c: Date.now() }));
  const liga = () => new WebSocket(`${base}/mesa/${encodeURIComponent(room)}/ws?t=${encodeURIComponent(token)}&d=${telefono()}`);
  // Su lugar sigue abierto en otro lado: en cuanto lo cierre ahí (o deje de dar señales), entra solo.
  const espera = (left = 60) => left && setTimeout(() => {
    if (document.hidden) return espera(left);
    const otra = liga(); otra.onmessage = () => location.reload(); otra.onclose = () => espera(left - 1);
  }, 3000);
  const open = () => {
    if (over) return; const mine = (ws = liga());
    mine.onopen = () => { tries = 0; best = Infinity; aviso(null); [0, 250, 600, 1200].forEach((ms) => setTimeout(ping, ms)); };
    mine.onmessage = (e) => {
      const m = JSON.parse(e.data), now = Date.now();
      if (m.t === "p") { const trip = now - m.c; if (trip < best) { best = trip; offset = m.s + trip / 2 - now; } return; }
      if (m.t !== "s") return;
      if (lugar && m.me < 0 && m.status === "waiting") { over = true; mine.close(); return aviso(prueba ? "viejo" : "sin-lugar"); } // ese lugar ya tiene otra llave
      if (best === Infinity) offset = m.now - now; seen = true; estado(m);
    };
    mine.onclose = (e) => {
      if (mine !== ws || over) return; if (CIERRES[e.code]) { over = true; if (e.code === 4003) espera(); return aviso(CIERRES[e.code]); }
      if (seen && e.code === 1000) { over = true; return; } // la mesa ya cerró: lo que se vio, se queda
      if (!seen && tries > 4) return void hay().then((ok) => { if (!ok) { tries = 3; return setTimeout(open, 2000); } over = true; aviso("no-existe"); }); // ¿no existe, o es su internet?
      aviso("sin-internet"); setTimeout(open, Math.min(4000, 400 * 1.6 ** tries++));
    };
  };
  open(); setInterval(ping, 8000);
  // Al volver a la pestaña el celular ya había cerrado la conexión sin avisar.
  document.addEventListener("visibilitychange", () => { if (!document.hidden && !over && ws.readyState > 1) open(); else ping(); });
  // Al salirse avisa de una vez (el navegador tarda en soltar la conexión); si regresa con «atrás», vuelve a entrar.
  addEventListener("pagehide", () => { over = true; ws?.close(); });
  addEventListener("pageshow", (e) => e.persisted && location.reload());
  return { jugada: (d) => ws?.readyState === 1 && ws.send(JSON.stringify({ t: "m", d })), ahora: () => Date.now() + offset, salir: () => { over = true; ws?.close(); } };
}
