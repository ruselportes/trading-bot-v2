import React, { useMemo } from "react";
import { Text, View } from "react-native";
import { Candle, Trade } from "@/context/BotContext";
import { useColors } from "@/hooks/useColors";

interface MiniChartProps {
  candles: Candle[];
  openTrades?: Trade[];
  height?: number;
  width?: number;
  count?: number;
}

function DashedLine({ color, width }: { color: string; width: number }) {
  const dashW = 5;
  const gapW = 4;
  const count = Math.floor(width / (dashW + gapW));
  return (
    <View style={{ flexDirection: "row", alignItems: "center", flex: 1 }}>
      {Array.from({ length: count }).map((_, i) => (
        <View
          key={i}
          style={{ width: dashW, height: 1, backgroundColor: color, marginRight: gapW }}
        />
      ))}
    </View>
  );
}

export function MiniChart({
  candles,
  openTrades = [],
  height = 120,
  width = 320,
  count = 40,
}: MiniChartProps) {
  const colors = useColors();
  const slice = candles.slice(-count);

  // Collect all trade price levels so we can expand the range to show them
  const tradePrices = openTrades.flatMap(t => [t.entryPrice, t.stopLoss, t.takeProfit]);

  const { minPrice, maxPrice } = useMemo(() => {
    if (slice.length === 0) return { minPrice: 0, maxPrice: 1 };
    const allPrices = [
      ...slice.map(c => c.low),
      ...slice.map(c => c.high),
      ...tradePrices,
    ];
    const min = Math.min(...allPrices);
    const max = Math.max(...allPrices);
    // Add 5% padding so lines don't sit on the edge
    const pad = (max - min) * 0.05;
    return { minPrice: min - pad, maxPrice: max + pad };
  }, [slice, tradePrices.join(",")]);

  const range = maxPrice - minPrice || 1;
  const candleWidth = Math.max(2, Math.floor((width / count) - 1));
  const gap = Math.max(1, Math.floor(width / count) - candleWidth);

  const toY = (price: number) =>
    Math.max(0, Math.min(height, ((maxPrice - price) / range) * height));
  const toH = (a: number, b: number) => Math.max(1, Math.abs(toY(a) - toY(b)));

  // Build overlay levels for all open trades
  const LABEL_W = 28;
  const lineWidth = width - LABEL_W;

  const levels = openTrades.flatMap(t => [
    {
      price: t.entryPrice,
      color: colors.primary,
      label: "E",
      solid: true,
    },
    {
      price: t.takeProfit,
      color: colors.green,
      label: "TP",
      solid: false,
    },
    {
      price: t.stopLoss,
      color: colors.red,
      label: "SL",
      solid: false,
    },
  ]);

  return (
    <View style={{ width, height, position: "relative" }}>
      {/* Candles */}
      <View style={{ width, height, flexDirection: "row", alignItems: "flex-start" }}>
        {slice.map((c, i) => {
          const isGreen = c.close >= c.open;
          const color = isGreen ? colors.green : colors.red;
          const bodyTop = toY(Math.max(c.open, c.close));
          const bodyH = toH(c.open, c.close);
          const wickTop = toY(c.high);
          const wickH = toH(c.high, c.low);
          const candleCenter = candleWidth / 2;

          return (
            <View
              key={i}
              style={{ width: candleWidth + gap, height, position: "relative" }}
            >
              {/* Wick */}
              <View
                style={{
                  position: "absolute",
                  left: candleCenter - 0.5,
                  top: wickTop,
                  width: 1,
                  height: wickH,
                  backgroundColor: color,
                  opacity: 0.7,
                }}
              />
              {/* Body */}
              <View
                style={{
                  position: "absolute",
                  left: 0,
                  top: bodyTop,
                  width: candleWidth,
                  height: bodyH,
                  backgroundColor: color,
                  borderRadius: 1,
                }}
              />
            </View>
          );
        })}
      </View>

      {/* Trade level overlays */}
      {levels.map((lvl, i) => {
        const y = toY(lvl.price);
        return (
          <View
            key={i}
            style={{
              position: "absolute",
              left: 0,
              top: y - 0.5,
              width,
              height: 12,
              flexDirection: "row",
              alignItems: "center",
            }}
            pointerEvents="none"
          >
            {lvl.solid ? (
              <View style={{ flex: 1, height: 1.5, backgroundColor: lvl.color, opacity: 0.9 }} />
            ) : (
              <DashedLine color={lvl.color} width={lineWidth} />
            )}
            <View
              style={{
                width: LABEL_W,
                alignItems: "flex-end",
                paddingRight: 2,
              }}
            >
              <Text
                style={{
                  fontSize: 9,
                  fontFamily: "Inter_700Bold",
                  color: lvl.color,
                  lineHeight: 11,
                }}
              >
                {lvl.label}
              </Text>
            </View>
          </View>
        );
      })}
    </View>
  );
}
