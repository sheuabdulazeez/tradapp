import { marketDataService, StoredSymbol } from "../../database/marketDataService";
import { Exchange } from "../smc/types";

export interface MarketSymbol extends StoredSymbol {
  lastPrice: number;
  liquidityRank?: number;
}

export class SymbolDiscoveryService {
  async fetchMarkets(exchange: Exchange): Promise<MarketSymbol[]> {
    const symbols = exchange === "binance"
      ? await this.fetchBinance()
      : exchange === "bybit"
        ? await this.fetchBybit()
        : await this.fetchForex();
    await marketDataService.upsertSymbols(symbols);
    return symbols;
  }

  async fetchUSDTMarkets(exchange: Exchange): Promise<MarketSymbol[]> {
    return this.fetchMarkets(exchange);
  }

  private async fetchBinance(): Promise<MarketSymbol[]> {
    const [exchangeResponse, tickerResponse] = await Promise.all([
      fetch("https://api.binance.com/api/v3/exchangeInfo"),
      fetch("https://api.binance.com/api/v3/ticker/24hr")
    ]);
    if (!exchangeResponse.ok || !tickerResponse.ok) {
      throw new Error("Binance symbol discovery failed");
    }
    const exchangeInfo = await exchangeResponse.json();
    const tickers = await tickerResponse.json();
    const tickerMap = new Map<string, any>(
      tickers.map((ticker: any) => [ticker.symbol, ticker])
    );

    return exchangeInfo.symbols
      .filter((item: any) =>
        item.quoteAsset === "USDT"
        && item.status === "TRADING"
        && item.isSpotTradingAllowed !== false
      )
      .map((item: any) => {
        const ticker = tickerMap.get(item.symbol);
        const lastPrice = Number(ticker?.lastPrice ?? 0);
        const high = Number(ticker?.highPrice ?? lastPrice);
        const low = Number(ticker?.lowPrice ?? lastPrice);
        return {
          exchange: "binance" as const,
          symbol: item.symbol,
          baseAsset: item.baseAsset,
          quoteAsset: item.quoteAsset,
          status: item.status,
          volume24h: Number(ticker?.quoteVolume ?? 0),
          volatility24h: lastPrice > 0 ? ((high - low) / lastPrice) * 100 : 0,
          lastPrice
        };
      });
  }

  private async fetchBybit(): Promise<MarketSymbol[]> {
    const [instrumentsResponse, tickersResponse] = await Promise.all([
      fetch("https://api.bybit.com/v5/market/instruments-info?category=spot&limit=1000"),
      fetch("https://api.bybit.com/v5/market/tickers?category=spot")
    ]);
    if (!instrumentsResponse.ok || !tickersResponse.ok) {
      throw new Error("Bybit symbol discovery failed");
    }
    const instruments = await instrumentsResponse.json();
    const tickers = await tickersResponse.json();
    if (instruments.retCode !== 0 || tickers.retCode !== 0) {
      throw new Error(`Bybit symbol discovery failed: ${instruments.retMsg || tickers.retMsg}`);
    }
    const tickerMap = new Map<string, any>(
      tickers.result.list.map((ticker: any) => [ticker.symbol, ticker])
    );

    return instruments.result.list
      .filter((item: any) => item.quoteCoin === "USDT" && item.status === "Trading")
      .map((item: any) => {
        const ticker = tickerMap.get(item.symbol);
        const lastPrice = Number(ticker?.lastPrice ?? 0);
        const high = Number(ticker?.highPrice24h ?? lastPrice);
        const low = Number(ticker?.lowPrice24h ?? lastPrice);
        return {
          exchange: "bybit" as const,
          symbol: item.symbol,
          baseAsset: item.baseCoin,
          quoteAsset: item.quoteCoin,
          status: item.status,
          volume24h: Number(ticker?.turnover24h ?? 0),
          volatility24h: lastPrice > 0 ? ((high - low) / lastPrice) * 100 : 0,
          lastPrice
        };
      });
  }

  private async fetchForex(): Promise<MarketSymbol[]> {
    const pairs = [
      "EURUSD",
      "USDJPY",
      "GBPUSD",
      "USDCHF",
      "AUDUSD",
      "USDCAD",
      "NZDUSD",
      "EURGBP",
      "EURJPY",
      "GBPJPY",
      "AUDJPY",
      "CADJPY",
      "CHFJPY",
      "NZDJPY",
      "EURCHF",
      "EURCAD",
      "EURAUD",
      "GBPAUD",
      "GBPCAD",
      "AUDCAD"
    ];
    const results: MarketSymbol[] = [];
    for (let index = 0; index < pairs.length; index += 2) {
      const batch = await Promise.all(
        pairs.slice(index, index + 2).map(async (pair, offset) => {
          const response = await fetch(
            `https://query2.finance.yahoo.com/v8/finance/chart/${pair}%3DX?interval=1d&range=5d`,
            { headers: { Accept: "application/json", "User-Agent": "TradApp/1.0" } }
          );
          const payload = await response.json();
          const result = payload?.chart?.result?.[0];
          const quote = result?.indicators?.quote?.[0];
          const closes = (quote?.close ?? []).filter(Number.isFinite);
          const highs = (quote?.high ?? []).filter(Number.isFinite);
          const lows = (quote?.low ?? []).filter(Number.isFinite);
          const lastPrice = Number(closes[closes.length - 1] ?? result?.meta?.regularMarketPrice ?? 0);
          if (!response.ok || !result || lastPrice <= 0 || highs.length === 0 || lows.length === 0) {
            return null;
          }
          const baseAsset = pair.slice(0, 3);
          const quoteAsset = pair.slice(3);
          return {
            exchange: "forex" as const,
            symbol: pair,
            baseAsset,
            quoteAsset,
            status: "Trading",
            volume24h: 0,
            volatility24h: ((Math.max(...highs) - Math.min(...lows)) / lastPrice) * 100,
            lastPrice,
            liquidityRank: pairs.length - index - offset
          };
        })
      );
      for (const market of batch) {
        if (market) results.push(market);
      }
      if (index + 2 < pairs.length) await new Promise(resolve => setTimeout(resolve, 100));
    }
    if (results.length === 0) {
      throw new Error("Keyless Forex discovery is temporarily unavailable.");
    }
    return results;
  }
}
