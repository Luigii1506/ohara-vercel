"use client";

import { useEffect, useRef, useState } from "react";
import { RTC, gathered } from "@/components/juegos/envivo/vivo";

/**
 * La voz del dueño en los juegos (dueño 2026-12-26: «que puedan escuchar mi voz del stream» mientras juegan). Manda el MISMO micrófono de
 * «Voz» a la sala (cloudflare-juegos/src/vivo.ts), que lo reparte. Solo durante el live: se revisa cada 15 s y, además, la sala corta la voz
 * en cuanto Palmstreet avisa que terminó. `test` = probarlo sin live (se oye en /juegos#vivo).
 */
export type Aire = {
  state: "off" | "espera" | "conectando" | "aire" | "otra" | "falta" | "falla";
  oyen: number;
  leen: number;
};
const OFF: Aire = { state: "off", oyen: 0, leen: 0 };

export function useAire({ mic, speaking, on, test }: { mic: MediaStreamTrack | null; speaking: boolean; on: boolean; test: boolean }): Aire {
  const [aire, setAire] = useState<Aire>(OFF);
  const talk = useRef<(on: boolean) => void>(() => {});
  const speakingRef = useRef(speaking);
  speakingRef.current = speaking;

  useEffect(() => talk.current(speaking), [speaking]);

  useEffect(() => {
    if (!on || !mic) return setAire(OFF);
    let stopped = false;
    let ws: WebSocket | null = null;
    let pc: RTCPeerConnection | null = null;
    let track: MediaStreamTrack | null = null;
    let timer = 0;
    let tries = 0;
    const patch = (next: Partial<Aire>) => !stopped && setAire((prev) => ({ ...prev, ...next }));
    const close = () => {
      const line = ws;
      ws = null;
      line?.close();
      pc?.close();
      pc = null;
      track?.stop();
      track = null;
    };
    const next = (ms: number) => {
      window.clearTimeout(timer);
      if (!stopped) timer = window.setTimeout(tick, ms);
    };
    const failed = (state: Aire["state"]) => {
      close();
      patch({ state, oyen: 0 });
      next(state === "falta" ? 30_000 : Math.min(20_000, 1500 * 1.7 ** tries++));
    };

    const start = (url: string, token: string) => {
      patch({ state: "conectando" });
      const line = (ws = new WebSocket(`${url}/vivo/ws?t=${encodeURIComponent(token)}`));
      line.onopen = async () => {
        try {
          const peer = (pc = new RTCPeerConnection(RTC));
          track = mic.clone();
          const sender = peer.addTransceiver(track, { direction: "sendonly", sendEncodings: [{ maxBitrate: 40_000 }] });
          peer.onconnectionstatechange = () => {
            if (peer !== pc) return;
            if (peer.connectionState === "connected") {
              tries = 0;
              line.send(JSON.stringify({ t: "aire" }));
              line.send(JSON.stringify({ t: "habla", on: speakingRef.current }));
              patch({ state: "aire" });
            }
            if (peer.connectionState === "failed") failed("falla");
          };
          await peer.setLocalDescription(await peer.createOffer());
          await gathered(peer);
          line.send(JSON.stringify({ t: "pub", sdp: peer.localDescription!.sdp, mid: sender.mid }));
        } catch {
          if (line === ws) failed("falla");
        }
      };
      line.onmessage = (event) => {
        if (event.data === "p" || line !== ws) return;
        const msg = JSON.parse(event.data);
        if (msg.t === "pub") pc?.setRemoteDescription({ type: "answer", sdp: msg.sdp }).catch(() => failed("falla"));
        if (msg.t === "n") patch({ oyen: msg.oyen, leen: msg.leen });
        if (msg.t === "no") failed(/llaves/.test(msg.error) ? "falta" : "falla");
      };
      line.onclose = (event) => {
        if (line !== ws) return;
        close();
        // La prendió en otra pestaña o compu: esa manda, esta no se la pelea.
        if (event.code === 4001) {
          window.clearTimeout(timer);
          return patch({ state: "otra", oyen: 0 });
        }
        if (event.code !== 4002) return failed("falla");
        patch({ state: "espera", oyen: 0 });
        next(15_000);
      };
    };
    talk.current = (value) => ws?.readyState === WebSocket.OPEN && ws.send(JSON.stringify({ t: "habla", on: value }));

    async function tick() {
      try {
        const res = await fetch("/api/admin/live-voice/aire", { cache: "no-store" });
        if (stopped) return;
        if (!res.ok) throw new Error(String(res.status));
        const { url, token, online } = (await res.json()) as { url: string | null; token: string | null; online: boolean };
        if (!url || !token) return failed("falta");
        if (!online && !test) {
          close();
          patch({ state: "espera", oyen: 0, leen: 0 });
        } else if (!ws) start(url, token);
        else if (ws.readyState === WebSocket.OPEN) ws.send("p");
        next(15_000);
      } catch {
        // Un tropiezo de internet no corta la voz que ya va.
        next(5000);
      }
    }
    void tick();
    return () => {
      stopped = true;
      window.clearTimeout(timer);
      talk.current = () => {};
      close();
    };
  }, [mic, on, test]);

  return aire;
}
