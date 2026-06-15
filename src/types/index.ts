import { AIResponse } from "../backend/types";
import { SMCAnalysisResult } from "../backend/smc/types";

export interface AnalysisResult {
  decision: string;
  smcResult: SMCAnalysisResult;
  aiExplanation?: string;
  aiResult?: AIResponse;
  strategies?: Strategy[];
  news?: NewsItem[];
}

export interface Strategy {
  name: string;
  direction: string;
  entryType: string;
  entryPrice: number;
  tp1: number;
  tp2: number;
  sl: number;
  metadata?: Record<string, any>;
}

export interface NewsItem {
  headline: string;
  description: string;
  publishedTime: string;
  source: string;
  url: string;
}
export type Platform = 'binance' | 'bybit' | 'forex';
export interface UserPreferences {
  riskRewardRatio: number;
  entryStyle: 'auto' | 'market' | 'limit';
  userMode: 'aggressive' | 'balanced' | 'conservative';
  useAtrBasedTpSl: boolean;
  useSupportResistanceFallback: boolean;
  platform: Platform
}
