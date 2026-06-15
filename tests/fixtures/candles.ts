import { Candle } from "../../src/backend/smc/types";

export function candle(
  index: number,
  open: number,
  high: number,
  low: number,
  close: number,
  volume = 100
): Candle {
  const openTime = index * 60_000;
  return {
    openTime,
    open,
    high,
    low,
    close,
    volume,
    closeTime: openTime + 59_999
  };
}

export const swingFixture: Candle[] = [
  candle(0, 100, 101, 99, 100),
  candle(1, 100, 103, 99.5, 102),
  candle(2, 102, 106, 101, 105),
  candle(3, 103, 104, 98, 99),
  candle(4, 99, 102, 96, 101),
  candle(5, 101, 108, 100, 107),
  candle(6, 104, 106, 99, 100),
  candle(7, 100, 104, 97, 103),
  candle(8, 103, 110, 102, 109),
  candle(9, 104, 108, 101, 102),
  candle(10, 102, 105, 98, 104),
  candle(11, 104, 107, 100, 106)
];
