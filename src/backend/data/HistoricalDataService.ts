import { marketDataService } from "../../database/marketDataService";
import { FetcherFactory } from "../fetcher/FetcherFactory";
import { Candle, Exchange, MultiTimeframeCandles } from "../smc/types";

const TARGETS: Record<string, { minimumCandles: number; lookbackDays: number }> = {
  "1d": { minimumCandles: 180, lookbackDays: 210 },
  "4h": { minimumCandles: 200, lookbackDays: 40 },
  "1h": { minimumCandles: 750, lookbackDays: 35 },
  "15m": { minimumCandles: 3000, lookbackDays: 35 },
  "5m": { minimumCandles: 1000, lookbackDays: 7 }
};

export interface BackfillResult {
  interval: string;
  inserted: number;
  total: number;
  candles: Candle[];
}

export class HistoricalDataService {
  private fetcherFactory = FetcherFactory.getInstance();

  async backfillInterval(
    exchange: Exchange,
    symbol: string,
    interval: string
  ): Promise<BackfillResult> {
    const target = TARGETS[interval];
    if (!target) throw new Error(`Unsupported historical interval: ${interval}`);

    const fetcher = this.fetcherFactory.getFetcher(exchange);
    const stored = await marketDataService.getCandles(exchange, symbol, interval);
    const latestStored = stored[stored.length - 1]?.openTime ?? null;
    let fetched: Candle[];

    if (stored.length < target.minimumCandles) {
      fetched = await fetcher.backfillCandles(symbol, interval, target.lookbackDays);
    } else {
      const intervalMs = this.intervalMilliseconds(interval);
      const startTime = latestStored === null
        ? Date.now() - target.lookbackDays * 86_400_000
        : Math.max(0, latestStored - intervalMs);
      fetched = await fetcher.fetchCandlesRange(symbol, interval, startTime, Date.now());
    }

    const inserted = await marketDataService.upsertCandles(exchange, symbol, interval, fetched);
    const candles = await marketDataService.getCandles(
      exchange,
      symbol,
      interval,
      target.minimumCandles
    );
    if (candles.length < Math.min(target.minimumCandles, 20)) {
      throw new Error(`Historical backfill returned only ${candles.length} ${interval} candles`);
    }
    return { interval, inserted, total: candles.length, candles };
  }

  async loadMultiTimeframeHistory(
    exchange: Exchange,
    symbol: string,
    includeFiveMinute = false
  ): Promise<MultiTimeframeCandles> {
    const intervals = includeFiveMinute
      ? ["1d", "4h", "1h", "15m", "5m"]
      : ["1d", "4h", "1h", "15m"];
    const results: Record<string, Candle[]> = {};

    // Sequential requests make the first backfill slower but keep exchange request bursts bounded.
    for (const interval of intervals) {
      const result = await this.backfillInterval(exchange, symbol, interval);
      results[interval] = result.candles;
      await this.delay(150);
    }

    return results as unknown as MultiTimeframeCandles;
  }

  private intervalMilliseconds(interval: string): number {
    const value = Number.parseInt(interval, 10);
    if (interval.endsWith("m")) return value * 60_000;
    if (interval.endsWith("h")) return value * 3_600_000;
    if (interval.endsWith("d")) return value * 86_400_000;
    return 3_600_000;
  }

  private delay(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }
}
