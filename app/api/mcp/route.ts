import { NextRequest, NextResponse } from "next/server";
import { recordConnectorCall, recordConnectorReject, verifyConnectorKey } from "@/lib/live-assistant/config";
import { cardPrice, communityList, gossip, liveNow, searchChat, whatISaid, whoIs } from "@/lib/live-assistant/context";
import { liveNumbers } from "@/lib/live-assistant/rankings";

/**
 * Conector "Ohara Live" para Muse (o cualquier cliente MCP): servidor MCP
 * remoto por Streamable HTTP, sin estado (cada POST es un mensaje JSON-RPC y
 * la respuesta va como JSON). Solo lectura.
 *
 * Auth: `Authorization: Bearer <llave>` (o `x-api-key`), llave creada en
 * /studio/muse (o LIVE_ASSISTANT_KEY). Ver lib/live-assistant/.
 */

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const SERVER_INFO = { name: "ohara-live", title: "Ohara Live", version: "1.5.0" };
const SUPPORTED_VERSIONS = ["2025-11-25", "2025-06-18", "2025-03-26", "2024-11-05"];

const INSTRUCTIONS = [
  "Ohara Live: el chat y la comunidad del stream de Ohara TCG (lives de One Piece TCG en Palmstreet).",
  "Siempre que Ohara pregunte algo del live, del chat, de alguien del chat, de ventas, la fila, el duelo o la comunidad, llama primero a live_ahora (o quien_es para una persona) sin preguntar.",
  "Para rankings y datos de ventas (quién comentó, compró o donó más, propinas, regalos, compradores nuevos, suscripciones, likes, pendientes) usa numeros_live: viene contado EXACTO sobre todo el live. Nunca cuentes mensajes tú. Para varios lives juntos (semana, mes, de siempre) usa numeros_live con periodo.",
  "Antes de hablarle a alguien o de contestar sobre una persona, usa quien_es: trae sus compras, su lugar entre los compradores, sus Mystery, si tiene algo en la fila o por enviar y lo que ya le dijeron en voz. Las 'Ideas para ti' de live_ahora dicen a quién saludar o agradecer: úsalas con naturalidad, de una en una.",
  "Lo que Ohara dijo en voz está en live_ahora y en que_dije (transcrito).",
  "Solo Ohara te escucha y él lee tus respuestas en voz alta: las que ya leyó salen con 🤖 en live_ahora (con cómo reaccionó el chat). No repitas chistes ni datos que ya diste.",
  "Contesta corto y como amigo; las bromas con cariño.",
].join(" ");

const READ_ONLY = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false };

const TOOLS = [
  {
    name: "live_ahora",
    title: "Live ahora",
    description:
      "TODO el contexto del live de Ohara en este momento: resumen del live, qué está pasando, preguntas sin responder, últimos mensajes del chat, gente activa con su perfil, fila de sobres, duelo, encuesta, ventas, lore, cómo es el stream e IDEAS de a quién saludar o agradecer (quién regresó después de mucho, primera vez en el chat, cumple N lives, VIPs, compradores nuevos, el que más espera en la fila, conocidos callados). Úsala SIEMPRE antes de responder algo del live o del chat.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    annotations: READ_ONLY,
  },
  {
    name: "numeros_live",
    title: "Números del live",
    description:
      "Números EXACTOS del live (contados por Ohara sobre TODO el live, no solo los últimos mensajes): quién comentó más (ranking con cuántos mensajes), quién compró más (dinero, órdenes, artículos), compra más grande, ventas totales, compradores por primera vez, ganadores de regalos, propinas/donaciones, suscripciones nuevas (VIP), likes, quién compartió, nuevos seguidores y pendientes (fila de sobres u órdenes sin despachar). Úsala para '¿quién habló más?', '¿quién compró más?', '¿quién donó?', '¿a quién le regalo?'. cual='anterior' = el live de antes (p. ej. anoche si ya hay otro); minutos = solo los últimos N minutos. periodo='semana'|'mes'|'todo' = rankings de VARIOS lives juntos (mejores compradores, más comentarios, los que más lives vinieron, propinas, mejores hits de Mystery): para '¿quién es el que más compra?', '¿mi cliente más fiel?'.",
    inputSchema: {
      type: "object",
      properties: {
        cual: { type: "string", enum: ["actual", "anterior"], description: "actual (default: el live en curso o el último) o anterior" },
        minutos: { type: "integer", minimum: 1, maximum: 1440, description: "Solo los últimos N minutos (opcional)" },
        top: { type: "integer", minimum: 3, maximum: 30, description: "Cuántos en cada ranking (default 10)" },
        periodo: { type: "string", enum: ["live", "semana", "mes", "todo"], description: "live (default: un solo live) o semana / mes / todo (varios lives juntos)" },
      },
      additionalProperties: false,
    },
    annotations: READ_ONLY,
  },
  {
    name: "quien_es",
    title: "Quién es",
    description:
      "TODO de una persona: desde cuándo viene, gustos, sus frases, material para echarle carrilla con cariño, momentos, lo último que escribió y, contado por Ohara, todo lo que ha comprado (total en pesos, su lugar entre los compradores, lo que más compra, regalos ganados), sus Mystery packs (hits, mejor carta), si está en la fila o tiene paquete por enviar / cuándo se envió el último, desde cuándo es VIP, qué ha hecho en este live y lo que Ohara o tú le han dicho en voz (para no repetirte). Úsala antes de hablarle a alguien o cuando Ohara pregunte por alguien. El nombre puede venir como se oye por voz (se busca el más parecido).",
    inputSchema: {
      type: "object",
      properties: { usuario: { type: "string", description: "Usuario o nombre como se oye, ej. 'no soy yo' o '@nosoyyo'" } },
      required: ["usuario"],
      additionalProperties: false,
    },
    annotations: READ_ONLY,
  },
  {
    name: "buscar_chat",
    title: "Buscar en el chat",
    description:
      "Busca mensajes del chat por texto y/o por usuario. Por defecto en el live actual; con todos_los_lives=true en todos.",
    inputSchema: {
      type: "object",
      properties: {
        texto: { type: "string", description: "Palabras a buscar" },
        usuario: { type: "string", description: "De quién (opcional)" },
        todos_los_lives: { type: "boolean", description: "Buscar en todos los lives, no solo el actual" },
        limite: { type: "integer", minimum: 1, maximum: 40 },
      },
      additionalProperties: false,
    },
    annotations: READ_ONLY,
  },
  {
    name: "chisme",
    title: "Chisme y lore",
    description:
      "Lore de la comunidad (chistes recurrentes, apodos, momentos memorables, rivalidades) y resúmenes de lives anteriores. Opcional: un tema o usuario.",
    inputSchema: {
      type: "object",
      properties: { tema: { type: "string", description: "Tema o usuario (opcional)" } },
      additionalProperties: false,
    },
    annotations: READ_ONLY,
  },
  {
    name: "que_dije",
    title: "Qué dije",
    description:
      "Lo que Ohara DIJO en voz en el stream (transcripción automática con hora). Sirve para '¿qué le prometí a Roy?', '¿a cuánto dije el sobre?', '¿a quién le dije que le guardaba la carta?'. Con texto busca esas palabras y trae cómo reaccionó el chat; sin texto trae lo último que dijo. Por defecto en el live actual.",
    inputSchema: {
      type: "object",
      properties: {
        texto: { type: "string", description: "Palabras a buscar en lo que dijo (opcional)" },
        todos_los_lives: { type: "boolean", description: "Buscar en todos los lives" },
        limite: { type: "integer", minimum: 1, maximum: 40 },
      },
      additionalProperties: false,
    },
    annotations: READ_ONLY,
  },
  {
    name: "comunidad",
    title: "Comunidad completa",
    description:
      "Lista de TODA la comunidad del stream (todas las personas que han escrito en el chat), paginada. detalle='perfiles' (por defecto, 40 por página: usuario, números, perfil, frases, carrilla, amigos, qué no tocar, notas de Ohara) o 'lista' (200 por página: solo usuario y números). cambios_desde (YYYY-MM-DD o '1d') trae solo quien cambió desde esa fecha, para actualizar tu memoria diario. Solo incluye a quien no pidió !olvidame: si tienes guardado a alguien que ya no aparece, bórralo.",
    inputSchema: {
      type: "object",
      properties: {
        detalle: { type: "string", enum: ["perfiles", "lista"], description: "perfiles (default) o lista" },
        orden: { type: "string", enum: ["activos", "recientes", "nuevos", "alfabetico"], description: "Orden (default: activos = más mensajes)" },
        cambios_desde: { type: "string", description: "Solo cambios desde esta fecha: 'YYYY-MM-DD' o '1d', '7d'" },
        pagina: { type: "integer", minimum: 1, description: "Página (1 por defecto)" },
      },
      additionalProperties: false,
    },
    annotations: READ_ONLY,
  },
  {
    name: "precio_carta",
    title: "Precio de carta",
    description: "Precio de mercado (TCGplayer, cartas en inglés) de una carta de One Piece TCG por nombre o código, en dólares y pesos.",
    inputSchema: {
      type: "object",
      properties: { nombre: { type: "string", description: "Nombre o código, ej. 'Shanks manga' u 'OP09-004'" } },
      required: ["nombre"],
      additionalProperties: false,
    },
    annotations: READ_ONLY,
  },
] as const;

type ToolName = (typeof TOOLS)[number]["name"];

async function runTool(name: ToolName, args: Record<string, unknown>): Promise<string> {
  switch (name) {
    case "live_ahora":
      return liveNow();
    case "numeros_live":
      return liveNumbers({
        cual: args.cual ? String(args.cual) : undefined,
        minutos: Number(args.minutos) || undefined,
        top: Number(args.top) || undefined,
        periodo: args.periodo ? String(args.periodo) : undefined,
      });
    case "quien_es":
      return whoIs(String(args.usuario ?? ""));
    case "buscar_chat":
      return searchChat({
        texto: args.texto ? String(args.texto) : undefined,
        usuario: args.usuario ? String(args.usuario) : undefined,
        todo: Boolean(args.todos_los_lives),
        limite: Number(args.limite) || undefined,
      });
    case "chisme":
      return gossip({ tema: args.tema ? String(args.tema) : undefined });
    case "que_dije":
      return whatISaid({
        texto: args.texto ? String(args.texto) : undefined,
        todo: Boolean(args.todos_los_lives),
        limite: Number(args.limite) || undefined,
      });
    case "comunidad":
      return communityList({
        detalle: args.detalle ? String(args.detalle) : undefined,
        orden: args.orden ? String(args.orden) : undefined,
        cambios_desde: args.cambios_desde ? String(args.cambios_desde) : undefined,
        pagina: Number(args.pagina) || undefined,
      });
    case "precio_carta":
      return cardPrice({ nombre: String(args.nombre ?? "") });
  }
}

type RpcRequest = { jsonrpc?: string; id?: string | number | null; method?: string; params?: Record<string, unknown> };

const rpcResult = (id: RpcRequest["id"], result: unknown) => ({ jsonrpc: "2.0", id: id ?? null, result });
const rpcError = (id: RpcRequest["id"], code: number, message: string) => ({ jsonrpc: "2.0", id: id ?? null, error: { code, message } });

async function handle(message: RpcRequest) {
  const { id, method, params = {} } = message;
  const isNotification = id === undefined || id === null;
  switch (method) {
    case "initialize": {
      const requested = String(params.protocolVersion ?? "");
      await recordConnectorCall("conexión");
      return rpcResult(id, {
        protocolVersion: SUPPORTED_VERSIONS.includes(requested) ? requested : SUPPORTED_VERSIONS[1],
        capabilities: { tools: { listChanged: false } },
        serverInfo: SERVER_INFO,
        instructions: INSTRUCTIONS,
      });
    }
    case "ping":
      return rpcResult(id, {});
    case "tools/list":
      return rpcResult(id, { tools: TOOLS });
    case "tools/call": {
      const name = String(params.name ?? "") as ToolName;
      if (!TOOLS.some((t) => t.name === name)) return rpcError(id, -32602, `Herramienta desconocida: ${name}`);
      const args = (params.arguments && typeof params.arguments === "object" ? params.arguments : {}) as Record<string, unknown>;
      try {
        const text = await runTool(name, args);
        // Con await: en Vercel lo que queda pendiente tras responder se pierde.
        await recordConnectorCall(name);
        return rpcResult(id, { content: [{ type: "text", text }], isError: false });
      } catch (error) {
        console.error(`[mcp] ${name} falló:`, error);
        return rpcResult(id, { content: [{ type: "text", text: `Error al leer Ohara Live: ${(error as Error).message}` }], isError: true });
      }
    }
    case "resources/list":
      return rpcResult(id, { resources: [] });
    case "prompts/list":
      return rpcResult(id, { prompts: [] });
    default:
      if (isNotification || method?.startsWith("notifications/")) return null;
      return rpcError(id, -32601, `Método no soportado: ${method}`);
  }
}

const KEY_HEADERS = ["authorization", "x-api-key", "api-key", "x-auth-token"];

/**
 * La llave, venga como venga: "Bearer <llave>", la llave sola, "Token <llave>",
 * "Bearer Bearer <llave>" (si se pegó con el prefijo) o comillas de más.
 */
function bearer(request: NextRequest) {
  for (const name of KEY_HEADERS) {
    const raw = request.headers.get(name);
    if (!raw) continue;
    const key = raw
      .trim()
      .replace(/^(?:(?:bearer|token|api-?key)[\s:]+)+/i, "")
      .replace(/^["']+|["']+$/g, "")
      .trim();
    if (key) return key;
  }
  return null;
}

/** Diagnóstico sin secretos: qué encabezados llegaron y la forma de la llave. */
function authFailureInfo(request: NextRequest) {
  const key = bearer(request);
  const auth = request.headers.get("authorization");
  return {
    ua: request.headers.get("user-agent")?.slice(0, 80) ?? null,
    keyHeaders: KEY_HEADERS.filter((h) => request.headers.has(h)),
    authScheme: auth ? auth.trim().split(/\s+/)[0].slice(0, 12) : null,
    authParts: auth ? auth.trim().split(/\s+/).length : 0,
    keyLength: key?.length ?? 0,
    keyStart: key?.slice(0, 4) ?? null,
    keyEnd: key && key.length >= 16 ? key.slice(-4) : null,
    query: Array.from(request.nextUrl.searchParams.keys()),
  };
}

export async function POST(request: NextRequest) {
  if (!(await verifyConnectorKey(bearer(request)))) {
    const info = authFailureInfo(request);
    console.warn("[mcp] 401", JSON.stringify(info));
    await recordConnectorReject({ ...info, method: "POST" });
    return NextResponse.json(rpcError(null, -32001, "Llave inválida"), {
      status: 401,
      headers: { "WWW-Authenticate": 'Bearer realm="ohara-live"' },
    });
  }
  let body: RpcRequest | RpcRequest[];
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(rpcError(null, -32700, "JSON inválido"), { status: 400 });
  }
  const messages = Array.isArray(body) ? body : [body];
  const replies = (await Promise.all(messages.map(handle))).filter(Boolean);
  // Solo notificaciones/respuestas: 202 sin cuerpo.
  if (!replies.length) return new NextResponse(null, { status: 202 });
  return NextResponse.json(Array.isArray(body) ? replies : replies[0], {
    headers: { "Cache-Control": "no-store" },
  });
}

/** Sin stream de servidor (SSE): el cliente usa solo POST. */
export async function GET(request: NextRequest) {
  const info = authFailureInfo(request);
  console.warn("[mcp] GET", JSON.stringify(info));
  await recordConnectorReject({ ...info, method: "GET" });
  return NextResponse.json({ error: "Usa POST (MCP Streamable HTTP, sin SSE)" }, { status: 405, headers: { Allow: "POST" } });
}

export async function DELETE() {
  return new NextResponse(null, { status: 405, headers: { Allow: "POST" } });
}
