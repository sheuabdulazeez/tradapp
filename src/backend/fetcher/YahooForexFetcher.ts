import { IDataFetcher, Kline } from "./IDataFetcher";

const BASE_URL = "https://query2.finance.yahoo.com/v8/finance/chart";
const REQUEST_HEADERS = {
  Accept: "application/json",
  "User-Agent": "TradApp/1.0"
};

export class YahooForexFetcher implements IDataFetcher {
  async getKlines(symbol: string, interval = "1h", limit = 250): Promise<Kline[]> {
    return this.fetchCandles(symbol, interval, limit);
  }

  async fetchCandles(symbol: string, interval = "1h", limit = 250): Promise<Kline[]> {
    const period = this.periodForLimit(interval, limit);
    const candles = await this.requestCandles(symbol, interval, { range: period });
    return candles.slice(-Math.max(1, limit));
  }

  async fetchCandlesRange(
    symbol: string,
    interval: string,
    startTime: number,
    endTime: number
  ): Promise<Kline[]> {
    return this.requestCandles(symbol, interval, {
      period1: String(Math.floor(startTime / 1000)),
      period2: String(Math.ceil(endTime / 1000))
    });
  }

  async backfillCandles(symbol: string, interval: string, lookbackDays: number): Promise<Kline[]> {
    const endTime = Date.now();
    return this.fetchCandlesRange(
      symbol,
      interval,
      endTime - lookbackDays * 86_400_000,
      endTime
    );
  }

  private async requestCandles(
    symbol: string,
    interval: string,
    parameters: Record<string, string>
  ): Promise<Kline[]> {
    const requestedInterval = interval === "4h" ? "1h" : this.toProviderInterval(interval);
    const query = new URLSearchParams({
      interval: requestedInterval,
      events: "history",
      includePrePost: "false",
      ...parameters
    });
    const response = await fetch(
      `${BASE_URL}/${encodeURIComponent(this.toProviderSymbol(symbol))}?${query.toString()}`,
      { headers: REQUEST_HEADERS }
    );
    const payload = await response.json();
    const result = payload?.chart?.result?.[0];
    if (!response.ok || payload?.chart?.error || !result) {
      throw new Error(
        `Yahoo Forex candle request failed: ${payload?.chart?.error?.description ?? response.statusText ?? "invalid payload"}`
      );
    }

    const timestamps: number[] = result.timestamp ?? [];
    const quote = result.indicators?.quote?.[0];
    if (!quote || timestamps.length === 0) return [];
    const intervalMs = this.intervalMilliseconds(requestedInterval);
    const candles = timestamps.map((timestamp, index): Kline => ({
      openTime: Number(timestamp) * 1000,
      open: Number(quote.open?.[index]),
      high: Number(quote.high?.[index]),
      low: Number(quote.low?.[index]),
      close: Number(quote.close?.[index]),
      volume: Number(quote.volume?.[index] ?? 0),
      closeTime: Number(timestamp) * 1000 + intervalMs - 1
    }));
    const normalized = this.normalize(candles);
    return interval === "4h" ? this.aggregateFourHour(normalized) : normalized;
  }

  private toProviderSymbol(symbol: string): string {
    const normalized = symbol.toUpperCase().replace(/[^A-Z]/g, "");
    if (normalized.length !== 6) {
      throw new Error(`Invalid Forex symbol: ${symbol}. Use EURUSD or EUR/USD.`);
    }
    return `${normalized}=X`;
  }

  private toProviderInterval(interval: string): string {
    const intervals: Record<string, string> = {
      "1m": "1m",
      "5m": "5m",
      "15m": "15m",
      "30m": "30m",
      "1h": "1h",
      "1d": "1d",
      "1w": "1wk"
    };
    const providerInterval = intervals[interval];
    if (!providerInterval) throw new Error(`Unsupported Forex interval: ${interval}`);
    return providerInterval;
  }

  private periodForLimit(interval: string, limit: number): string {
    const days = Math.ceil(limit * this.intervalMilliseconds(interval) / 86_400_000);
    if (interval === "15m" || interval === "5m" || interval === "1m") {
      return `${Math.min(Math.max(days + 3, 5), 60)}d`;
    }
    if (days <= 5) return "5d";
    if (days <= 30) return "1mo";
    if (days <= 90) return "3mo";
    if (days <= 180) return "6mo";
    if (days <= 365) return "1y";
    return "2y";
  }

  private aggregateFourHour(candles: Kline[]): Kline[] {
    const intervalMs = 4 * 3_600_000;
    const groups = new Map<number, Kline[]>();
    for (const candle of candles) {
      const openTime = Math.floor(candle.openTime / intervalMs) * intervalMs;
      const group = groups.get(openTime) ?? [];
      group.push(candle);
      groups.set(openTime, group);
    }
    return [...groups.entries()].map(([openTime, group]) => ({
      openTime,
      open: group[0].open,
      high: Math.max(...group.map(candle => candle.high)),
      low: Math.min(...group.map(candle => candle.low)),
      close: group[group.length - 1].close,
      volume: group.reduce((sum, candle) => sum + candle.volume, 0),
      closeTime: openTime + intervalMs - 1
    }));
  }

  private normalize(candles: Kline[]): Kline[] {
    return candles
      .filter(this.isValidCandle)
      .sort((a, b) => a.openTime - b.openTime)
      .filter((candle, index, items) =>
        index === 0 || candle.openTime !== items[index - 1].openTime
      );
  }

  private intervalMilliseconds(interval: string): number {
    const value = Number.parseInt(interval, 10);
    if (interval.endsWith("m")) return value * 60_000;
    if (interval.endsWith("h")) return value * 3_600_000;
    if (interval === "1d") return 86_400_000;
    if (interval === "1wk") return 7 * 86_400_000;
    return 3_600_000;
  }

  private isValidCandle(candle: Kline): boolean {
    return [
      candle.openTime,
      candle.open,
      candle.high,
      candle.low,
      candle.close,
      candle.volume,
      candle.closeTime
    ].every(Number.isFinite)
      && candle.high >= candle.low
      && candle.open >= candle.low
      && candle.open <= candle.high
      && candle.close >= candle.low
      && candle.close <= candle.high;
  }
}
