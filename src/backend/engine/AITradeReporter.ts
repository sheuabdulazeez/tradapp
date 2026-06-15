import { NewsItem } from "../../types";
import { AIResponse } from "../types";
import { SMCAnalysisResult } from "../smc/types";


interface Strategy {
  strategy: string;
  direction: string;
  [key: string]: any;
}

export class AITradeReporter {
  private apiKey: string;

  constructor(apiKey: string) {
    this.apiKey = apiKey;
  }

  async generateReport(symbol: string, strategies: Strategy[], news: NewsItem[]): Promise<AIResponse> {
    const prompt = `You are an advanced cryptocurrency trading analyst specializing in technical and fundamental analysis. Your task is to provide a precise trading recommendation for ${symbol} based on multiple strategy signals and market news. Return your analysis as a structured JSON object.

      Analyze the following data points:

      Technical Strategies:
      ${JSON.stringify(strategies, null, 2)}

      Market News & Sentiment:
      ${JSON.stringify(news, null, 2)}

      Provide a JSON response with the following structure:
      {
        "decision": "LONG" | "SHORT" | "HOLD",
        "summary": "Concise analysis of key factors driving the decision",
        "technicalAnalysis": {
          "bullishSignals": ["List key bullish indicators"],
          "bearishSignals": ["List key bearish indicators"],
          "conflictingSignals": ["List any contradicting signals"],
          "trendDirection": 'up' | 'down' | 'sideways';
          "trendStrength": number,
          "keySupport": number,
          "keyResistance": number
        },
        "newsImpact": {
          "sentiment": "positive" | "negative" | "neutral",
          "keyEvents": ["List significant news events affecting the decision"],
          "impactLevel": 'high' | 'medium' | 'low'
        },
        "tradingLevels": {
          "direction": "LONG" | "SHORT",
          "entryType": "Market" | "Limit",
          "entry": number,
          "tp1": number,
          "tp2": number,
          "sl": number
        },
        "riskAssessment": {
          "confidenceScore": number (0-100),
          "keyRisks": ["List main risk factors"],
          "marketVolatility": "high" | "medium" | "low",
          "marketConditions": string,
          "marketSentiment": 'bullish' | 'bearish' | 'neutral',
          "marketTrends": string,
        },
        "timeframe": {
          "recommendedHoldingPeriod": "short" | "medium" | "long",
          "expectedTimeToTarget": "Estimated time to reach TP1",
          "holdDuration": string
        }
      }

      Evaluation Guidelines:
      1. Weigh technical signals against market sentiment
      2. Consider market volatility and trading volume
      3. Evaluate signal confluence and divergence
      4. Assess news impact on price action
      5. Factor in overall market conditions

      Risk Management Rules:
      1. Default to HOLD if signals are mixed or weak
      2. Require minimum 70% confidence for any trade
      3. Ensure risk-reward ratio >= 1:2
      4. Consider market liquidity and volatility

      NOTE: RETURN ONLY THE JSON OBJECT, NO ADDITIONAL TEXT`;

    const res = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${this.apiKey}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        model: "gpt-3.5-turbo",
        messages: [
          { role: "system", content: "You are a crypto market analyst." },
          { role: "user", content: prompt }
        ]
      })
    });

    const json = await res.json();
    const rawText = json.choices[0].message.content;
    const cleaned = rawText.replace(/```(?:json)?/g, '').trim();

    try {
      return JSON.parse(cleaned);
    } catch (e) {
      throw new Error("Failed to parse AI response. Check formatting.");
    }
  }

  async explainSMCResult(result: SMCAnalysisResult): Promise<string> {
    if (!this.apiKey) {
      throw new Error("OpenAI explanation is not configured");
    }
    const explanationInput = {
      symbol: result.symbol,
      exchange: result.exchange,
      bias: result.bias,
      setupType: result.setupType,
      tradeAllowed: result.tradeAllowed,
      direction: result.direction,
      entryZone: result.entryZone,
      stopLoss: result.stopLoss,
      takeProfits: result.takeProfits,
      riskReward: result.riskReward,
      confidenceScore: result.confidenceScore,
      confidenceLevel: result.confidenceLevel,
      invalidation: result.invalidation,
      reasoning: result.reasoning,
      score: result.score
    };
    const prompt = `Explain this deterministic Smart Money Concepts result in plain language.
Do not change the direction, tradeAllowed flag, entry, stop loss, take profits, score, or invalidation.
Do not add new trading recommendations. The rule engine is authoritative.

${JSON.stringify(explanationInput, null, 2)}`;
    const res = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${this.apiKey}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        model: "gpt-3.5-turbo",
        messages: [
          { role: "system", content: "You explain deterministic trading-engine output without modifying it." },
          { role: "user", content: prompt }
        ]
      })
    });
    if (!res.ok) {
      throw new Error(`OpenAI explanation failed (${res.status})`);
    }
    const json = await res.json();
    const explanation = json.choices?.[0]?.message?.content;
    if (typeof explanation !== "string" || explanation.trim().length === 0) {
      throw new Error("OpenAI returned an empty explanation");
    }
    return explanation.trim();
  }
}
