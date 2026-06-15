import { IDataFetcher } from './IDataFetcher';
import { BinanceFetcher } from './BinanceFetcher';
import { BybitFetcher } from './BybitFetcher';
import { YahooForexFetcher } from './YahooForexFetcher';

export type Platform = 'binance' | 'bybit' | 'forex';

export class FetcherFactory {
  private static instance: FetcherFactory;
  private fetchers: Map<Platform, IDataFetcher>;

  private constructor() {
    this.fetchers = new Map<Platform, IDataFetcher>([
      ['binance', new BinanceFetcher()],
      ['bybit', new BybitFetcher()],
      ['forex', new YahooForexFetcher()]
    ]);
  }

  public static getInstance(): FetcherFactory {
    if (!FetcherFactory.instance) {
      FetcherFactory.instance = new FetcherFactory();
    }
    return FetcherFactory.instance;
  }

  public getFetcher(platform: Platform): IDataFetcher {
    const fetcher = this.fetchers.get(platform);
    if (!fetcher) {
      throw new Error(`Unsupported platform: ${platform}`);
    }
    return fetcher;
  }
}
