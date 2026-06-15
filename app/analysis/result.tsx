import { MaterialIcons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import React, { useState } from "react";
import {
  Alert,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useAnalysis } from "../../src/context/AnalysisContext";
import { AnalysisTradeChart } from "../../src/components/AnalysisTradeChart";
import { tradeService } from "../../src/database/tradeService";

export default function AnalysisResultScreen() {
  const router = useRouter();
  const { currentAnalysis, symbol, interval } = useAnalysis();
  const [showScore, setShowScore] = useState(false);
  const [showEvents, setShowEvents] = useState(false);
  const result = currentAnalysis?.smcResult;

  if (!result) {
    return (
      <View style={styles.emptyContainer}>
        <View style={styles.emptyIcon}>
          <MaterialIcons name="query-stats" size={34} color="#0066CC" />
        </View>
        <Text style={styles.emptyTitle}>No analysis selected</Text>
        <Text style={styles.emptyText}>Discover a market opportunity before opening the trade plan.</Text>
        <TouchableOpacity style={styles.primaryButton} onPress={() => router.replace("/analysis/discover")}>
          <Text style={styles.primaryButtonText}>Start discovery</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const logTrade = async () => {
    if (!result.tradeAllowed || !result.entryZone || result.stopLoss === null) return;
    try {
      await tradeService.saveTrade({
        symbol,
        interval,
        direction: result.direction,
        entry_price: midpoint(result.entryZone),
        tp1: result.takeProfits[0],
        tp2: result.takeProfits[1],
        sl: result.stopLoss,
        status: "active",
        entry_date: new Date().toISOString(),
        notes: `${result.setupType}. ${result.invalidation}`
      });
      Alert.alert("Trade saved", "The setup is now in your trading journal.");
    } catch {
      Alert.alert("Unable to save", "The setup could not be added to your journal.");
    }
  };

  const directionColor = result.tradeAllowed
    ? result.direction === "LONG" ? "#167A4B" : "#B53D3D"
    : "#6C7884";
  const directionBackground = result.tradeAllowed
    ? result.direction === "LONG" ? "#DDF4E7" : "#FBE2E2"
    : "#EDF0F2";

  return (
    <SafeAreaView style={styles.safeArea} edges={["top"]}>
      <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <View style={styles.screenHeader}>
        <TouchableOpacity style={styles.iconButton} onPress={() => router.back()}>
          <MaterialIcons name="arrow-back" size={22} color="#17212B" />
        </TouchableOpacity>
        <View style={styles.headerCopy}>
          <Text style={styles.headerTitle}>Trade analysis</Text>
          <Text style={styles.headerSubtitle}>Step 3 of 3</Text>
        </View>
        <TouchableOpacity style={styles.iconButton} onPress={() => router.push("/analysis/news")}>
          <MaterialIcons name="article" size={21} color="#17212B" />
        </TouchableOpacity>
      </View>

      <View style={styles.decisionCard}>
        <View style={styles.pairRow}>
          <View>
            <Text style={styles.pair}>{result.symbol}</Text>
            <Text style={styles.exchange}>
              {result.exchange === "forex" ? "FOREX · KEYLESS DATA" : `${result.exchange.toUpperCase()} SPOT`} · MULTI-TIMEFRAME
            </Text>
          </View>
          <View style={[styles.directionPill, { backgroundColor: directionBackground }]}>
            <Text style={[styles.directionText, { color: directionColor }]}>
              {result.tradeAllowed ? result.direction : "NO TRADE"}
            </Text>
          </View>
        </View>

        <View style={styles.scoreRow}>
          <View style={styles.scoreCircle}>
            <Text style={styles.scoreNumber}>{result.confidenceScore}</Text>
            <Text style={styles.scoreUnit}>/100</Text>
          </View>
          <View style={styles.scoreCopy}>
            <Text style={styles.setupType}>{result.setupType}</Text>
            <Text style={styles.scoreDescription}>
              {result.tradeAllowed
                ? result.entryReadiness === "READY_NOW"
                  ? `${capitalize(result.confidenceLevel)} confidence setup is currently inside its entry zone.`
                  : `${capitalize(result.confidenceLevel)} confidence limit setup is waiting for price to reach entry.`
                : "This market does not currently meet the required entry and risk rules."}
            </Text>
          </View>
        </View>
      </View>

      <AnalysisTradeChart result={result} />

      {result.tradeAllowed ? (
        <>
          <View style={[
            styles.readinessCard,
            result.entryReadiness === "READY_NOW"
              ? styles.readyNowCard
              : styles.waitingEntryCard
          ]}>
            <View style={[
              styles.readinessIcon,
              result.entryReadiness === "READY_NOW"
                ? styles.readyNowIcon
                : styles.waitingEntryIcon
            ]}>
              <MaterialIcons
                name={result.entryReadiness === "READY_NOW" ? "bolt" : "schedule"}
                size={20}
                color={result.entryReadiness === "READY_NOW" ? "#167A4B" : "#A26100"}
              />
            </View>
            <View style={styles.readinessCopy}>
              <Text style={styles.readinessTitle}>
                {result.entryReadiness === "READY_NOW"
                  ? "Price is in the entry zone"
                  : `${result.direction === "LONG" ? "Long" : "Short"} limit setup`}
              </Text>
              <Text style={styles.readinessBody}>
                {result.entryReadiness === "READY_NOW"
                  ? `Current price ${formatPrice(result.currentPrice)}. Review the plan before acting.`
                  : `Current price ${formatPrice(result.currentPrice)} is ${result.distanceToEntryPercent?.toFixed(2) ?? "—"}% from entry. Wait for price confirmation.`}
              </Text>
            </View>
          </View>

          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Trade plan</Text>
            <Text style={styles.sectionHint}>
              {result.entryReadiness === "READY_NOW" ? "Ready for review" : "Pending entry"}
            </Text>
          </View>
          <View style={styles.planCard}>
            <PlanRow
              icon="login"
              iconColor="#0B6FC2"
              label="Entry zone"
              value={formatZone(result.entryZone)}
            />
            <PlanRow
              icon="shield"
              iconColor="#B53D3D"
              label="Stop loss"
              value={formatPrice(result.stopLoss)}
            />
            <PlanRow
              icon="flag"
              iconColor="#167A4B"
              label="Take profit"
              value={result.takeProfits.map((price, index) => `TP${index + 1} ${formatPrice(price)}`).join("\n")}
            />
            <PlanRow
              icon="balance"
              iconColor="#7759B5"
              label="Risk / reward"
              value={`1 : ${result.riskReward?.toFixed(2)} · Minimum 1 : 3`}
              last
            />
          </View>

          <View style={styles.invalidationCard}>
            <MaterialIcons name="warning-amber" size={21} color="#A26100" />
            <View style={styles.invalidationCopy}>
              <Text style={styles.invalidationTitle}>Setup invalidation</Text>
              <Text style={styles.invalidationText}>{result.invalidation}</Text>
            </View>
          </View>

          <TouchableOpacity style={styles.primaryButton} onPress={logTrade}>
            <MaterialIcons name="bookmark-add" size={20} color="#fff" />
            <Text style={styles.primaryButtonText}>
              {result.entryReadiness === "READY_NOW" ? "Save trade plan" : "Save limit trade plan"}
            </Text>
          </TouchableOpacity>
        </>
      ) : (
        <View style={styles.noTradeCard}>
          <MaterialIcons name="pause-circle-outline" size={29} color="#6C7884" />
          <Text style={styles.noTradeTitle}>Wait for a cleaner setup</Text>
          <Text style={styles.noTradeText}>
            No entry should be taken from this result. Continue scanning for a market with aligned
            structure, a valid entry zone and sufficient risk/reward.
          </Text>
          <TouchableOpacity style={styles.scanAgainButton} onPress={() => router.replace("/analysis/discover")}>
            <MaterialIcons name="travel-explore" size={19} color="#0066CC" />
            <Text style={styles.scanAgainText}>Continue discovery</Text>
          </TouchableOpacity>
        </View>
      )}

      <View style={styles.sectionHeader}>
        <Text style={styles.sectionTitle}>Market structure</Text>
        <Text style={styles.sectionHint}>1D to 15M</Text>
      </View>
      <View style={styles.timeframeCard}>
        {["1d", "4h", "1h", "15m"].map(timeframe => {
          const analysis = result.timeframeAnalyses[timeframe];
          return (
            <View key={timeframe} style={styles.timeframe}>
              <Text style={styles.timeframeLabel}>{timeframe.toUpperCase()}</Text>
              <View style={[
                styles.biasDot,
                analysis?.bias === "bullish"
                  ? styles.bullishDot
                  : analysis?.bias === "bearish" ? styles.bearishDot : styles.neutralDot
              ]} />
              <Text style={styles.timeframeBias}>{analysis?.bias ?? "unknown"}</Text>
            </View>
          );
        })}
      </View>

      <View style={styles.summaryCard}>
        <Text style={styles.sectionTitle}>Why this decision</Text>
        {result.reasoning.slice(0, 5).map((reason, index) => (
          <View key={`${reason}-${index}`} style={styles.reasonRow}>
            <MaterialIcons
              name={reason.toLowerCase().includes("no ") || reason.toLowerCase().includes("invalid")
                ? "remove-circle-outline"
                : "check-circle-outline"}
              size={17}
              color={reason.toLowerCase().includes("no ") || reason.toLowerCase().includes("invalid")
                ? "#9A6A35"
                : "#27855A"}
            />
            <Text style={styles.reasonText}>{reason}</Text>
          </View>
        ))}
      </View>

      <ExpandableSection
        title="Score breakdown"
        subtitle={`${result.confidenceScore}/100 total`}
        expanded={showScore}
        onPress={() => setShowScore(value => !value)}
      >
        <Metric label="HTF bias + trigger" value={`${result.score.htfBiasAlignment}/20`} />
        <Metric label="Liquidity sweep" value={`${result.score.liquiditySweep}/20`} />
        <Metric label="BOS / CHoCH" value={`${result.score.structureConfirmation}/20`} />
        <Metric label="Order block / FVG" value={`${result.score.obFvgQuality}/15`} />
        <Metric label="Premium / discount" value={`${result.score.premiumDiscountLocation}/10`} />
        <Metric label="Displacement" value={`${result.score.volumeDisplacement}/10`} />
        <Metric label="Risk / reward" value={`${result.score.riskReward}/5`} last />
      </ExpandableSection>

      <ExpandableSection
        title="Detected SMC events"
        subtitle={`${result.events.length} events`}
        expanded={showEvents}
        onPress={() => setShowEvents(value => !value)}
      >
        {result.events.slice(-20).reverse().map(event => (
          <View key={event.id} style={styles.event}>
            <View style={styles.eventHeader}>
              <Text style={styles.eventType}>{event.type.replaceAll("_", " ")}</Text>
              <Text style={styles.eventInterval}>{event.interval.toUpperCase()}</Text>
            </View>
            <Text style={styles.eventReason}>{event.reason}</Text>
          </View>
        ))}
      </ExpandableSection>

      <TouchableOpacity style={styles.newsButton} onPress={() => router.push("/analysis/news")}>
        <MaterialIcons name="article" size={19} color="#526474" />
        <Text style={styles.newsButtonText}>View market news used in this analysis</Text>
        <MaterialIcons name="chevron-right" size={20} color="#71808E" />
      </TouchableOpacity>
      </ScrollView>
    </SafeAreaView>
  );
}

function PlanRow({
  icon,
  iconColor,
  label,
  value,
  last = false
}: {
  icon: keyof typeof MaterialIcons.glyphMap;
  iconColor: string;
  label: string;
  value: string;
  last?: boolean;
}) {
  return (
    <View style={[styles.planRow, last && styles.lastRow]}>
      <View style={[styles.planIcon, { backgroundColor: `${iconColor}14` }]}>
        <MaterialIcons name={icon} size={19} color={iconColor} />
      </View>
      <Text style={styles.planLabel}>{label}</Text>
      <Text style={styles.planValue}>{value}</Text>
    </View>
  );
}

function Metric({ label, value, last = false }: { label: string; value: string; last?: boolean }) {
  return (
    <View style={[styles.metricRow, last && styles.lastRow]}>
      <Text style={styles.metricLabel}>{label}</Text>
      <Text style={styles.metricValue}>{value}</Text>
    </View>
  );
}

function ExpandableSection({
  title,
  subtitle,
  expanded,
  onPress,
  children
}: {
  title: string;
  subtitle: string;
  expanded: boolean;
  onPress: () => void;
  children: React.ReactNode;
}) {
  return (
    <View style={styles.expandable}>
      <TouchableOpacity style={styles.expandableHeader} onPress={onPress}>
        <View>
          <Text style={styles.expandableTitle}>{title}</Text>
          <Text style={styles.expandableSubtitle}>{subtitle}</Text>
        </View>
        <MaterialIcons name={expanded ? "expand-less" : "expand-more"} size={24} color="#526474" />
      </TouchableOpacity>
      {expanded ? <View style={styles.expandableBody}>{children}</View> : null}
    </View>
  );
}

function midpoint(zone: [number, number]): number {
  return (zone[0] + zone[1]) / 2;
}

function capitalize(value: string): string {
  return value.charAt(0).toUpperCase() + value.slice(1);
}

function formatZone(zone: [number, number] | null): string {
  return zone ? `${formatPrice(zone[0])} – ${formatPrice(zone[1])}` : "Unavailable";
}

function formatPrice(price: number | null | undefined): string {
  if (price === null || price === undefined) return "Unavailable";
  return `$${price.toLocaleString(undefined, { maximumFractionDigits: 6 })}`;
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: "#F3F6F8" },
  container: { flex: 1, backgroundColor: "#F3F6F8" },
  content: { padding: 16, paddingBottom: 38 },
  screenHeader: { flexDirection: "row", alignItems: "center", marginBottom: 18 },
  iconButton: { width: 42, height: 42, borderRadius: 21, backgroundColor: "#fff", alignItems: "center", justifyContent: "center" },
  headerCopy: { flex: 1, marginLeft: 12 },
  headerTitle: { fontSize: 20, color: "#17212B", fontWeight: "900" },
  headerSubtitle: { fontSize: 11, color: "#71808E", marginTop: 2, textTransform: "uppercase", letterSpacing: 0.7 },
  decisionCard: { backgroundColor: "#fff", borderRadius: 18, padding: 18, marginBottom: 20 },
  pairRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  pair: { fontSize: 25, color: "#17212B", fontWeight: "900" },
  exchange: { fontSize: 10, color: "#71808E", fontWeight: "700", marginTop: 4, letterSpacing: 0.5 },
  directionPill: { borderRadius: 17, paddingHorizontal: 12, paddingVertical: 8 },
  directionText: { fontSize: 11, fontWeight: "900" },
  scoreRow: { flexDirection: "row", alignItems: "center", marginTop: 20 },
  scoreCircle: { width: 72, height: 72, borderRadius: 36, backgroundColor: "#EAF4FC", alignItems: "center", justifyContent: "center" },
  scoreNumber: { fontSize: 23, color: "#0B5FA5", fontWeight: "900" },
  scoreUnit: { fontSize: 9, color: "#5E7182", fontWeight: "700" },
  scoreCopy: { flex: 1, marginLeft: 15 },
  setupType: { fontSize: 15, lineHeight: 20, color: "#263746", fontWeight: "800" },
  scoreDescription: { fontSize: 12, lineHeight: 18, color: "#71808E", marginTop: 5 },
  sectionHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 9, marginTop: 2 },
  sectionTitle: { fontSize: 16, color: "#17212B", fontWeight: "900" },
  sectionHint: { fontSize: 10, color: "#8794A0", textTransform: "uppercase", letterSpacing: 0.6 },
  readinessCard: { flexDirection: "row", borderRadius: 14, padding: 14, marginBottom: 16 },
  readyNowCard: { backgroundColor: "#E9F7EF" },
  waitingEntryCard: { backgroundColor: "#FFF5E4" },
  readinessIcon: { width: 38, height: 38, borderRadius: 19, alignItems: "center", justifyContent: "center" },
  readyNowIcon: { backgroundColor: "#D4EFDF" },
  waitingEntryIcon: { backgroundColor: "#F9E7C8" },
  readinessCopy: { flex: 1, marginLeft: 11 },
  readinessTitle: { fontSize: 13, color: "#263746", fontWeight: "900" },
  readinessBody: { fontSize: 11, lineHeight: 17, color: "#627282", marginTop: 3 },
  planCard: { backgroundColor: "#fff", borderRadius: 15, paddingHorizontal: 15, marginBottom: 12 },
  planRow: { flexDirection: "row", alignItems: "center", minHeight: 66, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: "#E5EAEE" },
  lastRow: { borderBottomWidth: 0 },
  planIcon: { width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center", marginRight: 11 },
  planLabel: { flex: 1, fontSize: 12, color: "#71808E", fontWeight: "700" },
  planValue: { maxWidth: "52%", fontSize: 13, lineHeight: 19, color: "#263746", fontWeight: "800", textAlign: "right" },
  invalidationCard: { flexDirection: "row", backgroundColor: "#FFF5E4", borderRadius: 13, padding: 14, marginBottom: 13 },
  invalidationCopy: { flex: 1, marginLeft: 10 },
  invalidationTitle: { fontSize: 12, color: "#7A4B00", fontWeight: "900" },
  invalidationText: { fontSize: 12, lineHeight: 18, color: "#8B6228", marginTop: 3 },
  primaryButton: { flexDirection: "row", alignItems: "center", justifyContent: "center", backgroundColor: "#0066CC", borderRadius: 12, padding: 15, marginBottom: 20 },
  primaryButtonText: { color: "#fff", fontSize: 14, fontWeight: "900", marginLeft: 8 },
  noTradeCard: { backgroundColor: "#fff", borderRadius: 16, padding: 20, alignItems: "center", marginBottom: 20 },
  noTradeTitle: { fontSize: 17, color: "#263746", fontWeight: "900", marginTop: 9 },
  noTradeText: { fontSize: 13, lineHeight: 20, color: "#71808E", textAlign: "center", marginTop: 6 },
  scanAgainButton: { flexDirection: "row", alignItems: "center", borderWidth: 1, borderColor: "#C7DDF0", borderRadius: 10, paddingHorizontal: 16, paddingVertical: 11, marginTop: 15 },
  scanAgainText: { color: "#0066CC", fontSize: 13, fontWeight: "800", marginLeft: 7 },
  timeframeCard: { flexDirection: "row", backgroundColor: "#fff", borderRadius: 14, padding: 10, marginBottom: 14 },
  timeframe: { flex: 1, alignItems: "center", paddingVertical: 8 },
  timeframeLabel: { fontSize: 11, color: "#526474", fontWeight: "900" },
  biasDot: { width: 7, height: 7, borderRadius: 4, marginVertical: 6 },
  bullishDot: { backgroundColor: "#25A36A" },
  bearishDot: { backgroundColor: "#D55656" },
  neutralDot: { backgroundColor: "#A5AFB8" },
  timeframeBias: { fontSize: 10, color: "#71808E", textTransform: "capitalize" },
  summaryCard: { backgroundColor: "#fff", borderRadius: 15, padding: 16, marginBottom: 12 },
  reasonRow: { flexDirection: "row", alignItems: "flex-start", marginTop: 10 },
  reasonText: { flex: 1, fontSize: 12, lineHeight: 18, color: "#526474", marginLeft: 8 },
  expandable: { backgroundColor: "#fff", borderRadius: 14, marginBottom: 10, overflow: "hidden" },
  expandableHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", padding: 15 },
  expandableTitle: { fontSize: 14, color: "#263746", fontWeight: "800" },
  expandableSubtitle: { fontSize: 11, color: "#8794A0", marginTop: 3 },
  expandableBody: { paddingHorizontal: 15, paddingBottom: 10, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: "#E5EAEE" },
  metricRow: { flexDirection: "row", justifyContent: "space-between", paddingVertical: 11, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: "#E5EAEE" },
  metricLabel: { fontSize: 12, color: "#71808E" },
  metricValue: { fontSize: 12, color: "#263746", fontWeight: "800" },
  event: { paddingVertical: 11, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: "#E5EAEE" },
  eventHeader: { flexDirection: "row", justifyContent: "space-between", marginBottom: 4 },
  eventType: { fontSize: 11, color: "#0B5FA5", fontWeight: "900" },
  eventInterval: { fontSize: 10, color: "#8794A0", fontWeight: "800" },
  eventReason: { fontSize: 12, lineHeight: 18, color: "#526474" },
  newsButton: { flexDirection: "row", alignItems: "center", padding: 14, marginTop: 3 },
  newsButtonText: { flex: 1, fontSize: 12, color: "#526474", fontWeight: "700", marginLeft: 9 },
  emptyContainer: { flex: 1, justifyContent: "center", alignItems: "center", padding: 28, backgroundColor: "#F3F6F8" },
  emptyIcon: { width: 68, height: 68, borderRadius: 34, backgroundColor: "#E7F3FC", alignItems: "center", justifyContent: "center" },
  emptyTitle: { fontSize: 19, color: "#263746", fontWeight: "900", marginTop: 15 },
  emptyText: { fontSize: 13, lineHeight: 20, color: "#71808E", textAlign: "center", marginTop: 6, marginBottom: 18 }
});
