"use client";

import { useState } from "react";
import { Eye, Play } from "lucide-react";
import { StudioInput, StudioSegmented } from "@/components/studio/ui";
import { api, Button, Card, CopyButton, ErrorNote, number } from "./shared";

const TOOLS = [
  { key: "live_ahora", label: "Live actual", help: "Todo el contexto del live en una llamada: estado, fila, duelo, resumen, preguntas y chat reciente.", arg: null },
  { key: "quien_es", label: "Quién es", help: "Una persona: perfil, compras, lore y lo último que escribió.", arg: "Nombre como lo dirías (ej. no soy yo)" },
  { key: "buscar_chat", label: "Buscar en chat", help: "Busca palabras en el chat de todos los lives.", arg: "Qué buscar (ej. manga luffy)" },
  { key: "que_dije", label: "Lo que dije", help: "Lo que dijiste en voz, con la reacción del chat.", arg: "Palabras a buscar (opcional)" },
  { key: "comunidad", label: "Comunidad", help: "Toda la comunidad, paginada (escribe 'lista' para solo usuarios).", arg: "perfiles o lista (opcional)" },
  { key: "chisme", label: "Lore y chisme", help: "Lore y lo que ha pasado en otros lives.", arg: "Tema (opcional)" },
  { key: "precio_carta", label: "Precio de carta", help: "Precio de mercado de una carta (US$ y MXN).", arg: "Carta o código (ej. OP01-120)" },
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
      <Card title="Probar lo que ve Muse" icon={Eye} description="Simula una consulta del conector y revisa exactamente qué texto recibe Muse.">
        <div className="overflow-x-auto">
          <StudioSegmented
            size="sm"
            value={tool}
            onChange={(next) => {
              setTool(next);
              setResult(null);
            }}
            options={TOOLS.map((t) => ({ value: t.key, label: t.label }))}
          />
        </div>
        <p className="block text-xs text-st-subtle">{current.help}</p>
        <form
          className="flex flex-col gap-2 sm:flex-row"
          onSubmit={(e) => {
            e.preventDefault();
            if (!needsArg || arg.trim()) run();
          }}
        >
          {current.arg ? (
            <StudioInput value={arg} onChange={(e) => setArg(e.target.value)} placeholder={current.arg} className="flex-1" />
          ) : null}
          <Button type="submit" icon={Play} busy={loading} disabled={needsArg && !arg.trim()}>
            Probar
          </Button>
        </form>
      </Card>

      {error ? <ErrorNote>{error}</ErrorNote> : null}
      {result ? (
        <Card
          title={current.label}
          description={`${number(result.chars)} caracteres · ${(result.ms / 1000).toFixed(1)} s`}
          action={<CopyButton text={result.text} />}
        >
          <pre className="max-h-[70vh] overflow-auto whitespace-pre-wrap break-words rounded-lg border border-st-border/80 bg-st-hover p-3 font-mono text-xs leading-relaxed text-st-text">
            {result.text}
          </pre>
        </Card>
      ) : null}
    </div>
  );
}
