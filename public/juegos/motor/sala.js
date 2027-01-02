// Conexión del teléfono con la mesa (cloudflare-juegos/). La usa cualquier juego de varios.
//   const sala = entrar(token, { estado(msg), aviso: avisos({ T, stop, fuera }) })
//   aviso("sin-internet" | "movido" | "ocupado" | "libre" | "viejo" | "sin-lugar" | "no-existe" | null)
//   sala.camara(llave) = quien solo mira (OBS) ve lo mismo que la persona que escogió el dueño (motor/sigue.js); null = lo de siempre
//   sala.jugada(datos) · sala.ahora() = la hora de la sala: todos los teléfonos ven lo mismo a la vez
import { acuesta } from "./acostado.js";

// Qué teléfono es: un lugar está abierto en UNO a la vez. Salirse y volver, también desde otro navegador, siempre deja entrar (dueño
// 2026-12-26): basta que en el de antes ya no esté abierto.
const SUELTO = [...crypto.getRandomValues(new Uint8Array(12))].map((b) => b.toString(16).padStart(2, "0")).join(""); // navegador que no guarda nada
const telefono = () => { try { let id = localStorage.getItem("ohara-juego-telefono"); if (!id) localStorage.setItem("ohara-juego-telefono", (id = [...crypto.getRandomValues(new Uint8Array(12))].map((b) => b.toString(16).padStart(2, "0")).join(""))); return id; } catch { return SUELTO; } };
const hay = () => fetch("/api/juegos/sala", { cache: "no-store" }).then((r) => r.ok, () => false);
const CIERRES = { 4001: "movido", 4003: "ocupado", 4004: "libre" };
/** A /juegos, que lo mete solo al lugar que tenga ahora. Si acaba de pasar lo mismo, ahí le queda el botón: nunca da vueltas. */
const regresa = () => {
  let last = 0; try { last = Number(sessionStorage.getItem("ohara-juego-regresa")); sessionStorage.setItem("ohara-juego-regresa", Date.now()); } catch { last = Date.now(); }
  const entra = Date.now() - last > 20_000;
  if (parent !== window) return parent.postMessage({ ohara: "salir", entra }, location.origin); // abierto dentro de /juegos (con el live): esa página lo cierra
  location.replace(entra ? "/juegos#entra" : "/juegos");
};
const wait = (ms) => new Promise((f) => setTimeout(f, ms));

/** Qué se le dice a la persona. `stop(texto)` = la pantalla de «ya no» de cada juego (trae «Volver a Ohara»); `fuera` = solo en OBS. */
export const avisos = ({ T, stop, fuera }) => (what) => {
  const net = document.getElementById("net");
  if (!what || what === "sin-internet") { net.hidden = !what; net.textContent = T("Sin internet, reconectando…", "Offline, reconnecting…"); return; }
  if (fuera) return what === "no-existe" && fuera();
  if (what === "sin-lugar") return regresa(); // cambiaron su lugar o lo llamaron a otra mesa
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

/** El dueño puede jugar en un juego rápido (`host` en su lugar), pero no gana nada: en el podio, su lugar va sin Berries y, si quedó primero, sin premio. En los de equipos lo cuida el juego: sus compañeros sí ganan. */
const sinHost = (m) => {
  const host = m.stakes && m.game !== "corte" && m.game !== "futbol" && m.game !== "jala" ? m.places?.find((p) => m.seats[p.seat]?.host) : null;
  return host ? { ...m, stakes: { ...m.stakes, berries: m.stakes.berries.map((n, i) => (i + 1 === host.place ? 0 : n)), prizes: host.place === 1 ? [] : m.stakes.prizes } } : m;
};

/** `ligero(d)` = llegó solo un pedacito (alguien caminó): lo usan los juegos cuyas reglas traen `ligero`. */
export async function entrar(token, { estado, aviso, ligero }) {
  if (token === "tablero") return desdeElTablero({ estado, ligero });
  let base = null, ws = null, offset = 0, best = Infinity, tries = 0, duerme = false, seen = false, over = false, oido = 0, nacio = 0, ojo = null; const cola = []; // cola = lo que tocaste mientras no había conexión
  while (!base) { try { base = (await (await fetch("/api/juegos/sala", { cache: "no-store" })).json()).url; if (!base) return aviso("no-existe"); } catch { aviso("sin-internet"); await wait(2000); } }
  let room, prueba, lugar; try { ({ r: room, p: prueba, k: lugar } = JSON.parse(atob(token.split(".")[0].replace(/-/g, "+").replace(/_/g, "/")))); } catch { return aviso("no-existe"); }
  // Sin conexión un momento: lo que tocaste se guarda y sale en cuanto regresa (cada juego ya ignora lo que no viene al caso).
  const jugada = (d) => { if (ws?.readyState === 1) return ws.send(JSON.stringify({ t: "m", d })); cola.push({ at: Date.now(), d }); if (cola.length > 12) cola.shift(); };
  const camara = (llave) => { if (lugar || llave === ojo) return; ojo = llave; if (ws?.readyState === 1) ws.send(JSON.stringify({ t: "o", o: ojo })); };
  // El reloj: de varias idas y vueltas se queda la más rápida, que es la menos equivocada.
  const ping = () => ws?.readyState === 1 && ws.send(JSON.stringify({ t: "p", c: Date.now() })), afina = () => [0, 250, 600, 1200].forEach((ms) => setTimeout(ping, ms));
  // Un celular que se bloqueó puede volver con la conexión muerta y no saberlo: si nadie contesta, se abre otra.
  const viva = () => { if (duerme) ws?.readyState === 1 && ws.send("p"); else ping(); const at = Date.now(), cual = ws; setTimeout(() => { if (!over && !document.hidden && ws === cual && oido < at && (ws?.readyState === 1 || (ws?.readyState === 0 && Date.now() - nacio > 8000))) { aviso("sin-internet"); open(); } }, 4000); };
  const liga = () => new WebSocket(`${base}/mesa/${encodeURIComponent(room)}/ws?t=${encodeURIComponent(token)}&d=${telefono()}`);
  // Su lugar sigue abierto en otro lado: en cuanto lo cierre ahí (o deje de dar señales), entra solo.
  const espera = (left = 60) => left && setTimeout(() => {
    if (document.hidden) return espera(left);
    const otra = liga(); otra.onmessage = () => location.reload(); otra.onclose = () => espera(left - 1);
  }, 3000);
  const open = () => {
    if (over) return; const antes = ws, mine = (ws = liga()); nacio = Date.now(); antes?.close();
    mine.onopen = () => { tries = 0; best = Infinity; aviso(null); afina(); if (ojo) mine.send(JSON.stringify({ t: "o", o: ojo })); for (const q of cola.splice(0)) if (Date.now() - q.at < 1500) jugada(q.d); };
    mine.onmessage = (e) => {
      const now = Date.now(); oido = now; if (e.data === "p") return; const m = JSON.parse(e.data);
      if (m.t === "p") { const trip = now - m.c, de = m.s - now; if (trip < best || offset < de - 8 || offset > de + trip + 8) { best = trip; offset = de + trip / 2; } return; } // o si el celular movió su reloj: la hora guardada ya es imposible
      if (m.t === "v") return ligero?.(m.d);
      if (m.t !== "s") return;
      if (lugar && m.me < 0) { over = true; mine.close(); return aviso(prueba ? "viejo" : "sin-lugar"); } // ese lugar ya tiene otra llave
      if (best === Infinity) offset = m.now - now; seen = true; const antes = duerme; duerme = Boolean(m.duerme && (m.pausedAt || !["starting", "playing"].includes(m.status))); if (antes && !duerme) afina(); acuesta(m.lado === true); estado(sinHost(m)); // mientras no se juega, la sala duerme: solo le dice «sigo aquí»
      if (m.status === "cancelled" && lugar && !prueba) setTimeout(regresa, 4000); // si la vuelve a llamar, ahí entra solo
    };
    mine.onclose = (e) => {
      if (mine !== ws || over) return; if (CIERRES[e.code]) { over = true; if (e.code === 4003) espera(); if (e.code === 4001) document.addEventListener("visibilitychange", () => document.hidden || location.reload()); return aviso(CIERRES[e.code]); } // «movido»: si vuelve a ver esta pestaña, sigue aquí
      if (seen && e.code === 1000) { over = true; return; } // la mesa ya cerró: lo que se vio, se queda
      if (!seen && tries > 4) return void hay().then((ok) => { if (!ok) { tries = 3; return setTimeout(open, 2000); } over = true; aviso(lugar && !prueba ? "sin-lugar" : "no-existe"); }); // ¿no existe, o es su internet?
      aviso("sin-internet"); setTimeout(() => mine === ws && open(), Math.min(4000, 400 * 1.6 ** tries++));
    };
  };
  open(); setInterval(viva, 3000);
  addEventListener("online", () => !over && ws.readyState > 1 && open()); // volvió la señal: no espera su turno
  // Al volver a la pestaña el celular ya había cerrado la conexión sin avisar.
  document.addEventListener("visibilitychange", () => { if (!document.hidden && !over && ws.readyState > 1) open(); else viva(); });
  // Al salirse avisa de una vez (el navegador tarda en soltar la conexión); si regresa con «atrás», vuelve a entrar.
  addEventListener("pagehide", () => { over = true; ws?.close(); });
  addEventListener("pageshow", (e) => e.persisted && location.reload());
  return { jugada, camara, ahora: () => Date.now() + offset, salir: () => { over = true; ws?.close(); } };
}

/**
 * El juego abierto adentro de «La ruta del Grand Line» (../ruta/ruta.js): la conexión es la del tablero y este juego solo habla con esa página, que le pasa la partida como si fuera una mesa.
 * Va en texto: cada página tiene su propia copia y ninguna le cambia nada a la otra. Al terminar no se queda su podio: la clase `tablero` quita «Volver a Ohara», porque sigue el tablero.
 */
function desdeElTablero({ estado, ligero }) {
  const T = parent.oharaTablero; document.documentElement.classList.add("tablero"); const css = document.createElement("style"); css.textContent = "html.tablero :is(#panel .main,#panel a,#back,#voltea,#chat){display:none!important}"; document.head.append(css);
  T.entra((texto) => { const m = JSON.parse(texto); m.t === "v" ? ligero?.(m.d) : estado(m); });
  return { jugada: (d) => T.jugada(JSON.stringify(d)), camara: () => {}, ahora: () => T.ahora(), salir: () => {} };
}
