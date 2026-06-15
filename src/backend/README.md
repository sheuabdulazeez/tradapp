# Backend Integration for TradApp

This directory contains the backend code that has been integrated directly into the React Native application. Instead of making HTTP requests to an external API, the app now uses these modules directly.

## Structure

- `engine/` - Contains the core trading logic and analysis algorithms
  - `TradingStrategies.js` - Implements various technical analysis strategies
  - `FundamentalAnalysis.js` - Fetches news data for cryptocurrencies
  - `AITradeReporter.js` - Uses OpenAI to generate trading recommendations
  - `TradeDecisionEngine.js` - Coordinates the analysis process
- `fetcher/` - Contains data fetching utilities
  - `BinanceFetcher.js` - Fetches price data from Binance API
- `utils/` - Contains utility functions
  - `tradeLevels.js` - Calculates trade entry/exit levels

## Integration

The backend code is integrated into the app through the following service files:

- `src/services/backendService.ts` - Direct interface to the backend modules
- `src/services/backendIntegration.ts` - Drop-in replacement for the original API service

## Usage

To use the integrated backend instead of the remote API:

1. Import from `backendIntegration.ts` instead of `api.ts`:

```typescript
// Before
import { getAnalysis, getNews } from '../services/api';

// After
import { getAnalysis, getNews } from '../services/backendIntegration';
```

2. Set up the required API keys in your environment:

```typescript
// Add these to your environment configuration
process.env.CRYPTO_NEWS_API_KEY = 'your-crypto-news-api-key';
process.env.OPENAI_API_KEY = 'your-openai-api-key';
```

## Configuration

User preferences are stored in localStorage and automatically applied to the trading strategies. The preferences include:

- `riskRewardRatio` - The ratio of potential profit to potential loss
- `userMode` - Trading style (Aggressive, Balanced, Conservative)
- `entryStyle` - How to enter trades (Auto, Market, Limit)
- `useAtrBasedTpSl` - Whether to use ATR for take profit/stop loss
- `useSupportResistanceFallback` - Whether to use support/resistance levels as fallback

## Notes

- The backend code uses ES modules, so ensure your bundler is configured correctly
- API keys should be stored securely in a production environment
- For testing without API keys, you may need to mock the API responses