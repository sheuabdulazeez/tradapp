import { MaterialIcons } from "@expo/vector-icons";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useLocalSearchParams, useRouter } from "expo-router";
import React, { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { ScannerCandidate } from "../../src/backend/scanner/ScannerScoringEngine";
import { useAnalysis } from "../../src/context/AnalysisContext";
import { discoverPairs, getAnalysis } from "../../src/services/api";
import { updateTradingPlatform } from "../../src/services/backendService";
import { AnalysisResult, Platform } from "../../src/types";

type SelectionMode = "discover" | "manual";
type OpportunityIntent = "instant" | "long_limit" | "short_limit";

interface BatchResult {
  candidate: ScannerCandidate;
  analysis?: AnalysisResult;
  error?: string;
}

export default function AnalysisHomeScreen() {
  const router = useRouter();
  const { mode: requestedMode } = useLocalSearchParams<{ mode?: string }>();
  const {
    symbol,
    setSymbol,
    interval,
    setInterval,
    platform,
    setPlatform,
    setCurrentAnalysis
  } = useAnalysis();

  const [mode, setMode] = useState<SelectionMode>(
    requestedMode === "manual" ? "manual" : "discover"
  );
  const [candidates, setCandidates] = useState<ScannerCandidate[]>([]);
  const [recentSymbols, setRecentSymbols] = useState<string[]>([]);
  const [discoveryLoading, setDiscoveryLoading] = useState(false);
  const [discoveryError, setDiscoveryError] = useState("");
  const [analyzingSymbol, setAnalyzingSymbol] = useState<string | null>(null);
  const [batchResults, setBatchResults] = useState<BatchResult[]>([]);
  const [batchProgress, setBatchProgress] = useState("");
  const [batchLoading, setBatchLoading] = useState(false);
  const [opportunityIntent, setOpportunityIntent] = useState<OpportunityIntent>("instant");

  const intervals = ["15m", "1h", "4h", "1d"];

  useEffect(() => {
    loadRecentSymbols();
    loadCandidates(8);
  }, [platform]);

  const loadRecentSymbols = async () => {
    try {
      const saved = await AsyncStorage.getItem("recentSymbols");
      if (saved) setRecentSymbols(JSON.parse(saved));
    } catch (error) {
      console.error("Failed to load recent symbols:", error);
    }
  };

  const saveSymbol = async (newSymbol: string) => {
    try {
      const updated = [newSymbol, ...recentSymbols.filter(item => item !== newSymbol)].slice(0, 5);
      await AsyncStorage.setItem("recentSymbols", JSON.stringify(updated));
      setRecentSymbols(updated);
    } catch (error) {
      console.error("Failed to save symbol:", error);
    }
  };

  const loadCandidates = async (limit: number) => {
    setDiscoveryLoading(true);
    setDiscoveryError("");
    try {
      const result = await discoverPairs(platform, limit);
      setCandidates(result);
    } catch {
      setDiscoveryError("Pair discovery is temporarily unavailable. Manual analysis is still available.");
    } finally {
      setDiscoveryLoading(false);
    }
  };

  const analyzeSymbol = async (targetSymbol: string) => {
    const normalized = normalizeSymbol(targetSymbol, platform);
    const valid = platform === "forex"
      ? /^[A-Z]{6}$/.test(normalized)
      : /^[A-Z0-9]+$/.test(normalized);
    if (!normalized || !valid) {
      Alert.alert(
        "Invalid Pair",
        platform === "forex"
          ? "Use two three-letter currencies, such as EURUSD or EUR/USD."
          : "Use an exchange symbol such as BTCUSDT."
      );
      return;
    }

    setAnalyzingSymbol(normalized);
    try {
      const result = await getAnalysis(normalized, interval, platform);
      setSymbol(normalized);
      setCurrentAnalysis(result);
      await saveSymbol(normalized);
      router.push("/analysis/result");
    } catch {
      Alert.alert(
        "Analysis Failed",
        `Could not complete the multi-timeframe SMC analysis for ${normalized}.`
      );
    } finally {
      setAnalyzingSymbol(null);
    }
  };

  const findTradeOpportunities = async () => {
    const maximumCandidates = platform === "forex" ? 20 : 50;
    const targetTrades = 5;
    const concurrentAnalyses = 2;
    setBatchLoading(true);
    setBatchResults([]);
    setBatchProgress(`Building a ${maximumCandidates}-pair candidate pool...`);
    try {
      const candidatePool = await discoverPairs(platform, maximumCandidates);
      setCandidates(candidatePool.slice(0, 8));
      const results: BatchResult[] = [];
      let matchingTrades = 0;

      for (let index = 0; index < candidatePool.length; index += concurrentAnalyses) {
        const batch = candidatePool.slice(index, index + concurrentAnalyses);
        setBatchProgress(
          `Scanning ${Math.min(index + batch.length, candidatePool.length)}/${candidatePool.length} ${marketName(platform)} pairs · ${matchingTrades}/${targetTrades} matches`
        );
        const analyzed = await Promise.all(batch.map(async candidate => {
          try {
            const analysis = await getAnalysis(candidate.symbol, interval, platform);
            return { candidate, analysis } satisfies BatchResult;
          } catch {
            return { candidate, error: "Analysis unavailable" } satisfies BatchResult;
          }
        }));
        results.push(...analyzed);
        const matches = results.filter(result => matchesIntent(result, opportunityIntent));
        matchingTrades = matches.length;
        setBatchResults(rankBatchResults(matches).slice(0, targetTrades));
        if (matchingTrades >= targetTrades) break;
      }
      const scanned = results.length;
      setBatchProgress(
        matchingTrades > 0
          ? `Scanned ${scanned} ${marketName(platform)} pairs and found ${Math.min(matchingTrades, targetTrades)} ${intentLabel(opportunityIntent).toLowerCase()} opportunit${matchingTrades === 1 ? "y" : "ies"}`
          : `Scanned ${scanned} ${marketName(platform)} pairs. No ${intentLabel(opportunityIntent).toLowerCase()} setup is available right now`
      );
    } catch {
      setBatchProgress("");
      Alert.alert("Scanner Unavailable", "Could not discover exchange candidates right now.");
    } finally {
      setBatchLoading(false);
    }
  };

  const openBatchResult = (result: BatchResult) => {
    if (!result.analysis) return;
    setSymbol(result.candidate.symbol);
    setCurrentAnalysis(result.analysis);
    router.push("/analysis/result");
  };

  const selectIntent = (intent: OpportunityIntent) => {
    setOpportunityIntent(intent);
    setBatchResults([]);
    setBatchProgress("");
  };

  const selectPlatform = (nextPlatform: Platform) => {
    setPlatform(nextPlatform);
    updateTradingPlatform(nextPlatform);
    setSymbol(nextPlatform === "forex" ? "EURUSD" : "BTCUSDT");
    setCandidates([]);
    setBatchResults([]);
    setBatchProgress("");
    setDiscoveryError("");
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={["top"]}>
      <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <View style={styles.screenHeader}>
        <TouchableOpacity style={styles.backButton} onPress={() => router.back()}>
          <MaterialIcons name="arrow-back" size={22} color="#17212B" />
        </TouchableOpacity>
        <View style={styles.headerCopy}>
          <Text style={styles.headerTitle}>Discover opportunities</Text>
          <Text style={styles.headerSubtitle}>
            {platform === "forex" ? "Forex market analysis" : "Bybit spot markets"}
          </Text>
        </View>
      </View>
      <View style={styles.intro}>
        <Text style={styles.eyebrow}>STEP 2 OF 3</Text>
        <Text style={styles.title}>Find a tradeable setup</Text>
        <Text style={styles.subtitle}>
          Discover active {platform === "forex" ? "currency pairs" : "USDT markets"} automatically,
          or enter a specific pair when you already have one in mind.
        </Text>
      </View>

      <View style={styles.card}>
        <Text style={styles.label}>Market</Text>
        <View style={styles.marketSwitch}>
          <MarketButton
            active={platform === "bybit"}
            icon="currency-bitcoin"
            title="Crypto"
            caption="Bybit Spot"
            onPress={() => selectPlatform("bybit")}
          />
          <MarketButton
            active={platform === "forex"}
            icon="currency-exchange"
            title="Forex"
            caption="No API key"
            onPress={() => selectPlatform("forex")}
          />
        </View>

        <View style={styles.modeSwitch}>
          <ModeButton
            active={mode === "discover"}
            icon="travel-explore"
            label="Discover pairs"
            onPress={() => setMode("discover")}
          />
          <ModeButton
            active={mode === "manual"}
            icon="edit"
            label="Enter manually"
            onPress={() => setMode("manual")}
          />
        </View>
      </View>

      {mode === "discover" ? (
        <>
          <View style={styles.intentCard}>
            <Text style={styles.sectionTitle}>What do you want to find?</Text>
            <Text style={styles.sectionSubtitle}>
              Only setups matching your selected entry type will appear in the results.
            </Text>
            <View style={styles.intentOptions}>
              <IntentButton
                active={opportunityIntent === "instant"}
                icon="bolt"
                label="Instant"
                caption="Price is in the entry zone"
                onPress={() => selectIntent("instant")}
              />
              <IntentButton
                active={opportunityIntent === "long_limit"}
                icon="trending-up"
                label="Long limit"
                caption="Wait to buy lower"
                onPress={() => selectIntent("long_limit")}
              />
              <IntentButton
                active={opportunityIntent === "short_limit"}
                icon="trending-down"
                label="Short limit"
                caption="Wait to sell higher"
                onPress={() => selectIntent("short_limit")}
              />
            </View>
          </View>

          <View style={styles.sectionHeader}>
            <View>
              <Text style={styles.sectionTitle}>Top market candidates</Text>
              <Text style={styles.sectionSubtitle}>
                {platform === "forex"
                  ? "Liquid majors ranked by market range"
                  : "Ranked by 24-hour volume and volatility"}
              </Text>
            </View>
            <TouchableOpacity disabled={discoveryLoading} onPress={() => loadCandidates(8)}>
              <MaterialIcons name="refresh" size={22} color="#0066CC" />
            </TouchableOpacity>
          </View>

          {discoveryLoading && candidates.length === 0 ? (
            <LoadingCard text={`Scanning ${marketName(platform)} markets...`} />
          ) : discoveryError ? (
            <View style={styles.messageCard}>
              <Text style={styles.errorText}>{discoveryError}</Text>
              <TouchableOpacity style={styles.textButton} onPress={() => setMode("manual")}>
                <Text style={styles.textButtonLabel}>Enter a pair manually</Text>
              </TouchableOpacity>
            </View>
          ) : (
            candidates.slice(0, 5).map((candidate, index) => (
              <CandidateCard
                key={candidate.symbol}
                candidate={candidate}
                rank={index + 1}
                loading={analyzingSymbol === candidate.symbol}
                disabled={analyzingSymbol !== null || batchLoading}
                platform={platform}
                onAnalyze={() => analyzeSymbol(candidate.symbol)}
              />
            ))
          )}

          <TouchableOpacity
            style={[styles.primaryButton, batchLoading && styles.disabledButton]}
            disabled={batchLoading || analyzingSymbol !== null}
            onPress={findTradeOpportunities}
          >
            {batchLoading ? (
              <ActivityIndicator size="small" color="#fff" />
            ) : (
              <MaterialIcons name="auto-graph" size={20} color="#fff" />
            )}
            <Text style={styles.primaryButtonText}>
              {batchLoading ? "Searching for Trades" : "Find Trade Opportunities"}
            </Text>
          </TouchableOpacity>
          <Text style={styles.actionHint}>
            {platform === "forex"
              ? "Searches 20 liquid Forex majors and crosses. Other pairs can be analyzed manually."
              : "Searches up to 50 liquid Bybit markets and stops after finding 5 matching opportunities."}
          </Text>
        </>
      ) : (
        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Analyze a specific pair</Text>
          <Text style={styles.sectionSubtitle}>Manual entry is optional and uses the same SMC rules.</Text>
          <TextInput
            style={styles.input}
            value={symbol}
            onChangeText={setSymbol}
            placeholder={platform === "forex" ? "EURUSD or EUR/USD" : "BTCUSDT"}
            autoCapitalize="characters"
            autoCorrect={false}
          />
          {recentSymbols.length > 0 ? (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.recentList}>
              {recentSymbols.map(item => (
                <TouchableOpacity key={item} style={styles.recentChip} onPress={() => setSymbol(item)}>
                  <Text style={styles.recentChipText}>{item}</Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
          ) : null}
          <TouchableOpacity
            style={[styles.primaryButton, analyzingSymbol !== null && styles.disabledButton]}
            disabled={analyzingSymbol !== null}
            onPress={() => analyzeSymbol(symbol)}
          >
            {analyzingSymbol ? (
              <ActivityIndicator size="small" color="#fff" />
            ) : (
              <MaterialIcons name="analytics" size={20} color="#fff" />
            )}
            <Text style={styles.primaryButtonText}>
              {analyzingSymbol ? `Analyzing ${analyzingSymbol}` : "Analyze Pair"}
            </Text>
          </TouchableOpacity>
        </View>
      )}

      <View style={styles.card}>
        <Text style={styles.label}>Journal timeframe label</Text>
        <Text style={styles.helperText}>
          Every analysis still validates 1D, 4H, 1H and 15M. This selection labels journal entries.
        </Text>
        <View style={styles.timeframes}>
          {intervals.map(item => (
            <TouchableOpacity
              key={item}
              style={[styles.timeframeButton, interval === item && styles.selectedTimeframe]}
              onPress={() => setInterval(item)}
            >
              <Text style={[styles.timeframeText, interval === item && styles.selectedTimeframeText]}>
                {item}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>

      {batchProgress ? (
        <View style={styles.batchSection}>
          <View style={styles.batchHeader}>
            <Text style={styles.sectionTitle}>Best SMC opportunities</Text>
            {batchLoading ? <ActivityIndicator size="small" color="#0066CC" /> : null}
          </View>
          <Text style={styles.sectionSubtitle}>{batchProgress}</Text>
          {batchResults.map(result => (
            <BatchResultCard
              key={result.candidate.symbol}
              result={result}
              onPress={() => openBatchResult(result)}
            />
          ))}
        </View>
      ) : null}

      </ScrollView>
    </SafeAreaView>
  );
}

function ModeButton({
  active,
  icon,
  label,
  onPress
}: {
  active: boolean;
  icon: keyof typeof MaterialIcons.glyphMap;
  label: string;
  onPress: () => void;
}) {
  return (
    <TouchableOpacity style={[styles.modeButton, active && styles.activeModeButton]} onPress={onPress}>
      <MaterialIcons name={icon} size={18} color={active ? "#0066CC" : "#71808E"} />
      <Text style={[styles.modeButtonText, active && styles.activeModeButtonText]}>{label}</Text>
    </TouchableOpacity>
  );
}

function MarketButton({
  active,
  icon,
  title,
  caption,
  onPress
}: {
  active: boolean;
  icon: keyof typeof MaterialIcons.glyphMap;
  title: string;
  caption: string;
  onPress: () => void;
}) {
  return (
    <TouchableOpacity
      style={[styles.marketButton, active && styles.activeMarketButton]}
      onPress={onPress}
    >
      <MaterialIcons name={icon} size={20} color={active ? "#0066CC" : "#71808E"} />
      <View style={styles.marketCopy}>
        <Text style={[styles.marketTitle, active && styles.activeMarketTitle]}>{title}</Text>
        <Text style={styles.marketCaption}>{caption}</Text>
      </View>
      {active ? <MaterialIcons name="check-circle" size={18} color="#0066CC" /> : null}
    </TouchableOpacity>
  );
}

function IntentButton({
  active,
  icon,
  label,
  caption,
  onPress
}: {
  active: boolean;
  icon: keyof typeof MaterialIcons.glyphMap;
  label: string;
  caption: string;
  onPress: () => void;
}) {
  return (
    <TouchableOpacity
      style={[styles.intentButton, active && styles.activeIntentButton]}
      onPress={onPress}
    >
      <View style={[styles.intentIcon, active && styles.activeIntentIcon]}>
        <MaterialIcons name={icon} size={18} color={active ? "#fff" : "#526474"} />
      </View>
      <Text style={[styles.intentLabel, active && styles.activeIntentLabel]}>{label}</Text>
      <Text style={styles.intentCaption}>{caption}</Text>
    </TouchableOpacity>
  );
}

function CandidateCard({
  candidate,
  rank,
  loading,
  disabled,
  platform,
  onAnalyze
}: {
  candidate: ScannerCandidate;
  rank: number;
  loading: boolean;
  disabled: boolean;
  platform: Platform;
  onAnalyze: () => void;
}) {
  return (
    <View style={styles.candidateCard}>
      <View style={styles.rankBadge}><Text style={styles.rankText}>{rank}</Text></View>
      <View style={styles.candidateMain}>
        <Text style={styles.candidateSymbol}>{candidate.symbol}</Text>
        <Text style={styles.candidatePrice}>{formatMarketPrice(candidate.lastPrice, platform)}</Text>
        <View style={styles.metrics}>
          {platform !== "forex" ? (
            <Text style={styles.metric}>Vol {formatCompact(candidate.volume24h ?? 0)}</Text>
          ) : null}
          <Text style={styles.metric}>Range {(candidate.volatility24h ?? 0).toFixed(2)}%</Text>
        </View>
      </View>
      <TouchableOpacity
        style={[styles.analyzeChip, disabled && !loading && styles.disabledChip]}
        disabled={disabled}
        onPress={onAnalyze}
      >
        {loading ? (
          <ActivityIndicator size="small" color="#0066CC" />
        ) : (
          <>
            <Text style={styles.analyzeChipText}>Analyze</Text>
            <MaterialIcons name="chevron-right" size={18} color="#0066CC" />
          </>
        )}
      </TouchableOpacity>
    </View>
  );
}

function BatchResultCard({ result, onPress }: { result: BatchResult; onPress: () => void }) {
  const smc = result.analysis?.smcResult;
  const isWatchlist = Boolean(smc && !smc.tradeAllowed && smc.confidenceScore >= 50);
  const color = smc?.tradeAllowed
    ? smc.direction === "LONG" ? "#2E7D32" : "#C62828"
    : isWatchlist ? "#B26A00" : "#7A8997";
  return (
    <TouchableOpacity
      style={styles.batchResult}
      disabled={!result.analysis}
      onPress={onPress}
    >
      <View>
        <Text style={styles.candidateSymbol}>{result.candidate.symbol}</Text>
        <Text style={styles.batchSetup}>{result.error ?? smc?.setupType ?? "Waiting..."}</Text>
      </View>
      {smc ? (
        <View style={styles.batchScore}>
          <Text style={[styles.batchDecision, { color }]}>
            {smc.tradeAllowed ? smc.direction : isWatchlist ? "WATCHLIST" : "NO TRADE"}
          </Text>
          {smc.tradeAllowed ? (
            <>
              <Text style={styles.rewardText}>1:{smc.riskReward?.toFixed(2)} R:R</Text>
              <Text style={styles.readinessText}>
                {smc.entryReadiness === "READY_NOW"
                  ? "READY NOW"
                  : `${smc.distanceToEntryPercent?.toFixed(2) ?? "—"}% TO ENTRY`}
              </Text>
            </>
          ) : null}
          <Text style={styles.scoreText}>{smc.confidenceScore}/100</Text>
        </View>
      ) : (
        <MaterialIcons name="error-outline" size={20} color="#B0BAC3" />
      )}
    </TouchableOpacity>
  );
}

function LoadingCard({ text }: { text: string }) {
  return (
    <View style={styles.loadingCard}>
      <ActivityIndicator size="small" color="#0066CC" />
      <Text style={styles.loadingText}>{text}</Text>
    </View>
  );
}

function rankBatchResults(results: BatchResult[]): BatchResult[] {
  return results.sort((a, b) => {
    const aResult = a.analysis?.smcResult;
    const bResult = b.analysis?.smcResult;
    if (Boolean(aResult?.tradeAllowed) !== Boolean(bResult?.tradeAllowed)) {
      return aResult?.tradeAllowed ? -1 : 1;
    }
    const rewardDifference = (bResult?.riskReward ?? -1) - (aResult?.riskReward ?? -1);
    if (rewardDifference !== 0) return rewardDifference;
    return (bResult?.confidenceScore ?? -1) - (aResult?.confidenceScore ?? -1);
  });
}

function matchesIntent(result: BatchResult, intent: OpportunityIntent): boolean {
  const smc = result.analysis?.smcResult;
  if (!smc?.tradeAllowed) return false;
  if (intent === "instant") return smc.entryReadiness === "READY_NOW";
  if (intent === "long_limit") {
    return smc.direction === "LONG" && smc.entryReadiness === "WAITING_FOR_ENTRY";
  }
  return smc.direction === "SHORT" && smc.entryReadiness === "WAITING_FOR_ENTRY";
}

function intentLabel(intent: OpportunityIntent): string {
  if (intent === "instant") return "Instant";
  if (intent === "long_limit") return "Long limit";
  return "Short limit";
}

function formatCompact(value: number): string {
  return new Intl.NumberFormat(undefined, { notation: "compact", maximumFractionDigits: 1 }).format(value);
}

function formatPrice(value: number): string {
  return `$${value.toLocaleString(undefined, { maximumFractionDigits: value < 1 ? 6 : 2 })}`;
}

function formatMarketPrice(value: number, platform: Platform): string {
  if (platform === "forex") {
    return value.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 5 });
  }
  return formatPrice(value);
}

function normalizeSymbol(value: string, platform: Platform): string {
  const upper = value.trim().toUpperCase();
  return platform === "forex" ? upper.replace(/[^A-Z]/g, "") : upper;
}

function marketName(platform: Platform): string {
  return platform === "forex" ? "Forex" : "Bybit";
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: "#F2F5F8" },
  container: { flex: 1, backgroundColor: "#F2F5F8" },
  content: { padding: 16, paddingBottom: 36 },
  screenHeader: { flexDirection: "row", alignItems: "center", marginBottom: 20 },
  backButton: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: "#fff",
    alignItems: "center",
    justifyContent: "center",
    marginRight: 12
  },
  headerCopy: { flex: 1 },
  headerTitle: { fontSize: 20, color: "#17212B", fontWeight: "800" },
  headerSubtitle: { fontSize: 12, color: "#71808E", marginTop: 2 },
  intro: { marginBottom: 18 },
  eyebrow: { fontSize: 11, color: "#0066CC", fontWeight: "800", letterSpacing: 1.1 },
  title: { fontSize: 26, lineHeight: 32, color: "#17212B", fontWeight: "800", marginTop: 6 },
  subtitle: { fontSize: 14, lineHeight: 21, color: "#627282", marginTop: 8 },
  card: { backgroundColor: "#fff", borderRadius: 14, padding: 16, marginBottom: 16 },
  label: { fontSize: 13, color: "#526474", fontWeight: "700", marginBottom: 8 },
  helperText: { fontSize: 12, color: "#71808E", lineHeight: 18, marginBottom: 10 },
  marketSwitch: { flexDirection: "row", gap: 10 },
  marketButton: {
    flex: 1,
    minHeight: 68,
    borderWidth: 1,
    borderColor: "#D9E0E6",
    borderRadius: 12,
    padding: 11,
    flexDirection: "row",
    alignItems: "center",
    gap: 8
  },
  activeMarketButton: { borderColor: "#0066CC", backgroundColor: "#F2F8FE" },
  marketCopy: { flex: 1 },
  marketTitle: { fontSize: 13, color: "#526474", fontWeight: "800" },
  activeMarketTitle: { color: "#0066CC" },
  marketCaption: { fontSize: 10, color: "#71808E", marginTop: 2 },
  platformButton: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    borderWidth: 1,
    borderColor: "#D9E0E6",
    borderRadius: 10,
    padding: 13
  },
  exchangeStatus: { flexDirection: "row", alignItems: "center", gap: 8 },
  exchangeDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: "#24A36A" },
  onlyExchange: { fontSize: 9, color: "#71808E", fontWeight: "800", letterSpacing: 0.5 },
  platformButtonText: { fontSize: 15, color: "#263746", fontWeight: "600" },
  modeSwitch: { flexDirection: "row", backgroundColor: "#F1F4F7", borderRadius: 10, padding: 4, marginTop: 14 },
  modeButton: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingVertical: 10,
    borderRadius: 8
  },
  activeModeButton: { backgroundColor: "#fff" },
  modeButtonText: { fontSize: 13, color: "#71808E", fontWeight: "600" },
  activeModeButtonText: { color: "#0066CC" },
  intentCard: { backgroundColor: "#fff", borderRadius: 14, padding: 16, marginBottom: 18 },
  intentOptions: { flexDirection: "row", gap: 8, marginTop: 14 },
  intentButton: {
    flex: 1,
    minHeight: 112,
    borderWidth: 1,
    borderColor: "#DDE4EA",
    borderRadius: 12,
    padding: 10
  },
  activeIntentButton: { borderColor: "#0066CC", backgroundColor: "#F2F8FE" },
  intentIcon: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: "#EDF1F4",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 8
  },
  activeIntentIcon: { backgroundColor: "#0066CC" },
  intentLabel: { fontSize: 12, color: "#263746", fontWeight: "800" },
  activeIntentLabel: { color: "#0066CC" },
  intentCaption: { fontSize: 9, lineHeight: 13, color: "#71808E", marginTop: 4 },
  sectionHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 10 },
  sectionTitle: { fontSize: 17, color: "#17212B", fontWeight: "700" },
  sectionSubtitle: { fontSize: 12, color: "#71808E", marginTop: 3, lineHeight: 17 },
  candidateCard: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#fff",
    borderRadius: 12,
    padding: 14,
    marginBottom: 10
  },
  rankBadge: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: "#EAF3FC",
    alignItems: "center",
    justifyContent: "center",
    marginRight: 11
  },
  rankText: { color: "#0066CC", fontWeight: "800" },
  candidateMain: { flex: 1 },
  candidateSymbol: { fontSize: 15, color: "#17212B", fontWeight: "800" },
  candidatePrice: { fontSize: 13, color: "#526474", marginTop: 2 },
  metrics: { flexDirection: "row", gap: 10, marginTop: 5 },
  metric: { fontSize: 11, color: "#7A8997" },
  analyzeChip: {
    flexDirection: "row",
    alignItems: "center",
    borderRadius: 16,
    backgroundColor: "#EAF3FC",
    paddingLeft: 12,
    paddingRight: 7,
    paddingVertical: 7
  },
  analyzeChipText: { fontSize: 12, color: "#0066CC", fontWeight: "700" },
  disabledChip: { opacity: 0.45 },
  primaryButton: {
    backgroundColor: "#0066CC",
    borderRadius: 10,
    padding: 15,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    marginTop: 8
  },
  disabledButton: { opacity: 0.65 },
  primaryButtonText: { color: "#fff", fontSize: 14, fontWeight: "700" },
  actionHint: { fontSize: 11, color: "#71808E", lineHeight: 17, textAlign: "center", margin: 9 },
  input: {
    borderWidth: 1,
    borderColor: "#D9E0E6",
    borderRadius: 10,
    padding: 13,
    fontSize: 16,
    color: "#17212B",
    marginTop: 14
  },
  recentList: { marginTop: 12 },
  recentChip: { backgroundColor: "#F1F4F7", borderRadius: 16, paddingHorizontal: 12, paddingVertical: 7, marginRight: 8 },
  recentChipText: { fontSize: 12, color: "#526474", fontWeight: "600" },
  timeframes: { flexDirection: "row", gap: 8 },
  timeframeButton: { flex: 1, paddingVertical: 9, borderRadius: 8, backgroundColor: "#F1F4F7", alignItems: "center" },
  selectedTimeframe: { backgroundColor: "#0066CC" },
  timeframeText: { fontSize: 12, color: "#526474", fontWeight: "700" },
  selectedTimeframeText: { color: "#fff" },
  batchSection: { marginTop: 4 },
  batchHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  batchResult: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    backgroundColor: "#fff",
    borderRadius: 11,
    padding: 14,
    marginTop: 9
  },
  batchSetup: { fontSize: 11, color: "#71808E", marginTop: 4, maxWidth: 240 },
  batchScore: { alignItems: "flex-end" },
  batchDecision: { fontSize: 11, fontWeight: "800" },
  rewardText: { fontSize: 10, color: "#7759B5", fontWeight: "900", marginTop: 2 },
  readinessText: { fontSize: 9, color: "#526474", fontWeight: "700", marginTop: 2 },
  scoreText: { fontSize: 13, color: "#334455", fontWeight: "700", marginTop: 3 },
  loadingCard: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
    backgroundColor: "#fff",
    borderRadius: 12,
    padding: 24,
    marginBottom: 12
  },
  loadingText: { color: "#526474", fontSize: 13 },
  messageCard: { backgroundColor: "#fff", borderRadius: 12, padding: 18, alignItems: "center", marginBottom: 12 },
  errorText: { color: "#B7463A", fontSize: 13, textAlign: "center", lineHeight: 19 },
  textButton: { padding: 10, marginTop: 6 },
  textButtonLabel: { color: "#0066CC", fontSize: 13, fontWeight: "700" },
});
