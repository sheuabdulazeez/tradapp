import { MarketSymbol } from "./SymbolDiscoveryService";

export interface ScannerCandidate extends MarketSymbol {
  volumeScore: number;
  volatilityScore: number;
  score: number;
}

export class ScannerScoringEngine {
  rank(markets: MarketSymbol[]): ScannerCandidate[] {
    if (markets.length === 0) return [];
    const isForex = markets.every(market => market.exchange === "forex");
    const volumes = markets.map(market => Math.max(market.volume24h ?? 0, 1));
    const minLogVolume = Math.min(...volumes.map(volume => Math.log10(volume)));
    const maxLogVolume = Math.max(...volumes.map(volume => Math.log10(volume)));
    const maxVolatility = Math.max(...markets.map(market => market.volatility24h ?? 0), 1);

    return markets
      .map(market => {
        const logVolume = Math.log10(Math.max(market.volume24h ?? 0, 1));
        const volumeRange = Math.max(maxLogVolume - minLogVolume, 1);
        const volumeScore = isForex
          ? Math.min(55, ((market.liquidityRank ?? 1) / markets.length) * 55)
          : Math.min(55, ((logVolume - minLogVolume) / volumeRange) * 55);
        const volatilityScore = Math.min(45, ((market.volatility24h ?? 0) / maxVolatility) * 45);
        return {
          ...market,
          volumeScore,
          volatilityScore,
          score: volumeScore + volatilityScore
        };
      })
      .sort((a, b) => b.score - a.score);
  }
}
