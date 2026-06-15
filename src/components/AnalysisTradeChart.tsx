import { MaterialIcons } from "@expo/vector-icons";
import React, { useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  StyleSheet,
  Text,
  TouchableOpacity,
  View
} from "react-native";
import Svg, { G, Line, Rect, Text as SvgText } from "react-native-svg";
import { Candle, SMCAnalysisResult } from "../backend/smc/types";
import { marketDataService } from "../database/marketDataService";

const TIMEFRAMES = ["15m", "1h", "4h", "1d"] as const;
const CHART_HEIGHT = 300;
const PLOT_TOP = 18;
const PLOT_BOTTOM = 258;
const PRICE_LABEL_WIDTH = 58;
const CANDLE_LIMIT = 90;

export function AnalysisTradeChart({ result }: { result: SMCAnalysisResult }) {
  const [timeframe, setTimeframe] = useState<(typeof TIMEFRAMES)[number]>("1h");
  const [candles, setCandles] = useState<Candle[]>([]);
  const [width, setWidth] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    marketDataService.getCandles(result.exchange, result.symbol, timeframe, CANDLE_LIMIT)
      .then(data => {
        if (!active) return;
        setCandles(data.slice(-CANDLE_LIMIT));
        if (data.length === 0) setError("No stored candles are available for this timeframe.");
      })
      .catch(() => {
        if (active) setError("Chart data could not be loaded.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [result.exchange, result.symbol, timeframe]);

  const chart = useMemo(
    () => buildChart(candles, result, width),
    [candles, result, width]
  );

  return (
    <View style={styles.card}>
      <View style={styles.header}>
        <View>
          <Text style={styles.title}>Price chart</Text>
          <Text style={styles.subtitle}>Candles and planned risk/reward</Text>
        </View>
        <View style={styles.livePill}>
          <View style={styles.liveDot} />
          <Text style={styles.liveText}>{result.exchange.toUpperCase()}</Text>
        </View>
      </View>

      <View style={styles.timeframes}>
        {TIMEFRAMES.map(item => (
          <TouchableOpacity
            key={item}
            style={[styles.timeframe, timeframe === item && styles.activeTimeframe]}
            onPress={() => setTimeframe(item)}
          >
            <Text style={[styles.timeframeText, timeframe === item && styles.activeTimeframeText]}>
              {item}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      <View style={styles.chart} onLayout={event => setWidth(event.nativeEvent.layout.width)}>
        {loading ? (
          <View style={styles.chartState}>
            <ActivityIndicator color="#0066CC" />
            <Text style={styles.stateText}>Loading {timeframe} candles...</Text>
          </View>
        ) : error || !chart ? (
          <View style={styles.chartState}>
            <MaterialIcons name="show-chart" size={28} color="#8794A0" />
            <Text style={styles.stateText}>{error || "Chart data is unavailable."}</Text>
          </View>
        ) : (
          <Svg width={width} height={CHART_HEIGHT}>
            <Rect x={0} y={0} width={width} height={CHART_HEIGHT} fill="#FFFFFF" />
            {chart.grid.map((line, index) => (
              <G key={`grid-${index}`}>
                <Line
                  x1={0}
                  x2={chart.plotWidth}
                  y1={line.y}
                  y2={line.y}
                  stroke="#E8EDF1"
                  strokeWidth={1}
                />
                <SvgText
                  x={chart.plotWidth + 5}
                  y={line.y + 4}
                  fill="#7A8997"
                  fontSize={9}
                >
                  {formatAxisPrice(line.price)}
                </SvgText>
              </G>
            ))}

            {chart.plan ? (
              <G>
                <Rect
                  x={chart.futureStart}
                  y={PLOT_TOP}
                  width={chart.plotWidth - chart.futureStart}
                  height={PLOT_BOTTOM - PLOT_TOP}
                  fill="#F7F9FB"
                />
                <Line
                  x1={chart.futureStart}
                  x2={chart.futureStart}
                  y1={PLOT_TOP}
                  y2={PLOT_BOTTOM}
                  stroke="#8B98A4"
                  strokeWidth={1}
                  strokeDasharray="4 4"
                />
                <SvgText
                  x={chart.futureStart + 4}
                  y={PLOT_TOP + 11}
                  fill="#71808E"
                  fontSize={8}
                  fontWeight="700"
                >
                  NOW
                </SvgText>
              </G>
            ) : null}

            {chart.plan ? (
              <G>
                <Rect
                  x={chart.plan.x}
                  y={chart.plan.profitY}
                  width={chart.plan.width}
                  height={chart.plan.profitHeight}
                  fill="#2BAE791F"
                  stroke="#2BAE7955"
                />
                <Rect
                  x={chart.plan.x}
                  y={chart.plan.riskY}
                  width={chart.plan.width}
                  height={chart.plan.riskHeight}
                  fill="#E052521F"
                  stroke="#E0525255"
                />
                <Rect
                  x={chart.plan.x}
                  y={chart.plan.entryTop}
                  width={chart.plan.width}
                  height={Math.max(2, chart.plan.entryBottom - chart.plan.entryTop)}
                  fill="#1687D933"
                />
              </G>
            ) : null}

            {chart.candles.map(candle => (
              <G key={candle.openTime}>
                <Line
                  x1={candle.x}
                  x2={candle.x}
                  y1={candle.highY}
                  y2={candle.lowY}
                  stroke={candle.color}
                  strokeWidth={1}
                />
                <Rect
                  x={candle.x - candle.width / 2}
                  y={candle.bodyY}
                  width={candle.width}
                  height={candle.bodyHeight}
                  fill={candle.color}
                />
              </G>
            ))}

            {chart.levels.map(level => (
              <G key={level.label}>
                <Line
                  x1={chart.levelStart}
                  x2={chart.plotWidth}
                  y1={level.y}
                  y2={level.y}
                  stroke={level.color}
                  strokeWidth={1}
                  strokeDasharray={level.dashed ? "5 4" : undefined}
                />
                <Rect
                  x={chart.plotWidth - 45}
                  y={level.y - 10}
                  width={45}
                  height={16}
                  rx={3}
                  fill={level.color}
                />
                <SvgText
                  x={chart.plotWidth - 41}
                  y={level.y + 2}
                  fill="#FFFFFF"
                  fontSize={8}
                  fontWeight="700"
                >
                  {level.label}
                </SvgText>
              </G>
            ))}

            <Line
              x1={0}
              x2={chart.futureStart}
              y1={chart.currentPriceY}
              y2={chart.currentPriceY}
              stroke="#334455"
              strokeWidth={1}
              strokeDasharray="2 3"
            />
            <SvgText
              x={4}
              y={CHART_HEIGHT - 9}
              fill="#7A8997"
              fontSize={9}
            >
              {formatChartDate(candles[0]?.openTime)}
            </SvgText>
            <SvgText
              x={Math.max(4, chart.futureStart - 52)}
              y={CHART_HEIGHT - 9}
              fill="#7A8997"
              fontSize={9}
            >
              {formatChartDate(candles.at(-1)?.openTime)}
            </SvgText>
            {chart.plan ? (
              <SvgText
                x={chart.futureStart + 7}
                y={CHART_HEIGHT - 9}
                fill="#7A8997"
                fontSize={9}
              >
                Planned setup
              </SvgText>
            ) : null}
          </Svg>
        )}
      </View>

      {result.tradeAllowed ? (
        <View style={styles.legend}>
          <Legend color="#2BAE79" label={`Potential profit · ${result.riskReward?.toFixed(2)}R`} />
          <Legend color="#E05252" label="Planned risk · 1R" />
        </View>
      ) : null}
      <View style={styles.notice}>
        <MaterialIcons name="info-outline" size={16} color="#71808E" />
        <Text style={styles.noticeText}>
          This visualizes the saved analysis plan. It is not a forecast or guarantee of future price movement.
        </Text>
      </View>
    </View>
  );
}

function Legend({ color, label }: { color: string; label: string }) {
  return (
    <View style={styles.legendItem}>
      <View style={[styles.legendSwatch, { backgroundColor: color }]} />
      <Text style={styles.legendText}>{label}</Text>
    </View>
  );
}

function buildChart(candles: Candle[], result: SMCAnalysisResult, width: number) {
  if (candles.length === 0 || width <= PRICE_LABEL_WIDTH + 20) return null;
  const plotWidth = width - PRICE_LABEL_WIDTH;
  const planPrices = result.tradeAllowed
    ? [
      ...(result.entryZone ?? []),
      result.stopLoss,
      ...result.takeProfits
    ].filter((value): value is number => typeof value === "number")
    : [];
  const prices = [
    ...candles.flatMap(candle => [candle.high, candle.low]),
    ...planPrices
  ];
  const rawMin = Math.min(...prices);
  const rawMax = Math.max(...prices);
  const padding = Math.max((rawMax - rawMin) * 0.08, rawMax * 0.001);
  const minPrice = rawMin - padding;
  const maxPrice = rawMax + padding;
  const priceRange = Math.max(maxPrice - minPrice, Number.EPSILON);
  const y = (price: number) =>
    PLOT_TOP + ((maxPrice - price) / priceRange) * (PLOT_BOTTOM - PLOT_TOP);
  const hasPlan = result.tradeAllowed
    && result.entryZone !== null
    && result.stopLoss !== null
    && result.takeProfits.length > 0;
  const futureWidth = hasPlan ? Math.max(94, plotWidth * 0.31) : 0;
  const futureGap = hasPlan ? 8 : 0;
  const candlePlotWidth = plotWidth - futureWidth - futureGap;
  const candleSlot = candlePlotWidth / candles.length;
  const candleWidth = Math.max(2, Math.min(7, candleSlot * 0.66));

  const renderedCandles = candles.map((candle, index) => {
    const openY = y(candle.open);
    const closeY = y(candle.close);
    return {
      ...candle,
      x: index * candleSlot + candleSlot / 2,
      highY: y(candle.high),
      lowY: y(candle.low),
      bodyY: Math.min(openY, closeY),
      bodyHeight: Math.max(1.5, Math.abs(closeY - openY)),
      width: candleWidth,
      color: candle.close >= candle.open ? "#18A985" : "#E94B5F"
    };
  });

  const levels: Array<{ label: string; price: number; color: string; dashed?: boolean }> = [];
  if (result.tradeAllowed && result.entryZone && result.stopLoss !== null) {
    levels.push(
      { label: "ENTRY", price: midpoint(result.entryZone), color: "#1687D9", dashed: true },
      { label: "SL", price: result.stopLoss, color: "#D84C4C" }
    );
    result.takeProfits.forEach((price, index) => {
      levels.push({ label: `TP${index + 1}`, price, color: "#249A6B" });
    });
  }

  const entry = result.entryZone ? midpoint(result.entryZone) : null;
  const target = result.takeProfits.at(-1);
  const futureStart = candlePlotWidth + futureGap;
  const planX = futureStart + 5;
  const planWidth = Math.max(20, plotWidth - planX - 4);
  const plan = result.tradeAllowed
    && result.entryZone
    && result.stopLoss !== null
    && entry !== null
    && target !== undefined
    ? {
      x: planX,
      width: planWidth,
      profitY: Math.min(y(entry), y(target)),
      profitHeight: Math.abs(y(target) - y(entry)),
      riskY: Math.min(y(entry), y(result.stopLoss)),
      riskHeight: Math.abs(y(result.stopLoss) - y(entry)),
      entryTop: y(Math.max(...result.entryZone)),
      entryBottom: y(Math.min(...result.entryZone))
    }
    : null;

  return {
    plotWidth,
    futureStart,
    levelStart: hasPlan ? candlePlotWidth - candleSlot / 2 : 0,
    candles: renderedCandles,
    levels: levels.map(level => ({ ...level, y: y(level.price) })),
    currentPriceY: y(candles.at(-1)!.close),
    plan,
    grid: Array.from({ length: 5 }, (_, index) => {
      const ratio = index / 4;
      const price = maxPrice - priceRange * ratio;
      return { price, y: y(price) };
    })
  };
}

function midpoint(zone: [number, number]) {
  return (zone[0] + zone[1]) / 2;
}

function formatAxisPrice(price: number) {
  if (price >= 1000) return price.toFixed(0);
  if (price >= 1) return price.toFixed(2);
  return price.toFixed(5);
}

function formatChartDate(timestamp?: number) {
  if (!timestamp) return "";
  return new Date(timestamp).toLocaleDateString(undefined, { day: "numeric", month: "short" });
}

const styles = StyleSheet.create({
  card: { backgroundColor: "#fff", borderRadius: 16, padding: 14, marginBottom: 18 },
  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  title: { fontSize: 16, color: "#17212B", fontWeight: "900" },
  subtitle: { fontSize: 10, color: "#71808E", marginTop: 3 },
  livePill: { flexDirection: "row", alignItems: "center", backgroundColor: "#F2F5F7", borderRadius: 13, paddingHorizontal: 9, paddingVertical: 6 },
  liveDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: "#22A36A", marginRight: 5 },
  liveText: { fontSize: 9, color: "#526474", fontWeight: "900" },
  timeframes: { flexDirection: "row", backgroundColor: "#F1F4F7", borderRadius: 9, padding: 3, marginTop: 13, marginBottom: 10 },
  timeframe: { flex: 1, alignItems: "center", paddingVertical: 7, borderRadius: 7 },
  activeTimeframe: { backgroundColor: "#fff" },
  timeframeText: { fontSize: 10, color: "#71808E", fontWeight: "800" },
  activeTimeframeText: { color: "#0066CC" },
  chart: { height: CHART_HEIGHT, overflow: "hidden", borderWidth: StyleSheet.hairlineWidth, borderColor: "#E3E8EC", borderRadius: 10 },
  chartState: { flex: 1, alignItems: "center", justifyContent: "center", padding: 20 },
  stateText: { fontSize: 11, lineHeight: 17, color: "#71808E", textAlign: "center", marginTop: 8 },
  legend: { flexDirection: "row", flexWrap: "wrap", gap: 14, marginTop: 11 },
  legendItem: { flexDirection: "row", alignItems: "center" },
  legendSwatch: { width: 9, height: 9, borderRadius: 2, marginRight: 5 },
  legendText: { fontSize: 9, color: "#526474", fontWeight: "700" },
  notice: { flexDirection: "row", alignItems: "flex-start", marginTop: 11 },
  noticeText: { flex: 1, fontSize: 9, lineHeight: 14, color: "#71808E", marginLeft: 6 }
});
