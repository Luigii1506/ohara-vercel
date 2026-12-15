"use client";

import { useState } from "react";
import { Eye, Play } from "lucide-react";
import { api, Button, Card, CopyButton, ErrorNote, inputClass, number } from "./shared";

const TOOLS = [
  { key: "live_ahora", label: "live_ahora", help: "Todo el contexto del live en una llamada: estado, fila, duelo, resumen, preguntas y chat reciente.", arg: null },
  { key: "quien_es", label: "quien_es", help: "Una persona: perfil, compras, lore y lo último que escribió.", arg: "Nombre como lo dirías (ej. no soy yo)" },
  { key: "buscar_chat", label: "buscar_chat", help: "Busca palabras en el chat de todos los lives.", arg: "Qué buscar (ej. manga luffy)" },
  { key: "que_dije", label: "que_dije", help: "Lo que dijiste en voz (página Voz del live), con la reacción del chat.", arg: "Palabras a buscar (opcional)" },
  { key: "comunidad", label: "comunidad", help: "Toda la comunidad, paginada (escribe 'lista' para solo usuarios).", arg: "perfiles o lista (opcional)" },
  { key: "chisme", label: "chisme", help: "Lore y lo que ha pasado en otros lives.", arg: "Tema (opcional)" },
  { key: "precio_carta", label: "precio_carta", help: "Precio de mercado de una carta (US$ y MXN).", arg: "Carta o código (ej. OP01-120)" },
] as const;
type ToolKey = (typeof TOOLS)[number]["key"];

export default function PreviewTab() {
  const [tool, setTool] = useState<ToolKey>("live_ahora");
  const [arg, setArg] = useState("");
  const [result, setResult] = useState<{ text: string; chars: number; ms: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const current = TOOLS.find((t) => t.key === tool)!;
  const needsArg = current.arg !== null && !["chisme", "que_dije", "comunidad"].includes(tool);

  const run = async () => {
    setLoading(true);
    setError(null);
    const started = performance.now();
    try {
      const data = await api<{ text: string; chars: number }>(`view=preview&tool=${tool}&arg=${encodeURIComponent(arg.trim())}`);
      setResult({ ...data, ms: Math.round(performance.now() - started) });
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <Card title="Lo que ve Muse" icon={Eye} description="Prueba cada herramienta del conector y ve exactamente el texto que le llega a Muse.">
        <div className="flex flex-wrap gap-1.5">
          {TOOLS.map((t) => {
            const active = tool === t.key;
            return (
              <button
                key={t.key}
                type="button"
                onClick={() => {
                  setTool(t.key);
                  setResult(null);
                }}
                className={`inline-flex h-7 items-center rounded-lg border px-2.5 font-mono text-xs font-medium transition-colors ${
                  active
                    ? "border-zinc-900 bg-zinc-900 text-white"
                    : "border-zinc-200 bg-white text-zinc-600 hover:border-zinc-300 hover:text-zinc-950"
                }`}
              >
                {t.label}
              </button>
            );
          })}
        </div>
        <p className="block text-xs text-zinc-600">{current.help}</p>
        <form
          className="flex flex-col gap-2 sm:flex-row"
          onSubmit={(e) => {
            e.preventDefault();
            if (!needsArg || arg.trim()) run();
          }}
        >
          {current.arg ? <input value={arg} onChange={(e) => setArg(e.target.value)} placeholder={current.arg} className={inputClass} /> : null}
          <Button type="submit" icon={Play} busy={loading} disabled={needsArg && !arg.trim()}>
            Ver
          </Button>
        </form>
      </Card>

      {error ? <ErrorNote>{error}</ErrorNote> : null}
      {result ? (
        <Card
          title={<span className="font-mono text-sm">{tool}</span>}
          description={`${number(result.chars)} caracteres · ${(result.ms / 1000).toFixed(1)} s`}
          action={<CopyButton text={result.text} />}
        >
          <pre className="max-h-[70vh] overflow-auto whitespace-pre-wrap break-words rounded-lg border border-zinc-200/80 bg-zinc-50 p-3 font-mono text-xs leading-relaxed text-zinc-800">
            {result.text}
          </pre>
        </Card>
      ) : null}
    </div>
  );
}
