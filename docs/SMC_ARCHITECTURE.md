# Deterministic SMC Architecture

## Decision Flow

```mermaid
flowchart TD
  UI[Pair and exchange selection] --> History[HistoricalDataService]
  History --> Fetcher[Binance or Bybit fetcher]
  Fetcher --> Candles[(SQLite candles)]
  Candles --> Engine[SMCAnalysisEngine]
  Engine --> Swings[SwingDetector]
  Engine --> Liquidity[LiquidityDetector]
  Engine --> Structure[StructureAnalyzer]
  Engine --> FVG[FVGDetector]
  Engine --> OB[OrderBlockDetector]
  Engine --> PD[PremiumDiscountAnalyzer]
  Engine --> Score[SMCScoringEngine]
  Score --> Decision[SMCDecisionEngine]
  Decision --> Result[(smc_analyses and smc_events)]
  Result --> UIResult[Deterministic result UI]
  Result -. optional explanation only .-> AI[AITradeReporter]
```

The deterministic result is complete before the optional AI explanation runs. AI output
is stored only as display text and cannot modify direction, trade qualification, levels,
score, or invalidation.

## Implemented ADRs

- ADR-001: `SMCDecisionEngine` is the primary and only trade decision maker.
- ADR-002: historical candles, symbols, scanner results, SMC analyses, and SMC events have
  dedicated SQLite tables.
- ADR-003: Binance and Bybit fetchers normalize candles and support range pagination and
  lookback backfills.
- ADR-004: SMC events are typed records with exchange, symbol, timeframe, price range,
  time, strength, and reason.
- ADR-005: 1D, 4H, 1H, and 15M must align before a trade is allowed.
- ADR-006: AI explanation is opt-in with `EXPO_PUBLIC_ENABLE_AI_EXPLANATION=true` and
  cannot override deterministic output.
- ADR-007: execution is disabled through `DisabledExecutionService`.

## Historical Targets

| Interval | Stored target | Initial lookback |
| --- | ---: | ---: |
| 1D | 180 candles | 210 days |
| 4H | 200 candles | 40 days |
| 1H | 750 candles | 35 days |
| 15M | 3,000 candles | 35 days |
| 5M | 1,000 candles | 7 days |

Updates overlap the latest stored candle and use `INSERT OR IGNORE`, preventing duplicate
records while allowing the most recent range to be refreshed.

## Scoring

- HTF/LTF bias alignment: 20
- Liquidity sweep: 20
- BOS/CHoCH confirmation: 20
- Order block/FVG quality: 15
- Premium/discount location: 10
- Volume/displacement: 10
- Risk/reward: 5

A trade requires a score of at least 65, risk/reward of at least 2, valid entry and stop
levels, an actionable 4H bias supported by the 1D context, and a matching 1H or 15M
structure/SMC trigger.

The opportunity search ranks the exchange universe by liquidity and volatility, then runs
full deterministic analysis across up to 15 candidates. It scans at least five and stops
early after finding three qualified trades. If no pair qualifies, the app reports that
truthfully rather than forcing a recommendation.

## Execution Boundary

`IExecutionService` defines the future preview/execution contract. The only implementation
in this phase is `DisabledExecutionService`, which always rejects live execution. A future
Bybit implementation should run behind a server-side credential boundary, validate symbol
precision and minimum quantity, require an explicit user confirmation for semi-automated
orders, and maintain an immutable order audit log.

## Known Foundation Limits

- SMC definitions are deterministic but remain first-version heuristics requiring
  backtesting and calibration.
- Scanner ranking currently covers volume and volatility only; SMC opportunity ranking is
  reserved for the next scanner phase.
- Historical synchronization runs from the mobile client and can be slow on first use.
- Candle storage has no retention or compaction policy.
- AI explanation still uses the legacy chat-completions integration when explicitly enabled.
