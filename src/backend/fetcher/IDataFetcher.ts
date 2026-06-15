export interface Kline {
  openTime: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
  closeTime: number;
}

export interface IDataFetcher {
  getKlines(symbol: string, interval?: string, limit?: number): Promise<Kline[]>;
  fetchCandles(symbol: string, interval?: string, limit?: number): Promise<Kline[]>;
  fetchCandlesRange(
    symbol: string,
    interval: string,
    startTime: number,
    endTime: number
  ): Promise<Kline[]>;
  backfillCandles(symbol: string, interval: string, lookbackDays: number): Promise<Kline[]>;
}
