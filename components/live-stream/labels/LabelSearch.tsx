"use client";

import { useEffect, useRef, useState } from "react";
import { Printer, PrinterCheck } from "lucide-react";
import { ensurePerson, personHint, personTitle, useFindPeople, useListCursor, type FoundPerson } from "@/components/customers/useFindPeople";
import { LabelNoticeLine } from "@/components/live-stream/labels/LabelControls";
import { customerPrintedKey, useLabelPrinter } from "@/components/live-stream/labels/useLabelPrinter";
import { Avatar } from "@/components/live-stream/ui";
import { StudioSearchInput } from "@/components/studio/ui";
import { cn } from "@/lib/utils";

/**
 * Hasta arriba de la fila del live (dueño 2026-12-26): escribes el nombre de quien sea, tocas a la persona y sale su etiqueta. Con Enter
 * sale la primera. No necesita compra: basta con que haya entrado o escrito en el live.
 */
export function LabelSearch() {
  const printer = useLabelPrinter();
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const { people, ready, failed } = useFindPeople(query, open);
  const shown = people.slice(0, 8);
  const cursor = useListCursor(shown.map((p) => p.key), query);

  useEffect(() => {
    if (!open) return;
    const away = (event: PointerEvent) => {
      if (!box.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", away);
    return () => document.removeEventListener("pointerdown", away);
  }, [open]);

  if (!printer) return null;

  const print = async (person: FoundPerson) => {
    setQuery("");
    setOpen(false);
    input.current?.focus();
    try {
      printer.printCustomers([await ensurePerson(person)], 1, person.key);
    } catch (err) {
      printer.setNotice({ tone: "error", text: err instanceof Error ? err.message : "No se pudo imprimir" });
    }
  };

  const listing = open && query.replace(/^@+/, "").trim().length >= 2;
  return (
    <div className="flex shrink-0 flex-col gap-1.5 border-b border-st-border bg-st-surface px-3 py-2.5">
      <div ref={box} className="relative">
        <StudioSearchInput
          ref={input}
          value={query}
          onChange={(value) => {
            setQuery(value);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onKeyDown={(event) => {
            if (event.key === "ArrowDown" || event.key === "ArrowUp") {
              event.preventDefault();
              cursor.move(event.key === "ArrowDown" ? 1 : -1);
            } else if (event.key === "Enter" && !event.nativeEvent.isComposing) {
              event.preventDefault();
              // Solo si la lista ya es de lo que está escrito: nunca la etiqueta de otro por escribir rápido.
              if (ready && shown[cursor.index]) void print(shown[cursor.index]);
            } else if (event.key === "Escape") {
              setOpen(false);
            }
          }}
          placeholder="Imprimir etiqueta de @usuario"
          aria-label="Imprimir la etiqueta de cualquier persona"
          role="combobox"
          aria-expanded={listing}
          aria-controls="label-search-list"
          autoComplete="off"
          spellCheck={false}
        />
        {listing ? (
          <ul
            id="label-search-list"
            role="listbox"
            className="absolute inset-x-0 top-full z-30 mt-1 max-h-[60dvh] overflow-y-auto rounded-st-md border border-st-border bg-st-surface py-1 shadow-st-pop"
          >
            {shown.map((person, i) => {
              const done = Boolean(person.customerId && printer.printed[customerPrintedKey(person.customerId)]);
              const Icon = done ? PrinterCheck : Printer;
              const hint = personHint(person);
              return (
                <li key={person.key} role="option" aria-selected={i === cursor.index}>
                  <button
                    type="button"
                    tabIndex={-1}
                    onPointerMove={() => cursor.point(person.key)}
                    onClick={() => void print(person)}
                    title={done ? "Ya la imprimiste · imprimir otra vez" : "Imprimir su etiqueta"}
                    className={cn("flex min-h-12 w-full items-center gap-2.5 px-3 py-1.5 text-left", i === cursor.index && "bg-st-hover")}
                  >
                    <Avatar url={person.avatarUrl} name={person.name} size={30} />
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span className="truncate text-sm font-medium text-st-ink">{personTitle(person)}</span>
                      {hint ? <span className="truncate text-xs text-st-subtle">{hint}</span> : null}
                    </span>
                    <Icon className={cn("h-4 w-4 shrink-0", done ? "text-st-ok-ink" : "text-st-subtle")} />
                  </button>
                </li>
              );
            })}
            {shown.length ? null : (
              <li className="px-3 py-2.5 text-[13px] text-st-subtle">
                {failed ? "Sin conexión. Reintentando…" : ready ? "Nadie con ese nombre ha entrado al live." : "Buscando…"}
              </li>
            )}
          </ul>
        ) : null}
        {/* Encima, sin empujar la fila: que «Despachar» no se mueva justo cuando vas a tocarlo. */}
        {!listing && printer.notice?.tone === "ok" ? (
          <p
            role="status"
            className="pointer-events-none absolute left-0 top-full z-20 mt-1 flex max-w-full items-center gap-1.5 rounded-st border border-st-ok-line bg-st-ok-soft px-2.5 py-1.5 text-xs font-medium text-st-ok-ink shadow-st-pop"
          >
            <PrinterCheck className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">{printer.notice.text}</span>
          </p>
        ) : null}
      </div>
      {printer.notice?.tone === "error" ? <LabelNoticeLine printer={printer} /> : null}
    </div>
  );
}
