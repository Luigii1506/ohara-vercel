"use client";

import { useRouter } from "next/navigation";
import { useUser } from "@/app/context/UserContext";
import { useI18n } from "@/components/i18n/I18nProvider";
import { CodeForm } from "@/components/juegos/CodeForm";
import { rememberCode } from "@/components/juegos/code";
import { Button, ResponsiveModal } from "@/components/oh";
import type { GameNotice } from "@/lib/chests";
import { GAMES, type GameKey } from "@/lib/chests/rules";

/** Lo que abre el ícono de juego de arriba a quien todavía no sabemos quién es: poner su código o entrar con su cuenta. */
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
    if (notice.kind !== "queue") return void (window.location.href = notice.href);
    void onEntered();
    onClose();
    router.push("/juegos");
  };

  return (
    <ResponsiveModal open onOpenChange={(open) => !open && onClose()} size="sm" title={GAMES[game].name[lang]} description={tx("Hay juego en el live. Con tu código entras directo a tu lugar.", "There’s a game in the live. Your code takes you straight to your spot.")}>
      <div className="flex flex-col gap-5 pt-1">
        <CodeForm onEnter={enter} />
        {userId ? null : (
          <div className="flex flex-col gap-2 border-t border-oh-border pt-4">
            <p className="text-[15px] text-oh-subtle">{tx("¿Tienes cuenta? Entra y tu lugar sale solo, sin código.", "Have an account? Sign in and your spot shows up, no code needed.")}</p>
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
