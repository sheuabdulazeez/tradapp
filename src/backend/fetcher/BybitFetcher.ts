import { IDataFetcher, Kline } from './IDataFetcher';

export class BybitFetcher implements IDataFetcher {
  async getKlines(symbol: string, interval: string = '1h', limit: number = 250): Promise<Kline[]> {
    return this.fetchCandles(symbol, interval, limit);
  }

  async fetchCandles(symbol: string, interval: string = '1h', limit: number = 250): Promise<Kline[]> {
    const cappedLimit = Math.min(Math.max(limit, 1), 1000);
    return this.requestCandles(
      symbol,
      interval,
      `limit=${cappedLimit}`
    );
  }

  async fetchCandlesRange(
    symbol: string,
    interval: string,
    startTime: number,
    endTime: number
  ): Promise<Kline[]> {
    const candles: Kline[] = [];
    let cursorEnd = endTime;

    while (cursorEnd >= startTime) {
      const batch = await this.requestCandles(
        symbol,
        interval,
        `start=${startTime}&end=${cursorEnd}&limit=1000`
      );
      if (batch.length === 0) break;

      candles.push(...batch);
      const nextEnd = batch[0].openTime - 1;
      if (nextEnd >= cursorEnd) break;
      cursorEnd = nextEnd;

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

  private async requestCandles(symbol: string, interval: string, query: string): Promise<Kline[]> {
    const bybitInterval = this.convertInterval(interval);
    const res = await fetch(
      `https://api.bybit.com/v5/market/kline?category=spot&symbol=${encodeURIComponent(symbol)}&interval=${bybitInterval}&${query}`
    );
    if (!res.ok) {
      throw new Error(`Bybit candle request failed (${res.status}): ${await res.text()}`);
    }

    const data = await res.json();
    if (data.retCode !== 0 || !Array.isArray(data.result?.list)) {
      throw new Error(`Bybit candle request failed: ${data.retMsg || 'invalid payload'}`);
    }

    return this.normalize(data.result.list.map((item: any[]) => ({
      openTime: Number(item[0]),
      open: Number(item[1]),
      high: Number(item[2]),
      low: Number(item[3]),
      close: Number(item[4]),
      volume: Number(item[5]),
      closeTime: Number(item[0]) + this.intervalMilliseconds(interval) - 1
    })));
  }

  private convertInterval(interval: string): string {
    const map: { [key: string]: string } = {
      '1m': '1',
      '3m': '3',
      '5m': '5',
      '15m': '15',
      '30m': '30',
      '1h': '60',
      '2h': '120',
      '4h': '240',
      '6h': '360',
      '12h': '720',
      '1d': 'D',
      '1w': 'W',
      '1M': 'M'
    };
    return map[interval] || '60';
  }

  private intervalMilliseconds(interval: string): number {
    const value = Number.parseInt(interval, 10);
    if (interval.endsWith('m')) return value * 60_000;
    if (interval.endsWith('h')) return value * 3_600_000;
    if (interval.endsWith('d')) return value * 86_400_000;
    if (interval.endsWith('w')) return value * 7 * 86_400_000;
    return 3_600_000;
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
