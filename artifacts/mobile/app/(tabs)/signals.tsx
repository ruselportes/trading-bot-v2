import React, { useState } from "react";
import {
  FlatList,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { SignalBadge } from "@/components/SignalBadge";
import { Action, Signal, useBot } from "@/context/BotContext";
import { useColors } from "@/hooks/useColors";

const FILTERS: (Action | "ALL")[] = ["ALL", "BUY", "SELL", "WATCH"];

const CONFIDENCE_LABELS: Record<string, string> = {
  ORDER_BLOCK: "Order Block",
  FAIR_VALUE_GAP: "Fair Value Gap",
  BOS: "Break of Structure",
  CHOCH: "Change of Character",
  LIQUIDITY_SWEEP: "Liquidity Sweep",
};

function timeAgo(ts: number): string {
  const d = Math.floor((Date.now() - ts) / 1000);
  if (d < 60) return `${d}s ago`;
  if (d < 3600) return `${Math.floor(d / 60)}m ago`;
  return `${Math.floor(d / 3600)}h ago`;
}

function formatPrice(price: number, pair: string): string {
  if (pair === "XRP/USDT" || pair === "DOGE/USDT") return price.toFixed(4);
  if (price < 10) return price.toFixed(4);
  if (price < 1000) return price.toFixed(2);
  return price.toLocaleString("en-US", { maximumFractionDigits: 2 });
}

function SignalCard({ signal }: { signal: Signal }) {
  const colors = useColors();
  const actionColor =
    signal.action === "BUY" ? colors.green : signal.action === "SELL" ? colors.red : colors.mutedForeground;

  return (
    <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
      <View style={styles.cardTop}>
        <SignalBadge type={signal.type} />
        <View
          style={[
            styles.actionPill,
            {
              backgroundColor:
                signal.action === "BUY"
                  ? colors.green + "22"
                  : signal.action === "SELL"
                  ? colors.red + "22"
                  : colors.muted,
            },
          ]}
        >
          <Text style={[styles.actionText, { color: actionColor }]}>{signal.action}</Text>
        </View>
      </View>

      <Text style={[styles.typeName, { color: colors.foreground }]}>
        {CONFIDENCE_LABELS[signal.type]}
      </Text>
      <Text style={[styles.description, { color: colors.mutedForeground }]}>
        {signal.description}
      </Text>

      <View style={styles.cardBottom}>
        <View style={styles.dirRow}>
          <View
            style={[
              styles.dirDot,
              { backgroundColor: signal.direction === "bullish" ? colors.green : colors.red },
            ]}
          />
          <Text style={[styles.dirLabel, { color: signal.direction === "bullish" ? colors.green : colors.red }]}>
            {signal.direction === "bullish" ? "Bullish" : "Bearish"}
          </Text>
          <Text style={[styles.priceLvl, { color: colors.mutedForeground }]}>
            @ ${formatPrice(signal.price, signal.pair || "BTC/USDT")}
          </Text>
        </View>
        <View style={styles.confRow}>
          <Text style={[styles.confLabel, { color: colors.mutedForeground }]}>{signal.confidence}%</Text>
          <View style={[styles.confBar, { backgroundColor: colors.border }]}>
            <View
              style={[
                styles.confFill,
                {
                  width: `${signal.confidence}%` as any,
                  backgroundColor:
                    signal.confidence >= 80
                      ? colors.green
                      : signal.confidence >= 65
                      ? colors.orange
                      : colors.mutedForeground,
                },
              ]}
            />
          </View>
        </View>
      </View>

      <Text style={[styles.timeText, { color: colors.mutedForeground }]}>
        {timeAgo(signal.timestamp)}
      </Text>
    </View>
  );
}

export default function SignalsScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { signals, isRunning } = useBot();
  const [filter, setFilter] = useState<Action | "ALL">("ALL");

  const filtered = filter === "ALL" ? signals : signals.filter(s => s.action === filter);

  const topPad = Platform.OS === "web" ? 67 : insets.top;
  const botPad = Platform.OS === "web" ? 34 : 0;

  return (
    <View style={[styles.root, { backgroundColor: colors.background }]}>
      <View style={[styles.header, { paddingTop: topPad + 12, borderBottomColor: colors.border }]}>
        <Text style={[styles.title, { color: colors.foreground }]}>Signals</Text>
        <Text style={[styles.subtitle, { color: colors.mutedForeground }]}>
          {signals.length} detected
        </Text>
      </View>

      <View style={[styles.filterRow, { borderBottomColor: colors.border }]}>
        {FILTERS.map(f => (
          <Pressable
            key={f}
            onPress={() => setFilter(f)}
            style={[
              styles.filterBtn,
              { borderColor: filter === f ? colors.primary : "transparent", backgroundColor: filter === f ? colors.primary + "18" : "transparent" },
            ]}
          >
            <Text
              style={[styles.filterText, { color: filter === f ? colors.primary : colors.mutedForeground }]}
            >
              {f}
            </Text>
          </Pressable>
        ))}
      </View>

      <FlatList
        data={filtered}
        keyExtractor={i => i.id}
        renderItem={({ item }) => <SignalCard signal={item} />}
        contentContainerStyle={[styles.list, { paddingBottom: botPad + 100 }]}
        showsVerticalScrollIndicator={false}
        scrollEnabled={!!filtered.length}
        ListEmptyComponent={
          <View style={styles.empty}>
            <Text style={[styles.emptyTitle, { color: colors.foreground }]}>No signals yet</Text>
            <Text style={[styles.emptyText, { color: colors.mutedForeground }]}>
              {isRunning ? "Analyzing market structure..." : "Start the bot to begin scanning"}
            </Text>
          </View>
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  header: { paddingHorizontal: 16, paddingBottom: 12, borderBottomWidth: 1 },
  title: { fontSize: 24, fontFamily: "Inter_700Bold" },
  subtitle: { fontSize: 13, fontFamily: "Inter_400Regular", marginTop: 2 },
  filterRow: {
    flexDirection: "row",
    paddingHorizontal: 12,
    paddingVertical: 8,
    gap: 6,
    borderBottomWidth: 1,
  },
  filterBtn: {
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 20,
    borderWidth: 1,
  },
  filterText: { fontSize: 13, fontFamily: "Inter_600SemiBold" },
  list: { padding: 12, gap: 10 },
  card: {
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    gap: 6,
    marginBottom: 10,
  },
  cardTop: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  actionPill: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8 },
  actionText: { fontSize: 12, fontFamily: "Inter_700Bold" },
  typeName: { fontSize: 15, fontFamily: "Inter_600SemiBold" },
  description: { fontSize: 13, fontFamily: "Inter_400Regular" },
  cardBottom: { gap: 6, marginTop: 2 },
  dirRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  dirDot: { width: 7, height: 7, borderRadius: 4 },
  dirLabel: { fontSize: 12, fontFamily: "Inter_600SemiBold" },
  priceLvl: { fontSize: 12, fontFamily: "Inter_400Regular" },
  confRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  confLabel: { fontSize: 11, fontFamily: "Inter_500Medium", width: 32 },
  confBar: { flex: 1, height: 4, borderRadius: 2, overflow: "hidden" },
  confFill: { height: 4, borderRadius: 2 },
  timeText: { fontSize: 11, fontFamily: "Inter_400Regular" },
  empty: { flex: 1, alignItems: "center", justifyContent: "center", paddingTop: 80, gap: 8 },
  emptyTitle: { fontSize: 17, fontFamily: "Inter_600SemiBold" },
  emptyText: { fontSize: 14, fontFamily: "Inter_400Regular", textAlign: "center", paddingHorizontal: 40 },
});
