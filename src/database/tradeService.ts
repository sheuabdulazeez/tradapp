import { db, initDatabase, runInTransaction } from "./schema";

export type TradeStatus = "active" | "completed" | "ignored";
export type TradeOutcome = "profit" | "loss" | "breakeven";
export type PlanAdherence = "yes" | "partly" | "no";
export type EntryQuality = "early" | "on_plan" | "late";
export type TradeEmotion = "calm" | "fomo" | "fear" | "revenge";
export type ExitReason = "take_profit" | "stop_loss" | "manual" | "invalidation" | "not_entered";

export interface Trade {
  id?: number;
  symbol: string;
  interval: string;
  direction: string;
  entry_price: number;
  tp1?: number;
  tp2?: number;
  sl?: number;
  status: TradeStatus;
  result?: "profit" | "loss";
  outcome?: TradeOutcome;
  entry_date: string;
  exit_date?: string;
  notes?: string;
  plan_followed?: PlanAdherence;
  entry_quality?: EntryQuality;
  emotion?: TradeEmotion;
  exit_reason?: ExitReason;
  lesson?: string;
  updated_at?: string;
  created_at?: string;
  analysis_id?: number;
}

export interface Analysis {
  id?: number;
  symbol: string;
  interval: string;
  decision: string;
  confidence_score: number;
  entry_price: number;
  tp1: number;
  tp2: number;
  sl: number;
  trend_direction: string;
  trend_strength: string;
  key_support: number;
  key_resistance: number;
  news_sentiment: string;
  news_impact: string;
  risk_level: string;
  volatility: string;
  market_conditions: string;
  best_timeframe: string;
  hold_duration: string;
  summary: string;
  created_at?: string;
}

export interface TradeJournalUpdate {
  status: TradeStatus;
  outcome?: TradeOutcome;
  planFollowed?: PlanAdherence;
  entryQuality?: EntryQuality;
  emotion?: TradeEmotion;
  exitReason?: ExitReason;
  lesson?: string;
}

export type PortableTrade = Omit<Trade, "id" | "analysis_id">;

export interface TradeImportResult {
  imported: number;
  skipped: number;
}

export const tradeService = {
  saveAnalysis: (analysis: Analysis): Promise<number> => {
    return new Promise((resolve, reject) => {
      runInTransaction(async () => {
        try {
          const res = await db.runAsync(
            `INSERT INTO analyses (
              symbol, interval, decision, confidence_score, entry_price,
              tp1, tp2, sl, trend_direction, trend_strength, key_support,
              key_resistance, news_sentiment, news_impact, risk_level,
              volatility, market_conditions, best_timeframe, hold_duration, summary
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            analysis.symbol,
            analysis.interval,
            analysis.decision,
            analysis.confidence_score,
            analysis.entry_price,
            analysis.tp1,
            analysis.tp2,
            analysis.sl,
            analysis.trend_direction,
            analysis.trend_strength,
            analysis.key_support,
            analysis.key_resistance,
            analysis.news_sentiment,
            analysis.news_impact,
            analysis.risk_level,
            analysis.volatility,
            analysis.market_conditions,
            analysis.best_timeframe,
            analysis.hold_duration,
            analysis.summary
          );
          resolve(res.lastInsertRowId);
        } catch (error) {
          reject("Error saving analysis");
        }
      });
    });
  },

  getAnalyses: (symbol?: string): Promise<Analysis[]> => {
    return new Promise((resolve, reject) => {
      runInTransaction(async () => {
        const query = symbol
          ? "SELECT * FROM analyses WHERE symbol = ? ORDER BY created_at DESC"
          : "SELECT * FROM analyses ORDER BY created_at DESC";
        const params = symbol ? [symbol] : [];
        try {
          const result = await db.getAllAsync(query, ...params);
          resolve(result as Analysis[]);
        } catch (error) {
          reject("Error getting analyses");
        }
      });
    });
  },

  getAnalysisById: (id: number): Promise<Analysis | null> => {
    return new Promise((resolve, reject) => {
      runInTransaction(async () => {
        try {
          const res = await db.getFirstAsync(
            "SELECT * FROM analyses WHERE id = ?",
            id
          );
          resolve(res as Analysis);
        } catch (error) {
          reject("Error getting analysis");
        }
      });
    });
  },

  saveTrade: (trade: Trade): Promise<number> => {
    return new Promise((resolve, reject) => {
      runInTransaction(async () => {
        try {
          const res = await db.runAsync(
            `INSERT INTO trades (
              symbol, interval, direction, entry_price, tp1, tp2, sl,
              status, entry_date, notes, analysis_id
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            trade.symbol,
            trade.interval,
            trade.direction,
            trade.entry_price,
            trade.tp1 ?? null,
            trade.tp2 ?? null,
            trade.sl ?? null,
            trade.status,
            trade.entry_date,
            trade.notes ?? null,
            trade.analysis_id ?? null
          );
          resolve(res.lastInsertRowId);
        } catch (error) {
          reject("Error saving trade");
        }
      });
    });
  },

  updateTradeStatus: (
    id: number,
    status: Trade["status"],
    result?: Trade["result"],
    exit_date?: string
  ): Promise<void> => {
    return new Promise((resolve, reject) => {
      runInTransaction(async () => {
        try {
          await db.runAsync(
            `UPDATE trades SET status = ?, result = ?, exit_date = ? WHERE id = ?`,
            status,
            result ?? null,
            exit_date ?? null,
            id
          );
          resolve();
        } catch (error) {
          reject("Error updating trade status");
        }
      });
    });
  },

  updateTradeJournal: async (id: number, update: TradeJournalUpdate): Promise<void> => {
    await initDatabase();
    await runInTransaction(async () => {
      const closed = update.status === "completed";
      await db.runAsync(
        `UPDATE trades SET
          status = ?,
          result = ?,
          outcome = ?,
          plan_followed = ?,
          entry_quality = ?,
          emotion = ?,
          exit_reason = ?,
          lesson = ?,
          exit_date = ?,
          updated_at = CURRENT_TIMESTAMP
        WHERE id = ?`,
        update.status,
        update.outcome === "profit" || update.outcome === "loss" ? update.outcome : null,
        update.outcome ?? null,
        update.planFollowed ?? null,
        update.entryQuality ?? null,
        update.emotion ?? null,
        update.exitReason ?? null,
        update.lesson?.trim().slice(0, 180) || null,
        closed ? new Date().toISOString() : null,
        id
      );
    });
  },

  deleteTrade: async (id: number): Promise<void> => {
    await initDatabase();
    await runInTransaction(async () => {
      await db.runAsync("DELETE FROM trades WHERE id = ?", id);
    });
  },

  importTrades: async (trades: PortableTrade[]): Promise<TradeImportResult> => {
    await initDatabase();
    return runInTransaction(async () => {
      let imported = 0;
      let skipped = 0;

      for (const trade of trades) {
        const existing = await db.getFirstAsync<{ id: number }>(
          `SELECT id FROM trades
           WHERE symbol = ? AND interval = ? AND direction = ?
             AND entry_price = ? AND entry_date = ?
           LIMIT 1`,
          trade.symbol,
          trade.interval,
          trade.direction,
          trade.entry_price,
          trade.entry_date
        );
        if (existing) {
          skipped++;
          continue;
        }

        await db.runAsync(
          `INSERT INTO trades (
            symbol, interval, direction, entry_price, tp1, tp2, sl,
            status, result, outcome, entry_date, exit_date, notes,
            plan_followed, entry_quality, emotion, exit_reason, lesson,
            created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          trade.symbol,
          trade.interval,
          trade.direction,
          trade.entry_price,
          trade.tp1 ?? null,
          trade.tp2 ?? null,
          trade.sl ?? null,
          trade.status,
          trade.result ?? null,
          trade.outcome ?? null,
          trade.entry_date,
          trade.exit_date ?? null,
          trade.notes ?? null,
          trade.plan_followed ?? null,
          trade.entry_quality ?? null,
          trade.emotion ?? null,
          trade.exit_reason ?? null,
          trade.lesson?.slice(0, 180) ?? null,
          trade.created_at ?? new Date().toISOString(),
          trade.updated_at ?? null
        );
        imported++;
      }

      return { imported, skipped };
    });
  },

  getTrades: (status?: Trade["status"]): Promise<Trade[]> => {
    return new Promise((resolve, reject) => {
      initDatabase().then(() => runInTransaction(async () => {
        const query = status
          ? "SELECT t.*, a.decision, a.confidence_score FROM trades t LEFT JOIN analyses a ON t.analysis_id = a.id WHERE t.status = ? ORDER BY t.created_at DESC"
          : "SELECT t.*, a.decision, a.confidence_score FROM trades t LEFT JOIN analyses a ON t.analysis_id = a.id ORDER BY t.created_at DESC";
        const params = status ? [status] : [];
        try {
          const result = await db.getAllAsync(query, ...params);
          resolve(result as Trade[]);
        } catch (error) {
          reject("Error getting trades");
        }
      })).catch(reject);
    });
  },

  getTradeById: (id: number): Promise<Trade | null> => {
    return new Promise((resolve, reject) => {
      initDatabase().then(() => runInTransaction(async () => {
        try {
          const res = await db.getFirstAsync(
            "SELECT t.*, a.decision, a.confidence_score FROM trades t LEFT JOIN analyses a ON t.analysis_id = a.id WHERE t.id = ?",
            id
          );
          resolve(res as Trade);
        } catch (error) {
          reject("Error getting trade");
        }
      })).catch(reject);
    });
  },
};
