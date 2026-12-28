import Anthropic from "@anthropic-ai/sdk";
import { FinishReason, GoogleGenAI, ThinkingLevel } from "@google/genai";

/**
 * La IA que contesta con JSON: resumen, perfiles y lore del live (lib/live-assistant) y el escáner de cartas
 * (lib/cards/scanIdentify.ts). Gemini manda (dueño 2026-12-25: se quedó sin crédito de Claude, los dos fallaban); si falla,
 * intenta con las demás llaves que haya (Claude, DeepSeek). `AI_PROVIDER=claude` en Vercel regresa Claude al frente.
 */

/** La memoria de Muse: el barato olvidaba el inicio del live y guardó un dato delicado (probado con el live del 25 dic). */
const GEMINI_MODEL = process.env.GEMINI_JSON_MODEL || "gemini-3.8-flash";
/** `fast`: contesta en ~2 s (el escáner en vivo). */
const GEMINI_FAST_MODEL = process.env.GEMINI_FAST_MODEL || "gemini-3.5-flash-lite";
const CLAUDE_MODEL = process.env.CLAUDE_JSON_MODEL || "claude-haiku-5-5";
const DEEPSEEK_MODEL = process.env.DEEPSEEK_MODEL || "deepseek-v4-flash";

const claudeKey = () => process.env.ANTHROPIC_API_KEY || process.env.CLAUDE_API_KEY;
const geminiKey = () => process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY;

export type JsonSchema = Record<string, unknown>;
export type JsonPart = { text: string } | { jpeg: Buffer };
export type JsonProvider = "gemini" | "claude" | "deepseek";

export type JsonCall = {
  /** Nombre de la herramienta (snake_case). */
  name: string;
  description: string;
  schema: JsonSchema;
  system?: string;
  /** Texto, o `parts` si lleva imágenes. */
  prompt?: string;
  parts?: JsonPart[];
  maxTokens?: number;
  /** Lo más rápido y barato (leer una carta), no lo mejor. */
  fast?: boolean;
  /** Tope por intento: pasado esto prueba con la siguiente. */
  timeoutMs?: number;
  /** Solo esta IA, sin pasar a las demás si falla (datos de clientes: direcciones). */
  only?: JsonProvider;
};

export type JsonCallResult<T> = { data: T; provider: JsonProvider; inputTokens: number; outputTokens: number };

const partsOf = (call: JsonCall): JsonPart[] => call.parts ?? [{ text: call.prompt ?? "" }];
const TIMEOUT_MS = 60_000;

/** Tope al reintentar una respuesta que se cortó (sin streaming el SDK de Claude rechaza topes muy altos: ~21k). */
const MAX_RETRY_TOKENS = 16_000;

/** Se cortó (un live largo o perfiles con mucha historia): una vez más con el doble de espacio. */
const moreRoom = (call: JsonCall, retried: boolean) => {
  const now = call.maxTokens ?? 4096;
  return !retried && now < MAX_RETRY_TOKENS ? { ...call, maxTokens: Math.min(now * 2, MAX_RETRY_TOKENS) } : null;
};

export type GroundedSource = { title: string; url: string };

/**
 * Gemini buscando de verdad en Google Maps o en Google. Regresa el texto y las FUENTES que consultó: sin fuentes, contestó
 * de memoria y no se le cree. Se pide en texto (con respuesta JSON Gemini no regresa las fuentes; probado 2026-12-28).
 */
export async function searchWithGemini(input: { prompt: string; where: "maps" | "web"; timeoutMs?: number }): Promise<{ text: string; sources: GroundedSource[] }> {
  if (!geminiKey()) throw new Error("Falta la llave de la IA (GEMINI_API_KEY)");
  gemini ??= new GoogleGenAI({ apiKey: geminiKey()! });
  const response = await gemini.models.generateContent({
    model: GEMINI_MODEL,
    contents: input.prompt,
    config: {
      tools: [input.where === "maps" ? { googleMaps: {} } : { googleSearch: {} }],
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      abortSignal: AbortSignal.timeout(input.timeoutMs ?? 90_000),
    },
  });
  const chunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks ?? [];
  const sources = chunks.flatMap((c) => {
    const url = c.maps?.uri ?? c.web?.uri;
    return url ? [{ title: (c.maps?.title ?? c.web?.title ?? "").replace(/^\s*-\s*(?=Google Maps$)/, "").trim() || (input.where === "maps" ? "Google Maps" : "Google"), url }] : [];
  });
  return { text: response.text ?? "", sources };
}

let gemini: GoogleGenAI | null = null;
async function callGemini<T>(call: JsonCall, retried = false): Promise<JsonCallResult<T>> {
  gemini ??= new GoogleGenAI({ apiKey: geminiKey()! });
  const response = await gemini.models.generateContent({
    model: call.fast ? GEMINI_FAST_MODEL : GEMINI_MODEL,
    contents: [
      {
        role: "user",
        parts: partsOf(call).map((p) => ("text" in p ? { text: p.text } : { inlineData: { mimeType: "image/jpeg", data: p.jpeg.toString("base64") } })),
      },
    ],
    config: {
      ...(call.system ? { systemInstruction: call.system } : {}),
      maxOutputTokens: call.maxTokens ?? 4096,
      responseMimeType: "application/json",
      responseJsonSchema: call.schema,
      ...(call.fast ? {} : { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }),
      abortSignal: AbortSignal.timeout(call.timeoutMs ?? TIMEOUT_MS),
    },
  });
  const reason = response.candidates?.[0]?.finishReason;
  if (reason === FinishReason.MAX_TOKENS) {
    const bigger = moreRoom(call, retried);
    if (bigger) return callGemini<T>(bigger, true);
    throw new Error("La respuesta de Gemini se cortó (MAX_TOKENS)");
  }
  if (!response.text) throw new Error(`Gemini no contestó (${reason ?? response.promptFeedback?.blockReason ?? "vacío"})`);
  return {
    data: JSON.parse(response.text) as T,
    provider: "gemini",
    inputTokens: response.usageMetadata?.promptTokenCount ?? 0,
    outputTokens: (response.usageMetadata?.candidatesTokenCount ?? 0) + (response.usageMetadata?.thoughtsTokenCount ?? 0),
  };
}

let claude: Anthropic | null = null;
async function callClaude<T>(call: JsonCall, retried = false): Promise<JsonCallResult<T>> {
  claude ??= new Anthropic({ apiKey: claudeKey() });
  const response = await claude.messages.create(
    {
      model: CLAUDE_MODEL,
      max_tokens: call.maxTokens ?? 4096,
      thinking: { type: "disabled" },
      ...(call.system ? { system: call.system } : {}),
      messages: [
        {
          role: "user",
          content: partsOf(call).map((p) =>
            "text" in p
              ? { type: "text" as const, text: p.text }
              : { type: "image" as const, source: { type: "base64" as const, media_type: "image/jpeg" as const, data: p.jpeg.toString("base64") } },
          ),
        },
      ],
      tools: [{ name: call.name, description: call.description, input_schema: call.schema as Anthropic.Tool.InputSchema }],
      tool_choice: { type: "tool", name: call.name },
    },
    { timeout: call.timeoutMs ?? TIMEOUT_MS },
  );
  if (response.stop_reason === "refusal") throw new Error("Claude se negó a procesar este lote");
  if (response.stop_reason === "max_tokens") {
    const bigger = moreRoom(call, retried);
    if (bigger) return callClaude<T>(bigger, true);
    throw new Error("La respuesta de Claude se cortó (max_tokens)");
  }
  const block = response.content.find((b): b is Anthropic.ToolUseBlock => b.type === "tool_use" && b.name === call.name);
  if (!block) throw new Error(`Claude no devolvió ${call.name} (stop: ${response.stop_reason})`);
  return { data: block.input as T, provider: "claude", inputTokens: response.usage.input_tokens, outputTokens: response.usage.output_tokens };
}

async function callDeepSeek<T>(call: JsonCall): Promise<JsonCallResult<T>> {
  if (call.parts?.some((p) => "jpeg" in p)) throw new Error("DeepSeek no lee imágenes");
  const apiKey = process.env.DEEPSEEK_API_KEY;
  if (!apiKey) throw new Error("Falta DEEPSEEK_API_KEY");
  const response = await fetch("https://api.deepseek.com/chat/completions", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
    body: JSON.stringify({
      model: DEEPSEEK_MODEL,
      stream: false,
      max_tokens: call.maxTokens ?? 4096,
      response_format: { type: "json_object" },
      messages: [
        {
          role: "system",
          content: `${call.system ?? ""}\n\nResponde SOLO con un objeto JSON válido que cumpla este JSON Schema (${call.name}: ${call.description}):\n${JSON.stringify(call.schema)}`,
        },
        { role: "user", content: partsOf(call).map((p) => ("text" in p ? p.text : "")).join("\n") },
      ],
    }),
  });
  if (!response.ok) throw new Error(`DeepSeek ${response.status}: ${(await response.text()).slice(0, 300)}`);
  const payload = (await response.json()) as {
    choices?: { message?: { content?: string } }[];
    usage?: { prompt_tokens?: number; completion_tokens?: number };
  };
  const text = payload.choices?.[0]?.message?.content?.trim() ?? "";
  const json = text.replace(/^```(?:json)?\s*/i, "").replace(/```\s*$/, "");
  return {
    data: JSON.parse(json) as T,
    provider: "deepseek",
    inputTokens: payload.usage?.prompt_tokens ?? 0,
    outputTokens: payload.usage?.completion_tokens ?? 0,
  };
}

const PROVIDERS: Record<JsonProvider, { label: string; key: () => string | undefined; call: <T>(call: JsonCall) => Promise<JsonCallResult<T>> }> = {
  gemini: { label: "Gemini", key: geminiKey, call: callGemini },
  claude: { label: "Claude", key: claudeKey, call: callClaude },
  deepseek: { label: "DeepSeek", key: () => process.env.DEEPSEEK_API_KEY, call: callDeepSeek },
};

/** Las que tienen llave, en el orden en que se intentan. */
export function jsonProviders() {
  const order: JsonProvider[] = process.env.AI_PROVIDER === "claude" ? ["claude", "gemini", "deepseek"] : ["gemini", "claude", "deepseek"];
  return order.filter((id) => PROVIDERS[id].key()).map((id) => ({ id, label: PROVIDERS[id].label }));
}

/** Siempre devuelve JSON con la forma de `schema`. Si una falla (sin saldo, caída, negativa) sigue la otra. */
export async function callJson<T>(call: JsonCall): Promise<JsonCallResult<T>> {
  const errors: string[] = [];
  for (const { id, label } of jsonProviders().filter((p) => !call.only || p.id === call.only)) {
    try {
      return await PROVIDERS[id].call<T>(call);
    } catch (error) {
      errors.push(`${label}: ${(error as Error).message}`);
      console.warn(`[ia] ${call.name} — ${label} falló: ${(error as Error).message}`);
    }
  }
  throw new Error(errors.join(" | ").slice(0, 600) || "Falta la llave de la IA (GEMINI_API_KEY)");
}
