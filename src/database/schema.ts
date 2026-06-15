import * as SQLite from "expo-sqlite";

export const db = SQLite.openDatabaseSync("tradapp.db");

let initializationPromise: Promise<void> | null = null;
let transactionQueue: Promise<void> = Promise.resolve();

export const runInTransaction = <T>(operation: () => Promise<T>): Promise<T> => {
    const task = transactionQueue.then(async () => {
        let result!: T;
        await db.withTransactionAsync(async () => {
            result = await operation();
        });
        return result;
    });
    transactionQueue = task.then(
        () => undefined,
        () => undefined
    );
    return task;
};

export const initDatabase = (): Promise<void> => {
    if (initializationPromise) return initializationPromise;

    initializationPromise = db.execAsync(
        `PRAGMA journal_mode = WAL;
            PRAGMA foreign_keys = ON;
            CREATE TABLE IF NOT EXISTS trades (
              id INTEGER PRIMARY KEY AUTOINCREMENT,
              symbol TEXT NOT NULL,
              interval TEXT NOT NULL,
              direction TEXT NOT NULL,
              entry_price REAL NOT NULL,
              tp1 REAL,
              tp2 REAL,
              sl REAL,
              status TEXT CHECK(status IN ('active', 'completed', 'ignored')) NOT NULL DEFAULT 'active',
              result TEXT CHECK(result IN ('profit', 'loss', null)),
              entry_date TEXT NOT NULL,
              exit_date TEXT,
              notes TEXT,
              created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
              analysis_id INTEGER,
              FOREIGN KEY (analysis_id) REFERENCES analyses(id)
            );

            CREATE TABLE IF NOT EXISTS analyses (
              id INTEGER PRIMARY KEY AUTOINCREMENT,
              symbol TEXT NOT NULL,
              interval TEXT NOT NULL,
              decision TEXT NOT NULL,
              confidence_score INTEGER,
              entry_price REAL,
              tp1 REAL,
              tp2 REAL,
              sl REAL,
              trend_direction TEXT,
              trend_strength TEXT,
              key_support REAL,
              key_resistance REAL,
              news_sentiment TEXT,
              news_impact TEXT,
              risk_level TEXT,
              volatility TEXT,
              market_conditions TEXT,
              best_timeframe TEXT,
              hold_duration TEXT,
              summary TEXT,
              created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
            );

            CREATE TABLE IF NOT EXISTS candles (
              id INTEGER PRIMARY KEY AUTOINCREMENT,
              exchange TEXT NOT NULL,
              symbol TEXT NOT NULL,
              interval TEXT NOT NULL,
              open_time INTEGER NOT NULL,
              open REAL NOT NULL,
              high REAL NOT NULL,
              low REAL NOT NULL,
              close REAL NOT NULL,
              volume REAL NOT NULL,
              close_time INTEGER,
              created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
              UNIQUE(exchange, symbol, interval, open_time)
            );

            CREATE TABLE IF NOT EXISTS symbols (
              id INTEGER PRIMARY KEY AUTOINCREMENT,
              exchange TEXT NOT NULL,
              symbol TEXT NOT NULL,
              base_asset TEXT NOT NULL,
              quote_asset TEXT NOT NULL,
              status TEXT NOT NULL,
              volume_24h REAL,
              volatility_24h REAL,
              updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
              UNIQUE(exchange, symbol)
            );

            CREATE TABLE IF NOT EXISTS scanner_results (
              id INTEGER PRIMARY KEY AUTOINCREMENT,
              exchange TEXT NOT NULL,
              symbol TEXT NOT NULL,
              score REAL NOT NULL,
              volume_score REAL,
              volatility_score REAL,
              smc_score REAL,
              payload TEXT,
              scanned_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
            );

            CREATE TABLE IF NOT EXISTS smc_analyses (
              id INTEGER PRIMARY KEY AUTOINCREMENT,
              exchange TEXT NOT NULL,
              symbol TEXT NOT NULL,
              bias TEXT NOT NULL,
              setup_type TEXT NOT NULL,
              trade_allowed INTEGER NOT NULL,
              direction TEXT NOT NULL,
              entry_zone TEXT,
              stop_loss REAL,
              take_profits TEXT NOT NULL,
              risk_reward REAL,
              confidence_score REAL NOT NULL,
              confidence_level TEXT NOT NULL,
              invalidation TEXT NOT NULL,
              reasoning TEXT NOT NULL,
              result_json TEXT NOT NULL,
              created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
            );

            CREATE TABLE IF NOT EXISTS smc_events (
              id INTEGER PRIMARY KEY AUTOINCREMENT,
              analysis_id INTEGER,
              exchange TEXT NOT NULL,
              symbol TEXT NOT NULL,
              interval TEXT NOT NULL,
              event_type TEXT NOT NULL,
              price_low REAL NOT NULL,
              price_high REAL NOT NULL,
              candle_time INTEGER NOT NULL,
              strength REAL NOT NULL,
              reason TEXT NOT NULL,
              metadata TEXT,
              created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
              FOREIGN KEY (analysis_id) REFERENCES smc_analyses(id) ON DELETE CASCADE
            );

            CREATE INDEX IF NOT EXISTS idx_trades_symbol ON trades(symbol);
            CREATE INDEX IF NOT EXISTS idx_trades_status ON trades(status);
            CREATE INDEX IF NOT EXISTS idx_analyses_symbol ON analyses(symbol);
            CREATE INDEX IF NOT EXISTS idx_analyses_created_at ON analyses(created_at);
            CREATE INDEX IF NOT EXISTS idx_candles_lookup ON candles(exchange, symbol, interval, open_time);
            CREATE INDEX IF NOT EXISTS idx_symbols_exchange_quote ON symbols(exchange, quote_asset, status);
            CREATE INDEX IF NOT EXISTS idx_scanner_results_scanned_at ON scanner_results(scanned_at);
            CREATE INDEX IF NOT EXISTS idx_smc_analyses_lookup ON smc_analyses(exchange, symbol, created_at);
            CREATE INDEX IF NOT EXISTS idx_smc_events_lookup ON smc_events(exchange, symbol, interval, candle_time);
        `
    ).then(async () => {
        await migrateExchangeTables();
        const columns = await db.getAllAsync<{ name: string }>("PRAGMA table_info(trades)");
        const existing = new Set(columns.map(column => column.name));
        const additions = [
            ["outcome", "TEXT"],
            ["plan_followed", "TEXT"],
            ["entry_quality", "TEXT"],
            ["emotion", "TEXT"],
            ["exit_reason", "TEXT"],
            ["lesson", "TEXT"],
            ["updated_at", "TEXT"]
        ] as const;

        for (const [name, type] of additions) {
            if (!existing.has(name)) {
                await db.execAsync(`ALTER TABLE trades ADD COLUMN ${name} ${type}`);
            }
        }
    }).catch(error => {
        initializationPromise = null;
        throw error;
    });

    return initializationPromise;
};

const migrateExchangeTables = async (): Promise<void> => {
    const tables = await db.getAllAsync<{ name: string; sql: string | null }>(
        `SELECT name, sql FROM sqlite_master WHERE type = 'table' AND name IN ('candles', 'symbols')`
    );
    const constrained = new Set(
        tables.filter(table => table.sql?.includes("CHECK(exchange")).map(table => table.name)
    );
    if (constrained.size === 0) return;

    await db.execAsync(`PRAGMA foreign_keys = OFF`);
    try {
        if (constrained.has("candles")) {
            await db.execAsync(`
              DROP INDEX IF EXISTS idx_candles_lookup;
              ALTER TABLE candles RENAME TO candles_legacy_exchange;
              CREATE TABLE candles (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                exchange TEXT NOT NULL,
                symbol TEXT NOT NULL,
                interval TEXT NOT NULL,
                open_time INTEGER NOT NULL,
                open REAL NOT NULL,
                high REAL NOT NULL,
                low REAL NOT NULL,
                close REAL NOT NULL,
                volume REAL NOT NULL,
                close_time INTEGER,
                created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
                UNIQUE(exchange, symbol, interval, open_time)
              );
              INSERT INTO candles SELECT * FROM candles_legacy_exchange;
              DROP TABLE candles_legacy_exchange;
              CREATE INDEX idx_candles_lookup ON candles(exchange, symbol, interval, open_time);
            `);
        }
        if (constrained.has("symbols")) {
            await db.execAsync(`
              DROP INDEX IF EXISTS idx_symbols_exchange_quote;
              ALTER TABLE symbols RENAME TO symbols_legacy_exchange;
              CREATE TABLE symbols (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                exchange TEXT NOT NULL,
                symbol TEXT NOT NULL,
                base_asset TEXT NOT NULL,
                quote_asset TEXT NOT NULL,
                status TEXT NOT NULL,
                volume_24h REAL,
                volatility_24h REAL,
                updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
                UNIQUE(exchange, symbol)
              );
              INSERT INTO symbols SELECT * FROM symbols_legacy_exchange;
              DROP TABLE symbols_legacy_exchange;
              CREATE INDEX idx_symbols_exchange_quote ON symbols(exchange, quote_asset, status);
            `);
        }
    } finally {
        await db.execAsync(`PRAGMA foreign_keys = ON`);
    }
};
