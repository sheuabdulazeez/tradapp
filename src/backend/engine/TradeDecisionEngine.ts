import { FundamentalAnalysis } from './FundamentalAnalysis';
import { AITradeReporter } from './AITradeReporter';
import { TradingStrategies } from './TradingStrategies';
import { AIResponse, Config } from '../types';

interface EngineConfig {
  fetcher: any;
  cryptoNewsApiKey: string;
  openaiApiKey: string;
  config?: Config;
}

interface AnalysisResult {
  symbol: string;
  timestamp: string;
  strategies: any[];
  news: any[];
  ai: AIResponse;
}

export class TradeDecisionEngine {
  private strategies: TradingStrategies;
  public fundamental: FundamentalAnalysis;
  private reporter: AITradeReporter;

  constructor({ fetcher, cryptoNewsApiKey, openaiApiKey, config }: EngineConfig) {
    this.strategies = new TradingStrategies(fetcher, config);
    this.fundamental = new FundamentalAnalysis(cryptoNewsApiKey);
    this.reporter = new AITradeReporter(openaiApiKey);
  }

  async analyze(symbol: string, interval: string = '1h'): Promise<AnalysisResult> {

    const strategies = await this.strategies.analyzeAll(symbol, interval);
    const news = await this.fundamental.fetchNews(symbol);
    const ai = await this.reporter.generateReport(symbol, strategies.strategies, news);
    return { 
      symbol, 
      timestamp: new Date().toISOString(), 
      strategies: strategies.strategies, 
      news, 
      ai 
    };
  }
}