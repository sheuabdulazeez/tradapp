import {
  Candle,
  PremiumDiscountRange,
  SMCContext,
  SMCEvent,
  SwingPoint
} from "./types";

export class PremiumDiscountAnalyzer {
  analyze(
    candles: Candle[],
    swings: SwingPoint[],
    context: SMCContext
  ): { range: PremiumDiscountRange | null; events: SMCEvent[] } {
    const high = [...swings].reverse().find(swing => swing.kind === "HIGH");
    const low = [...swings].reverse().find(swing => swing.kind === "LOW");
    if (!high || !low || high.price <= low.price || candles.length === 0) {
      return { range: null, events: [] };
    }

    const equilibrium = low.price + (high.price - low.price) / 2;
    const current = candles[candles.length - 1].close;
    const currentZone = Math.abs(current - equilibrium) / equilibrium < 0.001
      ? "equilibrium"
      : current < equilibrium ? "discount" : "premium";
    const range: PremiumDiscountRange = {
      rangeLow: low.price,
      rangeHigh: high.price,
      equilibrium,
      currentZone
    };
    const common = {
      ...context,
      candleTime: candles[candles.length - 1].openTime,
      strength: 0.8
    };

    return {
      range,
      events: [
        {
          id: `${context.interval}-discount-${common.candleTime}`,
          type: "DISCOUNT_ZONE",
          ...common,
          priceRange: [low.price, equilibrium],
          reason: `Discount half of active dealing range ${low.price}-${high.price}`
        },
        {
          id: `${context.interval}-premium-${common.candleTime}`,
          type: "PREMIUM_ZONE",
          ...common,
          priceRange: [equilibrium, high.price],
          reason: `Premium half of active dealing range ${low.price}-${high.price}`
        }
      ]
    };
  }
}
