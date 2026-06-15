import { FVGDetector } from "./FVGDetector";
import { LiquidityDetector } from "./LiquidityDetector";
import { OrderBlockDetector } from "./OrderBlockDetector";
import { PremiumDiscountAnalyzer } from "./PremiumDiscountAnalyzer";
import { SMCDecisionEngine } from "./SMCDecisionEngine";
import { StructureAnalyzer } from "./StructureAnalyzer";
import { SwingDetector } from "./SwingDetector";
import {
  Candle,
  Exchange,
  MultiTimeframeCandles,
  SMCAnalysisResult,
  SMCContext,
  TimeframeAnalysis
} from "./types";

export class SMCAnalysisEngine {
  constructor(
    private swingDetector = new SwingDetector(),
    private liquidityDetector = new LiquidityDetector(),
    private structureAnalyzer = new StructureAnalyzer(),
    private fvgDetector = new FVGDetector(),
    private premiumDiscountAnalyzer = new PremiumDiscountAnalyzer(),
    private orderBlockDetector = new OrderBlockDetector(),
    private decisionEngine = new SMCDecisionEngine()
  ) {}

  analyze(
    symbol: string,
    exchange: Exchange,
    candlesByTimeframe: MultiTimeframeCandles
  ): SMCAnalysisResult {
    const required = ["1d", "4h", "1h", "15m"] as const;
    for (const interval of required) {
      if (!candlesByTimeframe[interval] || candlesByTimeframe[interval].length < 20) {
        throw new Error(`Insufficient ${interval} candle history for SMC analysis`);
      }
    }

    const timeframeAnalyses: Record<string, TimeframeAnalysis> = {};
    for (const [interval, candles] of Object.entries(candlesByTimeframe)) {
      if (!candles || candles.length === 0) continue;
      timeframeAnalyses[interval] = this.analyzeTimeframe(
        candles,
        { symbol, exchange, interval }
      );
    }
    const currentPrice = candlesByTimeframe["15m"].at(-1)?.close;
    return this.decisionEngine.decide({
      symbol,
      exchange,
      timeframes: timeframeAnalyses,
      currentPrice
    });
  }

  private analyzeTimeframe(candles: Candle[], context: SMCContext): TimeframeAnalysis {
    const normalized = [...candles].sort((a, b) => a.openTime - b.openTime);
    const swings = this.swingDetector.detect(normalized, context.interval);
    const liquidity = this.liquidityDetector.detect(normalized, swings, context);
    const structure = this.structureAnalyzer.analyze(
      normalized,
      swings,
      context,
      liquidity.zones
    );
    const premiumDiscount = this.premiumDiscountAnalyzer.analyze(normalized, swings, context);
    const fvg = this.fvgDetector.detect(normalized, context);
    const orderBlocks = this.orderBlockDetector.detect(
      normalized,
      structure.events,
      liquidity.zones,
      premiumDiscount.range,
      context
    );
    const events = [
      ...structure.events,
      ...liquidity.events,
      ...fvg.events,
      ...premiumDiscount.events,
      ...orderBlocks.events
    ].sort((a, b) => a.candleTime - b.candleTime);

    return {
      interval: context.interval,
      bias: structure.bias,
      structure,
      liquidityZones: liquidity.zones,
      fairValueGaps: fvg.gaps,
      orderBlocks: orderBlocks.orderBlocks,
      premiumDiscount: premiumDiscount.range,
      events,
      displacementStrength: Math.max(...fvg.gaps.map(gap => gap.displacementRatio), 0)
    };
  }
}
