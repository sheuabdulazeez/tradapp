import assert from "node:assert/strict";
import test from "node:test";
import { BinanceFetcher } from "../src/backend/fetcher/BinanceFetcher";
import { BybitFetcher } from "../src/backend/fetcher/BybitFetcher";
import { YahooForexFetcher } from "../src/backend/fetcher/YahooForexFetcher";
import { FVGDetector } from "../src/backend/smc/FVGDetector";
import { LiquidityDetector } from "../src/backend/smc/LiquidityDetector";
import { OrderBlockDetector } from "../src/backend/smc/OrderBlockDetector";
import { PremiumDiscountAnalyzer } from "../src/backend/smc/PremiumDiscountAnalyzer";
import { SMCDecisionEngine } from "../src/backend/smc/SMCDecisionEngine";
import { SMCScoringEngine } from "../src/backend/smc/SMCScoringEngine";
import { StructureAnalyzer } from "../src/backend/smc/StructureAnalyzer";
import { SwingDetector } from "../src/backend/smc/SwingDetector";
import {
  MarketStructure,
  SMCContext,
  SMCEvent,
  SwingPoint,
  TimeframeAnalysis
} from "../src/backend/smc/types";
import { candle, swingFixture } from "./fixtures/candles";

const context: SMCContext = { exchange: "binance", symbol: "BTCUSDT", interval: "15m" };

test("exchange candle responses normalize to oldest-first numeric candles", async () => {
  const originalFetch = globalThis.fetch;
  try {
    globalThis.fetch = async () => new Response(JSON.stringify([
      [120000, "102", "104", "101", "103", "10", 179999],
      [0, "100", "102", "99", "101", "8", 59999]
    ]), { status: 200 });
    const binance = await new BinanceFetcher().fetchCandles("BTCUSDT", "1m", 2);
    assert.deepEqual(binance.map(item => item.openTime), [0, 120000]);
    assert.equal(typeof binance[0].close, "number");

    globalThis.fetch = async () => new Response(JSON.stringify({
      retCode: 0,
      retMsg: "OK",
      result: {
        list: [
          ["120000", "102", "104", "101", "103", "10"],
          ["0", "100", "102", "99", "101", "8"]
        ]
      }
    }), { status: 200 });
    const bybit = await new BybitFetcher().fetchCandles("BTCUSDT", "1m", 2);
    assert.deepEqual(bybit.map(item => item.openTime), [0, 120000]);
    assert.equal(bybit[0].closeTime, 59999);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("Yahoo Forex candles normalize symbols and numeric price arrays", async () => {
  const originalFetch = globalThis.fetch;
  try {
    let requestedUrl = "";
    globalThis.fetch = async input => {
      requestedUrl = String(input);
      return new Response(JSON.stringify({
        chart: {
          error: null,
          result: [{
            timestamp: [1_749_513_600, 1_749_517_200],
            indicators: {
              quote: [{
                open: [1.14, 1.15],
                high: [1.15, 1.16],
                low: [1.13, 1.14],
                close: [1.145, 1.155],
                volume: [0, 0]
              }]
            }
          }]
        }
      }), { status: 200 });
    };

    const candles = await new YahooForexFetcher().fetchCandles("EURUSD", "1h", 2);
    assert.match(requestedUrl, /EURUSD%3DX/);
    assert.match(requestedUrl, /interval=1h/);
    assert.deepEqual(candles.map(item => item.close), [1.145, 1.155]);
    assert.equal(candles[0].volume, 0);
    assert.equal(candles[0].closeTime - candles[0].openTime, 3_599_999);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("Yahoo Forex fetcher rejects malformed currency pairs", async () => {
  await assert.rejects(
    () => new YahooForexFetcher().fetchCandles("EUR", "1h", 2),
    /Invalid Forex symbol/
  );
});

test("Yahoo Forex fetcher aggregates hourly candles into four-hour candles", async () => {
  const originalFetch = globalThis.fetch;
  try {
    globalThis.fetch = async () => new Response(JSON.stringify({
      chart: {
        error: null,
        result: [{
          timestamp: [0, 3600, 7200, 10800].map(hours => hours),
          indicators: {
            quote: [{
              open: [1, 2, 3, 4],
              high: [2, 3, 4, 5],
              low: [0.5, 1.5, 2.5, 3.5],
              close: [1.5, 2.5, 3.5, 4.5],
              volume: [0, 0, 0, 0]
            }]
          }
        }]
      }
    }), { status: 200 });
    const candles = await new YahooForexFetcher().fetchCandles("EURUSD", "4h", 10);
    assert.equal(candles.length, 1);
    assert.equal(candles[0].open, 1);
    assert.equal(candles[0].high, 5);
    assert.equal(candles[0].low, 0.5);
    assert.equal(candles[0].close, 4.5);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("SwingDetector returns confirmed swings with structure labels", () => {
  const swings = new SwingDetector().detect(swingFixture, "15m");
  assert.ok(swings.some(swing => swing.kind === "HIGH"));
  assert.ok(swings.some(swing => swing.kind === "LOW"));
  assert.ok(swings.some(swing => swing.label === "HH"));
  assert.ok(swings.every(swing => swing.candleIndex >= 2 && swing.candleIndex < swingFixture.length - 2));
});

test("StructureAnalyzer detects close-confirmed bullish and bearish BOS", () => {
  const candles = [
    candle(0, 100, 102, 99, 101),
    candle(1, 101, 104, 100, 103),
    candle(2, 103, 106, 102, 105),
    candle(3, 105, 107, 104, 106),
    candle(4, 106, 107, 95, 96)
  ];
  const swings: SwingPoint[] = [
    { kind: "HIGH", label: "HH", price: 105, candleIndex: 1, candleTime: 60_000, strength: 0.8 },
    { kind: "LOW", label: "HL", price: 98, candleIndex: 2, candleTime: 120_000, strength: 0.8 }
  ];
  const events = new StructureAnalyzer().analyze(candles, swings, context).events;
  assert.ok(events.some(event => event.type === "BOS_BULLISH"));
  assert.ok(events.some(event => event.type === "BOS_BEARISH"));
});

test("StructureAnalyzer detects CHoCH after a directional liquidity sweep", () => {
  const candles = [
    candle(0, 105, 106, 103, 104),
    candle(1, 104, 105, 100, 101),
    candle(2, 101, 103, 97, 98),
    candle(3, 98, 100, 94, 99),
    candle(4, 99, 104, 98, 103.5)
  ];
  const swings: SwingPoint[] = [
    { kind: "HIGH", label: "LH", price: 103, candleIndex: 2, candleTime: 120_000, strength: 0.8 },
    { kind: "LOW", label: "LL", price: 96, candleIndex: 2, candleTime: 120_000, strength: 0.8 }
  ];
  const structure = new StructureAnalyzer().analyze(candles, swings, context, [{
    kind: "major_swing_low",
    side: "sell",
    priceRange: [96, 96],
    candleTime: 120_000,
    strength: 0.9,
    swept: true,
    sweepCandleTime: 180_000
  }]);
  assert.ok(structure.events.some(event => event.type === "CHOCH_BULLISH"));
});

test("LiquidityDetector identifies wick-and-reclaim sweeps", () => {
  const candles = [
    candle(0, 100, 102, 98, 101),
    candle(1, 101, 103, 96, 102),
    candle(2, 102, 104, 99, 103),
    candle(3, 103, 105, 95, 98)
  ];
  const swings: SwingPoint[] = [{
    kind: "LOW", label: "LL", price: 96, candleIndex: 1, candleTime: 60_000, strength: 0.9
  }];
  const result = new LiquidityDetector().detect(candles, swings, context);
  assert.ok(result.events.some(event => event.type === "LIQUIDITY_SWEEP_BULLISH"));
});

test("FVGDetector requires displacement and retains unmitigated gaps", () => {
  const candles = [
    candle(0, 100, 101, 99, 100.5),
    candle(1, 100.5, 105, 100, 104.5),
    candle(2, 104, 106, 102, 105),
    candle(3, 105, 107, 103, 106)
  ];
  const result = new FVGDetector().detect(candles, context);
  assert.ok(result.gaps.some(gap => gap.direction === "bullish"));
  assert.ok(result.events.some(event => event.type === "FVG_BULLISH"));
});

test("OrderBlockDetector validates sweep proximity and discount location", () => {
  const candles = [
    candle(0, 100, 102, 98, 101),
    candle(1, 101, 102, 96, 98),
    candle(2, 98, 110, 97, 109),
    candle(3, 109, 112, 108, 111)
  ];
  const breakEvent: SMCEvent = {
    id: "bos",
    type: "BOS_BULLISH",
    ...context,
    priceRange: [105, 105],
    candleTime: 120_000,
    strength: 0.9,
    reason: "fixture"
  };
  const result = new OrderBlockDetector().detect(
    candles,
    [breakEvent],
    [{
      kind: "major_swing_low",
      side: "sell",
      priceRange: [96, 96],
      candleTime: 60_000,
      strength: 0.9,
      swept: true,
      sweepCandleTime: 60_000
    }],
    { rangeLow: 90, rangeHigh: 120, equilibrium: 105, currentZone: "premium" },
    context
  );
  assert.equal(result.orderBlocks.length, 1);
  assert.equal(result.orderBlocks[0].direction, "bullish");
});

test("PremiumDiscountAnalyzer divides the dealing range at equilibrium", () => {
  const result = new PremiumDiscountAnalyzer().analyze(
    [candle(0, 100, 110, 90, 95)],
    [
      { kind: "LOW", label: "LL", price: 90, candleIndex: 0, candleTime: 0, strength: 0.8 },
      { kind: "HIGH", label: "HH", price: 110, candleIndex: 0, candleTime: 0, strength: 0.8 }
    ],
    context
  );
  assert.equal(result.range?.equilibrium, 100);
  assert.equal(result.range?.currentZone, "discount");
});

test("SMC scoring applies the documented 100-point model", () => {
  const score = new SMCScoringEngine().score({
    direction: "LONG",
    riskReward: 3,
    timeframes: alignedTimeframes()
  });
  assert.equal(score.total, 100);
  assert.equal(score.confidenceLevel, "high");
});

test("SMC decision allows one LTF conflict but rejects when both trigger timeframes conflict", () => {
  const engine = new SMCDecisionEngine();
  const allowed = engine.decide({
    symbol: "BTCUSDT",
    exchange: "binance",
    timeframes: alignedTimeframes()
  });
  assert.equal(allowed.tradeAllowed, true);
  assert.equal(allowed.direction, "LONG");
  assert.ok((allowed.riskReward ?? 0) >= 3);

  const oneConflict = alignedTimeframes();
  oneConflict["15m"] = { ...oneConflict["15m"], bias: "bearish", events: [] };
  const stillAllowed = engine.decide({
    symbol: "BTCUSDT",
    exchange: "binance",
    timeframes: oneConflict
  });
  assert.equal(stillAllowed.tradeAllowed, true);

  const conflicting = alignedTimeframes();
  conflicting["1h"] = { ...conflicting["1h"], bias: "bearish", events: [] };
  conflicting["15m"] = { ...conflicting["15m"], bias: "bearish", events: [] };
  const rejected = engine.decide({
    symbol: "BTCUSDT",
    exchange: "binance",
    timeframes: conflicting
  });
  assert.equal(rejected.tradeAllowed, false);
  assert.equal(rejected.direction, "NO_TRADE");
});

test("SMC decision accepts a valid 65-point setup", () => {
  const timeframes = thresholdTimeframes();
  const result = new SMCDecisionEngine().decide({
    symbol: "BTCUSDT",
    exchange: "binance",
    timeframes
  });
  assert.equal(result.confidenceScore, 65);
  assert.equal(result.tradeAllowed, true);
  assert.equal(result.direction, "LONG");
});

test("SMC decision distinguishes ready entries from pending limit setups", () => {
  const engine = new SMCDecisionEngine();
  const initial = engine.decide({
    symbol: "BTCUSDT",
    exchange: "bybit",
    timeframes: alignedTimeframes()
  });
  assert.ok(initial.entryZone);
  const entry = (initial.entryZone![0] + initial.entryZone![1]) / 2;

  const ready = engine.decide({
    symbol: "BTCUSDT",
    exchange: "bybit",
    timeframes: alignedTimeframes(),
    currentPrice: entry
  });
  assert.equal(ready.entryReadiness, "READY_NOW");
  assert.equal(ready.distanceToEntryPercent, 0);

  const waiting = engine.decide({
    symbol: "BTCUSDT",
    exchange: "bybit",
    timeframes: alignedTimeframes(),
    currentPrice: entry * 1.1
  });
  assert.equal(waiting.entryReadiness, "WAITING_FOR_ENTRY");
  assert.ok((waiting.distanceToEntryPercent ?? 0) > 0);
});

test("SMC decision requires structural room for at least 3R", () => {
  const strong = new SMCDecisionEngine().decide({
    symbol: "BTCUSDT",
    exchange: "bybit",
    timeframes: alignedTimeframes()
  });
  assert.equal(strong.tradeAllowed, true);
  assert.ok((strong.riskReward ?? 0) >= 3);
  assert.equal(strong.takeProfits.length, 2);

  const entry = (strong.entryZone![0] + strong.entryZone![1]) / 2;
  const risk = Math.abs(entry - strong.stopLoss!);
  assert.ok(Math.abs(strong.takeProfits[0] - entry) / risk >= 1.49);

  const cramped = alignedTimeframes();
  for (const interval of Object.keys(cramped)) {
    cramped[interval] = {
      ...cramped[interval],
      structure: {
        ...cramped[interval].structure,
        swings: cramped[interval].structure.swings.map(swing =>
          swing.kind === "HIGH" ? { ...swing, price: 102 } : swing
        )
      },
      liquidityZones: cramped[interval].liquidityZones.map(zone =>
        !zone.swept && zone.side === "buy"
          ? { ...zone, priceRange: [102, 102] }
          : zone
      )
    };
  }
  const rejected = new SMCDecisionEngine().decide({
    symbol: "BTCUSDT",
    exchange: "bybit",
    timeframes: cramped
  });
  assert.equal(rejected.tradeAllowed, false);
  assert.equal(rejected.riskReward, null);
});

test("NO_TRADE direction does not receive bearish scoring by default", () => {
  const score = new SMCScoringEngine().score({
    direction: "NO_TRADE",
    riskReward: null,
    timeframes: alignedTimeframes()
  });
  assert.equal(score.total, 0);
});

function alignedTimeframes(): Record<string, TimeframeAnalysis> {
  return Object.fromEntries(["1d", "4h", "1h", "15m"].map(interval => [
    interval,
    timeframe(interval)
  ]));
}

function thresholdTimeframes(): Record<string, TimeframeAnalysis> {
  const timeframes = alignedTimeframes();
  for (const interval of ["1d", "4h", "1h", "15m"]) {
    timeframes[interval] = {
      ...timeframes[interval],
      events: [],
      orderBlocks: [],
      fairValueGaps: [],
      displacementStrength: 1.4
    };
  }
  for (const interval of ["1h", "15m"]) {
    timeframes[interval] = {
      ...timeframes[interval],
      bias: "neutral",
      events: [{
        id: `sweep-only-${interval}`,
        type: "LIQUIDITY_SWEEP_BULLISH",
        exchange: "binance",
        symbol: "BTCUSDT",
        interval,
        priceRange: [98, 98],
        candleTime: 2,
        strength: 0.9,
        reason: "fixture"
      }]
    };
  }
  timeframes["15m"] = {
    ...timeframes["15m"],
    fairValueGaps: [{
      direction: "bullish",
      priceRange: [99, 100],
      candleTime: 2,
      candleIndex: 2,
      displacementRatio: 1.4,
      mitigated: false
    }]
  };
  return timeframes;
}

function timeframe(interval: string): TimeframeAnalysis {
  const eventBase = {
    exchange: "binance" as const,
    symbol: "BTCUSDT",
    interval,
    priceRange: [98, 98] as [number, number],
    candleTime: 1,
    strength: 0.9,
    reason: "fixture"
  };
  const structure: MarketStructure = {
    bias: "bullish",
    swings: [
      { kind: "LOW", label: "HL", price: 98, candleIndex: 1, candleTime: 1, strength: 0.9 },
      { kind: "HIGH", label: "HH", price: 112, candleIndex: 2, candleTime: 2, strength: 0.9 }
    ],
    latestHigh: null,
    latestLow: null,
    latestHigherLow: null,
    latestLowerHigh: null,
    events: [],
    reason: "fixture"
  };
  return {
    interval,
    bias: "bullish",
    structure,
    liquidityZones: [
      {
        kind: "major_swing_low",
        side: "sell",
        priceRange: [98, 98],
        candleTime: 1,
        strength: 0.9,
        swept: true,
        sweepCandleTime: 2
      },
      {
        kind: "major_swing_high",
        side: "buy",
        priceRange: [112, 112],
        candleTime: 1,
        strength: 0.9,
        swept: false,
        sweepCandleTime: null
      }
    ],
    fairValueGaps: [],
    orderBlocks: [{
      direction: "bullish",
      priceRange: [99, 100],
      candleTime: 1,
      candleIndex: 1,
      strength: 0.9,
      mitigated: false,
      sourceEvent: "CHOCH"
    }],
    premiumDiscount: {
      rangeLow: 95,
      rangeHigh: 115,
      equilibrium: 105,
      currentZone: "discount"
    },
    events: [
      { id: `sweep-${interval}`, type: "LIQUIDITY_SWEEP_BULLISH", ...eventBase },
      { id: `choch-${interval}`, type: "CHOCH_BULLISH", ...eventBase },
      { id: `ob-${interval}`, type: "ORDER_BLOCK_BULLISH", ...eventBase }
    ],
    displacementStrength: 2
  };
}
