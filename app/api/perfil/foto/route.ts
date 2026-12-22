export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedUser } from "@/lib/auth-helpers";
import { AvatarError, AVATAR_MAX_BYTES, uploadProfileAvatar } from "@/lib/profile/avatar";
import { rateLimited } from "@/lib/shipping/rateLimit";
import { langFromRequest } from "@/lib/i18n/server";
import { profileMessage } from "@/lib/profile/i18n";

const NO_STORE = { "Cache-Control": "no-store" };

/** «Subir mi foto» del perfil (lib/profile/avatar.ts). SOLO con sesión. POST multipart `file` → { avatarUrl }. */
export async function POST(request: NextRequest) {
  const lang = langFromRequest(request);
  const msg = (text: string) => profileMessage(lang, text);
  const auth = await getAuthenticatedUser();
  if (!auth.success || !auth.user) return NextResponse.json({ error: msg("Inicia sesión") }, { status: 401, headers: NO_STORE });
  const user = { id: auth.user.id as number, name: auth.user.name ?? null, image: auth.user.image ?? null };
  if (rateLimited(`perfil-foto:${user.id}`, 10, 60 * 60 * 1000)) {
    return NextResponse.json({ error: msg("Ya cambiaste tu foto varias veces. Intenta en un rato.") }, { status: 429, headers: NO_STORE });
  }
  const form = await request.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File)) return NextResponse.json({ error: msg("Elige una foto.") }, { status: 400, headers: NO_STORE });
  if (file.size > AVATAR_MAX_BYTES) return NextResponse.json({ error: msg("La foto pesa mucho (máx. 6 MB).") }, { status: 413, headers: NO_STORE });
  try {
    const avatarUrl = await uploadProfileAvatar(user, Buffer.from(await file.arrayBuffer()));
    return NextResponse.json({ ok: true, avatarUrl }, { headers: NO_STORE });
  } catch (error) {
    if (error instanceof AvatarError) return NextResponse.json({ error: msg(error.message) }, { status: 422, headers: NO_STORE });
    console.error("[perfil/foto]", error);
    return NextResponse.json({ error: msg("No pudimos subir tu foto.") }, { status: 500, headers: NO_STORE });
  }
}
