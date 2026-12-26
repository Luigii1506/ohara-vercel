"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Check, Copy } from "lucide-react";
import { useI18n } from "@/components/i18n/I18nProvider";
import { useLobby } from "@/components/juegos/useLobby";
import { Button, Skeleton } from "@/components/oh";
import type { Door } from "@/lib/chests/door";
import { DOOR_COMMAND } from "@/lib/chests/rules";

/**
 * Entrar escribiendo en el chat del live (lib/chests/door.ts): el teléfono enseña un número, la persona escribe «!jugar 4821» en
 * Palmstreet y esta página entra sola como ella. El número es de este teléfono y se renueva solo mientras se ve.
 */
const KEY = "ohara-juego-puerta";
const savedKey = () => {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null;
  }
};
const saveKey = (key: string | null) => {
  try {
    if (key) localStorage.setItem(KEY, key);
    else localStorage.removeItem(KEY);
  } catch {
    // Navegación privada: vive lo que dure la página.
  }
};
/** «¿No eres tú?»: este teléfono ya no entra como la persona de antes. */
export const forgetDoor = () => saveKey(null);

export function ChatDoor({ onEnter }: { /** Ya se sabe quién es. */ onEnter: (code: string) => Promise<void> }) {
  const { tx } = useI18n();
  const [door, setDoor] = useState<Extract<Door, { state: "waiting" }> | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const key = useRef<string | null>(null);
  const asking = useRef(false);
  const enter = useRef(onEnter);
  enter.current = onEnter;

  const ask = useCallback(async () => {
    if (asking.current) return; // dos a la vez pedirían dos números
    asking.current = true;
    try {
      key.current ??= savedKey();
      const res = await fetch("/api/juegos/numero", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ key: key.current }) });
      if (!res.ok) throw new Error();
      const next = (await res.json()) as Door;
      if (next.state === "in") {
        await enter.current(next.code);
        key.current = null;
        saveKey(null);
        return;
      }
      key.current = next.key;
      saveKey(next.key);
      setDoor(next);
      setError(null);
    } catch (e) {
      setError(e instanceof Error && e.message ? e.message : tx("No cargó tu número. Revisa tu internet.", "Your number didn’t load. Check your connection."));
    } finally {
      asking.current = false;
    }
  }, [tx]);
  useEffect(() => {
    void ask();
  }, [ask]);
  // Se entera al instante de que lo escribió; cada rato vuelve a preguntar, y ahí se renueva el que ya venció.
  useLobby(true, ask);

  const line = door ? `${DOOR_COMMAND} ${door.number}` : "";
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(line);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Sin permiso para copiar: el número está a la vista.
    }
  };
  return (
    <section className="flex flex-col gap-3" aria-labelledby="entrar-chat">
      <div className="flex flex-col gap-1">
        <h2 id="entrar-chat" className="font-oh-display text-xl text-oh-heading">
          {tx("Entra desde el chat", "Get in from the chat")}
        </h2>
        <p className="text-[15px] text-oh-subtle">{tx("¿Compraste en el live? Escribe esto en el chat de Palmstreet y deja esta página abierta: entra sola.", "Bought in the live? Type this in the Palmstreet chat and keep this page open: you’ll get in on your own.")}</p>
      </div>
      {door ? (
        <div className="flex items-center gap-2 rounded-oh-card border border-oh-gold/45 bg-oh-gold-soft p-2 pl-4">
          <span className="min-w-0 flex-1 select-all whitespace-nowrap font-oh-display text-[26px] tabular-nums leading-tight text-oh-heading">{line}</span>
          <Button variant="secondary" className="h-12 shrink-0" onClick={() => void copy()}>
            {copied ? <Check className="mr-1.5 h-4 w-4" aria-hidden /> : <Copy className="mr-1.5 h-4 w-4" aria-hidden />}
            {copied ? tx("Copiado", "Copied") : tx("Copiar", "Copy")}
          </Button>
        </div>
      ) : error ? null : (
        <Skeleton className="h-[66px] w-full rounded-oh-card" />
      )}
      <div aria-live="polite" className="flex flex-col gap-2 empty:hidden">
        {error ? (
          <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm font-medium text-oh-live">
            {error}
            <button type="button" className="underline underline-offset-4" onClick={() => void ask()}>
              {tx("Intentar otra vez", "Try again")}
            </button>
          </p>
        ) : null}
        {door?.tried ? (
          <p className="text-[15px] font-medium text-oh-ink">
            {tx(`@${door.tried} todavía no tiene ficha. Cuando compres, escríbelo otra vez.`, `@${door.tried} doesn’t have a token yet. Type it again after you buy.`)}
          </p>
        ) : null}
      </div>
      <p className="text-[13px] text-oh-subtle">{tx("Este número es solo de tu teléfono: no escribas el de otra persona.", "This number is only for your phone: don’t type someone else’s.")}</p>
    </section>
  );
}
