"use client";

import { useMemo, useState } from "react";
import { ClipboardPaste, TriangleAlert } from "lucide-react";
import type { DeckCard } from "@/types";
import { Button, ResponsiveModal, Segmented } from "@/components/oh";
import { parseDecklist } from "@/lib/proxies/decklist";
import { fetchCardsByCodes, toProxyCard } from "@/lib/proxies/cards";
import { useI18n } from "@/components/i18n/I18nProvider";

const EXAMPLE = `1xOP01-001
4xOP01-016
4xOP01-025
2x ST01-012 Monkey.D.Luffy`;

type Mode = "add" | "replace";

/**
 * «Pegar lista» (dueño 2026-12-22, idea de proxxied): pegas el mazo tal cual lo exporta el simulador o cualquier
 * página de mazos y entra completo a tu hoja con su arte normal (luego tocas cada carta para cambiar el arte).
 */
export function ProxyImportDialog({
  open,
  onOpenChange,
  hasCards,
  region,
  onImport,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  hasCards: boolean;
  region?: string | null;
  onImport: (cards: DeckCard[], mode: Mode) => void;
}) {
  const [text, setText] = useState("");
  const [mode, setMode] = useState<Mode>("add");
  const [busy, setBusy] = useState(false);
  const [missing, setMissing] = useState<string[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const parsed = useMemo(() => parseDecklist(text), [text]);
  const { tx } = useI18n();

  const close = (next: boolean) => {
    onOpenChange(next);
    if (!next) {
      setMissing(null);
      setError(null);
    }
  };

  const submit = async () => {
    if (!parsed.entries.length || busy) return;
    setBusy(true);
    setError(null);
    try {
      const found = await fetchCardsByCodes(
        parsed.entries.map((entry) => entry.code),
        region,
      );
      const cards: DeckCard[] = [];
      const notFound: string[] = [];
      for (const entry of parsed.entries) {
        const base = found.get(entry.code);
        if (!base) {
          notFound.push(entry.code);
          continue;
        }
        cards.push(toProxyCard(base, base, entry.quantity));
      }
      if (cards.length) onImport(cards, hasCards ? mode : "replace");
      if (notFound.length) {
        setMissing(notFound);
      } else {
        setText("");
        close(false);
      }
    } catch (err) {
      console.error(err);
      setError(
        tx(
          "No pudimos buscar las cartas. Revisa tu conexión e inténtalo de nuevo.",
          "We couldn't look up the cards. Check your connection and try again.",
        ),
      );
    } finally {
      setBusy(false);
    }
  };

  const summary = parsed.entries.length
    ? tx(
        `${parsed.total} ${parsed.total === 1 ? "carta" : "cartas"} · ${parsed.entries.length} distintas`,
        `${parsed.total} ${parsed.total === 1 ? "card" : "cards"} · ${parsed.entries.length} unique`,
      )
    : tx("Pega tu lista para ver cuántas cartas son", "Paste your list to see how many cards it has");

  return (
    <ResponsiveModal
      open={open}
      onOpenChange={close}
      size="md"
      fullOnMobile
      title={tx("Pegar lista", "Paste list")}
      description={tx(
        "Pega tu mazo como lo exporta el simulador: una carta por renglón con su código. Entran con el arte normal; luego toca cada carta para cambiarlo.",
        "Paste your deck the way the simulator exports it: one card per line with its code. They come in with the normal art; then tap each card to change it.",
      )}
      footer={
        missing ? (
          <Button size="lg" block onClick={() => close(false)}>
            {tx("Listo", "Done")}
          </Button>
        ) : (
          <div className="flex items-center gap-3">
            <span className="hidden min-w-0 flex-1 font-oh-mono text-[13px] tabular-nums text-oh-subtle md:block">{summary}</span>
            <Button size="lg" onClick={submit} disabled={!parsed.entries.length || busy} className="flex-1 md:flex-none">
              <ClipboardPaste className="h-[18px] w-[18px]" aria-hidden />
              {busy
                ? tx("Buscando…", "Searching…")
                : parsed.total
                  ? tx(
                      `Agregar ${parsed.total} ${parsed.total === 1 ? "carta" : "cartas"}`,
                      `Add ${parsed.total} ${parsed.total === 1 ? "card" : "cards"}`,
                    )
                  : tx("Agregar", "Add")}
            </Button>
          </div>
        )
      }
    >
      {missing ? (
        <div className="flex flex-col gap-3 py-2">
          <p className="flex items-start gap-2 rounded-oh-control bg-oh-warn-soft px-3 py-2.5 text-sm leading-snug text-oh-warn">
            <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
            {tx(
              `Agregamos lo demás, pero no encontramos ${missing.length === 1 ? "este código" : "estos códigos"} en la región que tienes elegida:`,
              `We added the rest, but couldn't find ${missing.length === 1 ? "this code" : "these codes"} in the region you have selected:`,
            )}
          </p>
          <p className="font-oh-mono text-sm font-semibold text-oh-ink">{missing.join(" · ")}</p>
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          <label className="flex flex-col gap-1.5">
            <span className="sr-only">{tx("Tu lista de cartas", "Your card list")}</span>
            <textarea
              value={text}
              onChange={(event) => setText(event.target.value)}
              placeholder={EXAMPLE}
              rows={10}
              spellCheck={false}
              autoFocus
              className="min-h-[200px] w-full resize-y rounded-oh-control border border-oh-border-strong bg-oh-surface px-3.5 py-3 font-oh-mono text-sm leading-relaxed text-oh-ink outline-none placeholder:text-oh-faint focus-visible:border-oh-primary focus-visible:ring-2 focus-visible:ring-oh-primary/20"
            />
          </label>
          <span className="font-oh-mono text-[13px] tabular-nums text-oh-subtle md:hidden">{summary}</span>
          {parsed.unparsed.length ? (
            <p className="text-[13px] leading-snug text-oh-subtle">
              {tx(
                `${parsed.unparsed.length === 1 ? "Un renglón no trae" : `${parsed.unparsed.length} renglones no traen`} código de carta y se van a saltar: `,
                `${parsed.unparsed.length === 1 ? "One line has" : `${parsed.unparsed.length} lines have`} no card code and will be skipped: `,
              )}
              <span className="text-oh-ink">{parsed.unparsed.slice(0, 3).join(" · ")}</span>
              {parsed.unparsed.length > 3 ? "…" : ""}
            </p>
          ) : null}
          {hasCards ? (
            <Segmented<Mode>
              ariaLabel={tx("Qué hacer con lo que ya tienes", "What to do with what you already have")}
              full
              value={mode}
              onChange={setMode}
              options={[
                { value: "add", label: tx("Sumar a mi hoja", "Add to my sheet") },
                { value: "replace", label: tx("Reemplazar mi hoja", "Replace my sheet") },
              ]}
            />
          ) : null}
          {error ? <p role="alert" className="rounded-oh-control bg-oh-live-soft px-3 py-2 text-[13px] text-oh-live">{error}</p> : null}
        </div>
      )}
    </ResponsiveModal>
  );
}
