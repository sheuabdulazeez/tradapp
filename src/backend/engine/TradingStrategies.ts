import { calculateTradeLevelsWithSR } from '../utils/tradeLevels';
import { Config, KlineData, LevelsConfig, Fetcher, Direction } from '../types';

export class TradingStrategies {
  private fetcher: Fetcher;
  private config: Required<Config>;

  constructor(fetcher: Fetcher, config: Config = {}) {
    this.fetcher = fetcher;
    this.config = {
      riskRewardRatio: config.riskRewardRatio || 2,
      userMode: config.userMode || 'balanced'
    };
  }

  async analyzeAll(symbol = "BTCUSDT", interval = "1h", limit = 100) {
    const ohlcv = await this.fetcher.getKlines(symbol, interval, limit);
    const { support, resistance } = this.calculateSupportResistanceLevels(ohlcv);
    const atr = this.calculateATR(ohlcv);
    const vwap = this.calculateVWAP(ohlcv);

    const levelsConfig: LevelsConfig = {
      atr,
      riskRewardRatio: this.config.riskRewardRatio,
      userMode: this.config.userMode,
      vwap
    };

    const results = await Promise.all([
      this.analyzeRSI(ohlcv, support, resistance, levelsConfig),
      this.analyzeMACrossover(ohlcv, support, resistance, levelsConfig),
      this.analyzeBollinger(ohlcv, support, resistance, levelsConfig),
      this.analyzeMACD(ohlcv, support, resistance, levelsConfig),
      this.analyzeStochastic(ohlcv, support, resistance, levelsConfig),
      this.analyzeSupportResistance(ohlcv, support, resistance, levelsConfig),
      this.analyzeCandlestick(ohlcv, support, resistance, levelsConfig),
      this.analyzeChartPattern(ohlcv, support, resistance, levelsConfig),
      this.analyzeOBV(ohlcv, support, resistance, levelsConfig),
      this.analyzeFibonacci(ohlcv, support, resistance, levelsConfig),
      this.analyzeIchimoku(ohlcv, support, resistance, levelsConfig),
      this.analyzeVWAP(ohlcv, support, resistance, levelsConfig),
      this.analyzePriceAction(ohlcv, support, resistance, levelsConfig),
      this.analyzeMomentum(ohlcv, support, resistance, levelsConfig)
    ]);

    // Weight and combine strategy signals based on market conditions
    const weightedResults = this.weightStrategies(results, ohlcv);

    return {
      symbol,
      timestamp: new Date().toISOString(),
      strategies: results
    };
  }

  private calculateSupportResistanceLevels(data: KlineData[]): { support: number; resistance: number } {
    // Calculate pivot points
    const period = 20;
    const recentData = data.slice(-period);
    const pivotHigh = Math.max(...recentData.map(d => d.high));
    const pivotLow = Math.min(...recentData.map(d => d.low));
    
    // Calculate volume-weighted support and resistance
    const volumeWeightedPrices = recentData.map(d => ({
      high: d.high * d.volume,
      low: d.low * d.volume
    }));
    
    const totalVolume = recentData.reduce((sum, d) => sum + d.volume, 0);
    const vwapHigh = volumeWeightedPrices.reduce((sum, p) => sum + p.high, 0) / totalVolume;
    const vwapLow = volumeWeightedPrices.reduce((sum, p) => sum + p.low, 0) / totalVolume;
    
    // Find recent swing points
    const swingHighs: number[] = [];
    const swingLows: number[] = [];
    
    for (let i = 2; i < recentData.length - 2; i++) {
      const current = recentData[i];
      const prev2 = recentData[i-2].high;
      const prev1 = recentData[i-1].high;
      const next1 = recentData[i+1].high;
      const next2 = recentData[i+2].high;
      
      if (current.high > prev2 && current.high > prev1 && 
          current.high > next1 && current.high > next2) {
        swingHighs.push(current.high);
      }
      
      if (current.low < recentData[i-2].low && current.low < recentData[i-1].low && 
          current.low < recentData[i+1].low && current.low < recentData[i+2].low) {
        swingLows.push(current.low);
      }
    }
    
    // Calculate final support and resistance levels
    const resistance = Math.max(
      pivotHigh,
      vwapHigh,
      ...swingHighs
    );
    
    const support = Math.min(
      pivotLow,
      vwapLow,
      ...swingLows
    );
    
    return { support, resistance };
  }

  private calculateATR(data: KlineData[], period = 14): number {
    const trs: number[] = [];
    for (let i = 1; i < data.length; i++) {
      const high = data[i].high;
      const low = data[i].low;
      const prevClose = data[i - 1].close;
      trs.push(Math.max(high - low, Math.abs(high - prevClose), Math.abs(low - prevClose)));
    }
    const atr = trs.slice(-period).reduce((a, b) => a + b, 0) / period;
    return +atr.toFixed(4);
  }
  
  private async analyzeRSI(data: KlineData[], support: number, resistance: number, levelsConfig: LevelsConfig) {
    const closes = data.map(d => d.close);
    const period = 14;
    const delta = closes.map((v, i, arr) => (i > 0 ? v - arr[i - 1] : 0));
    const gains = delta.map(d => (d > 0 ? d : 0));
    const losses = delta.map(d => (d < 0 ? -d : 0));
  
    const avgGain = gains.slice(1, period + 1).reduce((a, b) => a + b, 0) / period;
    const avgLoss = losses.slice(1, period + 1).reduce((a, b) => a + b, 0) / period;
  
    const rs = avgGain / (avgLoss + 1e-10);
    const rsi = 100 - 100 / (1 + rs);
  
    let direction: Direction = "HOLD";
    if (rsi < 30) direction = "LONG";
    else if (rsi > 70) direction = "SHORT";
  
    const price = closes[closes.length - 1];
    const levels = calculateTradeLevelsWithSR(price, direction, support, resistance, levelsConfig);
  
    return {
      strategy: "RSI",
      rsi: +rsi.toFixed(2),
      direction,
      ...levels,
      metadata: { support, resistance, atr: levelsConfig.atr }
    };
  }

  private async analyzeMACrossover(data: KlineData[], support: number, resistance: number, levelsConfig: LevelsConfig) {
    const closes = data.map(d => d.close);
    const sma = (arr: number[], p: number): (number | null)[] => 
      arr.map((_, i) => i >= p - 1 ? arr.slice(i - p + 1, i + 1).reduce((a, b) => a + b, 0) / p : null);
    
    const short = sma(closes, 9);
    const long = sma(closes, 21);
    const last = short.length - 1;
    
    const direction: Direction = (short[last - 1] !== null && long[last - 1] !== null && 
                                short[last] !== null && long[last] !== null) ?
      (short[last - 1]! < long[last - 1]! && short[last]! > long[last]! ? "LONG" :
       short[last - 1]! > long[last - 1]! && short[last] < long[last] ? "SHORT" : "HOLD") : "HOLD";
    
    const price = closes[closes.length - 1];
    const levels = calculateTradeLevelsWithSR(price, direction, support, resistance, levelsConfig);
    
    return { 
      strategy: "MA Crossover", 
      direction, 
      ...levels, 
      metadata: { 
        shortMA: +(short[last] || 0).toFixed(2), 
        longMA: +(long[last] || 0).toFixed(2), 
        support, 
        resistance, 
        atr: levelsConfig.atr 
      } 
    };
  }

  private async analyzeBollinger(data: KlineData[], support: number, resistance: number, levelsConfig: LevelsConfig) {
    const closes = data.map(d => d.close);
    const period = 20;
    const ma = (arr: number[], p: number): (number | null)[] => 
      arr.map((_, i) => i >= p - 1 ? arr.slice(i - p + 1, i + 1).reduce((a, b) => a + b, 0) / p : null);
    
    const mid = ma(closes, period);
    const std = mid.map((m, i) => m != null ? 
      Math.sqrt(closes.slice(i - period + 1, i + 1).reduce((a, b) => a + Math.pow(b - m, 2), 0) / period) : null);
    
    const upper = mid.map((m, i) => m != null && std[i] != null ? m + 2 * std[i] : null);
    const lower = mid.map((m, i) => m != null && std[i] != null ? m - 2 * std[i] : null);
    
    const price = closes[closes.length - 1];
    const lastUpper = upper[upper.length - 1];
    const lastLower = lower[lower.length - 1];
    
    const direction: Direction = lastUpper !== null && lastLower !== null ?
      (price > lastUpper ? "SHORT" : price < lastLower ? "LONG" : "HOLD") : "HOLD";
    
    const levels = calculateTradeLevelsWithSR(price, direction, support, resistance, levelsConfig);
    
    return { 
      strategy: "Bollinger Bands", 
      direction, 
      ...levels, 
      metadata: { 
        upper: +(lastUpper || 0).toFixed(2), 
        lower: +(lastLower || 0).toFixed(2), 
        support, 
        resistance, 
        atr: levelsConfig.atr 
      } 
    };
  }

  private async analyzeMACD(data: KlineData[], support: number, resistance: number, levelsConfig: LevelsConfig) {
    const closes = data.map(d => d.close);
    const ema = (arr: number[], p: number): (number | null)[] => {
      const k = 2 / (p + 1);
      const emaArr = [arr.slice(0, p).reduce((a, b) => a + b, 0) / p];
      for (let i = p; i < arr.length; i++) {
        emaArr.push(arr[i] * k + emaArr[emaArr.length - 1] * (1 - k));
      }
      return Array(p - 1).fill(null).concat(emaArr);
    };

    const ema12 = ema(closes, 12);
    const ema26 = ema(closes, 26);
    const macdLine = ema12.map((v, i) => v != null && ema26[i] != null ? v - ema26[i] : null);
    const signalLine = ema(macdLine.filter((x): x is number => x !== null), 9);
    
    const macd = macdLine[macdLine.length - 1];
    const signal = signalLine[signalLine.length - 1];
    
    const direction: Direction = macd !== null && signal !== null ?
      (macd > signal ? "LONG" : macd < signal ? "SHORT" : "HOLD") : "HOLD";
    
    const price = closes[closes.length - 1];
    const levels = calculateTradeLevelsWithSR(price, direction, support, resistance, levelsConfig);
    
    return { 
      strategy: "MACD", 
      direction, 
      ...levels, 
      metadata: { 
        macd: +(macd || 0).toFixed(4), 
        signalLine: +(signal || 0).toFixed(4), 
        support, 
        resistance, 
        atr: levelsConfig.atr 
      } 
    };
  }

  private async analyzeStochastic(data: KlineData[], support: number, resistance: number, levelsConfig: LevelsConfig) {
    const period = 14;
    const recent = data.slice(-period);
    const high = Math.max(...recent.map(d => d.high));
    const low = Math.min(...recent.map(d => d.low));
    const close = data[data.length - 1].close;
    const k = ((close - low) / (high - low)) * 100;
    
    const direction: Direction = k > 80 ? "SHORT" : k < 20 ? "LONG" : "HOLD";
    const levels = calculateTradeLevelsWithSR(close, direction, support, resistance, levelsConfig);
    
    return { 
      strategy: "Stochastic Oscillator", 
      direction, 
      ...levels, 
      metadata: { 
        k: +k.toFixed(2), 
        support, 
        resistance, 
        atr: levelsConfig.atr 
      } 
    };
  }

  private async analyzeSupportResistance(data: KlineData[], support: number, resistance: number, levelsConfig: LevelsConfig) {
    const price = data[data.length - 1].close;
    const direction: Direction = price <= support * 1.01 ? "LONG" : 
                               price >= resistance * 0.99 ? "SHORT" : "HOLD";
    
    const levels = calculateTradeLevelsWithSR(price, direction, support, resistance, levelsConfig);
    return { 
      strategy: "Support & Resistance", 
      direction, 
      ...levels, 
      metadata: { 
        support, 
        resistance, 
        atr: levelsConfig.atr 
      } 
    };
  }

  private async analyzeCandlestick(data: KlineData[], support: number, resistance: number, levelsConfig: LevelsConfig) {
    const [prev, cur] = data.slice(-2);
    let pattern = "None";
    let direction: Direction = "HOLD";
    
    if (Math.abs(cur.close - cur.open) < (cur.high - cur.low) * 0.1) {
      pattern = "Doji";
    } else if (cur.close > cur.open && prev.close < prev.open && cur.open < prev.close && cur.close > prev.open) {
      pattern = "Bullish Engulfing";
      direction = "LONG";
    } else if (cur.close < cur.open && prev.close > prev.open && cur.open > prev.close && cur.close < prev.open) {
      pattern = "Bearish Engulfing";
      direction = "SHORT";
    }
    
    const levels = calculateTradeLevelsWithSR(cur.close, direction, support, resistance, levelsConfig);
    return { 
      strategy: "Candlestick Pattern", 
      direction, 
      ...levels, 
      metadata: { 
        pattern, 
        support, 
        resistance, 
        atr: levelsConfig.atr 
      } 
    };
  }

  private async analyzeChartPattern(data: KlineData[], support: number, resistance: number, levelsConfig: LevelsConfig) {
    const closes = data.map(d => d.close).slice(-20);
    const peaks: number[] = [];
    const troughs: number[] = [];
    
    for (let i = 1; i < closes.length - 1; i++) {
      if (closes[i] > closes[i - 1] && closes[i] > closes[i + 1]) peaks.push(closes[i]);
      if (closes[i] < closes[i - 1] && closes[i] < closes[i + 1]) troughs.push(closes[i]);
    }
    
    let pattern = "None";
    let direction: Direction = "HOLD";
    
    if (peaks.length >= 2 && Math.abs(peaks[peaks.length - 1] - peaks[peaks.length - 2]) / peaks[peaks.length - 2] < 0.01) {
      pattern = "Double Top";
      direction = "SHORT";
    } else if (troughs.length >= 2 && Math.abs(troughs[troughs.length - 1] - troughs[troughs.length - 2]) / troughs[troughs.length - 2] < 0.01) {
      pattern = "Double Bottom";
      direction = "LONG";
    }
    
    const price = closes[closes.length - 1];
    const levels = calculateTradeLevelsWithSR(price, direction, support, resistance, levelsConfig);
    
    return { 
      strategy: "Chart Pattern", 
      direction, 
      ...levels, 
      metadata: { 
        pattern, 
        support, 
        resistance, 
        atr: levelsConfig.atr 
      } 
    };
  }

  private async analyzeOBV(data: KlineData[], support: number, resistance: number, levelsConfig: LevelsConfig) {
    let obv = 0;
    const closes = data.map(d => d.close);
    const volumes = data.map(d => d.volume);
    
    for (let i = 1; i < closes.length; i++) {
      if (closes[i] > closes[i - 1]) obv += volumes[i];
      else if (closes[i] < closes[i - 1]) obv -= volumes[i];
    }
    
    const trend = closes[closes.length - 1] - closes[closes.length - 6];
    const direction: Direction = obv > 0 && trend <= 0 ? "LONG" : 
                               obv < 0 && trend >= 0 ? "SHORT" : "HOLD";
    
    const price = closes[closes.length - 1];
    const levels = calculateTradeLevelsWithSR(price, direction, support, resistance, levelsConfig);
    
    return { 
      strategy: "On Balance Volume", 
      direction, 
      ...levels, 
      metadata: { 
        obv: +obv.toFixed(2), 
        support, 
        resistance, 
        atr: levelsConfig.atr 
      } 
    };
  }

  private async analyzeFibonacci(data: KlineData[], support: number, resistance: number, levelsConfig: LevelsConfig) {
    const closes = data.map(d => d.close).slice(-50);
    const high = Math.max(...closes);
    const low = Math.min(...closes);
    const current = closes[closes.length - 1];
    
    const levelsMap: Record<string, number> = {
      "0.236": high - (high - low) * 0.236,
      "0.382": high - (high - low) * 0.382,
      "0.5": high - (high - low) * 0.5,
      "0.618": high - (high - low) * 0.618,
      "0.786": high - (high - low) * 0.786,  // Added 0.786 level
      "1.618": high + (high - low) * 0.618   // Added extension level
    };
    
    let direction: Direction = "HOLD";
    let strength = 0;
    
    for (const [k, v] of Object.entries(levelsMap)) {
      if (Math.abs(current - v) / current < 0.005) {
        direction = current > v ? "LONG" : "SHORT";
        strength = parseFloat(k);
        break;
      }
    }
    
    const levels = calculateTradeLevelsWithSR(current, direction, support, resistance, levelsConfig);
    return { 
      strategy: "Fibonacci Retracement", 
      direction, 
      ...levels, 
      metadata: { 
        levels: Object.fromEntries(Object.entries(levelsMap).map(([k, v]) => [k, +v.toFixed(2)])),
        strength,
        support, 
        resistance, 
        atr: levelsConfig.atr 
      } 
    };
  }

  private calculateVWAP(data: KlineData[]): number {
    let cumulativeTPV = 0;
    let cumulativeVolume = 0;

    for (const candle of data) {
      const typicalPrice = (candle.high + candle.low + candle.close) / 3;
      cumulativeTPV += typicalPrice * candle.volume;
      cumulativeVolume += candle.volume;
    }

    return cumulativeTPV / cumulativeVolume;
  }

  private async analyzeVWAP(data: KlineData[], support: number, resistance: number, levelsConfig: LevelsConfig) {
    const vwap = levelsConfig.vwap;
    const currentPrice = data[data.length - 1].close;
    const vwapBand = vwap * 0.002; // 0.2% band around VWAP

    let direction: Direction = "HOLD";
    if (currentPrice < vwap - vwapBand) {
      direction = "LONG";
    } else if (currentPrice > vwap + vwapBand) {
      direction = "SHORT";
    }

    const levels = calculateTradeLevelsWithSR(currentPrice, direction, support, resistance, levelsConfig);
    return {
      strategy: "VWAP",
      direction,
      ...levels,
      metadata: {
        vwap: +vwap.toFixed(2),
        support,
        resistance,
        atr: levelsConfig.atr
      }
    };
  }

  private async analyzeIchimoku(data: KlineData[], support: number, resistance: number, levelsConfig: LevelsConfig) {
    const highs = data.map(d => d.high);
    const lows = data.map(d => d.low);
    const closes = data.map(d => d.close);

    // Calculate Ichimoku components
    const tenkanPeriod = 9;
    const kijunPeriod = 26;
    const senkouBPeriod = 52;

    const tenkanSen = (Math.max(...highs.slice(-tenkanPeriod)) + Math.min(...lows.slice(-tenkanPeriod))) / 2;
    const kijunSen = (Math.max(...highs.slice(-kijunPeriod)) + Math.min(...lows.slice(-kijunPeriod))) / 2;
    const senkouA = (tenkanSen + kijunSen) / 2;
    const senkouB = (Math.max(...highs.slice(-senkouBPeriod)) + Math.min(...lows.slice(-senkouBPeriod))) / 2;

    const currentPrice = closes[closes.length - 1];
    let direction: Direction = "HOLD";

    // Trading signals based on Ichimoku components
    if (currentPrice > senkouA && currentPrice > senkouB && tenkanSen > kijunSen) {
      direction = "LONG";
    } else if (currentPrice < senkouA && currentPrice < senkouB && tenkanSen < kijunSen) {
      direction = "SHORT";
    }

    const levels = calculateTradeLevelsWithSR(currentPrice, direction, support, resistance, levelsConfig);
    return {
      strategy: "Ichimoku Cloud",
      direction,
      ...levels,
      metadata: {
        tenkanSen: +tenkanSen.toFixed(2),
        kijunSen: +kijunSen.toFixed(2),
        senkouA: +senkouA.toFixed(2),
        senkouB: +senkouB.toFixed(2),
        support,
        resistance,
        atr: levelsConfig.atr
      }
    };
  }

  private async analyzePriceAction(data: KlineData[], support: number, resistance: number, levelsConfig: LevelsConfig) {
    const recent = data.slice(-5);
    let pattern = "None";
    let direction: Direction = "HOLD";
    let strength = 0;

    // Check for price action patterns
    if (this.isPinBar(recent[recent.length - 1])) {
      pattern = "Pin Bar";
      direction = recent[recent.length - 1].close > recent[recent.length - 1].open ? "LONG" : "SHORT";
      strength = 0.8;
    } else if (this.isInsideBar(recent[recent.length - 2], recent[recent.length - 1])) {
      pattern = "Inside Bar";
      direction = recent[recent.length - 1].close > recent[recent.length - 2].close ? "LONG" : "SHORT";
      strength = 0.6;
    } else if (this.isOutsideBar(recent[recent.length - 2], recent[recent.length - 1])) {
      pattern = "Outside Bar";
      direction = recent[recent.length - 1].close > recent[recent.length - 1].open ? "LONG" : "SHORT";
      strength = 0.7;
    }

    const levels = calculateTradeLevelsWithSR(recent[recent.length - 1].close, direction, support, resistance, levelsConfig);
    return {
      strategy: "Price Action",
      direction,
      ...levels,
      metadata: {
        pattern,
        strength,
        support,
        resistance,
        atr: levelsConfig.atr
      }
    };
  }

  private async analyzeMomentum(data: KlineData[], support: number, resistance: number, levelsConfig: LevelsConfig) {
    const closes = data.map(d => d.close);
    const volumes = data.map(d => d.volume);
    
    // Calculate Rate of Change (ROC)
    const rocPeriod = 9;
    const roc = ((closes[closes.length - 1] - closes[closes.length - rocPeriod]) / closes[closes.length - rocPeriod]) * 100;
    
    // Calculate Volume Momentum
    const volumeMA = volumes.slice(-5).reduce((a, b) => a + b, 0) / 5;
    const currentVolume = volumes[volumes.length - 1];
    const volumeMomentum = (currentVolume - volumeMA) / volumeMA;
    
    let direction: Direction = "HOLD";
    let strength = 0;
    
    // Combine ROC and Volume Momentum for signals
    if (roc > 2 && volumeMomentum > 0.5) {
      direction = "LONG";
      strength = Math.min(roc / 10, 1);
    } else if (roc < -2 && volumeMomentum > 0.5) {
      direction = "SHORT";
      strength = Math.min(Math.abs(roc) / 10, 1);
    }
    
    const levels = calculateTradeLevelsWithSR(closes[closes.length - 1], direction, support, resistance, levelsConfig);
    return {
      strategy: "Momentum",
      direction,
      ...levels,
      metadata: {
        roc: +roc.toFixed(2),
        volumeMomentum: +volumeMomentum.toFixed(2),
        strength: +strength.toFixed(2),
        support,
        resistance,
        atr: levelsConfig.atr
      }
    };
  }

  private isPinBar(candle: KlineData): boolean {
    const bodySize = Math.abs(candle.close - candle.open);
    const upperWick = candle.high - Math.max(candle.open, candle.close);
    const lowerWick = Math.min(candle.open, candle.close) - candle.low;
    const totalSize = candle.high - candle.low;

    return (bodySize / totalSize < 0.3) && (Math.max(upperWick, lowerWick) / totalSize > 0.6);
  }

  private isInsideBar(previous: KlineData, current: KlineData): boolean {
    return current.high <= previous.high && current.low >= previous.low;
  }

  private isOutsideBar(previous: KlineData, current: KlineData): boolean {
    return current.high > previous.high && current.low < previous.low;
  }

  private weightStrategies(results: any[], data: KlineData[]): any[] {
    const volatility = this.calculateVolatility(data);
    const trend = this.calculateTrend(data);
    
    return results.map(result => {
      let weight = 1;
      
      // Adjust weights based on market conditions
      switch (result.strategy) {
        case "RSI":
        case "Stochastic Oscillator":
          weight = trend === "ranging" ? 1.2 : 0.8;
          break;
        case "MACD":
        case "MA Crossover":
          weight = trend === "trending" ? 1.3 : 0.7;
          break;
        case "Bollinger Bands":
          weight = volatility === "high" ? 1.2 : 0.8;
          break;
        case "Support & Resistance":
          weight = volatility === "low" ? 1.3 : 0.9;
          break;
        case "Ichimoku Cloud":
          weight = trend === "trending" ? 1.4 : 0.6;
          break;
        case "Price Action":
          weight = volatility === "high" ? 1.3 : 1;
          break;
      }
      
      return {
        ...result,
        weight
      };
    });
  }

  private calculateVolatility(data: KlineData[]): "low" | "medium" | "high" {
    const atr = this.calculateATR(data);
    const price = data[data.length - 1].close;
    const atrPercent = (atr / price) * 100;
    
    if (atrPercent < 1) return "low";
    if (atrPercent > 2) return "high";
    return "medium";
  }

  private calculateTrend(data: KlineData[]): "trending" | "ranging" {
    const closes = data.map(d => d.close);
    const sma20 = this.calculateSMA(closes, 20);
    const sma50 = this.calculateSMA(closes, 50);
    
    const slope20 = (sma20[sma20.length - 1] - sma20[sma20.length - 10]) / 10;
    const slope50 = (sma50[sma50.length - 1] - sma50[sma50.length - 10]) / 10;
    
    return Math.abs(slope20) > Math.abs(slope50) * 1.5 ? "trending" : "ranging";
  }

  private calculateSMA(data: number[], period: number): number[] {
    return data.map((_, i) => 
      i < period - 1 ? null : 
      data.slice(i - period + 1, i + 1).reduce((a, b) => a + b, 0) / period
    ).filter((x): x is number => x !== null);
  }
}