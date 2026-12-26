"use client";

import { useCallback, useEffect, useState } from "react";
import { BellRing } from "lucide-react";
import { useI18n } from "@/components/i18n/I18nProvider";
import { Button } from "@/components/oh";
import { usePush } from "@/lib/push/pushStore";

/** Liga este teléfono a quien va a jugar (con su cuenta o con su código). `code: null` sin cuenta = lo desliga. */
export async function followTurnHere(code: string | null) {
  if (!("serviceWorker" in navigator)) return false;
  const reg = await navigator.serviceWorker.getRegistration();
  const endpoint = (await reg?.pushManager?.getSubscription())?.endpoint;
  if (!endpoint) return false;
  const res = await fetch("/api/juegos/avisar", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ code, endpoint }) });
  return res.ok && ((await res.json()) as { ok: boolean }).ok;
}

/** En la fila: «Avísame cuando me toque». Solo pide lo del juego: las novedades siguen siendo aparte, en su perfil. */
export function TurnAlert({ code }: { code: string | null }) {
  const { tx } = useI18n();
  const { support, subscribed, busy, error, enable } = usePush();
  const [on, setOn] = useState(false);
  const follow = useCallback(() => followTurnHere(code).then(setOn, () => setOn(false)), [code]);
  useEffect(() => {
    if (support === "ready" && subscribed) void follow();
  }, [support, subscribed, follow]);

  if (support !== "ready") return null;
  if (on)
    return (
      <p className="flex items-center gap-2 text-[15px] font-medium text-oh-ink">
        <BellRing className="h-4 w-4 text-oh-gold-ink" aria-hidden />
        {tx("Te llega una notificación cuando te toque.", "You’ll get a notification when it’s your turn.")}
      </p>
    );
  if (subscribed) return null; // ligándose
  return (
    <div className="flex flex-col gap-1.5">
      <Button variant="secondary" className="h-12" disabled={busy} onClick={() => void enable([])}>
        <BellRing className="mr-2 h-5 w-5" aria-hidden />
        {tx("Avísame cuando me toque", "Notify me when it’s my turn")}
      </Button>
      {error ? <p className="text-sm font-medium text-oh-live">{tx("No se pudo activar. Intenta otra vez.", "Couldn’t turn it on. Try again.")}</p> : null}
    </div>
  );
}
