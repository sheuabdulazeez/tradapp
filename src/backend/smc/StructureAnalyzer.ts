import {
  Candle,
  LiquidityZone,
  MarketBias,
  MarketStructure,
  SMCContext,
  SMCEvent,
  SwingPoint
} from "./types";

export class StructureAnalyzer {
  analyze(
    candles: Candle[],
    swings: SwingPoint[],
    context: SMCContext,
    liquidityZones: LiquidityZone[] = []
  ): MarketStructure {
    const swingEvents = swings.flatMap(swing => this.swingEvents(swing, context));
    const breakEvents = this.detectBreaks(candles, swings, context);
    const preliminaryBias = this.determineBias(swings);
    const chochEvents = this.detectChoch(
      candles,
      swings,
      liquidityZones,
      context,
      preliminaryBias
    );
    const events = [...swingEvents, ...breakEvents, ...chochEvents]
      .sort((a, b) => a.candleTime - b.candleTime);
    const latestHigh = [...swings].reverse().find(swing => swing.kind === "HIGH") ?? null;
    const latestLow = [...swings].reverse().find(swing => swing.kind === "LOW") ?? null;
    const latestHigherLow = [...swings].reverse().find(swing => swing.label === "HL") ?? null;
    const latestLowerHigh = [...swings].reverse().find(swing => swing.label === "LH") ?? null;

    return {
      bias: this.biasAfterChoch(preliminaryBias, chochEvents),
      swings,
      latestHigh,
      latestLow,
      latestHigherLow,
      latestLowerHigh,
      events,
      reason: this.structureReason(swings, preliminaryBias, chochEvents)
    };
  }

  private determineBias(swings: SwingPoint[]): MarketBias {
    const recent = swings.slice(-6);
    const labels = new Set(recent.map(swing => swing.label));
    if (labels.has("HH") && labels.has("HL") && !labels.has("LL")) return "bullish";
    if (labels.has("LH") && labels.has("LL") && !labels.has("HH")) return "bearish";

    const highs = recent.filter(swing => swing.kind === "HIGH").slice(-2);
    const lows = recent.filter(swing => swing.kind === "LOW").slice(-2);
    if (highs.length === 2 && lows.length === 2) {
      if (highs[1].price > highs[0].price && lows[1].price > lows[0].price) return "bullish";
      if (highs[1].price < highs[0].price && lows[1].price < lows[0].price) return "bearish";
    }
    return "neutral";
  }

  private detectBreaks(candles: Candle[], swings: SwingPoint[], context: SMCContext): SMCEvent[] {
    const events: SMCEvent[] = [];
    for (const swing of swings) {
      const laterCandles = candles.slice(swing.candleIndex + 1);
      const breakIndex = laterCandles.findIndex(candle =>
        swing.kind === "HIGH" ? candle.close > swing.price : candle.close < swing.price
      );
      if (breakIndex < 0) continue;
      const candle = laterCandles[breakIndex];
      events.push(this.event(
        swing.kind === "HIGH" ? "BOS_BULLISH" : "BOS_BEARISH",
        context,
        [swing.price, swing.price],
        candle.openTime,
        swing.strength,
        `Candle closed ${swing.kind === "HIGH" ? "above" : "below"} confirmed swing ${swing.label} at ${swing.price}`,
        { brokenSwingTime: swing.candleTime }
      ));
    }
    return this.dedupe(events);
  }

  private detectChoch(
    candles: Candle[],
    swings: SwingPoint[],
    zones: LiquidityZone[],
    context: SMCContext,
    priorBias: MarketBias
  ): SMCEvent[] {
    if (priorBias === "neutral") return [];
    const sweptSide = priorBias === "bearish" ? "sell" : "buy";
    const swept = [...zones].reverse().find(zone => zone.swept && zone.side === sweptSide);
    if (!swept?.sweepCandleTime) return [];
    const sweepCandleTime = swept.sweepCandleTime;

    const trigger = priorBias === "bearish"
      ? [...swings].reverse().find(swing => swing.label === "LH")
      : [...swings].reverse().find(swing => swing.label === "HL");
    if (!trigger) return [];

    const breakCandle = candles.find(candle =>
      candle.openTime >= sweepCandleTime
      && (priorBias === "bearish" ? candle.close > trigger.price : candle.close < trigger.price)
    );
    if (!breakCandle) return [];

    return [this.event(
      priorBias === "bearish" ? "CHOCH_BULLISH" : "CHOCH_BEARISH",
      context,
      [trigger.price, trigger.price],
      breakCandle.openTime,
      Math.min(1, (trigger.strength + swept.strength) / 2),
      `${priorBias === "bearish" ? "Sell-side" : "Buy-side"} liquidity was swept before a close through the latest ${trigger.label}`,
      { sweepCandleTime, triggerSwingTime: trigger.candleTime }
    )];
  }

  private swingEvents(swing: SwingPoint, context: SMCContext): SMCEvent[] {
    return [
      this.event(
        swing.kind === "HIGH" ? "SWING_HIGH" : "SWING_LOW",
        context,
        [swing.price, swing.price],
        swing.candleTime,
        swing.strength,
        `Confirmed swing ${swing.kind.toLowerCase()}`
      ),
      this.event(
        swing.label,
        context,
        [swing.price, swing.price],
        swing.candleTime,
        swing.strength,
        `Market structure labeled this swing ${swing.label}`
      )
    ];
  }

  private biasAfterChoch(bias: MarketBias, events: SMCEvent[]): MarketBias {
    const latest = events[events.length - 1];
    if (latest?.type === "CHOCH_BULLISH") return "bullish";
    if (latest?.type === "CHOCH_BEARISH") return "bearish";
    return bias;
  }

  private structureReason(
    swings: SwingPoint[],
    bias: MarketBias,
    chochEvents: SMCEvent[]
  ): string {
    if (chochEvents.length > 0) return chochEvents[chochEvents.length - 1].reason;
    const labels = swings.slice(-4).map(swing => swing.label).join(", ");
    return labels ? `${bias} structure from recent swings: ${labels}` : "Insufficient confirmed swings";
  }

  private event(
    type: SMCEvent["type"],
    context: SMCContext,
    priceRange: [number, number],
    candleTime: number,
    strength: number,
    reason: string,
    metadata?: Record<string, unknown>
  ): SMCEvent {
    return {
      id: `${context.interval}-${type}-${candleTime}-${priceRange[0]}`,
      type,
      ...context,
      priceRange,
      candleTime,
      strength,
      reason,
      metadata
    };
  }

  private dedupe(events: SMCEvent[]): SMCEvent[] {
    const seen = new Set<string>();
    return events.filter(event => {
      const key = `${event.type}-${event.candleTime}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }
}
