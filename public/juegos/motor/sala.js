// Conexión del teléfono con la mesa (cloudflare-juegos/). La usa cualquier juego de varios.
//   const sala = entrar(token, { estado(msg), aviso("sin-internet" | "movido" | "ocupado" | "libre" | "viejo" | "no-existe" | null) })
//   sala.jugada(datos) · sala.ahora() = la hora de la sala: todos los teléfonos ven lo mismo a la vez
// Qué teléfono es: el primero que abre un link se queda con el lugar (también si recarga o se le va el internet).
const telefono = () => { try { let id = localStorage.getItem("ohara-juego-telefono"); if (!id) localStorage.setItem("ohara-juego-telefono", (id = [...crypto.getRandomValues(new Uint8Array(12))].map((b) => b.toString(16).padStart(2, "0")).join(""))); return id; } catch { return ""; } };
const CIERRES = { 4001: "movido", 4003: "ocupado", 4004: "libre" };
const wait = (ms) => new Promise((f) => setTimeout(f, ms));

export async function entrar(token, { estado, aviso }) {
  let base = null, ws = null, offset = 0, best = Infinity, tries = 0, seen = false, over = false;
  while (!base) { try { base = (await (await fetch("/api/juegos/sala", { cache: "no-store" })).json()).url; if (!base) return aviso("no-existe"); } catch { aviso("sin-internet"); await wait(2000); } }
  let room, prueba; try { ({ r: room, p: prueba } = JSON.parse(atob(token.split(".")[0].replace(/-/g, "+").replace(/_/g, "/")))); } catch { return aviso("no-existe"); }
  // El reloj: de varias idas y vueltas se queda la más rápida, que es la menos equivocada.
  const ping = () => ws?.readyState === 1 && ws.send(JSON.stringify({ t: "p", c: Date.now() }));
  const open = () => {
    if (over) return; const mine = (ws = new WebSocket(`${base}/mesa/${encodeURIComponent(room)}/ws?t=${encodeURIComponent(token)}&d=${telefono()}`));
    mine.onopen = () => { tries = 0; best = Infinity; aviso(null); [0, 250, 600, 1200].forEach((ms) => setTimeout(ping, ms)); };
    mine.onmessage = (e) => {
      const m = JSON.parse(e.data), now = Date.now();
      if (m.t === "p") { const trip = now - m.c; if (trip < best) { best = trip; offset = m.s + trip / 2 - now; } return; }
      if (m.t !== "s") return;
      if (prueba && m.me < 0 && m.status === "waiting") { over = true; mine.close(); return aviso("viejo"); } // mesa de prueba: ese lugar ya tiene otro link
      if (best === Infinity) offset = m.now - now; seen = true; estado(m);
    };
    mine.onclose = (e) => {
      if (mine !== ws || over) return; if (CIERRES[e.code]) { over = true; return aviso(CIERRES[e.code]); }
      if (seen && e.code === 1000) { over = true; return; } // la mesa ya cerró: lo que se vio, se queda
      if (!seen && ++tries > 4) { over = true; return aviso("no-existe"); }
      aviso("sin-internet"); setTimeout(open, Math.min(4000, 400 * 1.6 ** tries++));
    };
  };
  open(); setInterval(ping, 8000);
  // Al volver a la pestaña el celular ya había cerrado la conexión sin avisar.
  document.addEventListener("visibilitychange", () => { if (!document.hidden && !over && ws.readyState > 1) open(); else ping(); });
  return { jugada: (d) => ws?.readyState === 1 && ws.send(JSON.stringify({ t: "m", d })), ahora: () => Date.now() + offset, salir: () => { over = true; ws?.close(); } };
}
