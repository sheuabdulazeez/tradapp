import { MaterialIcons } from "@expo/vector-icons";
import { useFocusEffect } from "expo-router";
import React, { useState } from "react";
import {
  ActivityIndicator,
  Alert,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { tradeService } from "../../src/database/tradeService";
import { journalBackupService } from "../../src/services/journalBackupService";

type PendingAction = "export" | "import" | null;

export default function SettingsScreen() {
  const [tradeCount, setTradeCount] = useState(0);
  const [pendingAction, setPendingAction] = useState<PendingAction>(null);

  useFocusEffect(React.useCallback(() => {
    refreshCount();
  }, []));

  const refreshCount = async () => {
    try {
      setTradeCount((await tradeService.getTrades()).length);
    } catch {
      setTradeCount(0);
    }
  };

  const exportJournal = async () => {
    if (pendingAction) return;
    setPendingAction("export");
    try {
      const result = await journalBackupService.exportJournal();
      Alert.alert(
        "Backup ready",
        `${result.count} journal entr${result.count === 1 ? "y" : "ies"} exported as ${result.fileName}. Keep this file somewhere accessible from your production device.`
      );
    } catch (error) {
      Alert.alert("Export failed", errorMessage(error));
    } finally {
      setPendingAction(null);
    }
  };

  const requestImport = () => {
    if (pendingAction) return;
    Alert.alert(
      "Import journal backup?",
      "Valid entries will be added to this device. Existing matching trades will be skipped and will not be overwritten.",
      [
        { text: "Cancel", style: "cancel" },
        { text: "Choose backup", onPress: importJournal }
      ]
    );
  };

  const importJournal = async () => {
    setPendingAction("import");
    try {
      const result = await journalBackupService.importJournal();
      if (!result) return;
      await refreshCount();
      Alert.alert(
        "Import complete",
        `${result.imported} imported · ${result.skipped} duplicate${result.skipped === 1 ? "" : "s"} skipped.`
      );
    } catch (error) {
      Alert.alert("Import failed", errorMessage(error));
    } finally {
      setPendingAction(null);
    }
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={["top"]}>
      <ScrollView style={styles.container} contentContainerStyle={styles.content}>
        <View style={styles.header}>
          <Text style={styles.eyebrow}>SETTINGS</Text>
          <Text style={styles.title}>Data and preferences</Text>
          <Text style={styles.subtitle}>Keep your trading journal portable between app installations.</Text>
        </View>

        <View style={styles.statusCard}>
          <View style={styles.statusIcon}>
            <MaterialIcons name="menu-book" size={24} color="#0066CC" />
          </View>
          <View style={styles.statusCopy}>
            <Text style={styles.statusTitle}>Journal on this installation</Text>
            <Text style={styles.statusText}>
              {tradeCount} saved trade{tradeCount === 1 ? "" : "s"} ready to back up
            </Text>
          </View>
        </View>

        <Text style={styles.sectionLabel}>JOURNAL BACKUP</Text>
        <View style={styles.sectionCard}>
          <SettingAction
            icon="file-upload"
            iconColor="#0066CC"
            title="Export trade journal"
            description="Create a portable JSON backup containing trade plans and structured reviews."
            loading={pendingAction === "export"}
            disabled={pendingAction !== null}
            onPress={exportJournal}
          />
          <View style={styles.divider} />
          <SettingAction
            icon="file-download"
            iconColor="#7759B5"
            title="Import trade journal"
            description="Restore a TradApp backup. Duplicate entries are skipped automatically."
            loading={pendingAction === "import"}
            disabled={pendingAction !== null}
            onPress={requestImport}
          />
        </View>

        <View style={styles.infoCard}>
          <MaterialIcons name="phone-android" size={22} color="#A26100" />
          <View style={styles.infoCopy}>
            <Text style={styles.infoTitle}>Moving from Expo Go to production</Text>
            <Text style={styles.infoText}>
              Export your journal before changing installations. Save the JSON file to Files, Drive,
              email, or another private location. After installing the production app, open Settings
              and import the backup.
            </Text>
          </View>
        </View>

        <View style={styles.privacyCard}>
          <MaterialIcons name="lock-outline" size={19} color="#526474" />
          <Text style={styles.privacyText}>
            Backups contain journal entries only. API keys, exchange credentials, market candles,
            and application secrets are never exported.
          </Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

function SettingAction({
  icon,
  iconColor,
  title,
  description,
  loading,
  disabled,
  onPress
}: {
  icon: keyof typeof MaterialIcons.glyphMap;
  iconColor: string;
  title: string;
  description: string;
  loading: boolean;
  disabled: boolean;
  onPress: () => void;
}) {
  return (
    <TouchableOpacity
      style={[styles.action, disabled && !loading && styles.disabledAction]}
      disabled={disabled}
      onPress={onPress}
    >
      <View style={[styles.actionIcon, { backgroundColor: `${iconColor}14` }]}>
        {loading
          ? <ActivityIndicator size="small" color={iconColor} />
          : <MaterialIcons name={icon} size={22} color={iconColor} />}
      </View>
      <View style={styles.actionCopy}>
        <Text style={styles.actionTitle}>{title}</Text>
        <Text style={styles.actionDescription}>{description}</Text>
      </View>
      <MaterialIcons name="chevron-right" size={22} color="#8794A0" />
    </TouchableOpacity>
  );
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : "An unexpected error occurred.";
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: "#F3F6F8" },
  container: { flex: 1, backgroundColor: "#F3F6F8" },
  content: { padding: 16, paddingBottom: 36 },
  header: { paddingHorizontal: 2, paddingTop: 5, paddingBottom: 18 },
  eyebrow: { fontSize: 10, color: "#0066CC", fontWeight: "900", letterSpacing: 1 },
  title: { fontSize: 25, lineHeight: 31, color: "#17212B", fontWeight: "900", marginTop: 5 },
  subtitle: { fontSize: 13, lineHeight: 19, color: "#71808E", marginTop: 5 },
  statusCard: { flexDirection: "row", alignItems: "center", backgroundColor: "#fff", borderRadius: 16, padding: 16, marginBottom: 21 },
  statusIcon: { width: 46, height: 46, borderRadius: 23, backgroundColor: "#EAF4FC", alignItems: "center", justifyContent: "center" },
  statusCopy: { flex: 1, marginLeft: 12 },
  statusTitle: { fontSize: 14, color: "#263746", fontWeight: "900" },
  statusText: { fontSize: 11, color: "#71808E", marginTop: 4 },
  sectionLabel: { fontSize: 10, color: "#71808E", fontWeight: "900", letterSpacing: 0.8, marginLeft: 4, marginBottom: 8 },
  sectionCard: { backgroundColor: "#fff", borderRadius: 16, overflow: "hidden" },
  action: { flexDirection: "row", alignItems: "center", padding: 16, minHeight: 92 },
  disabledAction: { opacity: 0.5 },
  actionIcon: { width: 42, height: 42, borderRadius: 21, alignItems: "center", justifyContent: "center" },
  actionCopy: { flex: 1, marginHorizontal: 12 },
  actionTitle: { fontSize: 14, color: "#263746", fontWeight: "900" },
  actionDescription: { fontSize: 11, lineHeight: 17, color: "#71808E", marginTop: 4 },
  divider: { height: StyleSheet.hairlineWidth, backgroundColor: "#E3E8EC", marginLeft: 70 },
  infoCard: { flexDirection: "row", backgroundColor: "#FFF5E4", borderRadius: 15, padding: 15, marginTop: 16 },
  infoCopy: { flex: 1, marginLeft: 10 },
  infoTitle: { fontSize: 12, color: "#7A4B00", fontWeight: "900" },
  infoText: { fontSize: 11, lineHeight: 18, color: "#8B6228", marginTop: 4 },
  privacyCard: { flexDirection: "row", alignItems: "flex-start", padding: 14, marginTop: 5 },
  privacyText: { flex: 1, fontSize: 10, lineHeight: 16, color: "#71808E", marginLeft: 9 }
});
