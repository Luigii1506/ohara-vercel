/**
 * ohara-juegos — las mesas de los juegos de Ohara chan (dueño 2026-12-25). Aparte de ohara-live-worker para que un error de
 * los juegos nunca toque el overlay del stream.
 *
 * Postgres (Ohara) sabe QUIÉN juega, con qué ficha y qué se gana. La sala solo lleva la partida: cada juego es un módulo de
 * reglas (GAMES) que también usa el teléfono. La sala le avisa a Ohara cuando empieza (se usan las fichas) y cuando
 * termina (lugares), y no suelta el resultado hasta que Ohara contesta que ya lo guardó.
 *
 *   PUT  /mesa/:key          { id, game, seats: [{ k, name, avatar, color, bot? }], seed, hook, options, auto }  arma la mesa o cambia lugares;
 *                            `bot` = ahí juega una computadora, aquí mismo (computadoras.ts): siempre está
 *   POST /mesa/:key/stakes   lo que se gana (Berries por lugar y premios): solo para enseñarlo
 *   POST /mesa/:key/start    { options, auto } empezar con los que ya entraron (mínimo del juego); el dueño manda cuándo, salvo `auto`
 *   POST /mesa/:key/pause    todo se queda quieto · /resume sigue (cuenta 3, 2, 1)
 *   POST /mesa/:key/end      se termina a medias, sin ganador (Ohara regresa las fichas)
 *   POST /mesa/:key/free     { k } suelta un lugar: sale el teléfono que lo tenía y entra el primero que abra el link
 *   POST /mesa/:key/cancel   se quita una mesa que no ha empezado
 *   GET  /mesa/:key          quién está, en qué va                       (todas estas: Authorization: Bearer <secreto>)
 *   GET  /mesa/:key/ws?t=…   WebSocket del jugador o de quien solo mira. t = <datos>.<HMAC>, lo firma lib/chests/room.ts;
 *                            d = qué teléfono es. Un teléfono a la vez por lugar: si en otro sigue abierto, el nuevo recibe el cierre 4003;
 *                            si ya no está, entra
 *   GET  /lobby/ws?t=…      WebSocket de quien está en la sala de juegos: «algo cambió, vuelve a preguntar» (sin datos). t dice quién es (lo firma
 *                            lib/chests/room.ts); sin él solo oye. Manda «p» cada 8 s: así se sabe que sigue ahí
 *   GET  /lobby              { here: [clientes], away: [se salieron hace menos de 3 minutos] } (Bearer)
 *   POST /lobby              { hook, sig } Ohara avisa que algo cambió; si `sig` es la misma de antes no molesta a nadie (Bearer)
 *   POST /lobby/fuera        { c, d } saca los teléfonos de esa persona, menos `d` (Bearer)
 *   /vivo/…                  el chat del live y la voz de Ohara para quien está en /juegos o jugando: ver vivo.ts
 *
 * Mensajes: teléfono → { t: "m", d } jugada · { t: "p", c } reloj · { t: "o", o } (solo quien mira) ver
 * lo mismo que la persona de esa llave firmada (null = lo de siempre).   Sala → { t: "s", … } todo lo que se ve ·
 * { t: "v", d } solo el pedacito que cambió (juegos donde la gente camina: `ligero`) · { t: "p", c, s }. Un «p» suelto se contesta solo, sin
 * despertar a la sala: es lo que manda el teléfono mientras no se juega.
 *
 * Mientras se juega, la partida vive en la memoria de la sala y su reloj también (dueño 2026-12-29: «lo mejor para tener una mejor experiencia»):
 * cada cosa que se guarda detiene un momento los avisos a los teléfonos, así que solo se guarda una foto cada 10 segundos. Si Cloudflare reinicia
 * la sala, sigue desde la última foto como después de una pausa. Cuando nadie juega, la sala duerme con todos conectados.
 */
import * as dice from "../../public/juegos/dice/dice-reglas.js";
import * as lluvia from "../../public/juegos/lluvia/lluvia-reglas.js";
import * as haki from "../../public/juegos/haki/haki-reglas.js";
import * as domino from "../../public/juegos/domino/domino-reglas.js";
import * as cuerda from "../../public/juegos/cuerda/cuerda-reglas.js";
import * as coliseo from "../../public/juegos/coliseo/coliseo-reglas.js";
import * as espadas from "../../public/juegos/espadas/espadas-reglas.js";
import * as devuelvela from "../../public/juegos/devuelvela/devuelvela-reglas.js";
import * as manotas from "../../public/juegos/manotas/manotas-reglas.js";
import * as boxeo from "../../public/juegos/boxeo/boxeo-reglas.js";
import * as patadas from "../../public/juegos/patadas/patadas-reglas.js";
import * as sogeking from "../../public/juegos/sogeking/sogeking-reglas.js";
import * as corte from "../../public/juegos/corte/corte-reglas.js";
import * as futbol from "../../public/juegos/futbol/futbol-reglas.js";
import * as jala from "../../public/juegos/jala/jala-reglas.js";
import * as carta from "../../public/juegos/carta/carta-reglas.js";
import * as mantra from "../../public/juegos/mantra/mantra-reglas.js";
import * as bombas from "../../public/juegos/bombas/bombas-reglas.js";
import * as kaido from "../../public/juegos/kaido/kaido-reglas.js";
import * as caceria from "../../public/juegos/caceria/caceria-reglas.js";
import * as saqueo from "../../public/juegos/saqueo/saqueo-reglas.js";
import * as foto from "../../public/juegos/foto/foto-reglas.js";
import * as hancock from "../../public/juegos/hancock/hancock-reglas.js";
import * as mueca from "../../public/juegos/mueca/mueca-reglas.js";
import * as nieve from "../../public/juegos/nieve/nieve-reglas.js";
import * as colores from "../../public/juegos/colores/colores-reglas.js";
import * as plaga from "../../public/juegos/plaga/plaga-reglas.js";
import * as crocodile from "../../public/juegos/crocodile/crocodile-reglas.js";
import * as estampida from "../../public/juegos/estampida/estampida-reglas.js";
import * as libro from "../../public/juegos/libro/libro-reglas.js";
import * as castillo from "../../public/juegos/castillo/castillo-reglas.js";
import * as banquete from "../../public/juegos/banquete/banquete-reglas.js";
import * as pajaros from "../../public/juegos/pajaros/pajaros-reglas.js";
import * as bandera from "../../public/juegos/bandera/bandera-reglas.js";
import * as buggy from "../../public/juegos/buggy/buggy-reglas.js";
import * as jaula from "../../public/juegos/jaula/jaula-reglas.js";
import * as sumo from "../../public/juegos/sumo/sumo-reglas.js";
// @ts-ignore
import * as pica from "../../public/juegos/pica/pica-reglas.js";
import * as bigmom from "../../public/juegos/bigmom/bigmom-reglas.js";
import * as memorama from "../../public/juegos/memorama/memorama-reglas.js";
import * as hielo from "../../public/juegos/hielo/hielo-reglas.js";
import * as impel from "../../public/juegos/impel/impel-reglas.js";
import * as katakuri from "../../public/juegos/katakuri/katakuri-reglas.js";
import * as puertas from "../../public/juegos/puertas/puertas-reglas.js";
import * as marineford from "../../public/juegos/marineford/marineford-reglas.js";
import * as nervioso from "../../public/juegos/nervioso/nervioso-reglas.js";
import * as wavers from "../../public/juegos/wavers/wavers-reglas.js";
import * as poker from "../../public/juegos/poker/poker-reglas.js";
import * as ocho from "../../public/juegos/ocho/ocho-reglas.js";
import * as dressrosa from "../../public/juegos/dressrosa/dressrosa-reglas.js";
import * as kizaru from "../../public/juegos/kizaru/kizaru-reglas.js";
import * as banaro from "../../public/juegos/banaro/banaro-reglas.js";
import * as puente from "../../public/juegos/puente/puente-reglas.js";
import * as imu from "../../public/juegos/imu/imu-reglas.js";
import { conJuegos } from "../../public/juegos/ruta/ruta-reglas.js";
import { conSacrificio } from "../../public/juegos/motor/sacrificio-reglas.js";
import { COMPUTADORAS, type Paso } from "./computadoras";
import { EnVivo, type VivoEnv } from "./vivo";
export { EnVivo };

export interface Env extends VivoEnv {
  MESA: DurableObjectNamespace;
  LOBBY: DurableObjectNamespace;
  VIVO: DurableObjectNamespace;
  JUEGOS_SECRET: string;
}

/** `out` = ya había entrado, pero no estuvo ni un momento de la partida: Ohara le regresa su ficha. */
type Place = { seat: number; place: number; score: number; out?: true };
/** Lo que cumple cada juego. `state` es JSON puro: si la sala se reinicia, sigue donde iba. */
interface Rules {
  MIN: number;
  MAX: number;
  create(count: number, seed: number, now: number, options?: unknown): any;
  wakeAt(state: any): number | null;
  move(state: any, seat: number, data: any, now: number): boolean;
  advance(state: any, now: number): void;
  resume(state: any, now: number, pausedAt: number): void;
  view(state: any): unknown;
  /** De una jugada que no cambia nada más (solo caminó): el pedacito que basta mandar. null = se manda todo. */
  ligero?(state: any, seat: number, data: any): unknown;
  /** Juegos con secretos («La luz de Imu»): lo que le toca ver a ese lugar (−1 = quien solo mira y OBS; −2 = OBS con la llave que ve todo). Sin esto, todos ven lo mismo. */
  para?(view: any, seat: number): unknown;
  /** ¿Ese pedacito le llega a ese lugar? */
  toca?(state: any, bit: unknown, seat: number): boolean;
  places(state: any): Place[] | null;
  /** Cómo jugó cada lugar, solo para Ohara (nunca sale a los teléfonos): lo guarda para revisar trampas. */
  registro?(state: any): unknown[] | null;
  /** Quién se sacrificó y a quién se llevó, [lugar, lugar, hora] por cada uno: Ohara lleva el récord. */
  sacrificios?(state: any): [number, number, number][];
  /** Lugares que maneja la sala además de las computadoras de la mesa («Carrera de wavers»: los que llenan la carrera y los de quien no llegó). */
  relleno?(state: any): number[];
  /** Lo que el teléfono necesita armar desde que espera (qué pistas tocaron). */
  previo?(options: unknown, seed: number): unknown;
}
/** Todos con el sacrificio encima (motor/sacrificio-reglas.js): lo mismo que hace cada teléfono. */
const mesa = (game: unknown) => conSacrificio(game) as unknown as Rules;
const GAMES: Record<string, Rules> = { dice: mesa(dice), lluvia: mesa(lluvia), haki: mesa(haki), domino: mesa(domino), cuerda: mesa(cuerda), carta: mesa(carta), mantra: mesa(mantra), bombas: mesa(bombas), puente: mesa(puente), kaido: mesa(kaido), caceria: mesa(caceria), saqueo: mesa(saqueo), foto: mesa(foto), colores: mesa(colores), plaga: mesa(plaga), crocodile: mesa(crocodile), estampida: mesa(estampida), libro: mesa(libro), castillo: mesa(castillo), banquete: mesa(banquete), pajaros: mesa(pajaros), bandera: mesa(bandera), buggy: mesa(buggy), jaula: mesa(jaula), sumo: mesa(sumo), pica: mesa(pica), bigmom: mesa(bigmom), hielo: mesa(hielo), impel: mesa(impel), katakuri: mesa(katakuri), puertas: mesa(puertas), coliseo: coliseo as unknown as Rules, espadas: espadas as unknown as Rules, devuelvela: devuelvela as unknown as Rules, manotas: manotas as unknown as Rules, boxeo: boxeo as unknown as Rules, patadas: patadas as unknown as Rules, sogeking: sogeking as unknown as Rules, corte: corte as unknown as Rules, futbol: futbol as unknown as Rules, jala: jala as unknown as Rules, hancock: hancock as unknown as Rules, nieve: nieve as unknown as Rules, mueca: mueca as unknown as Rules, imu: imu as unknown as Rules, kizaru: kizaru as unknown as Rules, banaro: banaro as unknown as Rules, dressrosa: dressrosa as unknown as Rules, wavers: wavers as unknown as Rules, poker: poker as unknown as Rules, ocho: ocho as unknown as Rules, nervioso: nervioso as unknown as Rules, marineford: marineford as unknown as Rules, memorama: memorama as unknown as Rules }; // los de 1 contra 1, el de parejas, «La mirada de Hancock», «Guerra de nieve», «La cara de Mr. 2», «La luz de Imu», «Kizaru dispara», «Escondidos en Dressrosa», el póker el memorama de Pudding y «El Nervioso de Hawkins» (toda la pantalla es su botón) van sin sacrificio
// El tablero: adentro de él corre uno de los demás juegos en cada ronda.
GAMES.ruta = conJuegos(GAMES) as unknown as Rules;

type Seat = { k: string; name: string; avatar: string | null; color: number; /** Juega una computadora. */ bot?: true };
type Status = "waiting" | "starting" | "playing" | "done" | "cancelled";
type Room = {
  /** Lo que se gana, tal cual lo mandó Ohara; la sala no lo usa. */
  stakes: unknown;
  /** Dificultad, corazones…: solo lo entiende el juego. */
  options?: unknown;
  /** Empieza sola cuando ya entraron todos. */
  auto?: boolean;
  /** En pausa desde esta hora: los relojes de todos se quedan ahí. */
  pausedAt?: number | null;
  id: number;
  game: string;
  seats: Seat[];
  seed: number;
  hook: string;
  status: Status;
  places: Place[] | null;
  /** Ohara ya guardó el resultado. */
  saved: boolean;
  tries: number;
  error: string | null;
  /** Qué teléfono tiene cada lugar (llave del lugar → teléfono). Nunca sale de aquí. */
  locks?: Record<string, string>;
  /** Quién ya entró alguna vez a la sala: si se sale un momento, su lugar lo espera aunque la partida empiece. */
  came?: Record<string, true>;
  /** Quién estuvo en la partida. */
  played?: Record<string, true>;
};
/** `at` = la última vez que dijo que sigue ahí (manda su reloj cada 8 s mientras se ve). */
type Who = { k: string; at?: number; /** OBS mirando lo que ve la persona de ese color; TODAS = lo de todos. */ ojo?: number };
/** Lo mismo en lib/chests/room.ts (SEES_ALL) y en las reglas que lo entienden (póker). */
const TODAS = -2;

const MAX_SOCKETS = 60;
const RETRY_MS = 3000;
/** Sin dar señales este rato = ya no lo está viendo, aunque la conexión parezca abierta. */
const AWAY_MS = 20_000;
/** Ya jugando, a quien se le va el internet se le guarda su lugar este rato antes de que otro teléfono pueda entrar con su link. */
const BLIP_MS = 8000;
const FORGET_MS = 2 * 3600_000;
/** Cada cuánto piensan las computadoras. */
const PIENSA_MS = 16;
/** Cada cuánto se guarda la partida: es lo más que se repite si la sala se reinicia. */
const FOTO_MS = 10_000;
/** Si la sala se reinicia y nadie la busca, un despertador guardado la levanta. */
const RESPALDO_MS = 60_000;
/** Después de reiniciarse espera este rato, en pausa, a que se vuelvan a conectar los teléfonos. */
const VUELVEN_MS = 2500;

const json = (body: unknown, status = 200) => Response.json(body, { status });
const sameText = (a: string, b: string) => {
  let diff = a.length ^ b.length;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i % Math.max(1, b.length));
  return diff === 0;
};

async function readToken(token: string, secret: string, use = "mesa"): Promise<{ r: string; k: string; e: number; o?: number; c?: number; d?: string } | null> {
  const [body, sig] = token.split(".");
  if (!body || !sig) return null;
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const mac = new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(`${use}:${body}`)));
  const hex = Array.from(mac, (b) => b.toString(16).padStart(2, "0")).join("");
  if (!sameText(hex, sig)) return null;
  try {
    const data = JSON.parse(atob(body.replace(/-/g, "+").replace(/_/g, "/")));
    return typeof data.e === "number" && data.e > Date.now() ? data : null;
  } catch {
    return null;
  }
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    const [area, key, action] = url.pathname.split("/").filter(Boolean);
    const isSocket = request.headers.get("Upgrade") === "websocket";
    const trusted = Boolean(env.JUEGOS_SECRET) && sameText(request.headers.get("Authorization") ?? "", `Bearer ${env.JUEGOS_SECRET}`);
    if (area === "health") return new Response("OK");
    if (area === "lobby" && (key === "ws" ? isSocket : trusted)) {
      const token = key === "ws" ? await readToken(url.searchParams.get("t") ?? "", env.JUEGOS_SECRET, "sala") : null;
      const headers = new Headers(request.headers);
      headers.set("x-who", String(token?.c ?? ""));
      headers.set("x-door", token?.d ?? "");
      return env.LOBBY.get(env.LOBBY.idFromName("lobby")).fetch(new Request(request, { headers }));
    }
    if (area === "vivo" && key) {
      const stub = env.VIVO.get(env.VIVO.idFromName("vivo"));
      if (key !== "ws") return trusted && request.method === "POST" ? stub.fetch(request) : new Response("Forbidden", { status: 403 });
      if (!isSocket) return new Response("Expected WebSocket", { status: 426 });
      const token = url.searchParams.get("t");
      if (token && !(await readToken(token, env.JUEGOS_SECRET, "vivo"))) return new Response("Forbidden", { status: 403 });
      const headers = new Headers(request.headers);
      headers.set("x-pub", token ? "1" : "");
      return stub.fetch(new Request(request.url, { headers }));
    }
    if (area === "mesa" && key) {
      // La mesa nace del lado oeste, junto a quienes juegan. Sin esto nace junto a quien la arma (Ohara en Vercel, costa este) y cada movimiento cruzaba el país dos veces.
      const stub = env.MESA.get(env.MESA.idFromName(key), { locationHint: "wnam" });
      if (action === "ws" && isSocket) {
        const token = await readToken(url.searchParams.get("t") ?? "", env.JUEGOS_SECRET);
        if (!token || token.r !== key) return new Response("Forbidden", { status: 403 });
        const headers = new Headers(request.headers);
        headers.set("x-seat", token.k ?? "");
        // `o` = lo pidió con su cuenta: puede pasarse a otro de sus teléfonos.
        headers.set("x-own", token.o ? "1" : "");
        // La llave de OBS en el póker: desde que entra ve las cartas de todos.
        headers.set("x-todas", !token.k && token.c === TODAS ? "1" : "");
        return stub.fetch(new Request(request.url, { headers }));
      }
      return trusted ? stub.fetch(request) : new Response("Forbidden", { status: 403 });
    }
    return new Response("Not found", { status: 404 });
  },
};

/** Quién es (cliente) y con qué teléfono entró. Sin `c`, solo oye. */
type Guest = { c?: number; d?: string; at: number };
/** Sin mandar «p» este rato ya no lo está viendo (cambió de app o bloqueó el celular). */
const LOBBY_BLIP_MS = 25_000;
/** Y este rato se le guarda su lugar: mucha gente va y viene de la app de Palmstreet. */
const LOBBY_AWAY_MS = 3 * 60_000;

/**
 * La sala de juegos (dueño 2026-12-27: las mesas se llenan «con los primeros que ya están adentro»): sabe quién está y le avisa a Ohara cuando
 * alguien entra o se va. A los teléfonos solo les dice «algo cambió»; cada quien le vuelve a preguntar a Ohara.
 */
export class Lobby {
  constructor(private ctx: DurableObjectState, private env: Env) {
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair("p", "p"));
  }
  private who = (ws: WebSocket) => (ws.deserializeAttachment() as Guest | null) ?? { at: 0 };
  private open = () => this.ctx.getWebSockets().filter((ws) => ws.readyState === WebSocket.OPEN);
  private seenAt = (ws: WebSocket) => Math.max(this.who(ws).at, this.ctx.getWebSocketAutoResponseTimestamp(ws)?.getTime() ?? 0);

  /** Cuándo se vio por última vez a cada quien. */
  private async seen(except?: WebSocket) {
    const last = new Map(Object.entries((await this.ctx.storage.get<Record<string, number>>("gone")) ?? {}).map(([c, at]) => [Number(c), at] as const));
    for (const ws of this.open()) {
      const { c } = this.who(ws);
      if (c && ws !== except) last.set(c, Math.max(last.get(c) ?? 0, this.seenAt(ws)));
    }
    return last;
  }
  private async people() {
    const now = Date.now();
    const all = Array.from(await this.seen());
    return { here: all.filter(([, at]) => now - at < LOBBY_BLIP_MS).map(([c]) => c), away: all.filter(([, at]) => now - at >= LOBBY_BLIP_MS && now - at < LOBBY_AWAY_MS).map(([c]) => c) };
  }
  private async soon(ms: number) {
    const at = Date.now() + ms;
    const set = await this.ctx.storage.getAlarm();
    if (set === null || set > at) await this.ctx.storage.setAlarm(at);
  }

  async fetch(request: Request): Promise<Response> {
    const action = new URL(request.url).pathname.split("/").filter(Boolean)[1];
    if (action === "ws") {
      if (this.ctx.getWebSockets().length > 2000) return new Response("Full", { status: 503 });
      const c = Number(request.headers.get("x-who")) || undefined;
      const pair = new WebSocketPair();
      this.ctx.acceptWebSocket(pair[1]);
      pair[1].serializeAttachment({ c, d: request.headers.get("x-door") || undefined, at: Date.now() } satisfies Guest);
      if (c) await this.soon(700);
      return new Response(null, { status: 101, webSocket: pair[0] });
    }
    if (request.method === "GET") return json(await this.people());
    const body = (await request.json().catch(() => ({}))) as { hook?: string; sig?: string; c?: number; d?: string };
    if (action === "fuera") {
      for (const ws of this.open()) if (this.who(ws).c === body.c && this.who(ws).d !== body.d) ws.close(4005, "out");
      return json({ ok: true });
    }
    if (body.hook && body.hook !== (await this.ctx.storage.get("hook"))) await this.ctx.storage.put("hook", body.hook);
    if (body.sig) {
      if (body.sig === (await this.ctx.storage.get("sig"))) return json({ ok: true, same: true });
      await this.ctx.storage.put("sig", body.sig);
    }
    for (const ws of this.open()) {
      try {
        ws.send("changed");
      } catch {
        // Se fue.
      }
    }
    return json({ ok: true });
  }

  /** Alguien entró, se fue o se le acabó la espera: Ohara acomoda las mesas. */
  async alarm() {
    const now = Date.now();
    const gone = Object.fromEntries(Array.from(await this.seen()).filter(([, at]) => now - at < LOBBY_AWAY_MS));
    await this.ctx.storage.put("gone", gone);
    const next = Math.min(...Object.values(gone).filter((at) => now - at >= LOBBY_BLIP_MS).map((at) => at + LOBBY_AWAY_MS));
    if (Number.isFinite(next)) await this.ctx.storage.setAlarm(Math.max(next, now + 1000));
    const hook = await this.ctx.storage.get<string>("hook");
    if (!hook) return;
    await fetch(hook, { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${this.env.JUEGOS_SECRET}` }, body: JSON.stringify({ op: "gente" }), signal: AbortSignal.timeout(10_000) }).catch(() => null);
  }

  webSocketMessage() {}
  private async left(ws: WebSocket) {
    const { c } = this.who(ws);
    if (!c) return;
    const gone = (await this.ctx.storage.get<Record<string, number>>("gone")) ?? {};
    await this.ctx.storage.put("gone", { ...gone, [c]: Math.max(gone[c] ?? 0, this.seenAt(ws)) });
    await this.soon(LOBBY_BLIP_MS);
  }
  async webSocketClose(ws: WebSocket) {
    ws.close();
    await this.left(ws);
  }
  async webSocketError(ws: WebSocket) {
    await this.left(ws);
  }
}

export class Mesa {
  private room: Room | null = null;
  private state: any = null;
  private pace = new WeakMap<WebSocket, { at: number; n: number }>();
  /** El reloj de la partida y a qué hora está puesto. */
  private reloj: ReturnType<typeof setTimeout> | null = null;
  private despierta: number | null = null;
  /** La próxima foto. */
  private foto: ReturnType<typeof setTimeout> | null = null;
  /** La sala se reinició a media partida: está en pausa mientras vuelven los teléfonos. */
  private volviendo = false;
  /** Cuándo se cerró la última conexión de cada lugar. */
  private gone = new Map<string, number>();
  /** Las computadoras de esta partida y su reloj. */
  private compus: { paso: Paso; reloj: ReturnType<typeof setInterval>; /** Tropezaron: vuelven a pensar a esta hora. */ quietas: number } | null = null;

  constructor(private ctx: DurableObjectState, private env: Env) {
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair("p", "p"));
    ctx.blockConcurrencyWhile(async () => {
      this.room = (await ctx.storage.get<Room>("room")) ?? null;
      let foto = await ctx.storage.get<{ at: number; state: unknown }>("foto");
      // Una mesa guardada antes del 29 de diciembre de 2026: su última jugada, tal cual.
      const antes = this.room && !foto ? await ctx.storage.get("state") : null;
      if (antes) foto = { at: Date.now(), state: antes };
      this.state = foto?.state ?? null;
      if (!foto || this.room?.status !== "playing" || this.room.pausedAt) return;
      // A media partida: nadie pierde por lo que pasó mientras. En pausa desde la foto, y sigue con 3, 2, 1.
      this.volviendo = true;
      this.room.pausedAt = foto.at;
      setTimeout(() => void (this.volviendo && this.pause(false)), VUELVEN_MS);
    });
  }

  private get rules() {
    return GAMES[this.room!.game];
  }
  private keyOf = (ws: WebSocket) => ((ws.deserializeAttachment() as Who | null)?.k ?? "");
  private seatOf = (ws: WebSocket) => {
    const k = this.keyOf(ws);
    return k ? (this.room?.seats.findIndex((s) => s.k === k) ?? -1) : -1;
  };
  /** Lo que le toca ver: lo de su lugar o, en OBS, lo de la persona que escogió el dueño. */
  private miraDe = (ws: WebSocket) => {
    const { k, ojo } = (ws.deserializeAttachment() as Who | null) ?? { k: "" };
    if (!k && ojo === TODAS) return TODAS;
    return !k && ojo !== undefined ? (this.room?.seats.findIndex((s) => s.color === ojo) ?? -1) : this.seatOf(ws);
  };
  private here(except?: WebSocket) {
    const keys = new Set(this.ctx.getWebSockets().filter((ws) => ws !== except && ws.readyState === WebSocket.OPEN).map(this.keyOf));
    return this.room!.seats.map((s) => s.bot === true || keys.has(s.k));
  }
  private save = () => this.ctx.storage.put({ room: this.volviendo ? { ...this.room, pausedAt: null } : this.room, ...(this.state ? { foto: { at: this.room?.pausedAt ?? Date.now(), state: this.state } } : {}) });
  /** Mientras se juega, una foto cada 10 segundos. Nadie espera a que se guarde. */
  private retrata() {
    this.foto ??= setTimeout(() => {
      this.foto = null;
      if (this.room?.status !== "playing" || this.room.pausedAt) return;
      void this.ctx.storage.put("foto", { at: Date.now(), state: this.state }, { allowUnconfirmed: true });
      this.retrata();
    }, FOTO_MS);
  }
  /** Cuándo fue la última vez que ese teléfono dijo que sigue ahí. */
  private seenAt = (ws: WebSocket) => Math.max((ws.deserializeAttachment() as Who | null)?.at ?? 0, this.ctx.getWebSocketAutoResponseTimestamp(ws)?.getTime() ?? 0);

  private summary(except?: WebSocket) {
    const room = this.room!;
    const here = this.here(except);
    return {
      status: room.status,
      game: room.game,
      level: (room.options as { level?: number } | undefined)?.level ?? null, // para armar su mundo desde que esperan, no al empezar
      maldad: (room.options as { maldad?: boolean } | undefined)?.maldad === true, // para decirlo desde que esperan
      vidas: (room.options as { vidas?: number } | undefined)?.vidas,
      mapa: (room.options as { mapa?: number } | undefined)?.mapa, // Dressrosa: de qué tamaño es el pueblo, para practicar en el mismo
      lado: (room.options as { lado?: boolean } | undefined)?.lado === true, // «Siempre de lado»: cómo se ve, también mientras esperan (las reglas no lo usan)
      camaras: (room.options as { camaras?: number } | undefined)?.camaras, // una o dos cámaras para quien mira (a OBS se lo dice el overlay)
      kizarus: (room.options as { kizarus?: number } | undefined)?.kizarus, // Kizaru dispara: cuántos son, para que cada quien practique de su lado
      disparo: (room.options as { disparo?: number } | undefined)?.disparo, // Kizaru dispara: con aviso o al instante, para practicar igual
      justo: (room.options as { siempre?: boolean } | undefined)?.siempre === false, // Los muros de Pica: lo bajo solo se brinca antes de que te agarre, para practicar igual
      previo: this.rules.previo?.(room.options, room.seed),
      error: room.error,
      seats: room.seats.map(({ k, ...seat }, i) => ({ ...seat, here: here[i], taken: Boolean(room.locks?.[k] || room.came?.[k]) })),
      view: this.state ? this.rules.view(this.state) : null,
      places: room.places,
      stakes: room.stakes,
      auto: room.auto === true,
      pausedAt: room.pausedAt ?? null,
      duerme: true, // el teléfono puede mandar «p» suelto mientras no se juega
    };
  }
  private tellAll(except?: WebSocket) {
    if (!this.room) return;
    const all = this.summary(except);
    const { para } = this.rules;
    for (const ws of this.ctx.getWebSockets()) {
      if (ws === except) continue;
      const me = this.seatOf(ws);
      try {
        ws.send(JSON.stringify({ t: "s", now: Date.now(), me, ...all, ...(para && all.view ? { view: para(all.view, this.miraDe(ws)) } : {}) }));
      } catch {
        // Se fue.
      }
    }
  }
  /** Una jugada que no cambia nada más: a todos, solo el pedacito. */
  private tellBit(bit: unknown) {
    const text = JSON.stringify({ t: "v", d: bit });
    const { toca } = this.rules;
    for (const ws of this.ctx.getWebSockets()) {
      if (toca && !toca(this.state, bit, this.miraDe(ws))) continue;
      try {
        ws.send(text);
      } catch {
        // Se fue.
      }
    }
  }

  /** Empiezan a jugar, o de nuevo después de una pausa o de que la sala se reinicie: lo que traían planeado ya no es a esa hora. */
  private despiertaCompus() {
    if (this.compus) clearInterval(this.compus.reloj);
    this.compus = null;
    const room = this.room;
    if (room?.status !== "playing" || room.pausedAt || !this.state) return;
    const lugares = [...new Set([...room.seats.flatMap((s, i) => (s.bot ? [i] : [])), ...(this.rules.relleno?.(this.state) ?? [])])];
    if (lugares.length || this.rules.relleno) this.compus = { paso: COMPUTADORAS[room.game](lugares), reloj: setInterval(() => this.compusJuegan(), PIENSA_MS), quietas: 0 };
  }
  private compusJuegan() {
    if (this.room?.status !== "playing" || this.room.pausedAt || !this.compus) return this.despiertaCompus();
    const now = Date.now();
    if (now < this.compus.quietas) return;
    let camino = false, todo = false;
    try {
      this.compus.paso(this.state, now, (seat, data) => {
        if (!this.rules.move(this.state, seat, data, now)) return false;
        const bit = this.rules.ligero?.(this.state, seat, data);
        if (bit) this.tellBit(bit);
        camino ||= Boolean(bit);
        todo ||= !bit;
        return true;
      });
    } catch (error) {
      // La partida de la gente sigue, y ellas vuelven a empezar de cero en un momento.
      console.error("[computadoras]", this.room.game, error);
      this.despiertaCompus();
      if (this.compus) this.compus.quietas = now + 500;
    }
    if (todo) this.tellAll();
    if (todo || camino) this.schedule();
  }

  async fetch(request: Request): Promise<Response> {
    const action = new URL(request.url).pathname.split("/").filter(Boolean)[2];
    if (action === "ws") return this.join(request);
    const body: any = request.method === "GET" ? null : await request.json().catch(() => null);
    if (request.method === "PUT") return this.setup(body);
    if (!this.room) return json({ error: "Esa mesa no existe." }, 404);
    if (action === "stakes") {
      this.room.stakes = body;
      await this.save();
      this.tellAll();
      return json({ ok: true });
    }
    if (action === "free") {
      const k = String(body?.k ?? "");
      if (this.room.locks) delete this.room.locks[k];
      if (this.room.came) delete this.room.came[k];
      this.gone.delete(k);
      await this.save();
      if (k) for (const ws of this.ctx.getWebSockets()) if (this.keyOf(ws) === k) ws.close(4004, "freed");
      this.tellAll();
      return json({ ok: true });
    }
    if (action === "start") return this.start(true, body);
    if (action === "pause" || action === "resume") return this.pause(action === "pause");
    if (action === "end") {
      if (this.room.status !== "playing") return json({ error: "Esa partida no está en juego." }, 409);
      await this.end();
      return json({ ok: true });
    }
    if (action === "options") {
      // Lo que se eligió en Studio mientras esperan; una partida que ya empezó sigue con lo suyo.
      if (this.room.status === "waiting") {
        this.room.options = body?.options;
        this.room.auto = body?.auto === true;
        await this.save();
        this.tellAll();
        await this.start(false);
      }
      return json({ ok: true });
    }
    if (action === "cancel") {
      if (this.room.status === "playing" || this.room.status === "starting") return json({ error: "La partida ya empezó." }, 409);
      if (this.room.status === "waiting") {
        this.room.status = "cancelled";
        await this.save();
        await this.ctx.storage.setAlarm(Date.now() + FORGET_MS);
        this.tellAll();
      }
      return json({ ok: true });
    }
    // `keys` solo va aquí (lo pide Ohara con su llave): compara los lugares y, si un cambio no llegó, los vuelve a mandar.
    return json({ ...this.summary(), keys: this.room.seats.map((s) => s.k) });
  }

  /** Arma la mesa o le cambia lugares, solo antes de empezar. Puede estar vacía: se va llenando con quien entra a la sala. */
  private async setup(body: any): Promise<Response> {
    const rules = GAMES[body?.game];
    if (!rules || !Array.isArray(body.seats) || body.seats.length > rules.MAX) return json({ error: "Mesa inválida." }, 400);
    if (this.room && this.room.status !== "waiting") return json({ error: "La partida ya empezó." }, 409);
    const keep = <T>(all: Record<string, T> = {}) => Object.fromEntries(Object.entries(all).filter(([k]) => body.seats.some((s: Seat) => s.k === k)));
    this.room = { locks: keep(this.room?.locks), came: keep(this.room?.came), id: body.id, game: body.game, seats: body.seats, seed: body.seed >>> 0, hook: body.hook, stakes: body.stakes ?? null, options: body.options, auto: body.auto === true, status: "waiting", places: null, saved: false, tries: 0, error: null };
    await this.save();
    await this.ctx.storage.setAlarm(Date.now() + FORGET_MS);
    this.tellAll();
    return this.start(false);
  }

  private async join(request: Request): Promise<Response> {
    if (!this.room) return new Response("Not found", { status: 404 });
    const k = request.headers.get("x-seat") ?? "";
    const sockets = this.ctx.getWebSockets();
    // El tope es para quien solo mira: a un jugador nunca se le niega la entrada por eso.
    if (!this.room.seats.some((s) => s.k === k) && sockets.length >= MAX_SOCKETS) return new Response("Full", { status: 503 });
    // Un link, UN teléfono a la vez (dueño 2026-12-26), pero salirse y volver, también desde otro navegador, nunca deja a nadie fuera
    // (mismo día: «quiero tener eso súper blindado»): basta que en el de antes ya no esté abierto. Con su cuenta se pasa de una vez.
    const phone = (new URL(request.url).searchParams.get("d") ?? "").slice(0, 40);
    const holder = k ? this.room.locks?.[k] : undefined;
    const inUse = sockets.some((ws) => this.keyOf(ws) === k && ws.readyState === WebSocket.OPEN && Date.now() - this.seenAt(ws) < AWAY_MS);
    const blip = this.room.status === "playing" && Date.now() - (this.gone.get(k) ?? 0) < BLIP_MS;
    if (holder && holder !== phone && !request.headers.get("x-own") && (inUse || blip)) {
      const no = new WebSocketPair();
      no[1].accept();
      no[1].close(4003, "taken");
      return new Response(null, { status: 101, webSocket: no[0] });
    }
    if (this.room.seats.some((s) => s.k === k)) {
      const room = this.room, late = room.status === "playing" && !room.played?.[k];
      if ((phone && holder !== phone) || !room.came?.[k] || late) {
        if (phone) room.locks = { ...room.locks, [k]: phone };
        room.came = { ...room.came, [k]: true };
        if (late) room.played = { ...room.played, [k]: true };
        await this.save();
      }
      // Mientras alguien siga entrando, la sala de espera no caduca.
      if (room.status === "waiting") await this.ctx.storage.setAlarm(Date.now() + FORGET_MS);
    }
    // El mismo teléfono en otra pestaña (o su cuenta en otro teléfono): manda la nueva.
    if (k) for (const ws of sockets) if (this.keyOf(ws) === k) ws.close(4001, "moved");
    const pair = new WebSocketPair();
    this.ctx.acceptWebSocket(pair[1]);
    pair[1].serializeAttachment({ k, at: Date.now(), ...(!k && request.headers.get("x-todas") ? { ojo: TODAS } : {}) } satisfies Who);
    this.tellAll();
    await this.start(false);
    return new Response(null, { status: 101, webSocket: pair[0] });
  }

  /**
   * La empieza el dueño con los que ya entraron, también quien se salió un momento: su lugar lo espera y entra cuando regrese. Sola,
   * únicamente si así lo pidió (`auto`) y están todos.
   */
  private async start(force: boolean, body?: any): Promise<Response> {
    const room = this.room!;
    if (room.status !== "waiting") return json(force ? { error: "La partida ya empezó." } : { ok: true }, force ? 409 : 200);
    const here = this.here();
    const present = room.seats.filter((s, i) => here[i] || room.came?.[s.k]);
    if (!force && (!room.auto || !here.every(Boolean))) return json({ ok: true });
    if (present.length < this.rules.MIN) return json({ error: `Faltan jugadores: se necesitan ${this.rules.MIN}.` }, 409);
    if (!room.seats.some((s, i) => here[i] && !s.bot)) return json({ error: "Todos se salieron un momento. Espera a que regrese alguien." }, 409);
    if (body?.options) room.options = body.options;
    room.seats = present;
    room.status = "starting";
    room.error = null;
    room.tries = 0;
    await this.save();
    this.tellAll();
    await this.begin();
    return room.error ? json({ error: room.error }, 409) : json({ ok: true });
  }

  /** Ohara usa las fichas. Repetir el aviso no hace nada dos veces. */
  private async begin() {
    const room = this.room!;
    await this.ctx.storage.setAlarm(Date.now() + RETRY_MS * 2);
    const answer = await this.callHome({ op: "begin", id: room.id, seats: room.seats.map((s) => s.k) });
    if (room.status !== "starting") return;
    if (answer.ok) {
      room.status = "playing";
      const here = this.here();
      room.played = Object.fromEntries(room.seats.flatMap((s, i) => (here[i] ? [[s.k, true as const]] : [])));
      // `lugares` = el lugar que cada quien tenía en la mesa: en los de parejas dice con quién va.
      this.state = this.rules.create(room.seats.length, room.seed, Date.now(), { ...(room.options as object | undefined), lugares: room.seats.map((s) => s.color) });
      await this.save();
      await this.ctx.storage.setAlarm(Date.now() + RESPALDO_MS);
      this.schedule();
      this.despiertaCompus();
    } else if (answer.final || ++room.tries >= 4) {
      room.status = "waiting";
      room.error = answer.error ?? "No se pudo empezar. Intenta otra vez.";
      await this.save();
      await this.ctx.storage.setAlarm(Date.now() + FORGET_MS);
    }
    this.tellAll();
  }

  private async pause(stop: boolean): Promise<Response> {
    const room = this.room!;
    if (room.status !== "playing") return json({ error: "Esa partida no está en juego." }, 409);
    if (stop === Boolean(room.pausedAt) && !this.volviendo) return json({ ok: true });
    this.volviendo = false;
    const now = Date.now();
    if (stop) room.pausedAt ??= now;
    else {
      this.rules.resume(this.state, now, room.pausedAt!);
      room.pausedAt = null;
    }
    this.schedule();
    await this.save();
    await this.ctx.storage.setAlarm(now + (stop ? FORGET_MS : RESPALDO_MS));
    this.despiertaCompus();
    this.tellAll();
    return json({ ok: true });
  }

  private async end() {
    this.room!.status = "cancelled";
    this.schedule();
    await this.save();
    await this.ctx.storage.setAlarm(Date.now() + FORGET_MS);
    this.tellAll();
  }

  private async callHome(body: unknown): Promise<{ ok: boolean; final?: boolean; error?: string }> {
    try {
      const res = await fetch(this.room!.hook, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${this.env.JUEGOS_SECRET}` },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(10_000),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      return { ok: res.ok, final: res.status === 409, error: data.error };
    } catch {
      return { ok: false };
    }
  }

  /** Pone el reloj a la hora en que toca lo siguiente. Va en memoria: puntual y sin escribir nada. Sin partida en juego, lo quita. */
  private schedule() {
    const plays = this.room?.status === "playing" && !this.room.pausedAt && this.state;
    if (plays) this.retrata();
    // Sin siguiente hora, la última jugada la terminó: falta contar los lugares.
    const at = plays ? (this.rules.wakeAt(this.state) ?? 0) : null;
    if (at === this.despierta) return;
    clearTimeout(this.reloj);
    this.despierta = at;
    if (at !== null) this.reloj = setTimeout(() => void this.tic(), Math.min(RESPALDO_MS, Math.max(1, at - Date.now())));
  }
  /** Lo que pasa solo, a su hora. */
  private async tic() {
    this.despierta = null;
    const room = this.room;
    if (room?.status !== "playing" || room.pausedAt) return;
    const now = Date.now();
    let news = false;
    for (let i = 0; i < 50; i++) {
      const at = this.rules.wakeAt(this.state);
      if (at === null || at > now) break;
      this.rules.advance(this.state, now);
      news = true;
    }
    const places = this.rules.places(this.state);
    if (places) {
      room.places = places.map((p) => (room.played?.[room.seats[p.seat].k] ? p : { ...p, out: true as const }));
      room.status = "done";
      this.despiertaCompus();
      await this.save();
      this.tellAll();
      return this.ctx.storage.setAlarm(Date.now()); // a avisarle a Ohara, con sus reintentos
    }
    if (news) this.tellAll();
    if (this.rules.wakeAt(this.state) !== null) this.schedule();
  }

  async alarm() {
    const room = this.room;
    if (!room) return;
    if (room.status === "starting") return this.begin();
    if (room.status === "playing") {
      // La pausa se olvida a su hora: que el de respaldo suene justo al pausar no termina la partida.
      const olvidada = room.pausedAt && !this.volviendo ? room.pausedAt + FORGET_MS : null;
      if (olvidada !== null && olvidada <= Date.now()) return this.end(); // Ohara regresa las fichas al verla
      this.schedule();
      return this.ctx.storage.setAlarm(olvidada ?? Date.now() + RESPALDO_MS, { allowUnconfirmed: true });
    }
    if (room.status === "done" && !room.saved) {
      const answer = await this.callHome({ op: "finish", id: room.id, seats: room.seats.map((s) => s.k), places: room.places, registro: this.rules.registro?.(this.state) ?? null, sacrificios: this.rules.sacrificios?.(this.state) ?? [] });
      room.saved = answer.ok || answer.final === true;
      room.tries += 1;
      await this.save();
      // Ohara caído: se insiste cada vez más espaciado; el resultado sigue guardado aquí.
      return this.ctx.storage.setAlarm(Date.now() + (room.saved ? FORGET_MS : Math.min(300_000, RETRY_MS * 2 ** Math.min(7, room.tries))));
    }
    // Ya nadie la usa.
    for (const ws of this.ctx.getWebSockets()) ws.close(1000, "closed");
    this.room = this.state = null;
    await this.ctx.storage.deleteAll();
  }

  webSocketMessage(ws: WebSocket, raw: string | ArrayBuffer) {
    if (typeof raw !== "string" || raw.length > 600) return;
    const now = Date.now();
    // Nadie toca 40 veces por segundo.
    const pace = this.pace.get(ws);
    if (!pace || now - pace.at > 1000) this.pace.set(ws, { at: now, n: 1 });
    else if (++pace.n > 40) return;
    let msg: any;
    try {
      msg = JSON.parse(raw);
    } catch {
      return;
    }
    if (msg?.t === "p") {
      ws.serializeAttachment({ ...(ws.deserializeAttachment() as Who), at: now } satisfies Who);
      return ws.send(JSON.stringify({ t: "p", c: msg.c, s: now }));
    }
    if (msg?.t === "o") return void this.mira(ws, msg.o);
    if (msg?.t !== "m" || this.room?.status !== "playing" || this.room.pausedAt) return;
    const seat = this.seatOf(ws);
    if (seat < 0 || !this.rules.move(this.state, seat, msg.d, now)) return;
    const bit = this.rules.ligero?.(this.state, seat, msg.d);
    if (bit) this.tellBit(bit);
    else this.tellAll();
    this.schedule(); // también si solo caminó: por donde va ahora puede pisar algo antes
  }

  /** El dueño escogió a quién sigue OBS en un juego con secretos. La llave la firma Ohara y es de ESTA mesa. */
  private async mira(ws: WebSocket, llave: unknown) {
    if (!this.room || this.keyOf(ws)) return;
    const token = typeof llave === "string" ? await readToken(llave, this.env.JUEGOS_SECRET) : null;
    const ojo = token && this.ctx.id.equals(this.env.MESA.idFromName(token.r)) ? token.c : undefined;
    ws.serializeAttachment({ k: "", at: Date.now(), ojo } satisfies Who);
    this.tellAll();
  }

  webSocketClose(ws: WebSocket) {
    ws.close();
    this.gone.set(this.keyOf(ws), Date.now());
    this.tellAll(ws);
  }
  webSocketError(ws: WebSocket) {
    this.gone.set(this.keyOf(ws), Date.now());
    this.tellAll(ws);
  }
}
