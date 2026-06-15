import { Candle, LiquidityZone, SMCContext, SMCEvent, SwingPoint } from "./types";

export class LiquidityDetector {
  detect(
    candles: Candle[],
    swings: SwingPoint[],
    context: SMCContext
  ): { zones: LiquidityZone[]; events: SMCEvent[] } {
    const tolerance = this.toleranceFor(context);
    const zones = [
      ...this.equalLevels(swings, tolerance),
      ...this.majorSwingLevels(swings),
      ...this.periodLevels(candles),
      ...this.roundNumberLevels(candles, context)
    ];
    const sweptZones = zones.map(zone => this.withSweep(zone, candles));
    const events = sweptZones.flatMap(zone => this.eventsFor(zone, context));
    return { zones: sweptZones, events };
  }

  private equalLevels(swings: SwingPoint[], tolerance: number): LiquidityZone[] {
    const zones: LiquidityZone[] = [];
    for (const kind of ["HIGH", "LOW"] as const) {
      const points = swings.filter(swing => swing.kind === kind);
      for (let index = 1; index < points.length; index++) {
        const previous = points[index - 1];
        const current = points[index];
        const difference = Math.abs(current.price - previous.price) / previous.price;
        if (difference <= tolerance) {
          const center = (current.price + previous.price) / 2;
          zones.push({
            kind: kind === "HIGH" ? "equal_high" : "equal_low",
            side: kind === "HIGH" ? "buy" : "sell",
            priceRange: [center * (1 - tolerance), center * (1 + tolerance)],
            candleTime: current.candleTime,
            strength: Math.min(1, 0.7 + (tolerance - difference) / tolerance * 0.3),
            swept: false,
            sweepCandleTime: null
          });
        }
      }
    }
    return zones;
  }

  private majorSwingLevels(swings: SwingPoint[]): LiquidityZone[] {
    return swings
      .filter(swing => swing.strength >= 0.65)
      .slice(-8)
      .map(swing => ({
        kind: swing.kind === "HIGH" ? "major_swing_high" : "major_swing_low",
        side: swing.kind === "HIGH" ? "buy" : "sell",
        priceRange: [swing.price, swing.price] as [number, number],
        candleTime: swing.candleTime,
        strength: swing.strength,
        swept: false,
        sweepCandleTime: null
      }));
  }

  private periodLevels(candles: Candle[]): LiquidityZone[] {
    if (candles.length < 2) return [];
    const latest = candles[candles.length - 1];
    const dayStart = latest.openTime - 24 * 60 * 60 * 1000;
    const weekStart = latest.openTime - 7 * 24 * 60 * 60 * 1000;
    const previousDay = candles.filter(candle => candle.openTime >= dayStart && candle.openTime < latest.openTime);
    const previousWeek = candles.filter(candle => candle.openTime >= weekStart && candle.openTime < latest.openTime);
    const zones: LiquidityZone[] = [];

    if (previousDay.length > 0) {
      zones.push(this.periodZone(previousDay, "previous_day_high", "buy"));
      zones.push(this.periodZone(previousDay, "previous_day_low", "sell"));
    }
    if (previousWeek.length > 0) {
      zones.push(this.periodZone(previousWeek, "weekly_high", "buy"));
      zones.push(this.periodZone(previousWeek, "weekly_low", "sell"));
    }
    return zones;
  }

  private periodZone(
    candles: Candle[],
    kind: LiquidityZone["kind"],
    side: LiquidityZone["side"]
  ): LiquidityZone {
    const price = side === "buy"
      ? Math.max(...candles.map(candle => candle.high))
      : Math.min(...candles.map(candle => candle.low));
    return {
      kind,
      side,
      priceRange: [price, price],
      candleTime: candles[candles.length - 1].openTime,
      strength: kind.startsWith("weekly") ? 0.9 : 0.8,
      swept: false,
      sweepCandleTime: null
    };
  }

  private roundNumberLevels(candles: Candle[], context: SMCContext): LiquidityZone[] {
    if (candles.length === 0) return [];
    const current = candles[candles.length - 1].close;
    const magnitude = context.exchange === "forex"
      ? context.symbol.endsWith("JPY") ? 1 : 0.01
      : Math.pow(10, Math.max(0, Math.floor(Math.log10(current)) - 1));
    const lower = Math.floor(current / magnitude) * magnitude;
    const upper = lower + magnitude;
    return [lower, upper].map(price => ({
      kind: "round_number",
      side: price >= current ? "buy" : "sell",
      priceRange: [price, price] as [number, number],
      candleTime: candles[candles.length - 1].openTime,
      strength: 0.5,
      swept: false,
      sweepCandleTime: null
    }));
  }

  private withSweep(zone: LiquidityZone, candles: Candle[]): LiquidityZone {
    const level = (zone.priceRange[0] + zone.priceRange[1]) / 2;
    const later = candles.filter(candle => candle.openTime > zone.candleTime);
    const sweep = later.find(candle =>
      zone.side === "buy"
        ? candle.high > level && candle.close < level
        : candle.low < level && candle.close > level
    );
    return {
      ...zone,
      swept: Boolean(sweep),
      sweepCandleTime: sweep?.openTime ?? null
    };
  }

  private eventsFor(zone: LiquidityZone, context: SMCContext): SMCEvent[] {
    const base: SMCEvent = {
      id: `${context.interval}-liquidity-${zone.kind}-${zone.candleTime}`,
      type: zone.side === "buy" ? "LIQUIDITY_HIGH" : "LIQUIDITY_LOW",
      ...context,
      priceRange: zone.priceRange,
      candleTime: zone.candleTime,
      strength: zone.strength,
      reason: `${zone.kind.replaceAll("_", " ")} liquidity at ${zone.priceRange[0]}`,
      metadata: { liquidityKind: zone.kind, swept: zone.swept }
    };
    if (!zone.swept || !zone.sweepCandleTime) return [base];
    return [
      base,
      {
        ...base,
        id: `${base.id}-sweep`,
        type: zone.side === "sell"
          ? "LIQUIDITY_SWEEP_BULLISH"
          : "LIQUIDITY_SWEEP_BEARISH",
        candleTime: zone.sweepCandleTime,
        reason: `${zone.side === "sell" ? "Sell-side" : "Buy-side"} liquidity swept and candle closed back inside`
      }
    ];
  }

  private toleranceFor(context: SMCContext): number {
    if (context.exchange === "forex") return 0.0005;
    const base = context.symbol.toUpperCase().replace(/USDT|USDC|USD$/, "");
    return base === "BTC" || base === "ETH" ? 0.001 : 0.002;
  }
}
