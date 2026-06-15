import { MaterialIcons } from "@expo/vector-icons";
import { router, useLocalSearchParams } from "expo-router";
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
import {
  EntryQuality,
  ExitReason,
  PlanAdherence,
  Trade,
  TradeEmotion,
  TradeOutcome,
  TradeStatus,
  tradeService
} from "../../src/database/tradeService";

type Choice<T extends string> = { value: T; label: string; icon?: keyof typeof MaterialIcons.glyphMap };

const STATUS_OPTIONS: Choice<TradeStatus>[] = [
  { value: "active", label: "Monitoring", icon: "visibility" },
  { value: "completed", label: "Closed", icon: "check-circle" },
  { value: "ignored", label: "Skipped", icon: "block" }
];
const OUTCOME_OPTIONS: Choice<TradeOutcome>[] = [
  { value: "profit", label: "Profit" },
  { value: "loss", label: "Loss" },
  { value: "breakeven", label: "Breakeven" }
];
const PLAN_OPTIONS: Choice<PlanAdherence>[] = [
  { value: "yes", label: "Yes" },
  { value: "partly", label: "Partly" },
  { value: "no", label: "No" }
];
const ENTRY_OPTIONS: Choice<EntryQuality>[] = [
  { value: "early", label: "Too early" },
  { value: "on_plan", label: "On plan" },
  { value: "late", label: "Too late" }
];
const EMOTION_OPTIONS: Choice<TradeEmotion>[] = [
  { value: "calm", label: "Calm" },
  { value: "fomo", label: "FOMO" },
  { value: "fear", label: "Fear" },
  { value: "revenge", label: "Revenge" }
];
const EXIT_OPTIONS: Choice<ExitReason>[] = [
  { value: "take_profit", label: "Target hit" },
  { value: "stop_loss", label: "Stop hit" },
  { value: "manual", label: "Manual exit" },
  { value: "invalidation", label: "Invalidated" },
  { value: "not_entered", label: "Never entered" }
];

export default function TradeDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const tradeId = Number(id);
  const [trade, setTrade] = useState<Trade | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [editing, setEditing] = useState(false);
  const [status, setStatus] = useState<TradeStatus>("active");
  const [outcome, setOutcome] = useState<TradeOutcome | undefined>();
  const [planFollowed, setPlanFollowed] = useState<PlanAdherence | undefined>();
  const [entryQuality, setEntryQuality] = useState<EntryQuality | undefined>();
  const [emotion, setEmotion] = useState<TradeEmotion | undefined>();
  const [exitReason, setExitReason] = useState<ExitReason | undefined>();
  const [lesson, setLesson] = useState("");

  useEffect(() => {
    loadTrade();
  }, [tradeId]);

  const hydrateForm = (data: Trade) => {
    setStatus(data.status);
    setOutcome(data.outcome ?? data.result);
    setPlanFollowed(data.plan_followed);
    setEntryQuality(data.entry_quality);
    setEmotion(data.emotion);
    setExitReason(data.exit_reason);
    setLesson(data.lesson ?? "");
  };

  const loadTrade = async () => {
    try {
      const data = await tradeService.getTradeById(tradeId);
      setTrade(data);
      if (data) hydrateForm(data);
    } catch {
      Alert.alert("Unable to load", "This journal entry could not be opened.");
    } finally {
      setLoading(false);
    }
  };

  const saveReview = async () => {
    if (status === "completed" && !outcome) {
      Alert.alert("Outcome required", "Choose profit, loss, or breakeven before closing the trade.");
      return;
    }
    setSaving(true);
    try {
      await tradeService.updateTradeJournal(tradeId, {
        status,
        outcome: status === "completed" ? outcome : undefined,
        planFollowed,
        entryQuality,
        emotion,
        exitReason,
        lesson
      });
      await loadTrade();
      setEditing(false);
      Alert.alert("Journal updated", "Your structured trade review has been saved.");
    } catch {
      Alert.alert("Unable to save", "The journal update could not be saved.");
    } finally {
      setSaving(false);
    }
  };

  const confirmDelete = () => {
    Alert.alert(
      "Delete journal entry?",
      "This permanently removes the saved trade plan and its review.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: async () => {
            try {
              await tradeService.deleteTrade(tradeId);
              router.replace("/journal");
            } catch {
              Alert.alert("Unable to delete", "The journal entry could not be deleted.");
            }
          }
        }
      ]
    );
  };

  if (loading) {
    return <View style={styles.center}><ActivityIndicator color="#0066CC" /></View>;
  }
  if (!trade) {
    return (
      <View style={styles.center}>
        <MaterialIcons name="search-off" size={34} color="#8794A0" />
        <Text style={styles.emptyText}>Trade journal entry not found.</Text>
      </View>
    );
  }

  return (
    <SafeAreaView style={styles.safeArea} edges={["top"]}>
      <ScrollView style={styles.container} contentContainerStyle={styles.content}>
        <View style={styles.header}>
          <TouchableOpacity style={styles.iconButton} onPress={() => router.back()}>
            <MaterialIcons name="arrow-back" size={22} color="#17212B" />
          </TouchableOpacity>
          <View style={styles.headerCopy}>
            <Text style={styles.headerTitle}>Trade journal</Text>
            <Text style={styles.headerSubtitle}>Structured review</Text>
          </View>
          <TouchableOpacity
            style={editing ? styles.cancelButton : styles.editButton}
            onPress={() => {
              if (editing) {
                hydrateForm(trade);
                setEditing(false);
              } else {
                setEditing(true);
              }
            }}
          >
            <MaterialIcons
              name={editing ? "close" : "edit"}
              size={20}
              color={editing ? "#526474" : "#0066CC"}
            />
          </TouchableOpacity>
        </View>

        <View style={styles.tradeCard}>
          <View style={styles.tradeHeading}>
            <View>
              <Text style={styles.symbol}>{trade.symbol}</Text>
              <Text style={styles.tradeMeta}>{trade.interval.toUpperCase()} · {formatDate(trade.entry_date)}</Text>
            </View>
            <View style={[styles.directionPill, trade.direction === "LONG" ? styles.longPill : styles.shortPill]}>
              <Text style={[styles.directionText, trade.direction === "LONG" ? styles.longText : styles.shortText]}>
                {trade.direction}
              </Text>
            </View>
          </View>
          <View style={styles.levelGrid}>
            <Level label="Entry" value={formatPrice(trade.entry_price)} />
            <Level label="Stop loss" value={formatPrice(trade.sl)} />
            <Level label="TP1" value={formatPrice(trade.tp1)} />
            <Level label="TP2" value={formatPrice(trade.tp2)} />
          </View>
          {trade.notes ? (
            <View style={styles.setupNote}>
              <Text style={styles.setupNoteLabel}>ORIGINAL SETUP</Text>
              <Text style={styles.setupNoteText}>{trade.notes}</Text>
            </View>
          ) : null}
        </View>

        {editing ? (
          <>
            <View style={styles.guidanceCard}>
              <MaterialIcons name="fact-check" size={22} color="#0066CC" />
              <View style={styles.guidanceCopy}>
                <Text style={styles.guidanceTitle}>Editing journal review</Text>
                <Text style={styles.guidanceText}>Choose the closest answer. Record one lesson, not a running diary.</Text>
              </View>
            </View>

            <Question title="What is the trade status?" required>
              <ChoiceGroup value={status} options={STATUS_OPTIONS} onChange={setStatus} />
            </Question>

            {status === "completed" ? (
              <Question title="What was the outcome?" required>
                <ChoiceGroup value={outcome} options={OUTCOME_OPTIONS} onChange={setOutcome} />
              </Question>
            ) : null}

            <Question title="Did you follow the original plan?">
              <ChoiceGroup value={planFollowed} options={PLAN_OPTIONS} onChange={setPlanFollowed} />
            </Question>

            <Question title="How was your entry timing?">
              <ChoiceGroup value={entryQuality} options={ENTRY_OPTIONS} onChange={setEntryQuality} />
            </Question>

            <Question title="What best describes your mindset?">
              <ChoiceGroup value={emotion} options={EMOTION_OPTIONS} onChange={setEmotion} />
            </Question>

            <Question title="Why did the trade end or get skipped?">
              <ChoiceGroup value={exitReason} options={EXIT_OPTIONS} onChange={setExitReason} />
            </Question>

            <View style={styles.questionCard}>
              <View style={styles.questionHeader}>
                <Text style={styles.questionTitle}>What is the one lesson?</Text>
                <Text style={styles.characterCount}>{lesson.length}/180</Text>
              </View>
              <Text style={styles.questionHint}>One specific sentence you can apply to the next trade.</Text>
              <TextInput
                style={styles.lessonInput}
                value={lesson}
                onChangeText={setLesson}
                maxLength={180}
                multiline
                placeholder="Example: Wait for the 15m candle to close before entering."
                placeholderTextColor="#A0AAB3"
              />
            </View>

            <TouchableOpacity
              style={[styles.saveButton, saving && styles.disabledButton]}
              disabled={saving}
              onPress={saveReview}
            >
              {saving ? <ActivityIndicator color="#fff" /> : <MaterialIcons name="save" size={20} color="#fff" />}
              <Text style={styles.saveButtonText}>{saving ? "Saving review" : "Save journal review"}</Text>
            </TouchableOpacity>

            <TouchableOpacity style={styles.deleteAction} onPress={confirmDelete}>
              <MaterialIcons name="delete-outline" size={19} color="#B53D3D" />
              <Text style={styles.deleteActionText}>Delete journal entry</Text>
            </TouchableOpacity>
          </>
        ) : (
          <View style={styles.reviewCard}>
            <View style={styles.reviewHeader}>
              <View>
                <Text style={styles.reviewEyebrow}>JOURNAL REVIEW</Text>
                <Text style={styles.reviewTitle}>
                  {hasReview(trade) ? "Review summary" : "No review added yet"}
                </Text>
              </View>
              <TouchableOpacity style={styles.inlineEditButton} onPress={() => setEditing(true)}>
                <MaterialIcons name="edit" size={17} color="#0066CC" />
                <Text style={styles.inlineEditText}>{hasReview(trade) ? "Edit" : "Add review"}</Text>
              </TouchableOpacity>
            </View>
            {hasReview(trade) ? (
              <>
                <ReviewRow label="Status" value={choiceLabel(STATUS_OPTIONS, trade.status)} />
                <ReviewRow label="Outcome" value={choiceLabel(OUTCOME_OPTIONS, trade.outcome ?? trade.result)} />
                <ReviewRow label="Plan followed" value={choiceLabel(PLAN_OPTIONS, trade.plan_followed)} />
                <ReviewRow label="Entry timing" value={choiceLabel(ENTRY_OPTIONS, trade.entry_quality)} />
                <ReviewRow label="Mindset" value={choiceLabel(EMOTION_OPTIONS, trade.emotion)} />
                <ReviewRow label="Exit reason" value={choiceLabel(EXIT_OPTIONS, trade.exit_reason)} />
                <View style={styles.lessonSummary}>
                  <Text style={styles.reviewLabel}>ONE LESSON</Text>
                  <Text style={styles.lessonSummaryText}>{trade.lesson || "No lesson recorded."}</Text>
                </View>
              </>
            ) : (
              <View style={styles.emptyReview}>
                <MaterialIcons name="rate-review" size={28} color="#8794A0" />
                <Text style={styles.emptyReviewText}>
                  Use the pencil to record execution quality, outcome, mindset, and one useful lesson.
                </Text>
              </View>
            )}
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

function Question({ title, required, children }: { title: string; required?: boolean; children: React.ReactNode }) {
  return (
    <View style={styles.questionCard}>
      <Text style={styles.questionTitle}>{title}{required ? " *" : ""}</Text>
      {children}
    </View>
  );
}

function ChoiceGroup<T extends string>({
  value,
  options,
  onChange
}: {
  value: T | undefined;
  options: Choice<T>[];
  onChange: (value: T) => void;
}) {
  return (
    <View style={styles.choices}>
      {options.map(option => {
        const active = option.value === value;
        return (
          <TouchableOpacity
            key={option.value}
            style={[styles.choice, active && styles.activeChoice]}
            onPress={() => onChange(option.value)}
          >
            {option.icon ? (
              <MaterialIcons name={option.icon} size={16} color={active ? "#0066CC" : "#71808E"} />
            ) : null}
            <Text style={[styles.choiceText, active && styles.activeChoiceText]}>{option.label}</Text>
          </TouchableOpacity>
        );
      })}
    </View>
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

function ReviewRow({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.reviewRow}>
      <Text style={styles.reviewLabel}>{label}</Text>
      <Text style={styles.reviewValue}>{value}</Text>
    </View>
  );
}

function choiceLabel<T extends string>(options: Choice<T>[], value?: string): string {
  if (!value) return "Not recorded";
  return options.find(option => option.value === value)?.label ?? "Not recorded";
}

function hasReview(trade: Trade): boolean {
  return Boolean(
    trade.outcome
    || trade.result
    || trade.plan_followed
    || trade.entry_quality
    || trade.emotion
    || trade.exit_reason
    || trade.lesson
    || trade.status !== "active"
  );
}

function formatPrice(value?: number) {
  if (value === undefined || value === null) return "—";
  return `$${value.toLocaleString(undefined, { maximumFractionDigits: 6 })}`;
}

function formatDate(value: string) {
  return new Date(value).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: "#F3F6F8" },
  container: { flex: 1, backgroundColor: "#F3F6F8" },
  content: { padding: 16, paddingBottom: 38 },
  center: { flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: "#F3F6F8" },
  emptyText: { fontSize: 13, color: "#71808E", marginTop: 10 },
  header: { flexDirection: "row", alignItems: "center", marginBottom: 16 },
  iconButton: { width: 42, height: 42, borderRadius: 21, backgroundColor: "#fff", alignItems: "center", justifyContent: "center" },
  editButton: { width: 42, height: 42, borderRadius: 21, backgroundColor: "#EAF4FC", alignItems: "center", justifyContent: "center" },
  cancelButton: { width: 42, height: 42, borderRadius: 21, backgroundColor: "#E9EDF1", alignItems: "center", justifyContent: "center" },
  headerCopy: { flex: 1, marginLeft: 12 },
  headerTitle: { fontSize: 20, color: "#17212B", fontWeight: "900" },
  headerSubtitle: { fontSize: 10, color: "#71808E", marginTop: 2, textTransform: "uppercase", letterSpacing: 0.8 },
  tradeCard: { backgroundColor: "#fff", borderRadius: 17, padding: 17, marginBottom: 12 },
  tradeHeading: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  symbol: { fontSize: 24, color: "#17212B", fontWeight: "900" },
  tradeMeta: { fontSize: 10, color: "#71808E", fontWeight: "700", marginTop: 4 },
  directionPill: { borderRadius: 16, paddingHorizontal: 12, paddingVertical: 7 },
  longPill: { backgroundColor: "#DDF4E7" },
  shortPill: { backgroundColor: "#FBE2E2" },
  directionText: { fontSize: 10, fontWeight: "900" },
  longText: { color: "#167A4B" },
  shortText: { color: "#B53D3D" },
  levelGrid: { flexDirection: "row", flexWrap: "wrap", marginTop: 17, borderTopWidth: StyleSheet.hairlineWidth, borderColor: "#E3E8EC", paddingTop: 13 },
  level: { width: "50%", marginBottom: 12 },
  levelLabel: { fontSize: 9, color: "#8794A0", textTransform: "uppercase", fontWeight: "800" },
  levelValue: { fontSize: 12, color: "#263746", fontWeight: "800", marginTop: 4 },
  setupNote: { backgroundColor: "#F5F7F9", borderRadius: 10, padding: 12, marginTop: 2 },
  setupNoteLabel: { fontSize: 9, color: "#71808E", fontWeight: "900", letterSpacing: 0.6 },
  setupNoteText: { fontSize: 11, lineHeight: 17, color: "#526474", marginTop: 4 },
  guidanceCard: { flexDirection: "row", backgroundColor: "#EAF4FC", borderRadius: 14, padding: 14, marginBottom: 12 },
  guidanceCopy: { flex: 1, marginLeft: 10 },
  guidanceTitle: { fontSize: 12, color: "#0B5FA5", fontWeight: "900" },
  guidanceText: { fontSize: 11, lineHeight: 17, color: "#526474", marginTop: 3 },
  reviewCard: { backgroundColor: "#fff", borderRadius: 15, padding: 16 },
  reviewHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 7 },
  reviewEyebrow: { fontSize: 9, color: "#71808E", fontWeight: "900", letterSpacing: 0.7 },
  reviewTitle: { fontSize: 16, color: "#263746", fontWeight: "900", marginTop: 3 },
  inlineEditButton: { flexDirection: "row", alignItems: "center", backgroundColor: "#EAF4FC", borderRadius: 17, paddingHorizontal: 11, paddingVertical: 8 },
  inlineEditText: { fontSize: 11, color: "#0066CC", fontWeight: "900", marginLeft: 5 },
  reviewRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingVertical: 12, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: "#E3E8EC" },
  reviewLabel: { fontSize: 10, color: "#8794A0", fontWeight: "800", textTransform: "uppercase" },
  reviewValue: { fontSize: 12, color: "#263746", fontWeight: "800" },
  lessonSummary: { backgroundColor: "#F5F7F9", borderRadius: 10, padding: 12, marginTop: 13 },
  lessonSummaryText: { fontSize: 12, lineHeight: 18, color: "#526474", marginTop: 5 },
  emptyReview: { alignItems: "center", paddingVertical: 24, paddingHorizontal: 12 },
  emptyReviewText: { fontSize: 12, lineHeight: 18, color: "#71808E", textAlign: "center", marginTop: 8 },
  questionCard: { backgroundColor: "#fff", borderRadius: 15, padding: 16, marginBottom: 11 },
  questionHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  questionTitle: { fontSize: 14, color: "#263746", fontWeight: "900" },
  questionHint: { fontSize: 11, lineHeight: 16, color: "#8794A0", marginTop: 4 },
  choices: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 12 },
  choice: { flexDirection: "row", alignItems: "center", gap: 5, borderWidth: 1, borderColor: "#DDE4EA", borderRadius: 18, paddingHorizontal: 12, paddingVertical: 9 },
  activeChoice: { borderColor: "#78B5E8", backgroundColor: "#EAF4FC" },
  choiceText: { fontSize: 11, color: "#526474", fontWeight: "700" },
  activeChoiceText: { color: "#0066CC", fontWeight: "900" },
  characterCount: { fontSize: 10, color: "#8794A0", fontWeight: "700" },
  lessonInput: { minHeight: 88, marginTop: 12, borderWidth: 1, borderColor: "#DDE4EA", borderRadius: 11, padding: 12, color: "#263746", fontSize: 12, lineHeight: 18, textAlignVertical: "top" },
  saveButton: { flexDirection: "row", alignItems: "center", justifyContent: "center", backgroundColor: "#0066CC", borderRadius: 12, padding: 15, marginTop: 5 },
  saveButtonText: { color: "#fff", fontSize: 14, fontWeight: "900", marginLeft: 8 },
  deleteAction: { flexDirection: "row", alignItems: "center", justifyContent: "center", padding: 14, marginTop: 7 },
  deleteActionText: { color: "#B53D3D", fontSize: 12, fontWeight: "800", marginLeft: 7 },
  disabledButton: { opacity: 0.65 }
});
