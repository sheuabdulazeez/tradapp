import {
  MarketBias,
  SMCScore,
  TimeframeAnalysis,
  TradeDirection
} from "./types";

interface ScoringInput {
  direction: TradeDirection;
  riskReward: number | null;
  timeframes: Record<string, TimeframeAnalysis>;
}

export class SMCScoringEngine {
  score({ direction, riskReward, timeframes }: ScoringInput): SMCScore {
    const oneDay = timeframes["1d"];
    const fourHour = timeframes["4h"];
    const oneHour = timeframes["1h"];
    const fifteenMinute = timeframes["15m"];
    const desiredBias: MarketBias = direction === "LONG"
      ? "bullish"
      : direction === "SHORT" ? "bearish" : "neutral";
    const all = Object.values(timeframes);
    const reasons: string[] = [];
    if (direction === "NO_TRADE") {
      return {
        total: 0,
        htfBiasAlignment: 0,
        liquiditySweep: 0,
        structureConfirmation: 0,
        obFvgQuality: 0,
        premiumDiscountLocation: 0,
        volumeDisplacement: 0,
        riskReward: 0,
        confidenceLevel: "low",
        reasons: ["No directional higher-timeframe bias and lower-timeframe trigger were found"]
      };
    }

    const htfAligned = desiredBias !== "neutral"
      && oneDay?.bias === desiredBias
      && fourHour?.bias === desiredBias;
    const oneDaySupportive = oneDay?.bias === desiredBias || oneDay?.bias === "neutral";
    const fourHourAligned = fourHour?.bias === desiredBias;
    const ltfTrigger = [oneHour, fifteenMinute].some(timeframe =>
      timeframe?.bias === desiredBias || this.hasDirectionalTrigger(timeframe, direction)
    );
    const effectiveHtfAlignment = fourHourAligned && oneDaySupportive;
    const htfBiasAlignment = effectiveHtfAlignment && ltfTrigger
      ? 20
      : effectiveHtfAlignment ? 12 : htfAligned ? 10 : 0;
    reasons.push(effectiveHtfAlignment && ltfTrigger
      ? "4H bias is supported by 1D context and a 1H/15M trigger"
      : effectiveHtfAlignment
        ? "Higher-timeframe bias exists but no lower-timeframe trigger is confirmed"
        : "Higher-timeframe structure is not aligned");

    const expectedSweep = direction === "LONG"
      ? "LIQUIDITY_SWEEP_BULLISH"
      : "LIQUIDITY_SWEEP_BEARISH";
    const sweeps = all.flatMap(item => item.events).filter(event => event.type === expectedSweep);
    const liquiditySweep = sweeps.length > 0 ? 20 : 0;
    reasons.push(sweeps.length > 0 ? "Directional liquidity sweep confirmed" : "No directional liquidity sweep");

    const expectedStructure = direction === "LONG"
      ? ["BOS_BULLISH", "CHOCH_BULLISH"]
      : ["BOS_BEARISH", "CHOCH_BEARISH"];
    const confirmations = all
      .flatMap(item => item.events)
      .filter(event => expectedStructure.includes(event.type));
    const hasChoch = confirmations.some(event => event.type.startsWith("CHOCH"));
    const structureConfirmation = hasChoch ? 20 : confirmations.length > 0 ? 14 : 0;
    reasons.push(hasChoch
      ? "CHoCH and structure confirmation present"
      : confirmations.length > 0 ? "BOS confirmation present" : "No directional BOS or CHoCH");

    const directionalBlocks = all.flatMap(item => item.orderBlocks)
      .filter(block => block.direction === (direction === "LONG" ? "bullish" : "bearish"));
    const directionalGaps = all.flatMap(item => item.fairValueGaps)
      .filter(gap => gap.direction === (direction === "LONG" ? "bullish" : "bearish"));
    const obFvgQuality = directionalBlocks.length > 0
      ? 15
      : directionalGaps.length > 0 ? 10 : 0;
    reasons.push(directionalBlocks.length > 0
      ? "Valid order block available"
      : directionalGaps.length > 0 ? "Valid fair value gap available" : "No valid OB or FVG entry zone");

    const locationValid = [oneHour, fifteenMinute].some(item =>
      direction === "LONG"
        ? item?.premiumDiscount?.currentZone === "discount"
        : item?.premiumDiscount?.currentZone === "premium"
    );
    const premiumDiscountLocation = locationValid ? 10 : 0;
    reasons.push(locationValid ? "Setup is in the correct dealing-range half" : "Invalid premium/discount location");

    const displacement = Math.max(...all.map(item => item.displacementStrength), 0);
    const volumeDisplacement = displacement >= 2 ? 10 : displacement >= 1.5 ? 7 : 0;
    reasons.push(volumeDisplacement > 0 ? "Displacement candle confirmed" : "Displacement is weak");

    const riskRewardScore = riskReward !== null && riskReward >= 3 ? 5 : 0;
    reasons.push(riskReward !== null && riskReward >= 4
      ? `Risk/reward ${riskReward.toFixed(2)} provides excellent profit space`
      : riskReward !== null && riskReward >= 3
        ? `Risk/reward ${riskReward.toFixed(2)} meets the 3.0 minimum`
        : "Risk/reward is below 3.0 or unavailable");

    const total = htfBiasAlignment
      + liquiditySweep
      + structureConfirmation
      + obFvgQuality
      + premiumDiscountLocation
      + volumeDisplacement
      + riskRewardScore;

    return {
      total,
      htfBiasAlignment,
      liquiditySweep,
      structureConfirmation,
      obFvgQuality,
      premiumDiscountLocation,
      volumeDisplacement,
      riskReward: riskRewardScore,
      confidenceLevel: total >= 80 ? "high" : total >= 65 ? "medium" : "low",
      reasons
    };
  }

  private hasDirectionalTrigger(
    timeframe: TimeframeAnalysis | undefined,
    direction: Exclude<TradeDirection, "NO_TRADE">
  ): boolean {
    if (!timeframe) return false;
    const eventTypes = direction === "LONG"
      ? ["BOS_BULLISH", "CHOCH_BULLISH", "LIQUIDITY_SWEEP_BULLISH"]
      : ["BOS_BEARISH", "CHOCH_BEARISH", "LIQUIDITY_SWEEP_BEARISH"];
    return timeframe.events.some(event => eventTypes.includes(event.type));
  }
}
