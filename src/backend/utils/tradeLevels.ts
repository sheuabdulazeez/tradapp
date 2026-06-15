import { Direction, LevelsConfig } from "../types";
type AnalysisResult = {
  entry: number | null;
  tp1: number | null;
  tp2: number | null;
  sl: number | null;
  entryType: string | null;
}


export function calculateTradeLevelsWithSR(price: number, direction: Direction, support: number, resistance: number, options: LevelsConfig): AnalysisResult {
  const { atr = null, riskRewardRatio = 2, userMode = 'balanced' } = options;
  let entry: AnalysisResult["entry"] = price;
  let entryType: AnalysisResult["entryType"] = 'Market';
  let tp1: AnalysisResult["tp1"] = null,
    tp2: AnalysisResult["tp2"] = null,
    sl: AnalysisResult["sl"] = null;

  const priceRange = resistance - support;
  const midPoint = support + (priceRange / 2);
  const volatilityFactor = atr ? atr / price : 0.01; // Default to 1% if no ATR

  if (direction !== 'HOLD') {
    // Calculate optimal entry based on user mode and market position
    if (userMode === 'conservative') {
      if (direction === 'LONG' && price > support) {
        // Enter near support with a small buffer
        entry = support + (priceRange * 0.1);
        entryType = 'Limit';
      } else if (direction === 'SHORT' && price < resistance) {
        // Enter near resistance with a small buffer
        entry = resistance - (priceRange * 0.1);
        entryType = 'Limit';
      }
    } else if (userMode === 'aggressive') {
      // Aggressive entries closer to current price
      entry = price;
      entryType = 'Market';
    } else { // balanced mode
      if (direction === 'LONG') {
        entry = price > midPoint ? price : support + (priceRange * 0.2);
      } else {
        entry = price < midPoint ? price : resistance - (priceRange * 0.2);
      }
      entryType = price === entry ? 'Market' : 'Limit';
    }

    // Calculate stop loss and take profit levels
    if (direction === 'LONG') {
      // Dynamic stop loss based on volatility and support level
      const volatilityStop = entry * (1 - volatilityFactor * 1.5);
      const structuralStop = support * 0.995; // Slightly below support
      sl = +Math.max(volatilityStop, structuralStop).toFixed(4);

      // Take profits based on risk-reward and resistance
      const r1 = entry + (entry - sl) * riskRewardRatio * 0.5;
      const r2 = entry + (entry - sl) * riskRewardRatio;
      tp1 = +Math.min(r1, resistance * 0.99).toFixed(4);
      tp2 = +Math.min(r2, resistance * 0.995).toFixed(4);
    } else if (direction === 'SHORT') {
      // Dynamic stop loss based on volatility and resistance level
      const volatilityStop = entry * (1 + volatilityFactor * 1.5);
      const structuralStop = resistance * 1.005; // Slightly above resistance
      sl = +Math.min(volatilityStop, structuralStop).toFixed(4);

      // Take profits based on risk-reward and support
      const r1 = entry - (sl - entry) * riskRewardRatio * 0.5;
      const r2 = entry - (sl - entry) * riskRewardRatio;
      tp1 = +Math.max(r1, support * 1.01).toFixed(4);
      tp2 = +Math.max(r2, support * 1.005).toFixed(4);
    }
  } else {
    entry = null;
    tp1 = null;
    tp2 = null;
    sl = null;
    entryType = null;
  }

  return {
    entry: entry ? +entry.toFixed(4) : null,
    tp1,
    tp2,
    sl,
    entryType
  };
}