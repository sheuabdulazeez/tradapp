import { MaterialIcons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import React from "react";
import {
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useAnalysis } from "../../src/context/AnalysisContext";

export default function HomeScreen() {
  const router = useRouter();
  const { currentAnalysis, platform } = useAnalysis();
  const result = currentAnalysis?.smcResult;

  return (
    <SafeAreaView style={styles.safeArea} edges={["top"]}>
      <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <View style={styles.header}>
        <View>
          <Text style={styles.brand}>TradApp</Text>
          <Text style={styles.headerSubtext}>Smart Money Concepts assistant</Text>
        </View>
        <View style={styles.statusPill}>
          <View style={styles.statusDot} />
          <Text style={styles.statusText}>{platform.toUpperCase()}</Text>
        </View>
      </View>

      <View style={styles.hero}>
        <Text style={styles.eyebrow}>MARKET OPPORTUNITY FINDER</Text>
        <Text style={styles.heroTitle}>Find the market. Validate the setup. Plan the trade.</Text>
        <Text style={styles.heroBody}>
          Scan liquid crypto or Forex markets and surface deterministic SMC setups that meet
          structure, risk and multi-timeframe rules.
        </Text>
        <TouchableOpacity style={styles.heroButton} onPress={() => router.push("/analysis/discover")}>
          <MaterialIcons name="travel-explore" size={21} color="#0B4F8A" />
          <Text style={styles.heroButtonText}>Discover trade opportunities</Text>
          <MaterialIcons name="arrow-forward" size={20} color="#0B4F8A" />
        </TouchableOpacity>
      </View>

      <View style={styles.journey}>
        <Text style={styles.sectionTitle}>How it works</Text>
        <JourneyStep number="1" title="Discover" body="Choose Bybit crypto or Forex, then rank active markets." />
        <JourneyStep number="2" title="Validate" body="SMC structure is checked across 1D, 4H, 1H and 15M." />
        <JourneyStep number="3" title="Plan" body="Qualified setups include entry, stop, targets and invalidation." last />
      </View>

      {result ? (
        <View style={styles.recentCard}>
          <View style={styles.recentHeader}>
            <View>
              <Text style={styles.cardEyebrow}>LATEST ANALYSIS</Text>
              <Text style={styles.recentPair}>{result.symbol}</Text>
            </View>
            <View style={[
              styles.decisionPill,
              result.tradeAllowed
                ? result.direction === "LONG" ? styles.longPill : styles.shortPill
                : styles.noTradePill
            ]}>
              <Text style={styles.decisionText}>
                {result.tradeAllowed ? result.direction : "NO TRADE"}
              </Text>
            </View>
          </View>
          <Text style={styles.recentSetup}>{result.setupType}</Text>
          <View style={styles.recentMeta}>
            <Text style={styles.metaText}>Score {result.confidenceScore}/100</Text>
            <Text style={styles.metaDivider}>•</Text>
            <Text style={styles.metaText}>{result.bias} bias</Text>
          </View>
          <TouchableOpacity style={styles.outlineButton} onPress={() => router.push("/analysis/result")}>
            <Text style={styles.outlineButtonText}>View analysis</Text>
            <MaterialIcons name="chevron-right" size={20} color="#0066CC" />
          </TouchableOpacity>
        </View>
      ) : (
        <View style={styles.emptyCard}>
          <View style={styles.emptyIcon}>
            <MaterialIcons name="insights" size={24} color="#0066CC" />
          </View>
          <View style={styles.emptyCopy}>
            <Text style={styles.emptyTitle}>No analysis yet</Text>
            <Text style={styles.emptyBody}>Start with market discovery or analyze a pair you already follow.</Text>
          </View>
        </View>
      )}

      <TouchableOpacity
        style={styles.manualButton}
        onPress={() => router.push({ pathname: "/analysis/discover", params: { mode: "manual" } })}
      >
        <MaterialIcons name="search" size={19} color="#526474" />
        <Text style={styles.manualButtonText}>Analyze a specific pair instead</Text>
      </TouchableOpacity>
      </ScrollView>
    </SafeAreaView>
  );
}

function JourneyStep({
  number,
  title,
  body,
  last = false
}: {
  number: string;
  title: string;
  body: string;
  last?: boolean;
}) {
  return (
    <View style={styles.step}>
      <View style={styles.stepRail}>
        <View style={styles.stepNumber}><Text style={styles.stepNumberText}>{number}</Text></View>
        {!last ? <View style={styles.stepLine} /> : null}
      </View>
      <View style={styles.stepCopy}>
        <Text style={styles.stepTitle}>{title}</Text>
        <Text style={styles.stepBody}>{body}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: "#F3F6F8" },
  container: { flex: 1, backgroundColor: "#F3F6F8" },
  content: { padding: 18, paddingBottom: 36 },
  header: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 22 },
  brand: { fontSize: 24, color: "#17212B", fontWeight: "900" },
  headerSubtext: { fontSize: 12, color: "#71808E", marginTop: 2 },
  statusPill: { flexDirection: "row", alignItems: "center", backgroundColor: "#fff", paddingHorizontal: 11, paddingVertical: 7, borderRadius: 16 },
  statusDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: "#2EAD70", marginRight: 6 },
  statusText: { fontSize: 10, color: "#526474", fontWeight: "800" },
  hero: { backgroundColor: "#0B5FA5", borderRadius: 20, padding: 20, marginBottom: 18 },
  eyebrow: { fontSize: 10, color: "#BBDDF8", fontWeight: "800", letterSpacing: 1.1 },
  heroTitle: { fontSize: 28, lineHeight: 34, color: "#fff", fontWeight: "900", marginTop: 8 },
  heroBody: { fontSize: 14, lineHeight: 21, color: "#D7EAF9", marginTop: 10 },
  heroButton: { flexDirection: "row", alignItems: "center", backgroundColor: "#fff", borderRadius: 12, padding: 14, marginTop: 20 },
  heroButtonText: { flex: 1, color: "#0B4F8A", fontSize: 14, fontWeight: "800", marginLeft: 9 },
  journey: { backgroundColor: "#fff", borderRadius: 16, padding: 17, marginBottom: 16 },
  sectionTitle: { fontSize: 17, color: "#17212B", fontWeight: "800", marginBottom: 14 },
  step: { flexDirection: "row", minHeight: 67 },
  stepRail: { width: 34, alignItems: "center" },
  stepNumber: { width: 28, height: 28, borderRadius: 14, backgroundColor: "#E5F2FC", alignItems: "center", justifyContent: "center" },
  stepNumberText: { color: "#0066CC", fontSize: 12, fontWeight: "800" },
  stepLine: { width: 2, flex: 1, backgroundColor: "#DCE7EF", marginVertical: 4 },
  stepCopy: { flex: 1, paddingLeft: 9, paddingBottom: 15 },
  stepTitle: { fontSize: 14, color: "#263746", fontWeight: "800" },
  stepBody: { fontSize: 12, lineHeight: 18, color: "#71808E", marginTop: 3 },
  recentCard: { backgroundColor: "#fff", borderRadius: 16, padding: 17, marginBottom: 14 },
  recentHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  cardEyebrow: { fontSize: 10, color: "#71808E", fontWeight: "800", letterSpacing: 0.8 },
  recentPair: { fontSize: 20, color: "#17212B", fontWeight: "900", marginTop: 3 },
  decisionPill: { borderRadius: 15, paddingHorizontal: 11, paddingVertical: 7 },
  longPill: { backgroundColor: "#DDF5E7" },
  shortPill: { backgroundColor: "#FCE2E2" },
  noTradePill: { backgroundColor: "#F1F3F5" },
  decisionText: { fontSize: 10, color: "#263746", fontWeight: "900" },
  recentSetup: { fontSize: 13, color: "#526474", marginTop: 12 },
  recentMeta: { flexDirection: "row", marginTop: 8 },
  metaText: { fontSize: 11, color: "#71808E", textTransform: "capitalize" },
  metaDivider: { fontSize: 11, color: "#A0ABB5", marginHorizontal: 6 },
  outlineButton: { flexDirection: "row", alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: "#C7DDF0", borderRadius: 10, padding: 11, marginTop: 14 },
  outlineButtonText: { color: "#0066CC", fontSize: 13, fontWeight: "800" },
  emptyCard: { flexDirection: "row", backgroundColor: "#fff", borderRadius: 16, padding: 16, marginBottom: 14 },
  emptyIcon: { width: 44, height: 44, borderRadius: 22, backgroundColor: "#E9F4FC", alignItems: "center", justifyContent: "center", marginRight: 12 },
  emptyCopy: { flex: 1 },
  emptyTitle: { fontSize: 14, color: "#263746", fontWeight: "800" },
  emptyBody: { fontSize: 12, color: "#71808E", lineHeight: 18, marginTop: 3 },
  manualButton: { flexDirection: "row", alignItems: "center", justifyContent: "center", padding: 14 },
  manualButtonText: { fontSize: 13, color: "#526474", fontWeight: "700", marginLeft: 8 }
});
