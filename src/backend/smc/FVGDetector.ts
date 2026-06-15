import { Candle, FairValueGap, SMCContext, SMCEvent } from "./types";

export class FVGDetector {
  detect(candles: Candle[], context: SMCContext): { gaps: FairValueGap[]; events: SMCEvent[] } {
    const gaps: FairValueGap[] = [];
    for (let index = 2; index < candles.length; index++) {
      const first = candles[index - 2];
      const displacement = candles[index - 1];
      const third = candles[index];
      const averageBody = this.averageBody(candles.slice(Math.max(0, index - 22), index - 2));
      const body = Math.abs(displacement.close - displacement.open);
      const displacementRatio = body / Math.max(averageBody, Number.EPSILON);
      if (displacementRatio < 1.5) continue;

      if (first.high < third.low) {
        gaps.push(this.gap("bullish", [first.high, third.low], index, third.openTime, displacementRatio, candles));
      } else if (first.low > third.high) {
        gaps.push(this.gap("bearish", [third.high, first.low], index, third.openTime, displacementRatio, candles));
      }
    }

    const valid = gaps.filter(gap => !gap.mitigated);
    return {
      gaps: valid,
      events: valid.map(gap => ({
        id: `${context.interval}-fvg-${gap.direction}-${gap.candleTime}`,
        type: gap.direction === "bullish" ? "FVG_BULLISH" : "FVG_BEARISH",
        ...context,
        priceRange: gap.priceRange,
        candleTime: gap.candleTime,
        strength: Math.min(1, gap.displacementRatio / 3),
        reason: `${gap.direction} three-candle imbalance with ${gap.displacementRatio.toFixed(2)}x body displacement`,
        metadata: { displacementRatio: gap.displacementRatio }
      }))
    };
  }

  private gap(
    direction: FairValueGap["direction"],
    priceRange: [number, number],
    candleIndex: number,
    candleTime: number,
    displacementRatio: number,
    candles: Candle[]
  ): FairValueGap {
    const future = candles.slice(candleIndex + 1);
    const mitigated = future.some(candle =>
      direction === "bullish"
        ? candle.low <= priceRange[0]
        : candle.high >= priceRange[1]
    );
    return {
      direction,
      priceRange,
      candleTime,
      candleIndex,
      displacementRatio,
      mitigated
    };
  }

  private averageBody(candles: Candle[]): number {
    if (candles.length === 0) return 0;
    return candles.reduce((sum, candle) => sum + Math.abs(candle.close - candle.open), 0) / candles.length;
  }
}
