export type Exchange = "binance" | "bybit" | "forex";
export type MarketBias = "bullish" | "bearish" | "neutral";
export type TradeDirection = "LONG" | "SHORT" | "NO_TRADE";
export type EntryReadiness = "READY_NOW" | "WAITING_FOR_ENTRY" | "NOT_APPLICABLE";
export type ConfidenceLevel = "low" | "medium" | "high";

export interface Candle {
  openTime: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
  closeTime: number;
}

export type SwingKind = "HIGH" | "LOW";
export type StructureLabel = "HH" | "HL" | "LH" | "LL";

export interface SwingPoint {
  kind: SwingKind;
  label: StructureLabel;
  price: number;
  candleIndex: number;
  candleTime: number;
  strength: number;
}

export interface MarketStructure {
  bias: MarketBias;
  swings: SwingPoint[];
  latestHigh: SwingPoint | null;
  latestLow: SwingPoint | null;
  latestHigherLow: SwingPoint | null;
  latestLowerHigh: SwingPoint | null;
  events: SMCEvent[];
  reason: string;
}

export type SMCEventType =
  | "SWING_HIGH"
  | "SWING_LOW"
  | "HH"
  | "HL"
  | "LH"
  | "LL"
  | "BOS_BULLISH"
  | "BOS_BEARISH"
  | "CHOCH_BULLISH"
  | "CHOCH_BEARISH"
  | "LIQUIDITY_HIGH"
  | "LIQUIDITY_LOW"
  | "LIQUIDITY_SWEEP_BULLISH"
  | "LIQUIDITY_SWEEP_BEARISH"
  | "ORDER_BLOCK_BULLISH"
  | "ORDER_BLOCK_BEARISH"
  | "FVG_BULLISH"
  | "FVG_BEARISH"
  | "PREMIUM_ZONE"
  | "DISCOUNT_ZONE";

export interface SMCEvent {
  id: string;
  type: SMCEventType;
  symbol: string;
  exchange: Exchange;
  interval: string;
  priceRange: [number, number];
  candleTime: number;
  strength: number;
  reason: string;
  metadata?: Record<string, unknown>;
}

export type LiquidityKind =
  | "equal_high"
  | "equal_low"
  | "previous_day_high"
  | "previous_day_low"
  | "weekly_high"
  | "weekly_low"
  | "major_swing_high"
  | "major_swing_low"
  | "round_number";

export interface LiquidityZone {
  kind: LiquidityKind;
  side: "buy" | "sell";
  priceRange: [number, number];
  candleTime: number;
  strength: number;
  swept: boolean;
  sweepCandleTime: number | null;
}

export interface OrderBlock {
  direction: "bullish" | "bearish";
  priceRange: [number, number];
  candleTime: number;
  candleIndex: number;
  strength: number;
  mitigated: boolean;
  sourceEvent: "BOS" | "CHOCH";
}

export interface FairValueGap {
  direction: "bullish" | "bearish";
  priceRange: [number, number];
  candleTime: number;
  candleIndex: number;
  displacementRatio: number;
  mitigated: boolean;
}

export interface PremiumDiscountRange {
  rangeLow: number;
  rangeHigh: number;
  equilibrium: number;
  currentZone: "premium" | "discount" | "equilibrium";
}

export interface SMCScore {
  total: number;
  htfBiasAlignment: number;
  liquiditySweep: number;
  structureConfirmation: number;
  obFvgQuality: number;
  premiumDiscountLocation: number;
  volumeDisplacement: number;
  riskReward: number;
  confidenceLevel: ConfidenceLevel;
  reasons: string[];
}

export interface TimeframeAnalysis {
  interval: string;
  bias: MarketBias;
  structure: MarketStructure;
  liquidityZones: LiquidityZone[];
  fairValueGaps: FairValueGap[];
  orderBlocks: OrderBlock[];
  premiumDiscount: PremiumDiscountRange | null;
  events: SMCEvent[];
  displacementStrength: number;
}

export interface SMCDecision {
  symbol: string;
  exchange: Exchange;
  bias: MarketBias;
  setupType: string;
  tradeAllowed: boolean;
  direction: TradeDirection;
  entryZone: [number, number] | null;
  stopLoss: number | null;
  takeProfits: number[];
  riskReward: number | null;
  currentPrice: number | null;
  entryReadiness: EntryReadiness;
  distanceToEntryPercent: number | null;
  confidenceScore: number;
  confidenceLevel: ConfidenceLevel;
  invalidation: string;
  reasoning: string[];
  events: SMCEvent[];
}

export interface SMCAnalysisResult extends SMCDecision {
  timeframeAnalyses: Record<string, TimeframeAnalysis>;
  score: SMCScore;
  generatedAt: string;
  aiExplanation?: string;
}

export interface SMCContext {
  symbol: string;
  exchange: Exchange;
  interval: string;
}

export interface MultiTimeframeCandles {
  "1d": Candle[];
  "4h": Candle[];
  "1h": Candle[];
  "15m": Candle[];
  "5m"?: Candle[];
}
