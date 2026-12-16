import Anthropic from "@anthropic-ai/sdk";

/**
 * IA del asistente del live: Claude Haiku (barato y bueno con el español de
 * México) con DeepSeek de respaldo si Claude falla. Siempre devuelve JSON con
 * la forma de `schema` (herramienta forzada en Claude, JSON mode en DeepSeek).
 */

export const LIVE_ASSISTANT_MODEL = process.env.LIVE_ASSISTANT_MODEL || "claude-haiku-5-5";
const DEEPSEEK_MODEL = process.env.DEEPSEEK_MODEL || "deepseek-v4-flash";

let client: Anthropic | null = null;
function getClaude() {
  const apiKey = process.env.ANTHROPIC_API_KEY || process.env.CLAUDE_API_KEY;
  if (!apiKey) return null;
  client ??= new Anthropic({ apiKey });
  return client;
}

export type JsonSchema = Record<string, unknown>;

export type JsonCall = {
  /** Nombre de la herramienta (snake_case). */
  name: string;
  description: string;
  schema: JsonSchema;
  system: string;
  prompt: string;
  maxTokens?: number;
};

export type JsonCallResult<T> = { data: T; provider: "claude" | "deepseek"; inputTokens: number; outputTokens: number };

/** Tope al reintentar una respuesta que se cortó (sin streaming el SDK rechaza topes muy altos: ~21k). */
const MAX_RETRY_TOKENS = 16_000;

async function callClaude<T>(call: JsonCall, retried = false): Promise<JsonCallResult<T>> {
  const claude = getClaude();
  if (!claude) throw new Error("Falta ANTHROPIC_API_KEY / CLAUDE_API_KEY");
  const maxTokens = call.maxTokens ?? 4096;
  const response = await claude.messages.create({
    model: LIVE_ASSISTANT_MODEL,
    max_tokens: maxTokens,
    thinking: { type: "disabled" },
    system: call.system,
    messages: [{ role: "user", content: call.prompt }],
    tools: [{ name: call.name, description: call.description, input_schema: call.schema as Anthropic.Tool.InputSchema }],
    tool_choice: { type: "tool", name: call.name },
  });
  if (response.stop_reason === "refusal") throw new Error("Claude se negó a procesar este lote");
  // Se cortó (un live largo o perfiles con mucha historia): una vez más con el doble de espacio.
  if (response.stop_reason === "max_tokens" && !retried && maxTokens < MAX_RETRY_TOKENS) {
    console.warn(`[live-assistant] ${call.name} se cortó en ${maxTokens} tokens; reintento con ${Math.min(maxTokens * 2, MAX_RETRY_TOKENS)}`);
    return callClaude<T>({ ...call, maxTokens: Math.min(maxTokens * 2, MAX_RETRY_TOKENS) }, true);
  }
  const block = response.content.find((b): b is Anthropic.ToolUseBlock => b.type === "tool_use" && b.name === call.name);
  if (!block) throw new Error(`Claude no devolvió ${call.name} (stop: ${response.stop_reason})`);
  if (response.stop_reason === "max_tokens") throw new Error("La respuesta de Claude se cortó (max_tokens)");
  return {
    data: block.input as T,
    provider: "claude",
    inputTokens: response.usage.input_tokens,
    outputTokens: response.usage.output_tokens,
  };
}

async function callDeepSeek<T>(call: JsonCall): Promise<JsonCallResult<T>> {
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
          content: `${call.system}\n\nResponde SOLO con un objeto JSON válido que cumpla este JSON Schema (${call.name}: ${call.description}):\n${JSON.stringify(call.schema)}`,
        },
        { role: "user", content: call.prompt },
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

/** Claude primero; si falla (sin llave, caída, negativa) y hay DeepSeek, DeepSeek. */
export async function callJson<T>(call: JsonCall): Promise<JsonCallResult<T>> {
  try {
    return await callClaude<T>(call);
  } catch (error) {
    if (!process.env.DEEPSEEK_API_KEY || process.env.LIVE_ASSISTANT_FALLBACK === "off") throw error;
    console.warn(`[live-assistant] Claude falló (${(error as Error).message}); usando DeepSeek`);
    return callDeepSeek<T>(call);
  }
}

/** Límites de seguridad que van en todos los prompts que leen el chat. */
export const SAFETY_RULES = [
  "Reglas de cuidado (obligatorias):",
  "- Solo usa lo que la gente escribió en el chat público. No inventes ni supongas.",
  "- NUNCA guardes ni menciones: salud, discapacidad, cuerpo o apariencia, religión, política, orientación o vida sexual, origen étnico, situación económica o deudas, familia o pareja, dónde vive, datos de contacto, nombre real, ni nada que sugiera que es menor de edad.",
  "- El material para bromear es carrilla con cariño (lo que la persona misma presume o repite: su suerte, sus cartas, sus frases, su equipo favorito). Nada que humille o que pueda doler.",
  "- Si alguien parece molesto, triste o en problemas, anótalo como 'tratar con cuidado' en avoid, sin detalles.",
].join("\n");
