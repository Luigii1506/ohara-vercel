export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from "next/server";
import { findCandidates, preprocessImage, recognizeCard } from "@/lib/cards/scanIdentify";

const MAX_FILE_SIZE_BYTES = 8 * 1024 * 1024;

export async function POST(request: NextRequest) {
  try {
    const formData = await request.formData();
    const fileEntry = formData.get("file");

    if (!(fileEntry instanceof File)) {
      return NextResponse.json(
        { error: "Debes enviar una imagen en el campo 'file'." },
        { status: 400 }
      );
    }
    if (!fileEntry.type.startsWith("image/")) {
      return NextResponse.json({ error: "El archivo debe ser una imagen." }, { status: 400 });
    }
    if (fileEntry.size > MAX_FILE_SIZE_BYTES) {
      return NextResponse.json({ error: "La imagen excede el límite de 8 MB." }, { status: 400 });
    }

    const processed = await preprocessImage(Buffer.from(await fileEntry.arrayBuffer()));
    const recognition = await recognizeCard(processed.buffer);
    const candidates = (await findCandidates(recognition)).slice(0, 8);

    return NextResponse.json({
      recognition,
      bestCandidate: candidates[0] ?? null,
      candidates,
      image: { width: processed.width, height: processed.height },
    });
  } catch (error: any) {
    console.error("Error identifying scanned card:", error);
    return NextResponse.json(
      { error: error?.message || "No se pudo identificar la carta en este momento." },
      { status: 500 }
    );
  }
}
