import React, { useMemo } from "react";
import { View } from "react-native";
import { Candle } from "@/context/BotContext";
import { useColors } from "@/hooks/useColors";

interface MiniChartProps {
  candles: Candle[];
  height?: number;
  width?: number;
  count?: number;
}

export function MiniChart({ candles, height = 120, width = 320, count = 40 }: MiniChartProps) {
  const colors = useColors();
  const slice = candles.slice(-count);

  const { minPrice, maxPrice } = useMemo(() => {
    if (slice.length === 0) return { minPrice: 0, maxPrice: 1 };
    const lows = slice.map(c => c.low);
    const highs = slice.map(c => c.high);
    return { minPrice: Math.min(...lows), maxPrice: Math.max(...highs) };
  }, [slice]);

  const range = maxPrice - minPrice || 1;
  const candleWidth = Math.max(2, Math.floor((width / count) - 1));
  const gap = Math.max(1, Math.floor(width / count) - candleWidth);

  const toY = (price: number) => ((maxPrice - price) / range) * height;
  const toH = (a: number, b: number) => Math.max(1, Math.abs(toY(a) - toY(b)));

  return (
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
            style={{
              width: candleWidth + gap,
              height,
              position: "relative",
            }}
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
  );
}
