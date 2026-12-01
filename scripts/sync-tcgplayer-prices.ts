import { syncAllPrices } from "../lib/services/tcgplayerPriceSync";

async function main() {
  console.log("🔄 Starting TCGplayer price sync (tcgcsv.com)...\n");

  const watchlistOnly = process.argv.includes("--watchlist");

  if (watchlistOnly) {
    console.log("📋 Syncing watchlisted cards only\n");
  } else {
    console.log("📋 Syncing all cards with TCGplayer product IDs\n");
  }

  try {
    const started = Date.now();
    const result = await syncAllPrices({ onlyWatchlisted: watchlistOnly });
    const duration = ((Date.now() - started) / 1000).toFixed(2);

    console.log("\n✅ Price sync completed successfully!");
    console.log("\n📊 Results:");
    console.log(`   - Cards processed: ${result.cardsProcessed}`);
    console.log(`   - Cards updated: ${result.cardsUpdated}`);
    console.log(`   - Cards without price in tcgcsv: ${result.cardsWithoutPrice}`);
    console.log(`   - Products processed: ${result.productsProcessed}`);
    console.log(`   - Products updated: ${result.productsUpdated}`);
    console.log(`   - tcgcsv data from: ${result.sourceUpdatedAt ?? "n/a"}`);
    if (result.groupsFailed.length) {
      console.log(`   - ⚠️ Groups failed: ${result.groupsFailed.map((g) => g.name).join(", ")}`);
    }
    console.log(`   - Price logs created: ${result.logsCreated}`);
    console.log(`   - Alerts triggered: ${result.alertsTriggered || 0}`);
    console.log(`   - Duration: ${duration}s\n`);

    process.exit(0);
  } catch (error) {
    console.error("\n❌ Price sync failed:", error);
    process.exit(1);
  }
}

main();
