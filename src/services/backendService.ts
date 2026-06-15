import { UserPreferences, AnalysisResult, NewsItem } from '../types';
import { FetcherFactory, Platform } from '../backend/fetcher/FetcherFactory';
import { FundamentalAnalysis } from '../backend/engine/FundamentalAnalysis';
import { AITradeReporter } from '../backend/engine/AITradeReporter';
import { HistoricalDataService } from '../backend/data/HistoricalDataService';
import { SMCAnalysisEngine } from '../backend/smc/SMCAnalysisEngine';
import { marketDataService } from '../database/marketDataService';
import { initDatabase } from '../database/schema';
import { MarketScanner } from '../backend/scanner/MarketScanner';
import { ScannerCandidate } from '../backend/scanner/ScannerScoringEngine';

// Initialize API keys - in production, these should be stored securely
const CRYPTO_NEWS_API_KEY = process.env.EXPO_PUBLIC_CRYPTO_NEWS_API_KEY;
const OPENAI_API_KEY = process.env.EXPO_PUBLIC_OPENAI_API_KEY;
const ENABLE_AI_EXPLANATION = process.env.EXPO_PUBLIC_ENABLE_AI_EXPLANATION === 'true';

// Create FetcherFactory instance
const fetcherFactory = FetcherFactory.getInstance();
const historicalDataService = new HistoricalDataService();
const smcEngine = new SMCAnalysisEngine();
const fundamentalAnalysis = new FundamentalAnalysis(CRYPTO_NEWS_API_KEY ?? "");
const aiReporter = new AITradeReporter(OPENAI_API_KEY ?? "");
const marketScanner = new MarketScanner();

// Initialize with default platform
let currentPlatform: Platform = 'bybit';

// Function to update the trading platform
export const updateTradingPlatform = (platform: Platform) => {
  currentPlatform = platform;
  fetcherFactory.getFetcher(platform);
};

/**
 * Get analysis for a specific trading pair
 */
export const getAnalysis = async (
  symbol: string,
  interval: string = '1h',
  userPreferences?: UserPreferences,
  platform?: Platform
): Promise<AnalysisResult> => {
  try {
    await initDatabase();
    if (platform && platform !== currentPlatform) {
      updateTradingPlatform(platform);
    }
    // Update platform if specified in preferences
    if (!platform && userPreferences?.platform && userPreferences.platform !== currentPlatform) {
      updateTradingPlatform(userPreferences.platform);
    }

    const normalizedSymbol = normalizeSymbol(symbol, currentPlatform);
    const candles = await historicalDataService.loadMultiTimeframeHistory(
      currentPlatform,
      normalizedSymbol
    );
    const smcResult = smcEngine.analyze(normalizedSymbol, currentPlatform, candles);
    await marketDataService.saveSMCAnalysis(smcResult);

    const news = currentPlatform === "forex"
      ? []
      : await fundamentalAnalysis.fetchNews(normalizedSymbol);
    let aiExplanation: string | undefined;
    if (ENABLE_AI_EXPLANATION && OPENAI_API_KEY) {
      try {
        aiExplanation = await aiReporter.explainSMCResult(smcResult);
      } catch (error) {
        console.warn('Optional AI explanation unavailable:', error);
      }
    }

    return {
      decision: smcResult.direction,
      smcResult: {
        ...smcResult,
        aiExplanation
      },
      aiExplanation,
      news
    };
  } catch (error) {
    console.error('Error in backend analysis:', error);
    throw error;
  }
};

const normalizeSymbol = (symbol: string, platform: Platform): string => {
  const normalized = symbol.toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (platform === "forex" && !/^[A-Z]{6}$/.test(normalized)) {
    throw new Error("Forex pairs must use two three-letter currencies, such as EURUSD or EUR/USD.");
  }
  return normalized;
};

export const discoverPairs = async (
  platform: Platform = currentPlatform,
  limit = 3
): Promise<ScannerCandidate[]> => {
  await initDatabase();
  updateTradingPlatform(platform);
  return marketScanner.scan(platform, limit);
};

/**
 * Get news for a specific trading pair
 */
export const getNews = async (symbol: string): Promise<NewsItem[]> => {
  try {
    return await fundamentalAnalysis.fetchNews(symbol);
  } catch (error) {
    console.error('Error fetching news:', error);
    throw error;
  }
};
