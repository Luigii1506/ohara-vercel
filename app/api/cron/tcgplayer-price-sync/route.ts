import { NextRequest, NextResponse } from "next/server";
import { syncAllPrices } from "@/lib/services/tcgplayerPriceSync";

// Descarga ~90 archivos de tcgcsv + actualiza miles de filas.
export const maxDuration = 300;
export const dynamic = "force-dynamic";

const authenticate = (request: NextRequest) => {
  const authHeader = request.headers.get("authorization");
  const cronSecret = process.env.CRON_SECRET;
  if (!cronSecret) {
    throw new Error("CRON_SECRET not configured");
  }
  const expected = `Bearer ${cronSecret}`;
  if (authHeader !== expected) {
    const err = new Error("Unauthorized");
    (err as any).status = 401;
    throw err;
  }
};

async function runPriceSync(request: NextRequest) {
  authenticate(request);
  const watchlistOnly = request.nextUrl.searchParams.get("watchlist") === "true";

  console.log(
    `🔄 Starting TCGplayer price sync via tcgcsv (watchlistOnly=${watchlistOnly})`
  );
  const started = Date.now();
  // Los sellados solo se sincronizan en el barrido completo, no en watchlist.
  const result = await syncAllPrices({ onlyWatchlisted: watchlistOnly });
  const duration = ((Date.now() - started) / 1000).toFixed(2);

  console.log("✅ Price sync completed", { ...result, duration });
  return NextResponse.json(
    {
      success: true,
      duration,
      ...result,
    },
    { status: 200 }
  );
}

export async function POST(request: NextRequest) {
  try {
    return await runPriceSync(request);
  } catch (error) {
    const status = (error as any)?.status ?? 500;
    console.error("❌ Price sync cron failed:", error);
    return NextResponse.json(
      { success: false, error: (error as Error).message },
      { status }
    );
  }
}

export async function GET(request: NextRequest) {
  const hasAuth = Boolean(request.headers.get("authorization"));
  if (!hasAuth) {
    return NextResponse.json(
      {
        status: "active",
        description:
          "Provide Authorization header to trigger the sync. Optional query: watchlist=true",
      },
      { status: 200 }
    );
  }

  return POST(request);
}
