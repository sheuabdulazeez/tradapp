# Crypto and Forex Trading Decision Assistant

A mobile app built with React Native and Expo that analyzes Bybit spot and Forex markets with a shared Smart Money Concepts engine. It does not execute orders.

## Features

- **Home Screen**: Select trading pair and timeframe, view analysis results including entry price, take profit levels, and stop loss
- **Strategy Breakdown**: Detailed view of different trading strategies with expandable cards
- **News Feed**: Latest news related to the selected cryptocurrency
- **Settings**: Customize trading preferences including risk-reward ratio, entry style, and more
- **Forex analysis**: Discover liquid majors or manually analyze a currency pair with keyless Yahoo Finance chart data

## Tech Stack

- React Native with Expo
- TypeScript
- React Navigation (Bottom Tabs)
- Axios for API calls

## Project Structure

```
/src
  /components      # Reusable UI components
  /navigation      # Navigation setup with React Navigation
  /screens         # App screens (Home, Strategy, News, Settings)
  /services        # API services and other utilities
  /types           # TypeScript type definitions
```

## API Endpoints

The app connects to the following API endpoints:

- `GET /analyze?symbol=BTCUSDT&interval=1h` - Get trading analysis
- `GET /news?symbol=BTCUSDT` - Get news for a specific trading pair
- `GET /preferences` - Get user preferences
- `POST /preferences` - Save user preferences

## Getting Started

### Prerequisites

- Node.js
- npm or yarn
- Expo CLI

### Installation

1. Clone the repository
2. Install dependencies:
   ```
   npm install
   ```
3. Start the development server:
   ```
   npm start
   ```
4. Open the app on your device using Expo Go or run in a simulator

Forex data does not require an API key. The app uses Yahoo Finance's public chart endpoint,
so availability and rate limits are controlled by that external service.

## Usage

1. On the Home screen, select a trading pair and timeframe
2. Tap "Analyze Pair" to get trading recommendations
3. Navigate to the Strategy Breakdown tab to see detailed analysis
4. Check the News tab for latest crypto news
5. Customize your preferences in the Settings tab

## Note

This app is designed to connect to existing backend APIs. Make sure to update the API base URL in `src/services/api.ts` to point to your actual API server.
