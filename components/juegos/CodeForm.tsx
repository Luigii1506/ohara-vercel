"use client";

import { useId, useState, type FormEvent } from "react";
import { Loader2, Play } from "lucide-react";
import { useI18n } from "@/components/i18n/I18nProvider";
import { Button } from "@/components/oh";
import { fieldCls } from "@/components/shop/kit";
import { codeInText, formatCode, normalizeCode } from "@/lib/chests/rules";
import { cn } from "@/lib/utils";

/** Poner el código que mandó Ohara: el mismo en /juegos y en el ícono de juego de arriba. `onEnter` avienta el error que se enseña. */
export function CodeForm({ code = null, wide = false, onEnter }: { code?: string | null; /** A lo ancho de la página: en computadora el texto va a la izquierda y el campo a la derecha. */ wide?: boolean; onEnter: (code: string) => Promise<void> }) {
  const { tx } = useI18n();
  const id = useId();
  const [text, setText] = useState(code ? formatCode(code) : "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const typed = normalizeCode(text);
    if (!typed) return setError(tx("El código tiene 8 letras y números, como ABCD-2345.", "The code has 8 letters and numbers, like ABCD-2345."));
    setBusy(true);
    setError(null);
    try {
      await onEnter(typed);
    } catch (e) {
      setError(e instanceof Error ? e.message : tx("Algo falló", "Something went wrong"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className={cn("flex flex-col gap-3", wide && "md:grid md:grid-cols-[minmax(0,1fr)_minmax(0,420px)] md:items-center md:gap-x-6")}>
      <label htmlFor={id} className="flex flex-col gap-0.5">
        <span className="text-lg font-semibold text-oh-heading">{code ? tx("Tu código ya está puesto", "Your code is ready") : tx("¿Te mandaron un código?", "Did you get a code?")}</span>
        <span className="text-[15px] text-oh-subtle">{tx("Escríbelo y entras directo a tu juego.", "Type it and go straight into your game.")}</span>
      </label>
      <div className="flex gap-2">
        <input
          id={id}
          value={text}
          onChange={(e) => {
            const pasted = e.target.value.length > 12 ? codeInText(e.target.value) : null; // pegó el mensaje completo
            setText(pasted ? formatCode(pasted) : e.target.value.toUpperCase().slice(0, 12));
            setError(null);
          }}
          placeholder="ABCD-2345"
          autoCapitalize="characters"
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? `${id}-error` : undefined}
          className={cn(fieldCls, "h-12 min-w-0 flex-1 text-lg font-semibold tracking-[0.12em]")}
        />
        <Button type="submit" className="h-12 shrink-0 px-5" disabled={busy || !text.trim()}>
          {busy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden /> : <Play className="mr-2 h-4 w-4 fill-current" aria-hidden />}
          {tx("Entrar", "Get in")}
        </Button>
      </div>
      {error ? (
        <p id={`${id}-error`} role="alert" className={cn("text-sm font-medium text-oh-live", wide && "md:col-start-2")}>
          {error}
        </p>
      ) : null}
    </form>
  );
}
