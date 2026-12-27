"use client";

import { useRouter } from "next/navigation";
import { useUser } from "@/app/context/UserContext";
import { useI18n } from "@/components/i18n/I18nProvider";
import { ChatDoor } from "@/components/juegos/ChatDoor";
import { CodeForm } from "@/components/juegos/CodeForm";
import { rememberCode } from "@/components/juegos/code";
import { gameInLive, live } from "@/components/juegos/envivo/vivo";
import { Button, ResponsiveModal } from "@/components/oh";
import type { GameNotice } from "@/lib/chests";
import { GAMES, type GameKey } from "@/lib/chests/rules";

/** Lo que abre el ícono de juego de arriba a quien todavía no sabemos quién es: poner su código, entrar desde el chat o con su cuenta. */
export default function GameCodeModal({ game, onClose, onEntered, onLogin }: { game: GameKey; onClose: () => void; onEntered: () => Promise<unknown>; onLogin: () => void }) {
  const { tx, lang } = useI18n();
  const { userId } = useUser();
  const router = useRouter();

  const enter = async (code: string) => {
    const res = await fetch("/api/juegos/turno", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ code, only: true }) });
    if (res.status === 429) throw new Error(tx("Muchos intentos seguidos: espera un minuto.", "Too many tries in a row: wait a minute."));
    if (!res.ok) throw new Error(tx("Algo falló", "Something went wrong"));
    const { notice, codeOk } = (await res.json()) as { notice: GameNotice | null; codeOk: boolean };
    if (!codeOk) throw new Error(tx("Ese código no existe o ya no sirve.", "That code doesn’t exist or no longer works."));
    if (!notice) throw new Error(tx("Esa ficha ya se usó.", "That token was already used."));
    rememberCode(code);
    void onEntered();
    onClose();
    router.push(notice.kind === "queue" ? "/juegos" : gameInLive(notice.href));
  };

  return (
    <ResponsiveModal open onOpenChange={(open) => !open && onClose()} size="sm" title={GAMES[game].name[lang]} description={tx("Hay juego en el live.", "There’s a game in the live.")}>
      <div className="flex flex-col gap-5 pt-1" onClickCapture={live.prepara}>
        <CodeForm onEnter={enter} />
        <div className="flex flex-col border-t border-oh-border pt-4">
          <ChatDoor onEnter={enter} />
        </div>
        {userId ? null : (
          <div className="flex flex-col gap-2 border-t border-oh-border pt-4">
            <p className="text-[15px] text-oh-subtle">{tx("¿Tienes cuenta con tu Palmstreet vinculado? Entra y tu lugar sale solo.", "Have an account with your Palmstreet linked? Sign in and your spot shows up.")}</p>
            <Button
              variant="secondary"
              className="h-12"
              onClick={() => {
                onClose();
                onLogin();
              }}
            >
              {tx("Entrar con mi cuenta", "Sign in")}
            </Button>
          </div>
        )}
      </div>
    </ResponsiveModal>
  );
}
