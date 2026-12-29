"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { chestApi, errorText } from "@/components/juegos/studio/shared";
import { useHostGame } from "@/components/juegos/studio/useHostGame";
import type { SalaBoard } from "@/lib/chests/sala";

type Body = Record<string, unknown>;
/** Lo que se dijo al terminar algo; con `undo` sale «Deshacer» y con `more`, otra cosa que suele seguir. */
export type SalaNotice = { text: string; undo?: Body; more?: { label: string; body: Body; text: string; undo?: Body } } | null;

/** Mientras haya mesas se mira seguido: quién entró y cómo va. */
const BUSY_MS = 1500;
const IDLE_MS = 6000;
const NOTICE_MS = 9000;

/** La sala para Studio. Una sola vez por pantalla: la comparten el panel, sus cajones y la franja de Despacho. */
export function useSalaBoard() {
  const [board, setBoard] = useState<SalaBoard | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<SalaNotice>(null);
  const [busy, setBusy] = useState(false);
  /** Cada cosa que se hace trae cómo quedó: lo que se había preguntado antes ya es viejo. */
  const turn = useRef(0);
  const asking = useRef(false);

  const load = useCallback(async () => {
    if (asking.current) return;
    asking.current = true;
    const mine = turn.current;
    try {
      const { sala } = await chestApi<{ sala: SalaBoard }>();
      if (mine === turn.current) {
        setBoard(sala);
        setError(null);
      }
    } catch (e) {
      if (mine === turn.current) setError(errorText(e));
    } finally {
      asking.current = false;
    }
  }, []);

  const fast = Boolean(board && (board.open || board.playing.length || board.waiting.length || board.test));
  useEffect(() => {
    const again = () => document.visibilityState === "visible" && void load();
    again();
    const timer = window.setInterval(again, fast ? BUSY_MS : IDLE_MS);
    document.addEventListener("visibilitychange", again);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", again);
    };
  }, [load, fast]);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(null), NOTICE_MS);
    return () => window.clearTimeout(timer);
  }, [notice]);

  /** Cómo quedó la sala; null = no se pudo. `done` puede salir de lo que contestó. */
  const act = useCallback(async (body: Body, done: SalaNotice | ((res: Body) => SalaNotice) = null) => {
    setBusy(true);
    turn.current += 1;
    try {
      const res = await chestApi<Body & { sala?: SalaBoard }>("", body);
      const { sala } = res;
      turn.current += 1;
      if (sala) setBoard(sala);
      setError(null);
      setNotice(typeof done === "function" ? done(res) : done);
      return sala ?? true;
    } catch (e) {
      setNotice(null);
      setError(errorText(e));
      return null;
    } finally {
      setBusy(false);
    }
  }, []);

  /** «Yo también juego»: su partida, abierta aquí mismo. */
  const mine = useHostGame(board, act, load, setError);

  return { board, error, setError, notice, setNotice, busy, act, load, mine };
}
export type SalaState = ReturnType<typeof useSalaBoard>;
