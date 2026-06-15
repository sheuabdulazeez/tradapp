import { MaterialIcons } from "@expo/vector-icons";
import { router, useFocusEffect } from "expo-router";
import React, { useCallback, useMemo, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  RefreshControl,
  StyleSheet,
  Text,
  TouchableOpacity,
  View
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Trade, TradeStatus, tradeService } from "../../src/database/tradeService";

type Filter = "all" | TradeStatus;

export default function JournalScreen() {
  const [trades, setTrades] = useState<Trade[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [selectedFilter, setSelectedFilter] = useState<Filter>("all");

  const loadTrades = useCallback(async (refresh = false) => {
    refresh ? setRefreshing(true) : setLoading(true);
    try {
      setTrades(await tradeService.getTrades());
      setError("");
    } catch {
      setError("The journal could not be loaded.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(useCallback(() => {
    loadTrades();
  }, [loadTrades]));

  const summary = useMemo(() => ({
    open: trades.filter(trade => trade.status === "active").length,
    reviewed: trades.filter(trade => Boolean(trade.plan_followed || trade.lesson)).length,
    wins: trades.filter(trade => (trade.outcome ?? trade.result) === "profit").length
  }), [trades]);
  const visibleTrades = useMemo(
    () => selectedFilter === "all"
      ? trades
      : trades.filter(trade => trade.status === selectedFilter),
    [selectedFilter, trades]
  );

  return (
    <SafeAreaView style={styles.safeArea} edges={["top"]}>
      <View style={styles.container}>
        <View style={styles.header}>
          <View>
            <Text style={styles.eyebrow}>TRADING JOURNAL</Text>
            <Text style={styles.title}>Review decisions, not just results</Text>
            <Text style={styles.subtitle}>Track execution quality with short, structured reflections.</Text>
          </View>
        </View>

        <View style={styles.summaryCard}>
          <SummaryMetric value={summary.open} label="Monitoring" color="#0066CC" />
          <View style={styles.summaryDivider} />
          <SummaryMetric value={summary.reviewed} label="Reviewed" color="#7759B5" />
          <View style={styles.summaryDivider} />
          <SummaryMetric value={summary.wins} label="Profitable" color="#167A4B" />
        </View>

        <View style={styles.filters}>
          <FilterButton label="All" active={selectedFilter === "all"} onPress={() => setSelectedFilter("all")} />
          <FilterButton label="Monitoring" active={selectedFilter === "active"} onPress={() => setSelectedFilter("active")} />
          <FilterButton label="Closed" active={selectedFilter === "completed"} onPress={() => setSelectedFilter("completed")} />
          <FilterButton label="Skipped" active={selectedFilter === "ignored"} onPress={() => setSelectedFilter("ignored")} />
        </View>

        {loading ? (
          <StateView icon="hourglass-top" text="Loading your journal..." loading />
        ) : error ? (
          <StateView icon="error-outline" text={error} action="Try again" onPress={() => loadTrades()} />
        ) : visibleTrades.length === 0 ? (
          <StateView
            icon="menu-book"
            text={selectedFilter === "all"
              ? "No saved trade plans yet. Save a qualified setup to begin."
              : "No trades match this journal filter."}
          />
        ) : (
          <FlatList
            data={visibleTrades}
            keyExtractor={item => String(item.id)}
            contentContainerStyle={styles.list}
            refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => loadTrades(true)} />}
            renderItem={({ item }) => (
              <TradeCard trade={item} onPress={() => router.push(`/journal/${item.id}`)} />
            )}
          />
        )}
      </View>
    </SafeAreaView>
  );
}

function SummaryMetric({ value, label, color }: { value: number; label: string; color: string }) {
  return (
    <View style={styles.summaryMetric}>
      <Text style={[styles.summaryValue, { color }]}>{value}</Text>
      <Text style={styles.summaryLabel}>{label}</Text>
    </View>
  );
}

function FilterButton({ label, active, onPress }: { label: string; active: boolean; onPress: () => void }) {
  return (
    <TouchableOpacity style={[styles.filter, active && styles.activeFilter]} onPress={onPress}>
      <Text style={[styles.filterText, active && styles.activeFilterText]}>{label}</Text>
    </TouchableOpacity>
  );
}

function TradeCard({ trade, onPress }: { trade: Trade; onPress: () => void }) {
  const outcome = trade.outcome ?? trade.result;
  const status = statusPresentation(trade.status);
  return (
    <TouchableOpacity style={styles.tradeCard} onPress={onPress} activeOpacity={0.8}>
      <View style={styles.tradeTop}>
        <View>
          <View style={styles.pairRow}>
            <Text style={styles.symbol}>{trade.symbol}</Text>
            <View style={[styles.directionPill, trade.direction === "LONG" ? styles.longPill : styles.shortPill]}>
              <Text style={[styles.directionText, trade.direction === "LONG" ? styles.longText : styles.shortText]}>
                {trade.direction}
              </Text>
            </View>
          </View>
          <Text style={styles.date}>{formatDate(trade.entry_date)} · {trade.interval.toUpperCase()}</Text>
        </View>
        <MaterialIcons name="chevron-right" size={22} color="#8794A0" />
      </View>

      <View style={styles.levelRow}>
        <Level label="Entry" value={formatPrice(trade.entry_price)} />
        <Level label="Stop" value={formatPrice(trade.sl)} />
        <Level label="Target" value={formatPrice(trade.tp2 ?? trade.tp1)} />
      </View>

      <View style={styles.cardFooter}>
        <View style={[styles.statusPill, { backgroundColor: status.background }]}>
          <View style={[styles.statusDot, { backgroundColor: status.color }]} />
          <Text style={[styles.statusText, { color: status.color }]}>{status.label}</Text>
        </View>
        <Text style={styles.reviewState}>
          {outcome ? outcomeLabel(outcome) : trade.plan_followed ? "Review started" : "Review needed"}
        </Text>
      </View>
    </TouchableOpacity>
  );
}

function Level({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.level}>
      <Text style={styles.levelLabel}>{label}</Text>
      <Text style={styles.levelValue}>{value}</Text>
    </View>
  );
}

function StateView({
  icon,
  text,
  loading,
  action,
  onPress
}: {
  icon: keyof typeof MaterialIcons.glyphMap;
  text: string;
  loading?: boolean;
  action?: string;
  onPress?: () => void;
}) {
  return (
    <View style={styles.state}>
      {loading ? <ActivityIndicator color="#0066CC" /> : <MaterialIcons name={icon} size={34} color="#8794A0" />}
      <Text style={styles.stateText}>{text}</Text>
      {action && onPress ? (
        <TouchableOpacity style={styles.retryButton} onPress={onPress}>
          <Text style={styles.retryText}>{action}</Text>
        </TouchableOpacity>
      ) : null}
    </View>
  );
}

function statusPresentation(status: TradeStatus) {
  if (status === "completed") return { label: "Closed", color: "#167A4B", background: "#E4F5EC" };
  if (status === "ignored") return { label: "Skipped", color: "#6C7884", background: "#EDF0F2" };
  return { label: "Monitoring", color: "#0066CC", background: "#E7F2FC" };
}

function outcomeLabel(outcome: string) {
  if (outcome === "profit") return "Profitable";
  if (outcome === "loss") return "Loss";
  return "Breakeven";
}

function formatDate(value: string) {
  return new Date(value).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
}

function formatPrice(value?: number) {
  if (value === undefined || value === null) return "—";
  return `$${value.toLocaleString(undefined, { maximumFractionDigits: 6 })}`;
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: "#F3F6F8" },
  container: { flex: 1, backgroundColor: "#F3F6F8" },
  header: { paddingHorizontal: 18, paddingTop: 8, paddingBottom: 16 },
  eyebrow: { fontSize: 10, color: "#0066CC", fontWeight: "900", letterSpacing: 1 },
  title: { fontSize: 24, lineHeight: 30, color: "#17212B", fontWeight: "900", marginTop: 5 },
  subtitle: { fontSize: 13, lineHeight: 19, color: "#71808E", marginTop: 5 },
  summaryCard: { flexDirection: "row", marginHorizontal: 16, backgroundColor: "#fff", borderRadius: 16, paddingVertical: 15 },
  summaryMetric: { flex: 1, alignItems: "center" },
  summaryValue: { fontSize: 21, fontWeight: "900" },
  summaryLabel: { fontSize: 10, color: "#71808E", marginTop: 3, fontWeight: "700" },
  summaryDivider: { width: StyleSheet.hairlineWidth, backgroundColor: "#DDE4EA" },
  filters: { flexDirection: "row", marginHorizontal: 16, marginVertical: 14, gap: 7 },
  filter: { flex: 1, minHeight: 38, alignItems: "center", justifyContent: "center", paddingHorizontal: 5, borderRadius: 19, backgroundColor: "#E9EDF1" },
  activeFilter: { backgroundColor: "#0066CC" },
  filterText: { fontSize: 12, color: "#526474", fontWeight: "700" },
  activeFilterText: { color: "#fff" },
  list: { paddingHorizontal: 16, paddingBottom: 28 },
  tradeCard: { backgroundColor: "#fff", borderRadius: 16, padding: 16, marginBottom: 11 },
  tradeTop: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  pairRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  symbol: { fontSize: 18, color: "#17212B", fontWeight: "900" },
  directionPill: { borderRadius: 12, paddingHorizontal: 8, paddingVertical: 4 },
  longPill: { backgroundColor: "#DDF4E7" },
  shortPill: { backgroundColor: "#FBE2E2" },
  directionText: { fontSize: 9, fontWeight: "900" },
  longText: { color: "#167A4B" },
  shortText: { color: "#B53D3D" },
  date: { fontSize: 10, color: "#8794A0", marginTop: 4, fontWeight: "600" },
  levelRow: { flexDirection: "row", marginTop: 16, paddingVertical: 13, borderTopWidth: StyleSheet.hairlineWidth, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: "#E3E8EC" },
  level: { flex: 1 },
  levelLabel: { fontSize: 9, color: "#8794A0", textTransform: "uppercase", fontWeight: "800" },
  levelValue: { fontSize: 11, color: "#263746", fontWeight: "800", marginTop: 4 },
  cardFooter: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: 13 },
  statusPill: { flexDirection: "row", alignItems: "center", borderRadius: 14, paddingHorizontal: 10, paddingVertical: 6 },
  statusDot: { width: 6, height: 6, borderRadius: 3, marginRight: 6 },
  statusText: { fontSize: 10, fontWeight: "900" },
  reviewState: { fontSize: 10, color: "#71808E", fontWeight: "700" },
  state: { flex: 1, alignItems: "center", justifyContent: "center", padding: 34 },
  stateText: { fontSize: 13, lineHeight: 20, color: "#71808E", textAlign: "center", marginTop: 11 },
  retryButton: { marginTop: 14, backgroundColor: "#0066CC", borderRadius: 10, paddingHorizontal: 18, paddingVertical: 10 },
  retryText: { color: "#fff", fontSize: 12, fontWeight: "800" }
});
