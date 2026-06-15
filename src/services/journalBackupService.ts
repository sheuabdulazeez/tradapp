import * as DocumentPicker from "expo-document-picker";
import * as FileSystem from "expo-file-system";
import * as Sharing from "expo-sharing";
import { Platform } from "react-native";
import {
  PortableTrade,
  Trade,
  TradeImportResult,
  tradeService
} from "../database/tradeService";

const BACKUP_TYPE = "tradapp-journal-backup";
const BACKUP_VERSION = 1;

interface JournalBackup {
  type: typeof BACKUP_TYPE;
  version: typeof BACKUP_VERSION;
  exportedAt: string;
  tradeCount: number;
  trades: PortableTrade[];
}

export interface ExportResult {
  count: number;
  fileName: string;
}

export const journalBackupService = {
  async exportJournal(): Promise<ExportResult> {
    const trades = await tradeService.getTrades();
    const portableTrades = trades.map(toPortableTrade);
    const backup: JournalBackup = {
      type: BACKUP_TYPE,
      version: BACKUP_VERSION,
      exportedAt: new Date().toISOString(),
      tradeCount: portableTrades.length,
      trades: portableTrades
    };
    const fileName = `tradapp-journal-${dateStamp(new Date())}.json`;
    const contents = JSON.stringify(backup, null, 2);

    if (Platform.OS === "web") {
      downloadWebBackup(fileName, contents);
      return { count: portableTrades.length, fileName };
    }

    if (!FileSystem.cacheDirectory) {
      throw new Error("Temporary file storage is unavailable");
    }
    if (!(await Sharing.isAvailableAsync())) {
      throw new Error("File sharing is unavailable on this device");
    }

    const uri = `${FileSystem.cacheDirectory}${fileName}`;
    await FileSystem.writeAsStringAsync(uri, contents);
    await Sharing.shareAsync(uri, {
      dialogTitle: "Export TradApp journal",
      mimeType: "application/json",
      UTI: "public.json"
    });
    return { count: portableTrades.length, fileName };
  },

  async importJournal(): Promise<TradeImportResult | null> {
    const selection = await DocumentPicker.getDocumentAsync({
      type: ["application/json", "text/json", "text/plain"],
      copyToCacheDirectory: true,
      multiple: false
    });
    if (selection.canceled) return null;

    const asset = selection.assets[0];
    if (asset.size !== undefined && asset.size > 5_000_000) {
      throw new Error("Backup file is larger than the 5 MB limit");
    }

    const contents = asset.file
      ? await asset.file.text()
      : await FileSystem.readAsStringAsync(asset.uri);
    const trades = parseBackup(contents);
    return tradeService.importTrades(trades);
  }
};

function parseBackup(contents: string): PortableTrade[] {
  let parsed: unknown;
  try {
    parsed = JSON.parse(contents);
  } catch {
    throw new Error("The selected file is not valid JSON");
  }

  if (!isRecord(parsed)
    || parsed.type !== BACKUP_TYPE
    || parsed.version !== BACKUP_VERSION
    || !Array.isArray(parsed.trades)) {
    throw new Error("This is not a supported TradApp journal backup");
  }
  if (parsed.trades.length > 10_000) {
    throw new Error("Backup contains too many journal entries");
  }

  return parsed.trades.map((trade, index) => validateTrade(trade, index));
}

function validateTrade(value: unknown, index: number): PortableTrade {
  if (!isRecord(value)) throw invalidTrade(index);
  const status = stringEnum(value.status, ["active", "completed", "ignored"]);
  const outcome = optionalEnum(value.outcome, ["profit", "loss", "breakeven"]);
  const result = optionalEnum(value.result, ["profit", "loss"]);
  const direction = stringEnum(value.direction, ["LONG", "SHORT"]);
  const symbol = requiredString(value.symbol, 30).toUpperCase();
  const interval = requiredString(value.interval, 10);
  const entryDate = validDate(value.entry_date);
  const entryPrice = positiveNumber(value.entry_price);

  if (!status || !direction || !entryDate || entryPrice === null || !/^[A-Z0-9]+$/.test(symbol)) {
    throw invalidTrade(index);
  }

  return {
    symbol,
    interval,
    direction,
    entry_price: entryPrice,
    tp1: optionalNumber(value.tp1),
    tp2: optionalNumber(value.tp2),
    sl: optionalNumber(value.sl),
    status,
    result,
    outcome,
    entry_date: entryDate,
    exit_date: optionalDate(value.exit_date),
    notes: optionalString(value.notes, 1000),
    plan_followed: optionalEnum(value.plan_followed, ["yes", "partly", "no"]),
    entry_quality: optionalEnum(value.entry_quality, ["early", "on_plan", "late"]),
    emotion: optionalEnum(value.emotion, ["calm", "fomo", "fear", "revenge"]),
    exit_reason: optionalEnum(value.exit_reason, ["take_profit", "stop_loss", "manual", "invalidation", "not_entered"]),
    lesson: optionalString(value.lesson, 180),
    created_at: optionalDate(value.created_at),
    updated_at: optionalDate(value.updated_at)
  };
}

function toPortableTrade(trade: Trade): PortableTrade {
  return {
    symbol: trade.symbol,
    interval: trade.interval,
    direction: trade.direction,
    entry_price: trade.entry_price,
    tp1: trade.tp1,
    tp2: trade.tp2,
    sl: trade.sl,
    status: trade.status,
    result: trade.result,
    outcome: trade.outcome,
    entry_date: trade.entry_date,
    exit_date: trade.exit_date,
    notes: trade.notes,
    plan_followed: trade.plan_followed,
    entry_quality: trade.entry_quality,
    emotion: trade.emotion,
    exit_reason: trade.exit_reason,
    lesson: trade.lesson,
    created_at: trade.created_at,
    updated_at: trade.updated_at
  };
}

function downloadWebBackup(fileName: string, contents: string) {
  if (typeof document === "undefined" || typeof URL === "undefined") {
    throw new Error("Browser downloads are unavailable");
  }
  const url = URL.createObjectURL(new Blob([contents], { type: "application/json" }));
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = fileName;
  anchor.click();
  URL.revokeObjectURL(url);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function requiredString(value: unknown, maxLength: number): string {
  if (typeof value !== "string" || value.trim().length === 0 || value.length > maxLength) return "";
  return value.trim();
}

function optionalString(value: unknown, maxLength: number): string | undefined {
  if (value === null || value === undefined || value === "") return undefined;
  if (typeof value !== "string" || value.length > maxLength) throw new Error("Backup contains invalid text");
  return value;
}

function stringEnum<T extends string>(value: unknown, values: readonly T[]): T | undefined {
  return typeof value === "string" && values.includes(value as T) ? value as T : undefined;
}

function optionalEnum<T extends string>(value: unknown, values: readonly T[]): T | undefined {
  if (value === null || value === undefined || value === "") return undefined;
  const parsed = stringEnum(value, values);
  if (!parsed) throw new Error("Backup contains an unsupported journal option");
  return parsed;
}

function positiveNumber(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) && value > 0 ? value : null;
}

function optionalNumber(value: unknown): number | undefined {
  if (value === null || value === undefined) return undefined;
  if (typeof value !== "number" || !Number.isFinite(value)) throw new Error("Backup contains an invalid price");
  return value;
}

function validDate(value: unknown): string | null {
  return typeof value === "string" && !Number.isNaN(Date.parse(value)) ? value : null;
}

function optionalDate(value: unknown): string | undefined {
  if (value === null || value === undefined || value === "") return undefined;
  const parsed = validDate(value);
  if (!parsed) throw new Error("Backup contains an invalid date");
  return parsed;
}

function invalidTrade(index: number): Error {
  return new Error(`Journal entry ${index + 1} is invalid`);
}

function dateStamp(date: Date): string {
  return date.toISOString().slice(0, 10);
}
