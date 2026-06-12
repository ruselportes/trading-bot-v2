import { Feather } from "@expo/vector-icons";
import React, { useState } from "react";
import {
  Alert,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useBot } from "@/context/BotContext";
import { useColors } from "@/hooks/useColors";

const PAIRS = ["BTC/USDT", "ETH/USDT", "SOL/USDT", "BNB/USDT", "XRP/USDT", "DOGE/USDT"];
const TIMEFRAMES = ["1m", "3m", "5m", "15m", "1h", "4h"];
const RISK_LEVELS = [0.5, 1, 1.5, 2, 3, 5];
const TP_MULTIPLIERS = [1.5, 2, 2.5, 3, 4];
const MAX_TRADES_OPTIONS = [1, 2, 3, 5];

function SectionTitle({ title }: { title: string }) {
  const colors = useColors();
  return (
    <Text style={[styles.sectionTitle, { color: colors.mutedForeground }]}>{title}</Text>
  );
}

function ChipSelector<T extends string | number>({
  options,
  value,
  onChange,
  format,
}: {
  options: T[];
  value: T;
  onChange: (v: T) => void;
  format?: (v: T) => string;
}) {
  const colors = useColors();
  return (
    <View style={styles.chipRow}>
      {options.map(opt => {
        const active = opt === value;
        return (
          <Pressable
            key={String(opt)}
            onPress={() => onChange(opt)}
            style={[
              styles.chip,
              {
                backgroundColor: active ? colors.primary : colors.card,
                borderColor: active ? colors.primary : colors.border,
              },
            ]}
          >
            <Text style={[styles.chipText, { color: active ? colors.primaryForeground : colors.mutedForeground }]}>
              {format ? format(opt) : String(opt)}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

function InfoRow({ label, value }: { label: string; value: string }) {
  const colors = useColors();
  return (
    <View style={[styles.infoRow, { borderBottomColor: colors.border }]}>
      <Text style={[styles.infoLabel, { color: colors.mutedForeground }]}>{label}</Text>
      <Text style={[styles.infoValue, { color: colors.foreground }]}>{value}</Text>
    </View>
  );
}

export default function SettingsScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { settings, updateSettings, clearHistory, isRunning } = useBot();
  const [balanceInput, setBalanceInput] = useState(String(settings.accountBalance));
  const [balanceEditing, setBalanceEditing] = useState(false);

  const commitBalance = () => {
    const val = parseFloat(balanceInput.replace(/,/g, ""));
    if (!isNaN(val) && val >= 100) {
      updateSettings({ accountBalance: val });
    } else {
      setBalanceInput(String(settings.accountBalance));
    }
    setBalanceEditing(false);
  };

  const topPad = Platform.OS === "web" ? 67 : insets.top;
  const botPad = Platform.OS === "web" ? 34 : 0;

  const handleClear = () => {
    Alert.alert("Clear History", "This will delete all signals and trade history.", [
      { text: "Cancel", style: "cancel" },
      { text: "Clear", style: "destructive", onPress: clearHistory },
    ]);
  };

  return (
    <View style={[styles.root, { backgroundColor: colors.background }]}>
      <View style={[styles.header, { paddingTop: topPad + 12, borderBottomColor: colors.border }]}>
        <Text style={[styles.title, { color: colors.foreground }]}>Settings</Text>
        {isRunning && (
          <View style={[styles.runningBadge, { backgroundColor: colors.primary + "22" }]}>
            <Text style={[styles.runningText, { color: colors.primary }]}>Bot Running</Text>
          </View>
        )}
      </View>

      <ScrollView
        contentContainerStyle={[styles.scroll, { paddingBottom: botPad + 100 }]}
        showsVerticalScrollIndicator={false}
      >
        {/* Trading Pair */}
        <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <SectionTitle title="TRADING PAIR" />
          <ChipSelector
            options={PAIRS}
            value={settings.selectedPair}
            onChange={p => updateSettings({ selectedPair: p })}
          />
        </View>

        {/* Timeframe */}
        <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <SectionTitle title="TIMEFRAME" />
          <ChipSelector
            options={TIMEFRAMES}
            value={settings.timeframe}
            onChange={t => updateSettings({ timeframe: t })}
          />
        </View>

        {/* Risk Management */}
        <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <SectionTitle title="RISK PER TRADE" />
          <ChipSelector
            options={RISK_LEVELS}
            value={settings.riskPercent}
            onChange={r => updateSettings({ riskPercent: r as number })}
            format={v => `${v}%`}
          />
          <Text style={[styles.hint, { color: colors.mutedForeground }]}>
            ${((settings.accountBalance * settings.riskPercent) / 100).toFixed(2)} at risk per trade
          </Text>
        </View>

        {/* TP Multiplier */}
        <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <SectionTitle title="TP MULTIPLIER (RR RATIO)" />
          <ChipSelector
            options={TP_MULTIPLIERS}
            value={settings.tpMultiplier}
            onChange={m => updateSettings({ tpMultiplier: m as number })}
            format={v => `${v}R`}
          />
          <Text style={[styles.hint, { color: colors.mutedForeground }]}>
            Risk/reward ratio · higher = bigger wins, fewer hits
          </Text>
        </View>

        {/* Max Open Trades */}
        <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <SectionTitle title="MAX OPEN TRADES" />
          <ChipSelector
            options={MAX_TRADES_OPTIONS}
            value={settings.maxOpenTrades}
            onChange={m => updateSettings({ maxOpenTrades: m as number })}
          />
        </View>

        {/* Strategy Info */}
        <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <SectionTitle title="SMC STRATEGY OVERVIEW" />
          {[
            { label: "Order Block (OB)", value: "Institutional demand/supply zones" },
            { label: "Fair Value Gap (FVG)", value: "Price imbalance areas to fill" },
            { label: "Break of Structure (BOS)", value: "Trend continuation confirmation" },
            { label: "Change of Character (CHoCH)", value: "Trend reversal signal" },
            { label: "Liquidity Sweep", value: "Stop-hunt reversal entries" },
          ].map(item => (
            <InfoRow key={item.label} label={item.label} value={item.value} />
          ))}
        </View>

        {/* Account */}
        <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <SectionTitle title="SIMULATED ACCOUNT" />

          {/* Editable balance row */}
          <View style={[styles.balanceRow, { borderBottomColor: colors.border }]}>
            <Text style={[styles.infoLabel, { color: colors.mutedForeground }]}>Starting Balance</Text>
            <Pressable
              onPress={() => setBalanceEditing(true)}
              style={styles.balanceRight}
            >
              {balanceEditing ? (
                <TextInput
                  value={balanceInput}
                  onChangeText={setBalanceInput}
                  onBlur={commitBalance}
                  onSubmitEditing={commitBalance}
                  keyboardType="numeric"
                  autoFocus
                  style={[styles.balanceInput, { color: colors.primary, borderBottomColor: colors.primary }]}
                />
              ) : (
                <View style={styles.balanceDisplay}>
                  <Text style={[styles.infoValue, { color: colors.foreground }]}>
                    ${settings.accountBalance.toLocaleString()}
                  </Text>
                  <Feather name="edit-2" size={12} color={colors.mutedForeground} style={{ marginLeft: 6 }} />
                </View>
              )}
            </Pressable>
          </View>

          <InfoRow label="Mode" value="Paper Trading" />
          <InfoRow label="Exchange" value="Simulated" />
          <Text style={[styles.disclaimer, { color: colors.mutedForeground }]}>
            This is a simulated trading environment. No real funds are used.
          </Text>
        </View>

        {/* Danger Zone */}
        <Pressable
          onPress={handleClear}
          style={({ pressed }) => [
            styles.clearBtn,
            { backgroundColor: colors.red + "18", borderColor: colors.red, opacity: pressed ? 0.7 : 1 },
          ]}
        >
          <Feather name="trash-2" size={16} color={colors.red} />
          <Text style={[styles.clearText, { color: colors.red }]}>Clear All History</Text>
        </Pressable>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingBottom: 12,
    borderBottomWidth: 1,
  },
  title: { fontSize: 24, fontFamily: "Inter_700Bold" },
  runningBadge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8 },
  runningText: { fontSize: 12, fontFamily: "Inter_600SemiBold" },
  scroll: { padding: 16, gap: 12 },
  card: { borderRadius: 16, padding: 16, borderWidth: 1, gap: 10 },
  sectionTitle: {
    fontSize: 11,
    fontFamily: "Inter_600SemiBold",
    letterSpacing: 1,
    textTransform: "uppercase",
  },
  chipRow: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 10, borderWidth: 1 },
  chipText: { fontSize: 13, fontFamily: "Inter_600SemiBold" },
  hint: { fontSize: 12, fontFamily: "Inter_400Regular" },
  infoRow: { flexDirection: "row", justifyContent: "space-between", paddingVertical: 10, borderBottomWidth: 1 },
  infoLabel: { fontSize: 13, fontFamily: "Inter_400Regular", flex: 1 },
  infoValue: { fontSize: 13, fontFamily: "Inter_500Medium", flex: 1, textAlign: "right" },
  disclaimer: { fontSize: 11, fontFamily: "Inter_400Regular", fontStyle: "italic" },
  balanceRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingVertical: 10, borderBottomWidth: 1 },
  balanceRight: { flexDirection: "row", alignItems: "center" },
  balanceDisplay: { flexDirection: "row", alignItems: "center" },
  balanceInput: { fontSize: 13, fontFamily: "Inter_500Medium", textAlign: "right", minWidth: 100, borderBottomWidth: 1, paddingBottom: 2 },
  clearBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    padding: 14,
    borderRadius: 14,
    borderWidth: 1,
  },
  clearText: { fontSize: 15, fontFamily: "Inter_600SemiBold" },
});
