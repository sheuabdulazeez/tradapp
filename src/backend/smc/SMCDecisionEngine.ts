import {
  Exchange,
  LiquidityZone,
  SMCAnalysisResult,
  SMCDecision,
  SMCEvent,
  SMCScore,
  TimeframeAnalysis,
  TradeDirection
} from "./types";
import { SMCScoringEngine } from "./SMCScoringEngine";

interface DecisionInput {
  symbol: string;
  exchange: Exchange;
  timeframes: Record<string, TimeframeAnalysis>;
  currentPrice?: number;
}

interface TradePlan {
  direction: TradeDirection;
  setupType: string;
  entryZone: [number, number] | null;
  stopLoss: number | null;
  takeProfits: number[];
  riskReward: number | null;
  invalidation: string;
}

export class SMCDecisionEngine {
  private readonly minimumTradeScore = 65;
  private readonly minimumRiskReward = 3;
  private readonly firstTargetRiskReward = 1.5;

  constructor(private scoringEngine = new SMCScoringEngine()) {}

  decide({ symbol, exchange, timeframes, currentPrice }: DecisionInput): SMCAnalysisResult {
    const direction = this.directionFromTimeframes(timeframes);
    const plan = this.constructTrade(direction, timeframes, exchange);
    const score = this.scoringEngine.score({
      direction,
      riskReward: plan.riskReward,
      timeframes
    });
    const htfLtfAligned = score.htfBiasAlignment === 20;
    const tradeAllowed = direction !== "NO_TRADE"
      && score.total >= this.minimumTradeScore
      && (plan.riskReward ?? 0) >= this.minimumRiskReward
      && plan.stopLoss !== null
      && plan.entryZone !== null
      && htfLtfAligned;
    const finalDirection = tradeAllowed ? direction : "NO_TRADE";
    const entryReadiness = tradeAllowed && plan.entryZone && currentPrice
      ? this.entryReadiness(currentPrice, plan.entryZone)
      : "NOT_APPLICABLE";
    const distanceToEntryPercent = tradeAllowed && plan.entryZone && currentPrice
      ? this.distanceToEntryPercent(currentPrice, plan.entryZone)
      : null;
    const events = this.collectEvents(timeframes);
    const reasoning = [
      ...score.reasons,
      tradeAllowed
        ? `Rule-based qualification passed at ${score.total}/100`
        : `Trade rejected: requires score >= ${this.minimumTradeScore}, RR >= ${this.minimumRiskReward}, valid levels, aligned HTF bias, and a 1H/15M trigger`
    ];

    return {
      symbol,
      exchange,
      bias: direction === "LONG" ? "bullish" : direction === "SHORT" ? "bearish" : "neutral",
      setupType: tradeAllowed ? plan.setupType : plan.setupType || "No qualified setup",
      tradeAllowed,
      direction: finalDirection,
      entryZone: tradeAllowed ? plan.entryZone : null,
      stopLoss: tradeAllowed ? plan.stopLoss : null,
      takeProfits: tradeAllowed ? plan.takeProfits : [],
      riskReward: tradeAllowed ? plan.riskReward : null,
      currentPrice: currentPrice ?? null,
      entryReadiness,
      distanceToEntryPercent,
      confidenceScore: score.total,
      confidenceLevel: score.confidenceLevel,
      invalidation: tradeAllowed ? plan.invalidation : "A new aligned multi-timeframe setup must form before entry.",
      reasoning,
      events,
      timeframeAnalyses: timeframes,
      score,
      generatedAt: new Date().toISOString()
    };
  }

  private directionFromTimeframes(timeframes: Record<string, TimeframeAnalysis>): TradeDirection {
    const oneDay = timeframes["1d"];
    const fourHour = timeframes["4h"];
    const lowerTimeframes = [timeframes["1h"], timeframes["15m"]].filter(Boolean);

    for (const direction of ["LONG", "SHORT"] as const) {
      const bias = direction === "LONG" ? "bullish" : "bearish";
      const htfAligned = fourHour?.bias === bias
        && (oneDay?.bias === bias || oneDay?.bias === "neutral");
      const ltfTriggered = lowerTimeframes.some(timeframe =>
        timeframe.bias === bias || this.hasDirectionalTrigger(timeframe, direction)
      );
      if (htfAligned && ltfTriggered) return direction;
    }
    return "NO_TRADE";
  }

  private hasDirectionalTrigger(
    timeframe: TimeframeAnalysis,
    direction: Exclude<TradeDirection, "NO_TRADE">
  ): boolean {
    const eventTypes = direction === "LONG"
      ? ["BOS_BULLISH", "CHOCH_BULLISH", "LIQUIDITY_SWEEP_BULLISH"]
      : ["BOS_BEARISH", "CHOCH_BEARISH", "LIQUIDITY_SWEEP_BEARISH"];
    return timeframe.events.some(event => eventTypes.includes(event.type));
  }

  private constructTrade(
    direction: TradeDirection,
    timeframes: Record<string, TimeframeAnalysis>,
    exchange: Exchange
  ): TradePlan {
    if (direction === "NO_TRADE") return this.emptyPlan();
    const bullish = direction === "LONG";
    const analyses = [timeframes["15m"], timeframes["1h"]].filter(Boolean);
    const block = analyses
      .flatMap(item => item.orderBlocks)
      .filter(item => item.direction === (bullish ? "bullish" : "bearish"))
      .sort((a, b) => b.candleTime - a.candleTime)[0];
    const gap = analyses
      .flatMap(item => item.fairValueGaps)
      .filter(item => item.direction === (bullish ? "bullish" : "bearish"))
      .sort((a, b) => b.candleTime - a.candleTime)[0];
    const entryZone = block?.priceRange ?? gap?.priceRange ?? null;
    if (!entryZone) return { ...this.emptyPlan(), direction, setupType: "Structure confirmed; entry zone missing" };

    const allAnalyses = ["15m", "1h", "4h", "1d"]
      .map(interval => timeframes[interval])
      .filter(Boolean);
    const lowerTimeframeLiquidity = analyses.flatMap(item => item.liquidityZones);
    const swept = this.latestDirectionalSweep(lowerTimeframeLiquidity, bullish);
    const buffer = exchange === "forex" ? 0.0002 : 0.001;
    const stopLoss = bullish
      ? Math.min(entryZone[0], swept?.priceRange[0] ?? entryZone[0]) * (1 - buffer)
      : Math.max(entryZone[1], swept?.priceRange[1] ?? entryZone[1]) * (1 + buffer);
    const entry = (entryZone[0] + entryZone[1]) / 2;
    const risk = Math.abs(entry - stopLoss);
    const structuralTargets = this.targets(allAnalyses, entry, bullish);
    const qualifyingTarget = risk > 0
      ? structuralTargets.find(target =>
        Math.abs(target - entry) / risk >= this.minimumRiskReward
      )
      : undefined;
    const takeProfits = qualifyingTarget === undefined || risk <= 0
      ? []
      : [
        bullish
          ? entry + risk * this.firstTargetRiskReward
          : entry - risk * this.firstTargetRiskReward,
        qualifyingTarget
      ];
    const riskReward = qualifyingTarget !== undefined && risk > 0
      ? Math.abs(qualifyingTarget - entry) / risk
      : null;

    return {
      direction,
      setupType: block
        ? `${bullish ? "Bullish" : "Bearish"} ${block.sourceEvent} order-block retest`
        : `${bullish ? "Bullish" : "Bearish"} FVG retest`,
      entryZone,
      stopLoss: this.round(stopLoss),
      takeProfits: takeProfits.map(target => this.round(target)),
      riskReward: riskReward === null ? null : this.round(riskReward),
      invalidation: bullish
        ? `15M candle closes below ${this.round(stopLoss)}`
        : `15M candle closes above ${this.round(stopLoss)}`
    };
  }

  private targets(
    analyses: TimeframeAnalysis[],
    entry: number,
    bullish: boolean
  ): number[] {
    const liquidityTargets = analyses.flatMap(item => item.liquidityZones)
      .filter(zone => !zone.swept && (bullish ? zone.priceRange[0] > entry : zone.priceRange[1] < entry))
      .map(zone => bullish ? zone.priceRange[0] : zone.priceRange[1]);
    const swingTargets = analyses.flatMap(item => item.structure.swings)
      .filter(swing => bullish ? swing.kind === "HIGH" && swing.price > entry : swing.kind === "LOW" && swing.price < entry)
      .map(swing => swing.price);
    const minimumDistance = Math.max(Math.abs(entry) * 0.0001, Number.EPSILON);
    return [...new Set([...liquidityTargets, ...swingTargets])]
      .filter(target => Math.abs(target - entry) >= minimumDistance)
      .sort((a, b) => bullish ? a - b : b - a);
  }

  private latestDirectionalSweep(zones: LiquidityZone[], bullish: boolean): LiquidityZone | undefined {
    return zones
      .filter(zone => zone.swept && zone.side === (bullish ? "sell" : "buy"))
      .sort((a, b) => (b.sweepCandleTime ?? 0) - (a.sweepCandleTime ?? 0))[0];
  }

  private collectEvents(timeframes: Record<string, TimeframeAnalysis>): SMCEvent[] {
    const seen = new Set<string>();
    return Object.values(timeframes)
      .flatMap(item => item.events)
      .sort((a, b) => a.candleTime - b.candleTime)
      .filter(event => {
        if (seen.has(event.id)) return false;
        seen.add(event.id);
        return true;
      });
  }

  private emptyPlan(): TradePlan {
    return {
      direction: "NO_TRADE",
      setupType: "No aligned multi-timeframe setup",
      entryZone: null,
      stopLoss: null,
      takeProfits: [],
      riskReward: null,
      invalidation: "Wait for aligned structure and a qualified entry zone."
    };
  }

  private round(value: number): number {
    return Number(value.toFixed(6));
  }

  private entryReadiness(
    currentPrice: number,
    entryZone: [number, number]
  ): "READY_NOW" | "WAITING_FOR_ENTRY" {
    return currentPrice >= entryZone[0] && currentPrice <= entryZone[1]
      ? "READY_NOW"
      : "WAITING_FOR_ENTRY";
  }

  private distanceToEntryPercent(currentPrice: number, entryZone: [number, number]): number {
    if (currentPrice >= entryZone[0] && currentPrice <= entryZone[1]) return 0;
    const nearestBoundary = currentPrice < entryZone[0] ? entryZone[0] : entryZone[1];
    return this.round(Math.abs(nearestBoundary - currentPrice) / currentPrice * 100);
  }
}
