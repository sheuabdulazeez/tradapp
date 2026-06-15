// Common types for trading strategies and analysis

export interface Config {
  riskRewardRatio?: number;
  userMode?: 'aggressive' | 'balanced' | 'conservative';
}

export interface LevelsConfig {
  atr: number;
  riskRewardRatio: number;
  userMode: 'aggressive' | 'balanced' | 'conservative';
  vwap: number;
}

export interface KlineData {
  openTime?: number;
  high: number;
  low: number;
  close: number;
  open: number;
  volume: number;
  closeTime?: number;
}

export interface Fetcher {
  getKlines(symbol: string, interval: string, limit: number): Promise<KlineData[]>;
}

export type Direction = "LONG" | "SHORT" | "HOLD";

export type AIResponse = {
  decision: Direction;
  summary: string;
  technicalAnalysis: {
    bullishSignals: string[];
    bearishSignals: string[];
    conflictingSignals: string[];
    trendDirection: 'up' | 'down' | 'sideways';
    trendStrength: number;
    keySupport: number;
    keyResistance: number;
  };
  newsImpact: {
    sentiment: 'positive' | 'negative' | 'neutral';
    keyEvents: string[];
    impactLevel: 'high' | 'medium' | 'low';
  };
  tradingLevels: {
    direction: Direction;
    entryType: 'Market' | 'Limit';
    entry: number;
    tp1: number;
    tp2: number;
    sl: number;
  };
  riskAssessment: {
    confidenceScore: number;
    keyRisks: string[];
    marketVolatility: 'high' | 'medium' | 'low';
    riskLevel: 'high' |'medium' | 'low';
    marketConditions: string;
    marketSentiment: 'bullish' | 'bearish' | 'neutral';
    marketTrends: string;
  };
  timeframe: {
    recommendedHoldingPeriod: 'short' | 'medium' | 'long';
    expectedTimeToTarget: string;
    holdDuration: string;
  };
};
