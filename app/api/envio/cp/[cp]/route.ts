import { NextResponse } from "next/server";
import { lookupPostalCode } from "@/lib/shipping/postal";

/** C.P. → estado y colonias (formulario de envío). Público. */
export const revalidate = 604800;

export async function GET(_request: Request, { params }: { params: { cp: string } }) {
  const info = await lookupPostalCode(params.cp);
  if (!info) return NextResponse.json({ postalCode: params.cp, state: "", colonias: [], found: false });
  return NextResponse.json({ ...info, found: info.colonias.length > 0 });
}
