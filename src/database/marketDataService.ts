import { Candle, Exchange, SMCAnalysisResult, SMCEvent } from "../backend/smc/types";
import { db, runInTransaction } from "./schema";

export interface StoredSymbol {
  exchange: Exchange;
  symbol: string;
  baseAsset: string;
  quoteAsset: string;
  status: string;
  volume24h?: number;
  volatility24h?: number;
}

export interface StoredScannerResult {
  exchange: Exchange;
  symbol: string;
  score: number;
  volumeScore: number;
  volatilityScore: number;
  smcScore?: number;
  payload?: Record<string, unknown>;
}

export const marketDataService = {
  async upsertCandles(exchange: Exchange, symbol: string, interval: string, candles: Candle[]): Promise<number> {
    let inserted = 0;
    await runInTransaction(async () => {
      for (const candle of candles) {
        const result = await db.runAsync(
          `INSERT OR IGNORE INTO candles (
            exchange, symbol, interval, open_time, open, high, low, close, volume, close_time
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          exchange,
          symbol,
          interval,
          candle.openTime,
          candle.open,
          candle.high,
          candle.low,
          candle.close,
          candle.volume,
          candle.closeTime
        );
        inserted += result.changes;
      }
    });
    return inserted;
  },

  async getCandles(
    exchange: Exchange,
    symbol: string,
    interval: string,
    limit?: number
  ): Promise<Candle[]> {
    const rows = limit
      ? await db.getAllAsync<any>(
        `SELECT open_time, open, high, low, close, volume, close_time
         FROM candles
         WHERE exchange = ? AND symbol = ? AND interval = ?
         ORDER BY open_time DESC LIMIT ?`,
        exchange, symbol, interval, limit
      )
      : await db.getAllAsync<any>(
        `SELECT open_time, open, high, low, close, volume, close_time
         FROM candles
         WHERE exchange = ? AND symbol = ? AND interval = ?
         ORDER BY open_time ASC`,
        exchange, symbol, interval
      );

    return rows
      .map(row => ({
        openTime: Number(row.open_time),
        open: Number(row.open),
        high: Number(row.high),
        low: Number(row.low),
        close: Number(row.close),
        volume: Number(row.volume),
        closeTime: Number(row.close_time)
      }))
      .sort((a, b) => a.openTime - b.openTime);
  },

  async getLatestCandleTime(exchange: Exchange, symbol: string, interval: string): Promise<number | null> {
    const row = await db.getFirstAsync<{ open_time: number | null }>(
      `SELECT MAX(open_time) AS open_time FROM candles
       WHERE exchange = ? AND symbol = ? AND interval = ?`,
      exchange, symbol, interval
    );
    return row?.open_time ?? null;
  },

  async upsertSymbols(symbols: StoredSymbol[]): Promise<void> {
    await runInTransaction(async () => {
      for (const symbol of symbols) {
        await db.runAsync(
          `INSERT INTO symbols (
            exchange, symbol, base_asset, quote_asset, status, volume_24h, volatility_24h, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
          ON CONFLICT(exchange, symbol) DO UPDATE SET
            base_asset = excluded.base_asset,
            quote_asset = excluded.quote_asset,
            status = excluded.status,
            volume_24h = excluded.volume_24h,
            volatility_24h = excluded.volatility_24h,
            updated_at = CURRENT_TIMESTAMP`,
          symbol.exchange,
          symbol.symbol,
          symbol.baseAsset,
          symbol.quoteAsset,
          symbol.status,
          symbol.volume24h ?? null,
          symbol.volatility24h ?? null
        );
      }
    });
  },

  async saveScannerResults(results: StoredScannerResult[]): Promise<void> {
    await runInTransaction(async () => {
      for (const result of results) {
        await db.runAsync(
          `INSERT INTO scanner_results (
            exchange, symbol, score, volume_score, volatility_score, smc_score, payload
          ) VALUES (?, ?, ?, ?, ?, ?, ?)`,
          result.exchange,
          result.symbol,
          result.score,
          result.volumeScore,
          result.volatilityScore,
          result.smcScore ?? null,
          result.payload ? JSON.stringify(result.payload) : null
        );
      }
    });
  },

  async saveSMCAnalysis(result: SMCAnalysisResult): Promise<number> {
    let analysisId = 0;
    await runInTransaction(async () => {
      const insert = await db.runAsync(
        `INSERT INTO smc_analyses (
          exchange, symbol, bias, setup_type, trade_allowed, direction, entry_zone,
          stop_loss, take_profits, risk_reward, confidence_score, confidence_level,
          invalidation, reasoning, result_json
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        result.exchange,
        result.symbol,
        result.bias,
        result.setupType,
        result.tradeAllowed ? 1 : 0,
        result.direction,
        result.entryZone ? JSON.stringify(result.entryZone) : null,
        result.stopLoss,
        JSON.stringify(result.takeProfits),
        result.riskReward,
        result.confidenceScore,
        result.confidenceLevel,
        result.invalidation,
        JSON.stringify(result.reasoning),
        JSON.stringify(result)
      );
      analysisId = insert.lastInsertRowId;

      for (const event of result.events) {
        await db.runAsync(
          `INSERT INTO smc_events (
            analysis_id, exchange, symbol, interval, event_type, price_low,
            price_high, candle_time, strength, reason, metadata
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          analysisId,
          event.exchange,
          event.symbol,
          event.interval,
          event.type,
          event.priceRange[0],
          event.priceRange[1],
          event.candleTime,
          event.strength,
          event.reason,
          event.metadata ? JSON.stringify(event.metadata) : null
        );
      }
    });
    return analysisId;
  },

  async getSMCEvents(
    exchange: Exchange,
    symbol: string,
    interval?: string
  ): Promise<SMCEvent[]> {
    const rows = interval
      ? await db.getAllAsync<any>(
        `SELECT * FROM smc_events WHERE exchange = ? AND symbol = ? AND interval = ?
         ORDER BY candle_time ASC`,
        exchange, symbol, interval
      )
      : await db.getAllAsync<any>(
        `SELECT * FROM smc_events WHERE exchange = ? AND symbol = ? ORDER BY candle_time ASC`,
        exchange, symbol
      );

    return rows.map(row => ({
      id: String(row.id),
      type: row.event_type,
      exchange: row.exchange,
      symbol: row.symbol,
      interval: row.interval,
      priceRange: [Number(row.price_low), Number(row.price_high)],
      candleTime: Number(row.candle_time),
      strength: Number(row.strength),
      reason: row.reason,
      metadata: row.metadata ? JSON.parse(row.metadata) : undefined
    }));
  }
};
