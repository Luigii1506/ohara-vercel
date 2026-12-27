"use client";

import { useEffect, useSyncExternalStore } from "react";

/**
 * El live en la página de juegos: el chat y la voz de Ohara (cloudflare-juegos/src/vivo.ts). UNA conexión por pestaña; vive aquí, fuera de
 * React, para que la voz no se corte al abrir o cerrar un juego.
 *
 * Los teléfonos solo dejan sonar algo después de un toque: `prepara()` va en cualquier toque de la página (deja listo el <audio>, sin sonar)
 * y `oir()` prende la voz. Si aun así el teléfono no deja, queda en «toca» y el siguiente toque la suelta.
 */
export type LiveComment = { id: string; user: string; avatar: string; text: string; platform: "palmstreet" | "tiktok"; at: number };
export type LiveState = {
  /** Conectado al canal. */
  on: boolean;
  chat: LiveComment[];
  /** Ohara tiene el micrófono al aire. */
  voz: boolean;
  /** Está hablando ahorita. */
  habla: boolean;
  /** Cómo va lo de oírlo en ESTE teléfono. */
  oigo: "no" | "conectando" | "si" | "toca";
  /** Quiere oírlo (aunque Ohara todavía no prenda el micrófono). */
  quiero: boolean;
};

const START: LiveState = { on: false, chat: [], voz: false, habla: false, oigo: "no", quiero: false };
const KEEP = 60;
const PREF = "ohara-vivo-voz";
/** Un instante de silencio: tocarlo dentro de un toque deja que el <audio> suene después. */
const SILENCE = "data:audio/wav;base64,UklGRiYAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQIAAACAgA==";

const muted = () => {
  try {
    return localStorage.getItem(PREF) === "0";
  } catch {
    return false;
  }
};
const remember = (on: boolean) => {
  try {
    localStorage.setItem(PREF, on ? "1" : "0");
  } catch {
    // Navegador que no guarda nada.
  }
};
/** Espera a que el navegador junte sus direcciones, sin colgarse. */
export const gathered = (pc: RTCPeerConnection, ms = 1200) =>
  new Promise<void>((done) => {
    if (pc.iceGatheringState === "complete") return done();
    const timer = setTimeout(done, ms);
    pc.addEventListener("icegatheringstatechange", () => {
      if (pc.iceGatheringState !== "complete") return;
      clearTimeout(timer);
      done();
    });
  });
export const RTC: RTCConfiguration = { iceServers: [{ urls: "stun:stun.cloudflare.com:3478" }], bundlePolicy: "max-bundle" };

/** Desde otra página: a /juegos, que abre ese juego adentro. */
export const gameInLive = (href: string) => `/juegos#ir=${encodeURIComponent(href)}`;

let state = START;
const ears = new Set<() => void>();
let users = 0;
let ws: WebSocket | null = null;
let pc: RTCPeerConnection | null = null;
let audio: HTMLAudioElement | null = null;
let ready = false;
/** La sesión de voz que anuncia la sala y la que estoy oyendo. */
let voz: string | null = null;
let mine: string | null = null;
let retry = 0;
let tries = 0;
let pullTimer = 0;
let pullTries = 0;
let pulse = 0;
let heard = 0;

const set = (patch: Partial<LiveState>) => {
  state = { ...state, ...patch };
  ears.forEach((ear) => ear());
};
const say = (body: unknown) => ws?.readyState === WebSocket.OPEN && ws.send(JSON.stringify(body));

function speaker() {
  if (!audio) {
    audio = new Audio();
    audio.setAttribute("playsinline", "");
    audio.hidden = true;
    document.body.append(audio);
  }
  return audio;
}

function hangUp() {
  window.clearTimeout(pullTimer);
  pc?.close();
  pc = null;
  mine = null;
  if (audio?.srcObject) audio.srcObject = null;
}

/** Pide la voz. Si algo no contesta, se vuelve a pedir cada vez más espaciado. */
function pull() {
  hangUp();
  if (!state.quiero || !voz) return set({ oigo: "no" });
  set({ oigo: "conectando" });
  mine = voz;
  say({ t: "oir" });
  again(9000);
}
function again(ms = Math.min(20_000, 1500 * 1.8 ** pullTries)) {
  window.clearTimeout(pullTimer);
  pullTimer = window.setTimeout(() => {
    pullTries += 1;
    pull();
  }, ms);
}

const sounds = () => {
  window.clearTimeout(pullTimer);
  pullTries = 0;
  set({ oigo: "si" });
};
const play = () => speaker().play().then(sounds, () => (window.clearTimeout(pullTimer), set({ oigo: "toca" })));

async function answer(sdp: string) {
  if (!state.quiero) return;
  pc?.close();
  const line = (pc = new RTCPeerConnection(RTC));
  line.ontrack = (event) => {
    speaker().srcObject = new MediaStream([event.track]);
  };
  line.onconnectionstatechange = () => {
    if (line !== pc) return;
    if (line.connectionState === "connected") void play();
    if (line.connectionState === "failed") again();
    // Cambió de red o se le fue un momento: casi siempre regresa solo.
    if (line.connectionState === "disconnected") again(5000);
  };
  try {
    await line.setRemoteDescription({ type: "offer", sdp });
    await line.setLocalDescription(await line.createAnswer());
    await gathered(line);
    if (line === pc) say({ t: "resp", sdp: line.localDescription!.sdp });
  } catch {
    if (line === pc) again();
  }
}

/** Cambió quién está al aire: todos llegan a la vez, cada quien pide en un momento distinto. */
function onVoice(next: string | null) {
  voz = next;
  set({ voz: Boolean(next), ...(next ? {} : { habla: false }) });
  if (!next) {
    hangUp();
    return set({ oigo: "no" });
  }
  if (state.quiero && mine !== next) {
    window.clearTimeout(pullTimer);
    pullTimer = window.setTimeout(pull, Math.random() * 500);
  }
}

function onMessage(raw: string) {
  heard = Date.now();
  if (raw === "p") return;
  const msg = JSON.parse(raw);
  if (msg.t === "hola") {
    set({ on: true, chat: msg.chat, habla: msg.habla });
    // Si la voz seguía sonando mientras se reconectaba el canal, no se toca.
    if (msg.voz && msg.voz === mine && pc?.connectionState === "connected") say({ t: "sigo" });
    else mine = null;
    onVoice(msg.voz);
  }
  if (msg.t === "c") set({ chat: [...state.chat, ...msg.items].slice(-KEEP) });
  if (msg.t === "v") onVoice(msg.voz);
  if (msg.t === "h") set({ habla: msg.on });
  if (msg.t === "of") void answer(msg.sdp);
  if (msg.t === "no") again();
}

async function connect() {
  window.clearTimeout(retry);
  const later = () => {
    if (users) retry = window.setTimeout(connect, Math.min(15_000, 1000 * 1.7 ** tries++));
  };
  try {
    const { url } = (await (await fetch("/api/juegos/sala")).json()) as { url: string | null };
    if (!url || !users || (ws && ws.readyState < 2)) return;
    const line = (ws = new WebSocket(`${url}/vivo/ws`));
    line.onopen = () => {
      tries = 0;
      heard = Date.now();
    };
    line.onmessage = (event) => line === ws && onMessage(event.data);
    line.onclose = () => {
      if (line !== ws) return;
      ws = null;
      set({ on: false });
      later();
    };
  } catch {
    later();
  }
}

/** Un celular que se bloqueó regresa con la conexión muerta sin saberlo. */
function check() {
  if (!ws || ws.readyState !== WebSocket.OPEN) return void (ws ? null : connect());
  if (Date.now() - heard > 70_000) {
    const dead = ws;
    ws = null;
    dead.close();
    return void connect();
  }
  ws.send("p");
}
const seen = () => document.visibilityState === "visible" && check();

export const live = {
  /** En un toque: deja listo el sonido sin que suene nada. */
  prepara() {
    if (state.oigo === "toca") return void play();
    if (ready || muted()) return;
    ready = true;
    const el = speaker();
    if (el.srcObject) return;
    el.src = SILENCE;
    el.play().catch(() => (ready = false));
  },
  /** Prende la voz. `pidio` = tocó el botón; si no (entró a un juego), se respeta a quien la había callado. */
  oir(pidio = false) {
    if (!pidio && muted()) return;
    if (pidio) remember(true);
    live.prepara();
    if (state.quiero && state.oigo !== "no") return;
    // iPhone: que se oiga aunque el teléfono esté en silencio, como un video.
    const session = (navigator as Navigator & { audioSession?: { type: string } }).audioSession;
    if (session) session.type = "playback";
    set({ quiero: true });
    pullTries = 0;
    if (voz) pull();
  },
  callar() {
    remember(false);
    set({ quiero: false, oigo: "no" });
    hangUp();
    say({ t: "callo" });
  },
};

const subscribe = (ear: () => void) => {
  ears.add(ear);
  return () => void ears.delete(ear);
};
export const useLive = () => useSyncExternalStore(subscribe, () => state, () => START);

/** Conecta mientras la página de juegos está abierta con el live al aire. */
export function useLiveChannel(on: boolean) {
  useEffect(() => {
    if (!on) return;
    users += 1;
    void connect();
    pulse = window.setInterval(check, 25_000);
    document.addEventListener("visibilitychange", seen);
    window.addEventListener("online", seen);
    return () => {
      users -= 1;
      window.clearInterval(pulse);
      window.clearTimeout(retry);
      document.removeEventListener("visibilitychange", seen);
      window.removeEventListener("online", seen);
      hangUp();
      const line = ws;
      ws = null;
      line?.close();
      voz = null;
      tries = 0;
      // Si el live parpadea (o sale y vuelve a Juegos), sigue queriendo oírlo.
      set({ ...START, quiero: state.quiero });
    };
  }, [on]);
}
