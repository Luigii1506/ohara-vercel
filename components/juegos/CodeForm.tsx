"use client";

import { useId, useState, type FormEvent } from "react";
import { Loader2, Play } from "lucide-react";
import { useI18n } from "@/components/i18n/I18nProvider";
import { Button } from "@/components/oh";
import { fieldCls } from "@/components/shop/kit";
import { codeInText, formatCode, normalizeCode } from "@/lib/chests/rules";
import { cn } from "@/lib/utils";

/** Poner el código que mandó Ohara: el mismo en /juegos y en el ícono de juego de arriba. `onEnter` avienta el error que se enseña. */
export function CodeForm({ code = null, folded = false, onEnter }: { code?: string | null; /** Cerrado: primero va entrar desde el chat. */ folded?: boolean; onEnter: (code: string) => Promise<void> }) {
  const { tx } = useI18n();
  const id = useId();
  const [text, setText] = useState(code ? formatCode(code) : "");
  const [shown, setShown] = useState(!folded);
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

  if (!shown)
    return (
      <button type="button" onClick={() => setShown(true)} className="self-start text-[15px] font-semibold text-oh-heading underline underline-offset-4">
        {tx("¿Te mandaron un código?", "Did you get a code?")}
      </button>
    );
  return (
    <form onSubmit={submit} className="flex flex-col gap-3">
      <label htmlFor={id} className="text-[15px] font-semibold text-oh-heading">
        {code ? tx("Tu código ya está puesto", "Your code is ready") : tx("¿Te mandaron un código?", "Did you get a code?")}
      </label>
      <div className="flex flex-col gap-2 sm:flex-row">
        <input
          id={id}
          autoFocus={folded}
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
          className={cn(fieldCls, "h-12 min-w-0 shrink-0 text-center sm:shrink sm:flex-1 text-lg font-semibold tracking-[0.12em] sm:text-left")}
        />
        <Button type="submit" className="h-12 px-6" disabled={busy || !text.trim()}>
          {busy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden /> : <Play className="mr-2 h-4 w-4 fill-current" aria-hidden />}
          {tx("Entrar", "Get in")}
        </Button>
      </div>
      {error ? (
        <p id={`${id}-error`} role="alert" className="text-sm font-medium text-oh-live">
          {error}
        </p>
      ) : null}
    </form>
  );
}
