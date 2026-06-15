import { Candle, SwingPoint } from "./types";

export class SwingDetector {
  detect(candles: Candle[], interval: string): SwingPoint[] {
    const radius = this.radiusFor(interval);
    const raw: Omit<SwingPoint, "label">[] = [];

    for (let index = radius; index < candles.length - radius; index++) {
      const candle = candles[index];
      const neighbors = candles.slice(index - radius, index + radius + 1);
      const isHigh = neighbors.every((item, neighborIndex) =>
        neighborIndex === radius || candle.high > item.high
      );
      const isLow = neighbors.every((item, neighborIndex) =>
        neighborIndex === radius || candle.low < item.low
      );

      if (isHigh) {
        raw.push({
          kind: "HIGH",
          price: candle.high,
          candleIndex: index,
          candleTime: candle.openTime,
          strength: this.calculateStrength(candle.high, neighbors, "HIGH")
        });
      }
      if (isLow) {
        raw.push({
          kind: "LOW",
          price: candle.low,
          candleIndex: index,
          candleTime: candle.openTime,
          strength: this.calculateStrength(candle.low, neighbors, "LOW")
        });
      }
    }

    raw.sort((a, b) => a.candleIndex - b.candleIndex);
    let previousHigh: number | null = null;
    let previousLow: number | null = null;

    return raw.map(point => {
      if (point.kind === "HIGH") {
        const label = previousHigh === null || point.price > previousHigh ? "HH" : "LH";
        previousHigh = point.price;
        return { ...point, label };
      }
      const label = previousLow === null || point.price > previousLow ? "HL" : "LL";
      previousLow = point.price;
      return { ...point, label };
    });
  }

  private radiusFor(interval: string): number {
    if (interval === "1d" || interval === "4h") return 5;
    if (interval === "1h") return 3;
    return 2;
  }

  private calculateStrength(
    price: number,
    neighbors: Candle[],
    kind: "HIGH" | "LOW"
  ): number {
    const comparisons = neighbors.map(candle => kind === "HIGH" ? candle.high : candle.low);
    const average = comparisons.reduce((sum, value) => sum + value, 0) / comparisons.length;
    const distance = Math.abs(price - average) / Math.max(price, Number.EPSILON);
    return Math.min(1, 0.5 + distance * 50);
  }
}
