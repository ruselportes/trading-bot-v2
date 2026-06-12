import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { SignalType } from "@/context/BotContext";
import { useColors } from "@/hooks/useColors";

const LABELS: Record<SignalType, string> = {
  ORDER_BLOCK: "OB",
  FAIR_VALUE_GAP: "FVG",
  BOS: "BOS",
  CHOCH: "CHoCH",
  LIQUIDITY_SWEEP: "LIQ",
};

export function SignalBadge({ type }: { type: SignalType }) {
  const colors = useColors();
  const bgMap: Record<SignalType, string> = {
    ORDER_BLOCK: colors.purple + "33",
    FAIR_VALUE_GAP: colors.orange + "33",
    BOS: colors.primary + "33",
    CHOCH: colors.yellow + "33",
    LIQUIDITY_SWEEP: colors.green + "33",
  };
  const fgMap: Record<SignalType, string> = {
    ORDER_BLOCK: colors.purple,
    FAIR_VALUE_GAP: colors.orange,
    BOS: colors.primary,
    CHOCH: colors.yellow,
    LIQUIDITY_SWEEP: colors.green,
  };
  return (
    <View style={[styles.badge, { backgroundColor: bgMap[type] }]}>
      <Text style={[styles.text, { color: fgMap[type] }]}>{LABELS[type]}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  text: {
    fontSize: 11,
    fontFamily: "Inter_700Bold",
    letterSpacing: 0.5,
  },
});
