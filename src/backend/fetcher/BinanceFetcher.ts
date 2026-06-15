import { IDataFetcher, Kline } from './IDataFetcher';

export class BinanceFetcher implements IDataFetcher {
  async getKlines(symbol: string, interval: string = '1h', limit: number = 250): Promise<Kline[]> {
    return this.fetchCandles(symbol, interval, limit);
  }

  async fetchCandles(symbol: string, interval: string = '1h', limit: number = 250): Promise<Kline[]> {
    const cappedLimit = Math.min(Math.max(limit, 1), 1000);
    return this.requestCandles(
      `https://api.binance.com/api/v3/klines?symbol=${encodeURIComponent(symbol)}&interval=${encodeURIComponent(interval)}&limit=${cappedLimit}`
    );
  }

  async fetchCandlesRange(
    symbol: string,
    interval: string,
    startTime: number,
    endTime: number
  ): Promise<Kline[]> {
    const candles: Kline[] = [];
    let cursor = startTime;

    while (cursor <= endTime) {
      const batch = await this.requestCandles(
        `https://api.binance.com/api/v3/klines?symbol=${encodeURIComponent(symbol)}&interval=${encodeURIComponent(interval)}&startTime=${cursor}&endTime=${endTime}&limit=1000`
      );
      if (batch.length === 0) break;

      candles.push(...batch);
      const nextCursor = batch[batch.length - 1].openTime + 1;
      if (nextCursor <= cursor) break;
      cursor = nextCursor;

      if (batch.length === 1000) await this.delay(120);
      else break;
    }

    return this.normalize(candles);
  }

  async backfillCandles(symbol: string, interval: string, lookbackDays: number): Promise<Kline[]> {
    const endTime = Date.now();
    const startTime = endTime - lookbackDays * 24 * 60 * 60 * 1000;
    return this.fetchCandlesRange(symbol, interval, startTime, endTime);
  }

  private async requestCandles(url: string): Promise<Kline[]> {
    const res = await fetch(url);
    if (!res.ok) {
      throw new Error(`Binance candle request failed (${res.status}): ${await res.text()}`);
    }

    const raw = await res.json();
    if (!Array.isArray(raw)) {
      throw new Error('Binance returned an invalid candle payload');
    }

    return this.normalize(raw.map((item: any[]) => ({
      openTime: Number(item[0]),
      open: Number(item[1]),
      high: Number(item[2]),
      low: Number(item[3]),
      close: Number(item[4]),
      volume: Number(item[5]),
      closeTime: Number(item[6])
    })));
  }

  private normalize(candles: Kline[]): Kline[] {
    return candles
      .filter(this.isValidCandle)
      .sort((a, b) => a.openTime - b.openTime)
      .filter((candle, index, items) => index === 0 || candle.openTime !== items[index - 1].openTime);
  }

  private isValidCandle(candle: Kline): boolean {
    const values = [
      candle.openTime, candle.open, candle.high, candle.low,
      candle.close, candle.volume, candle.closeTime
    ];
    return values.every(Number.isFinite)
      && candle.openTime >= 0
      && candle.high >= candle.low
      && candle.open >= candle.low
      && candle.open <= candle.high
      && candle.close >= candle.low
      && candle.close <= candle.high
      && candle.volume >= 0;
  }

  private delay(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }
}
