import { Exchange } from "../smc/types";
import { marketDataService } from "../../database/marketDataService";
import { ScannerCandidate, ScannerScoringEngine } from "./ScannerScoringEngine";
import { SymbolDiscoveryService } from "./SymbolDiscoveryService";

export class MarketScanner {
  constructor(
    private symbolDiscovery = new SymbolDiscoveryService(),
    private scoringEngine = new ScannerScoringEngine()
  ) {}

  async scan(exchange: Exchange, limit = 20): Promise<ScannerCandidate[]> {
    const markets = await this.symbolDiscovery.fetchMarkets(exchange);
    const candidates = this.scoringEngine
      .rank(markets.filter(market =>
        this.isEligibleMarket(
          exchange,
          market.baseAsset,
          market.lastPrice,
          market.volume24h,
          market.volatility24h
        )
      ))
      .slice(0, limit);
    await marketDataService.saveScannerResults(candidates.map(candidate => ({
      exchange: candidate.exchange,
      symbol: candidate.symbol,
      score: candidate.score,
      volumeScore: candidate.volumeScore,
      volatilityScore: candidate.volatilityScore,
      payload: {
        lastPrice: candidate.lastPrice,
        volume24h: candidate.volume24h,
        volatility24h: candidate.volatility24h
      }
    })));
    return candidates;
  }

  private isEligibleMarket(
    exchange: Exchange,
    baseAsset: string,
    lastPrice: number,
    volume24h?: number,
    volatility24h?: number
  ): boolean {
    const excludedBases = new Set([
      "USDC", "FDUSD", "TUSD", "USDP", "DAI", "BUSD",
      "EUR", "EURT", "TRY", "BRL", "GBP", "AUD"
    ]);
    const leveragedSuffixes = ["UP", "DOWN", "BULL", "BEAR"];
    if (exchange === "forex") {
      return lastPrice > 0 && (volatility24h ?? 0) >= 0.05;
    }
    return lastPrice > 0
      && (volume24h ?? 0) > 0
      && (volatility24h ?? 0) >= 0.5
      && !excludedBases.has(baseAsset.toUpperCase())
      && !leveragedSuffixes.some(suffix => baseAsset.toUpperCase().endsWith(suffix));
  }
}
