import { Feather } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import React, { useEffect, useRef } from "react";
import {
  Animated,
  Dimensions,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { MiniChart } from "@/components/MiniChart";
import { SignalBadge } from "@/components/SignalBadge";
import { StatCard } from "@/components/StatCard";
import { useBot } from "@/context/BotContext";
import { useColors } from "@/hooks/useColors";

const SCREEN_WIDTH = Dimensions.get("window").width;

function formatPrice(price: number, pair: string): string {
  if (pair === "XRP/USDT" || pair === "DOGE/USDT") return price.toFixed(4);
  if (price < 10) return price.toFixed(4);
  if (price < 1000) return price.toFixed(2);
  return price.toLocaleString("en-US", { maximumFractionDigits: 2 });
}

function timeAgo(ts: number): string {
  const d = Math.floor((Date.now() - ts) / 1000);
  if (d < 60) return `${d}s ago`;
  if (d < 3600) return `${Math.floor(d / 60)}m ago`;
  return `${Math.floor(d / 3600)}h ago`;
}

export default function Dashboard() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const {
    isRunning,
    startBot,
    stopBot,
    candles,
    signals,
    trades,
    settings,
    currentPrice,
    livePrice,
    priceChange24h,
    winRate,
    totalPnl,
    openTradesCount,
    dataSource,
  } = useBot();

  const pulseAnim = useRef(new Animated.Value(1)).current;
  const prevPrice = useRef(livePrice);

  useEffect(() => {
    if (!isRunning) return;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, { toValue: 0.4, duration: 900, useNativeDriver: true }),
        Animated.timing(pulseAnim, { toValue: 1, duration: 900, useNativeDriver: true }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [isRunning]);

  const priceUp = livePrice >= prevPrice.current;
  useEffect(() => { prevPrice.current = livePrice; }, [livePrice]);

  const recentSignals = signals.slice(0, 4);
  const openTrades = trades.filter(t => t.status === "open");

  const chartWidth = SCREEN_WIDTH - 32;

  const topPad = Platform.OS === "web" ? 67 : insets.top;
  const botPad = Platform.OS === "web" ? 34 : 0;

  return (
    <View style={[styles.root, { backgroundColor: colors.background }]}>
      {/* Header */}
      <View style={[styles.header, { paddingTop: topPad + 12, backgroundColor: colors.background, borderBottomColor: colors.border }]}>
        <View>
          <Text style={[styles.pair, { color: colors.foreground }]}>{settings.selectedPair}</Text>
          <View style={styles.sourceRow}>
            <View style={[
              styles.sourceDot,
              { backgroundColor: dataSource === "live" ? colors.green : dataSource === "connecting" ? colors.orange : colors.mutedForeground }
            ]} />
            <Text style={[styles.timeframe, { color: colors.mutedForeground }]}>
              {settings.timeframe} · {dataSource === "live" ? "Binance Live" : dataSource === "connecting" ? "Connecting…" : "Simulated"}
            </Text>
          </View>
        </View>
        <View style={styles.priceBlock}>
          <Text style={[styles.price, { color: priceUp ? colors.green : colors.red }]}>
            ${formatPrice(livePrice, settings.selectedPair)}
          </Text>
          <Text style={[styles.change, { color: priceChange24h >= 0 ? colors.green : colors.red }]}>
            {priceChange24h >= 0 ? "+" : ""}{priceChange24h.toFixed(2)}%
          </Text>
        </View>
      </View>

      <ScrollView
        contentContainerStyle={[styles.scroll, { paddingBottom: botPad + 100 }]}
        showsVerticalScrollIndicator={false}
      >
        {/* Bot Control Card */}
        <View style={[styles.botCard, { backgroundColor: colors.card, borderColor: isRunning ? colors.primary + "44" : colors.border }]}>
          <View style={styles.botStatus}>
            <View style={styles.statusRow}>
              <Animated.View style={[styles.dot, { backgroundColor: isRunning ? colors.primary : colors.mutedForeground, opacity: pulseAnim }]} />
              <Text style={[styles.statusText, { color: colors.foreground }]}>
                {isRunning ? "Bot Active" : "Bot Paused"}
              </Text>
            </View>
            <Text style={[styles.statusSub, { color: colors.mutedForeground }]}>
              {isRunning ? `Monitoring ${settings.selectedPair}` : "Press to start trading"}
            </Text>
          </View>
          <Pressable
            onPress={() => {
              if (isRunning) stopBot();
              else startBot();
            }}
            style={({ pressed }) => [
              styles.toggleBtn,
              {
                backgroundColor: isRunning ? colors.red + "22" : colors.primary,
                borderColor: isRunning ? colors.red : colors.primary,
                opacity: pressed ? 0.75 : 1,
              },
            ]}
          >
            <Feather name={isRunning ? "pause" : "play"} size={18} color={isRunning ? colors.red : colors.primaryForeground} />
            <Text style={[styles.toggleText, { color: isRunning ? colors.red : colors.primaryForeground }]}>
              {isRunning ? "Pause" : "Start"}
            </Text>
          </Pressable>
        </View>

        {/* Balance + P&L row */}
        <View style={styles.statsRow}>
          <StatCard
            label="Balance"
            value={`$${(settings.accountBalance + totalPnl).toLocaleString("en-US", { maximumFractionDigits: 2 })}`}
            valueColor={colors.foreground}
            subtitle={`+P&L: ${totalPnl >= 0 ? "+" : ""}$${totalPnl.toFixed(2)}`}
            flex={1}
          />
          <View style={{ width: 8 }} />
          <StatCard
            label="Win Rate"
            value={`${winRate.toFixed(0)}%`}
            valueColor={winRate >= 55 ? colors.green : colors.mutedForeground}
            flex={1}
          />
          <View style={{ width: 8 }} />
          <StatCard
            label="Open"
            value={`${openTradesCount}`}
            valueColor={openTradesCount > 0 ? colors.orange : colors.mutedForeground}
            subtitle={`max ${settings.maxOpenTrades}`}
            flex={1}
          />
        </View>

        {/* Chart */}
        <View style={[styles.chartCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <View style={styles.chartHeader}>
            <Text style={[styles.sectionTitle, { color: colors.foreground }]}>Price Action</Text>
            <View style={styles.chartHeaderRight}>
              {openTrades.length > 0 && (
                <View style={styles.legendRow}>
                  <View style={[styles.legendDot, { backgroundColor: colors.primary }]} />
                  <Text style={[styles.legendText, { color: colors.mutedForeground }]}>Entry</Text>
                  <View style={[styles.legendDot, { backgroundColor: colors.green }]} />
                  <Text style={[styles.legendText, { color: colors.mutedForeground }]}>TP</Text>
                  <View style={[styles.legendDot, { backgroundColor: colors.red }]} />
                  <Text style={[styles.legendText, { color: colors.mutedForeground }]}>SL</Text>
                </View>
              )}
              <Text style={[styles.candleCount, { color: colors.mutedForeground }]}>
                {Math.min(candles.length, 40)} candles
              </Text>
            </View>
          </View>
          {candles.length > 0 ? (
            <MiniChart
              candles={candles}
              openTrades={openTrades}
              height={110}
              width={chartWidth - 32}
              count={40}
            />
          ) : (
            <View style={styles.chartPlaceholder}>
              <Text style={{ color: colors.mutedForeground }}>Loading chart...</Text>
            </View>
          )}
        </View>

        {/* Open Trades */}
        {openTrades.length > 0 && (
          <View style={[styles.section, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <Text style={[styles.sectionTitle, { color: colors.foreground }]}>Open Trades</Text>
            {openTrades.slice(0, 3).map(t => {
              const unreal = t.direction === "long"
                ? (currentPrice - t.entryPrice) / t.entryPrice * 100
                : (t.entryPrice - currentPrice) / t.entryPrice * 100;
              return (
                <View key={t.id} style={[styles.tradeRow, { borderTopColor: colors.border }]}>
                  <View style={styles.tradeLeft}>
                    <View style={[styles.dirBadge, { backgroundColor: t.direction === "long" ? colors.green + "22" : colors.red + "22" }]}>
                      <Text style={[styles.dirText, { color: t.direction === "long" ? colors.green : colors.red }]}>
                        {t.direction === "long" ? "LONG" : "SHORT"}
                      </Text>
                    </View>
                    <Text style={[styles.tradeEntry, { color: colors.mutedForeground }]}>
                      ${formatPrice(t.entryPrice, settings.selectedPair)}
                    </Text>
                  </View>
                  <Text style={[styles.tradePnl, { color: unreal >= 0 ? colors.green : colors.red }]}>
                    {unreal >= 0 ? "+" : ""}{unreal.toFixed(2)}%
                  </Text>
                </View>
              );
            })}
          </View>
        )}

        {/* Recent Signals */}
        <View style={[styles.section, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <Text style={[styles.sectionTitle, { color: colors.foreground }]}>Recent Signals</Text>
          {recentSignals.length === 0 ? (
            <Text style={[styles.empty, { color: colors.mutedForeground }]}>
              {isRunning ? "Scanning market..." : "Start bot to see signals"}
            </Text>
          ) : (
            recentSignals.map(s => (
              <View key={s.id} style={[styles.sigRow, { borderTopColor: colors.border }]}>
                <SignalBadge type={s.type} />
                <View style={styles.sigMiddle}>
                  <Text style={[styles.sigDesc, { color: colors.foreground }]} numberOfLines={1}>
                    {s.description}
                  </Text>
                  <Text style={[styles.sigTime, { color: colors.mutedForeground }]}>{timeAgo(s.timestamp)}</Text>
                </View>
                <View style={[
                  styles.actionBadge,
                  { backgroundColor: s.action === "BUY" ? colors.green + "22" : s.action === "SELL" ? colors.red + "22" : colors.muted }
                ]}>
                  <Text style={[styles.actionText, {
                    color: s.action === "BUY" ? colors.green : s.action === "SELL" ? colors.red : colors.mutedForeground
                  }]}>
                    {s.action}
                  </Text>
                </View>
              </View>
            ))
          )}
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingBottom: 12,
    borderBottomWidth: 1,
  },
  pair: { fontSize: 18, fontFamily: "Inter_700Bold" },
  sourceRow: { flexDirection: "row", alignItems: "center", gap: 5, marginTop: 3 },
  sourceDot: { width: 6, height: 6, borderRadius: 3 },
  timeframe: { fontSize: 12, fontFamily: "Inter_400Regular" },
  priceBlock: { alignItems: "flex-end" },
  price: { fontSize: 20, fontFamily: "Inter_700Bold" },
  change: { fontSize: 13, fontFamily: "Inter_500Medium", marginTop: 2 },
  scroll: { padding: 16, gap: 12 },
  botCard: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    padding: 16,
    borderRadius: 16,
    borderWidth: 1,
  },
  botStatus: { flex: 1 },
  statusRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  statusText: { fontSize: 16, fontFamily: "Inter_600SemiBold" },
  statusSub: { fontSize: 12, fontFamily: "Inter_400Regular", marginTop: 4 },
  toggleBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: 1.5,
  },
  toggleText: { fontSize: 14, fontFamily: "Inter_600SemiBold" },
  statsRow: { flexDirection: "row" },
  chartCard: {
    padding: 16,
    borderRadius: 16,
    borderWidth: 1,
    overflow: "hidden",
  },
  chartHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 12 },
  chartHeaderRight: { alignItems: "flex-end", gap: 4 },
  legendRow: { flexDirection: "row", alignItems: "center", gap: 5 },
  legendDot: { width: 6, height: 6, borderRadius: 3 },
  legendText: { fontSize: 10, fontFamily: "Inter_400Regular" },
  chartPlaceholder: { height: 110, justifyContent: "center", alignItems: "center" },
  candleCount: { fontSize: 11, fontFamily: "Inter_400Regular" },
  section: {
    padding: 16,
    borderRadius: 16,
    borderWidth: 1,
    gap: 0,
  },
  sectionTitle: { fontSize: 14, fontFamily: "Inter_600SemiBold", marginBottom: 12 },
  empty: { fontSize: 13, fontFamily: "Inter_400Regular", textAlign: "center", paddingVertical: 12 },
  tradeRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingVertical: 10, borderTopWidth: 1 },
  tradeLeft: { flexDirection: "row", alignItems: "center", gap: 10 },
  dirBadge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6 },
  dirText: { fontSize: 11, fontFamily: "Inter_700Bold" },
  tradeEntry: { fontSize: 13, fontFamily: "Inter_400Regular" },
  tradePnl: { fontSize: 14, fontFamily: "Inter_700Bold" },
  sigRow: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 10, borderTopWidth: 1 },
  sigMiddle: { flex: 1 },
  sigDesc: { fontSize: 13, fontFamily: "Inter_500Medium" },
  sigTime: { fontSize: 11, fontFamily: "Inter_400Regular", marginTop: 2 },
  actionBadge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6 },
  actionText: { fontSize: 11, fontFamily: "Inter_700Bold" },
});
