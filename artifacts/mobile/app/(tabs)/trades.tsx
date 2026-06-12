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
import { Trade, useBot } from "@/context/BotContext";
import { useColors } from "@/hooks/useColors";

type Filter = "ALL" | "OPEN" | "CLOSED";

const SIGNAL_LABELS: Record<string, string> = {
  ORDER_BLOCK: "Order Block",
  FAIR_VALUE_GAP: "Fair Value Gap",
  BOS: "Break of Structure",
  CHOCH: "CHoCH",
  LIQUIDITY_SWEEP: "Liq Sweep",
};

function formatPrice(price: number, pair: string): string {
  if (pair === "XRP/USDT" || pair === "DOGE/USDT") return price.toFixed(4);
  if (price < 10) return price.toFixed(4);
  if (price < 1000) return price.toFixed(2);
  return price.toLocaleString("en-US", { maximumFractionDigits: 2 });
}

function duration(openTime: number, closeTime?: number): string {
  const ms = (closeTime ?? Date.now()) - openTime;
  const s = Math.floor(ms / 1000);
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m`;
  return `${Math.floor(m / 60)}h ${m % 60}m`;
}

function TradeCard({ trade }: { trade: Trade }) {
  const colors = useColors();
  const { currentPrice, settings } = useBot();
  const isOpen = trade.status === "open";
  const isLong = trade.direction === "long";

  const pnl = isOpen
    ? ((isLong ? currentPrice - trade.entryPrice : trade.entryPrice - currentPrice) / trade.entryPrice) * 100
    : trade.pnlPercent ?? 0;
  const isProfit = pnl >= 0;

  const statusColor =
    trade.status === "closed"
      ? colors.green
      : trade.status === "stopped"
      ? colors.red
      : colors.orange;

  const statusLabel =
    trade.status === "closed" ? "TP HIT" : trade.status === "stopped" ? "SL HIT" : "OPEN";

  return (
    <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
      <View style={styles.cardTop}>
        <View style={styles.leftGroup}>
          <View
            style={[styles.dirBadge, { backgroundColor: isLong ? colors.green + "22" : colors.red + "22" }]}
          >
            <Text style={[styles.dirText, { color: isLong ? colors.green : colors.red }]}>
              {isLong ? "LONG" : "SHORT"}
            </Text>
          </View>
          <Text style={[styles.pair, { color: colors.foreground }]}>{trade.pair}</Text>
        </View>
        <View style={[styles.statusBadge, { backgroundColor: statusColor + "22" }]}>
          <Text style={[styles.statusText, { color: statusColor }]}>{statusLabel}</Text>
        </View>
      </View>

      <View style={styles.priceRow}>
        <View style={styles.priceCol}>
          <Text style={[styles.priceLabel, { color: colors.mutedForeground }]}>Entry</Text>
          <Text style={[styles.priceVal, { color: colors.foreground }]}>
            ${formatPrice(trade.entryPrice, trade.pair)}
          </Text>
        </View>
        {(trade.exitPrice != null || isOpen) && (
          <View style={[styles.pnlBlock, { backgroundColor: isProfit ? colors.green + "18" : colors.red + "18" }]}>
            <Text style={[styles.pnlText, { color: isProfit ? colors.green : colors.red }]}>
              {isProfit ? "+" : ""}{pnl.toFixed(2)}%
            </Text>
            {!isOpen && trade.pnl != null && (
              <Text style={[styles.pnlAbs, { color: isProfit ? colors.green : colors.red }]}>
                {trade.pnl >= 0 ? "+" : ""}${trade.pnl.toFixed(2)}
              </Text>
            )}
          </View>
        )}
        <View style={styles.priceCol}>
          <Text style={[styles.priceLabel, { color: colors.mutedForeground }]}>
            {isOpen ? "Current" : "Exit"}
          </Text>
          <Text style={[styles.priceVal, { color: colors.foreground }]}>
            ${formatPrice(isOpen ? currentPrice : (trade.exitPrice ?? trade.entryPrice), trade.pair)}
          </Text>
        </View>
      </View>

      <View style={[styles.divider, { backgroundColor: colors.border }]} />

      <View style={styles.footerRow}>
        <Text style={[styles.footerItem, { color: colors.mutedForeground }]}>
          {SIGNAL_LABELS[trade.signalType] ?? trade.signalType}
        </Text>
        <Text style={[styles.footerItem, { color: colors.mutedForeground }]}>
          {duration(trade.openTime, trade.closeTime)}
        </Text>
        {isOpen && (
          <Text style={[styles.footerItem, { color: colors.mutedForeground }]}>
            SL ${formatPrice(trade.stopLoss, trade.pair)} · TP ${formatPrice(trade.takeProfit, trade.pair)}
          </Text>
        )}
      </View>
    </View>
  );
}

export default function TradesScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { trades, winRate, totalPnl, openTradesCount, clearHistory } = useBot();
  const [filter, setFilter] = useState<Filter>("ALL");

  const FILTERS: Filter[] = ["ALL", "OPEN", "CLOSED"];

  const filtered = filter === "ALL"
    ? trades
    : filter === "OPEN"
    ? trades.filter(t => t.status === "open")
    : trades.filter(t => t.status !== "open");

  const topPad = Platform.OS === "web" ? 67 : insets.top;
  const botPad = Platform.OS === "web" ? 34 : 0;
  const closedCount = trades.filter(t => t.status !== "open").length;

  return (
    <View style={[styles.root, { backgroundColor: colors.background }]}>
      <View style={[styles.header, { paddingTop: topPad + 12, borderBottomColor: colors.border }]}>
        <Text style={[styles.title, { color: colors.foreground }]}>Trades</Text>
      </View>

      {/* Summary Stats */}
      <View style={[styles.statsBar, { backgroundColor: colors.card, borderBottomColor: colors.border }]}>
        <View style={styles.statItem}>
          <Text style={[styles.statVal, { color: openTradesCount > 0 ? colors.orange : colors.mutedForeground }]}>{openTradesCount}</Text>
          <Text style={[styles.statLbl, { color: colors.mutedForeground }]}>Open</Text>
        </View>
        <View style={[styles.statDivider, { backgroundColor: colors.border }]} />
        <View style={styles.statItem}>
          <Text style={[styles.statVal, { color: colors.foreground }]}>{closedCount}</Text>
          <Text style={[styles.statLbl, { color: colors.mutedForeground }]}>Closed</Text>
        </View>
        <View style={[styles.statDivider, { backgroundColor: colors.border }]} />
        <View style={styles.statItem}>
          <Text style={[styles.statVal, { color: winRate >= 50 ? colors.green : colors.red }]}>
            {winRate.toFixed(0)}%
          </Text>
          <Text style={[styles.statLbl, { color: colors.mutedForeground }]}>Win Rate</Text>
        </View>
        <View style={[styles.statDivider, { backgroundColor: colors.border }]} />
        <View style={styles.statItem}>
          <Text style={[styles.statVal, { color: totalPnl >= 0 ? colors.green : colors.red }]}>
            {totalPnl >= 0 ? "+" : ""}${Math.abs(totalPnl).toFixed(0)}
          </Text>
          <Text style={[styles.statLbl, { color: colors.mutedForeground }]}>P&L</Text>
        </View>
      </View>

      {/* Filter */}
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
            <Text style={[styles.filterText, { color: filter === f ? colors.primary : colors.mutedForeground }]}>{f}</Text>
          </Pressable>
        ))}
        {trades.length > 0 && (
          <Pressable onPress={clearHistory} style={styles.clearBtn}>
            <Text style={[styles.clearText, { color: colors.red }]}>Clear</Text>
          </Pressable>
        )}
      </View>

      <FlatList
        data={filtered}
        keyExtractor={i => i.id}
        renderItem={({ item }) => <TradeCard trade={item} />}
        contentContainerStyle={[styles.list, { paddingBottom: botPad + 100 }]}
        showsVerticalScrollIndicator={false}
        scrollEnabled={!!filtered.length}
        ListEmptyComponent={
          <View style={styles.empty}>
            <Text style={[styles.emptyTitle, { color: colors.foreground }]}>No trades yet</Text>
            <Text style={[styles.emptyText, { color: colors.mutedForeground }]}>
              The bot will execute trades when high-confidence signals are detected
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
  statsBar: {
    flexDirection: "row",
    paddingVertical: 12,
    borderBottomWidth: 1,
  },
  statItem: { flex: 1, alignItems: "center", gap: 2 },
  statVal: { fontSize: 16, fontFamily: "Inter_700Bold" },
  statLbl: { fontSize: 11, fontFamily: "Inter_400Regular" },
  statDivider: { width: 1, marginVertical: 4 },
  filterRow: {
    flexDirection: "row",
    paddingHorizontal: 12,
    paddingVertical: 8,
    gap: 6,
    borderBottomWidth: 1,
    alignItems: "center",
  },
  filterBtn: { paddingHorizontal: 14, paddingVertical: 6, borderRadius: 20, borderWidth: 1 },
  filterText: { fontSize: 13, fontFamily: "Inter_600SemiBold" },
  clearBtn: { marginLeft: "auto" as any, paddingHorizontal: 8, paddingVertical: 6 },
  clearText: { fontSize: 13, fontFamily: "Inter_500Medium" },
  list: { padding: 12, gap: 10 },
  card: { borderRadius: 16, padding: 14, borderWidth: 1, gap: 10, marginBottom: 10 },
  cardTop: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  leftGroup: { flexDirection: "row", alignItems: "center", gap: 8 },
  dirBadge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6 },
  dirText: { fontSize: 11, fontFamily: "Inter_700Bold" },
  pair: { fontSize: 14, fontFamily: "Inter_600SemiBold" },
  statusBadge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6 },
  statusText: { fontSize: 11, fontFamily: "Inter_700Bold" },
  priceRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  priceCol: { gap: 2 },
  priceLabel: { fontSize: 11, fontFamily: "Inter_400Regular" },
  priceVal: { fontSize: 14, fontFamily: "Inter_600SemiBold" },
  pnlBlock: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 10, alignItems: "center" },
  pnlText: { fontSize: 16, fontFamily: "Inter_700Bold" },
  pnlAbs: { fontSize: 12, fontFamily: "Inter_500Medium" },
  divider: { height: 1 },
  footerRow: { flexDirection: "row", justifyContent: "space-between", flexWrap: "wrap", gap: 4 },
  footerItem: { fontSize: 11, fontFamily: "Inter_400Regular" },
  empty: { flex: 1, alignItems: "center", justifyContent: "center", paddingTop: 80, gap: 8 },
  emptyTitle: { fontSize: 17, fontFamily: "Inter_600SemiBold" },
  emptyText: { fontSize: 14, fontFamily: "Inter_400Regular", textAlign: "center", paddingHorizontal: 40 },
});
