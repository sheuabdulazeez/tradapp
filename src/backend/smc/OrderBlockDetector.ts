import {
  Candle,
  LiquidityZone,
  OrderBlock,
  PremiumDiscountRange,
  SMCContext,
  SMCEvent
} from "./types";

export class OrderBlockDetector {
  detect(
    candles: Candle[],
    structureEvents: SMCEvent[],
    liquidityZones: LiquidityZone[],
    range: PremiumDiscountRange | null,
    context: SMCContext
  ): { orderBlocks: OrderBlock[]; events: SMCEvent[] } {
    const blocks: OrderBlock[] = [];
    const breaks = structureEvents.filter(event =>
      event.type.startsWith("BOS_") || event.type.startsWith("CHOCH_")
    );

    for (const event of breaks) {
      const breakIndex = candles.findIndex(candle => candle.openTime === event.candleTime);
      if (breakIndex < 1) continue;
      const bullish = event.type.endsWith("BULLISH");
      let sourceIndex = -1;
      for (let index = breakIndex - 1; index >= Math.max(0, breakIndex - 8); index--) {
        const candle = candles[index];
        if (bullish ? candle.close < candle.open : candle.close > candle.open) {
          sourceIndex = index;
          break;
        }
      }
      if (sourceIndex < 0) continue;

      const source = candles[sourceIndex];
      const zone: [number, number] = bullish
        ? [source.low, source.open]
        : [source.open, source.high];
      if (!this.inCorrectRange(zone, bullish, range)) continue;

      const nearSweep = liquidityZones.some(liquidity =>
        liquidity.swept
        && liquidity.sweepCandleTime !== null
        && Math.abs(liquidity.sweepCandleTime - event.candleTime)
          <= this.averageSpacing(candles) * 10
      );
      if (!nearSweep) continue;

      const future = candles.slice(breakIndex + 1);
      const mitigated = future.some(candle =>
        bullish ? candle.low <= zone[0] : candle.high >= zone[1]
      );
      if (mitigated) continue;

      blocks.push({
        direction: bullish ? "bullish" : "bearish",
        priceRange: zone,
        candleTime: source.openTime,
        candleIndex: sourceIndex,
        strength: Math.min(1, 0.7 + event.strength * 0.3),
        mitigated,
        sourceEvent: event.type.startsWith("CHOCH") ? "CHOCH" : "BOS"
      });
    }

    return {
      orderBlocks: blocks,
      events: blocks.map(block => ({
        id: `${context.interval}-ob-${block.direction}-${block.candleTime}`,
        type: block.direction === "bullish"
          ? "ORDER_BLOCK_BULLISH"
          : "ORDER_BLOCK_BEARISH",
        ...context,
        priceRange: block.priceRange,
        candleTime: block.candleTime,
        strength: block.strength,
        reason: `${block.direction} order block preceding ${block.sourceEvent}, near a liquidity sweep and in valid dealing-range location`
      }))
    };
  }

  private inCorrectRange(
    zone: [number, number],
    bullish: boolean,
    range: PremiumDiscountRange | null
  ): boolean {
    if (!range) return false;
    const midpoint = (zone[0] + zone[1]) / 2;
    return bullish ? midpoint < range.equilibrium : midpoint > range.equilibrium;
  }

  private averageSpacing(candles: Candle[]): number {
    if (candles.length < 2) return 1;
    return (candles[candles.length - 1].openTime - candles[0].openTime) / (candles.length - 1);
  }
}
