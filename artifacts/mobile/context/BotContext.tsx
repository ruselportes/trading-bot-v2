import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Haptics from "expo-haptics";
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";

export interface Candle {
  timestamp: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export type SignalType =
  | "ORDER_BLOCK"
  | "FAIR_VALUE_GAP"
  | "BOS"
  | "CHOCH"
  | "LIQUIDITY_SWEEP";
export type Direction = "bullish" | "bearish";
export type Action = "BUY" | "SELL" | "WATCH";

export interface Signal {
  id: string;
  type: SignalType;
  direction: Direction;
  pair: string;
  price: number;
  confidence: number;
  timestamp: number;
  action: Action;
  description: string;
}

export interface Trade {
  id: string;
  pair: string;
  direction: "long" | "short";
  entryPrice: number;
  exitPrice?: number;
  stopLoss: number;
  takeProfit: number;
  size: number;
  pnl?: number;
  pnlPercent?: number;
  status: "open" | "closed" | "stopped";
  openTime: number;
  closeTime?: number;
  signalType: SignalType;
}

export interface BotSettings {
  selectedPair: string;
  timeframe: string;
  riskPercent: number;
  tpMultiplier: number;
  maxOpenTrades: number;
  accountBalance: number;
}

interface BotContextValue {
  isRunning: boolean;
  candles: Candle[];
  signals: Signal[];
  trades: Trade[];
  settings: BotSettings;
  currentPrice: number;
  priceChange24h: number;
  winRate: number;
  totalPnl: number;
  openTradesCount: number;
  startBot: () => void;
  stopBot: () => void;
  updateSettings: (s: Partial<BotSettings>) => void;
  clearHistory: () => void;
}

const PAIR_BASE: Record<string, number> = {
  "BTC/USDT": 67234.5,
  "ETH/USDT": 3521.8,
  "SOL/USDT": 182.4,
  "BNB/USDT": 621.3,
  "XRP/USDT": 0.6234,
  "DOGE/USDT": 0.1823,
};

const DEFAULT_SETTINGS: BotSettings = {
  selectedPair: "BTC/USDT",
  timeframe: "5m",
  riskPercent: 1,
  tpMultiplier: 2,
  maxOpenTrades: 3,
  accountBalance: 10000,
};

function genId(): string {
  return Date.now().toString() + Math.random().toString(36).substr(2, 9);
}

function buildInitialCandles(base: number, count = 60): Candle[] {
  const result: Candle[] = [];
  let price = base * (0.97 + Math.random() * 0.06);
  const now = Date.now();
  for (let i = count - 1; i >= 0; i--) {
    const vol = 0.007;
    const change = (Math.random() - 0.48) * vol;
    const open = price;
    const close = open * (1 + change);
    const wH = Math.random() * vol * 0.4;
    const wL = Math.random() * vol * 0.4;
    result.push({
      timestamp: now - i * 60000 * 5,
      open,
      high: Math.max(open, close) * (1 + wH),
      low: Math.min(open, close) * (1 - wL),
      close,
      volume: Math.random() * 800 + 200,
    });
    price = close;
  }
  return result;
}

function nextCandle(prev: Candle, trend: number): Candle {
  const vol = 0.005;
  const bias = trend * 0.0015;
  const change = (Math.random() - 0.5 + bias) * vol;
  const open = prev.close;
  const close = open * (1 + change);
  const wH = Math.random() * vol * 0.35;
  const wL = Math.random() * vol * 0.35;
  return {
    timestamp: Date.now(),
    open,
    high: Math.max(open, close) * (1 + wH),
    low: Math.min(open, close) * (1 - wL),
    close,
    volume: Math.random() * 800 + 200,
  };
}

function atr(candles: Candle[], period = 14): number {
  const slice = candles.slice(-period);
  const trs = slice.map((c, i, arr) => {
    if (i === 0) return c.high - c.low;
    const p = arr[i - 1];
    return Math.max(c.high - c.low, Math.abs(c.high - p.close), Math.abs(c.low - p.close));
  });
  return trs.reduce((a, b) => a + b, 0) / trs.length;
}

function detectOB(candles: Candle[], pair: string): Signal | null {
  if (candles.length < 6) return null;
  const r = candles.slice(-12);
  for (let i = 1; i < r.length - 2; i++) {
    const c = r[i];
    const n = r[i + 1];
    const nn = r[i + 2];
    const bearishC = c.close < c.open;
    const bullishC = c.close > c.open;
    if (
      bearishC &&
      n.close > n.open &&
      (n.close - n.open) / n.open > 0.002 &&
      nn.close > n.close &&
      Math.random() > 0.7
    ) {
      const conf = 62 + Math.floor(Math.random() * 28);
      const mid = c.low + (c.high - c.low) * 0.5;
      return {
        id: genId(),
        type: "ORDER_BLOCK",
        direction: "bullish",
        pair,
        price: mid,
        confidence: conf,
        timestamp: Date.now(),
        action: conf > 78 ? "BUY" : "WATCH",
        description: `Bullish OB zone ${c.low.toFixed(pair === "XRP/USDT" || pair === "DOGE/USDT" ? 4 : 1)}–${c.high.toFixed(pair === "XRP/USDT" || pair === "DOGE/USDT" ? 4 : 1)}`,
      };
    }
    if (
      bullishC &&
      n.close < n.open &&
      (n.open - n.close) / n.open > 0.002 &&
      nn.close < n.close &&
      Math.random() > 0.7
    ) {
      const conf = 62 + Math.floor(Math.random() * 28);
      const mid = c.low + (c.high - c.low) * 0.5;
      return {
        id: genId(),
        type: "ORDER_BLOCK",
        direction: "bearish",
        pair,
        price: mid,
        confidence: conf,
        timestamp: Date.now(),
        action: conf > 78 ? "SELL" : "WATCH",
        description: `Bearish OB zone ${c.low.toFixed(pair === "XRP/USDT" || pair === "DOGE/USDT" ? 4 : 1)}–${c.high.toFixed(pair === "XRP/USDT" || pair === "DOGE/USDT" ? 4 : 1)}`,
      };
    }
  }
  return null;
}

function detectFVG(candles: Candle[], pair: string): Signal | null {
  if (candles.length < 4) return null;
  const r = candles.slice(-8);
  for (let i = 1; i < r.length - 1; i++) {
    const prev = r[i - 1];
    const next = r[i + 1];
    if (next.low > prev.high && (next.low - prev.high) / prev.high > 0.001 && Math.random() > 0.65) {
      const conf = 57 + Math.floor(Math.random() * 33);
      return {
        id: genId(),
        type: "FAIR_VALUE_GAP",
        direction: "bullish",
        pair,
        price: (next.low + prev.high) / 2,
        confidence: conf,
        timestamp: Date.now(),
        action: conf > 74 ? "BUY" : "WATCH",
        description: `Bullish FVG ${prev.high.toFixed(pair === "XRP/USDT" || pair === "DOGE/USDT" ? 4 : 1)}–${next.low.toFixed(pair === "XRP/USDT" || pair === "DOGE/USDT" ? 4 : 1)}`,
      };
    }
    if (next.high < prev.low && (prev.low - next.high) / prev.low > 0.001 && Math.random() > 0.65) {
      const conf = 57 + Math.floor(Math.random() * 33);
      return {
        id: genId(),
        type: "FAIR_VALUE_GAP",
        direction: "bearish",
        pair,
        price: (prev.low + next.high) / 2,
        confidence: conf,
        timestamp: Date.now(),
        action: conf > 74 ? "SELL" : "WATCH",
        description: `Bearish FVG ${next.high.toFixed(pair === "XRP/USDT" || pair === "DOGE/USDT" ? 4 : 1)}–${prev.low.toFixed(pair === "XRP/USDT" || pair === "DOGE/USDT" ? 4 : 1)}`,
      };
    }
  }
  return null;
}

function detectStructure(candles: Candle[], pair: string): Signal | null {
  if (candles.length < 12) return null;
  const r = candles.slice(-22);
  const last = r[r.length - 1];
  let swingH = 0;
  let swingL = Infinity;
  for (let i = 2; i < r.length - 2; i++) {
    const c = r[i];
    if (c.high > r[i-1].high && c.high > r[i-2].high && c.high > r[i+1].high && c.high > r[i+2].high) {
      swingH = Math.max(swingH, c.high);
    }
    if (c.low < r[i-1].low && c.low < r[i-2].low && c.low < r[i+1].low && c.low < r[i+2].low) {
      swingL = Math.min(swingL, c.low);
    }
  }
  if (swingH > 0 && last.close > swingH && Math.random() > 0.72) {
    const conf = 68 + Math.floor(Math.random() * 22);
    const isCHoCH = Math.random() > 0.65;
    return {
      id: genId(),
      type: isCHoCH ? "CHOCH" : "BOS",
      direction: "bullish",
      pair,
      price: swingH,
      confidence: conf,
      timestamp: Date.now(),
      action: conf > 78 ? "BUY" : "WATCH",
      description: `${isCHoCH ? "CHoCH" : "BOS"} above ${swingH.toFixed(pair === "XRP/USDT" || pair === "DOGE/USDT" ? 4 : 1)}`,
    };
  }
  if (swingL < Infinity && last.close < swingL && Math.random() > 0.72) {
    const conf = 68 + Math.floor(Math.random() * 22);
    const isCHoCH = Math.random() > 0.65;
    return {
      id: genId(),
      type: isCHoCH ? "CHOCH" : "BOS",
      direction: "bearish",
      pair,
      price: swingL,
      confidence: conf,
      timestamp: Date.now(),
      action: conf > 78 ? "SELL" : "WATCH",
      description: `${isCHoCH ? "CHoCH" : "BOS"} below ${swingL.toFixed(pair === "XRP/USDT" || pair === "DOGE/USDT" ? 4 : 1)}`,
    };
  }
  return null;
}

function detectLiqSweep(candles: Candle[], pair: string): Signal | null {
  if (candles.length < 6) return null;
  const r = candles.slice(-10);
  const last = r[r.length - 1];
  const prev = r.slice(0, -1);
  const maxH = Math.max(...prev.map(c => c.high));
  const minL = Math.min(...prev.map(c => c.low));

  if (last.high > maxH && last.close < maxH * 1.002 && Math.random() > 0.68) {
    const conf = 72 + Math.floor(Math.random() * 18);
    return {
      id: genId(),
      type: "LIQUIDITY_SWEEP",
      direction: "bearish",
      pair,
      price: maxH,
      confidence: conf,
      timestamp: Date.now(),
      action: conf > 80 ? "SELL" : "WATCH",
      description: `Sell-side liquidity swept at ${maxH.toFixed(pair === "XRP/USDT" || pair === "DOGE/USDT" ? 4 : 1)}`,
    };
  }
  if (last.low < minL && last.close > minL * 0.998 && Math.random() > 0.68) {
    const conf = 72 + Math.floor(Math.random() * 18);
    return {
      id: genId(),
      type: "LIQUIDITY_SWEEP",
      direction: "bullish",
      pair,
      price: minL,
      confidence: conf,
      timestamp: Date.now(),
      action: conf > 80 ? "BUY" : "WATCH",
      description: `Buy-side liquidity swept at ${minL.toFixed(pair === "XRP/USDT" || pair === "DOGE/USDT" ? 4 : 1)}`,
    };
  }
  return null;
}

function runAllDetectors(candles: Candle[], pair: string): Signal | null {
  const detectors = [detectOB, detectFVG, detectStructure, detectLiqSweep];
  const rand = Math.floor(Math.random() * detectors.length);
  return detectors[rand](candles, pair);
}

function monitorOpenTrades(trades: Trade[], price: number): Trade[] {
  return trades.map(t => {
    if (t.status !== "open") return t;
    const isLong = t.direction === "long";
    const hitTP = isLong ? price >= t.takeProfit : price <= t.takeProfit;
    const hitSL = isLong ? price <= t.stopLoss : price >= t.stopLoss;
    if (hitTP || hitSL) {
      const exit = hitTP ? t.takeProfit : t.stopLoss;
      const pnlUnit = isLong ? exit - t.entryPrice : t.entryPrice - exit;
      const units = t.size / t.entryPrice;
      const pnl = pnlUnit * units;
      const pnlPercent = (pnlUnit / t.entryPrice) * 100;
      return { ...t, status: hitTP ? ("closed" as const) : ("stopped" as const), exitPrice: exit, pnl, pnlPercent, closeTime: Date.now() };
    }
    return t;
  });
}

const BotContext = createContext<BotContextValue | null>(null);

export function BotProvider({ children }: { children: React.ReactNode }) {
  const [settings, setSettings] = useState<BotSettings>(DEFAULT_SETTINGS);
  const [isRunning, setIsRunning] = useState(false);
  const [candles, setCandles] = useState<Candle[]>(() =>
    buildInitialCandles(PAIR_BASE[DEFAULT_SETTINGS.selectedPair])
  );
  const [signals, setSignals] = useState<Signal[]>([]);
  const [trades, setTrades] = useState<Trade[]>([]);
  const [priceChange24h, setPriceChange24h] = useState(0);
  const trendRef = useRef(0);
  const trendCountRef = useRef(0);
  const settingsRef = useRef(settings);
  const tradesRef = useRef(trades);
  const candlesRef = useRef(candles);

  useEffect(() => { settingsRef.current = settings; }, [settings]);
  useEffect(() => { tradesRef.current = trades; }, [trades]);
  useEffect(() => { candlesRef.current = candles; }, [candles]);

  // Load persisted state
  useEffect(() => {
    (async () => {
      try {
        const s = await AsyncStorage.getItem("bot_settings");
        const t = await AsyncStorage.getItem("bot_trades");
        const sig = await AsyncStorage.getItem("bot_signals");
        if (s) {
          const parsed = JSON.parse(s) as BotSettings;
          setSettings(parsed);
          setCandles(buildInitialCandles(PAIR_BASE[parsed.selectedPair] ?? PAIR_BASE["BTC/USDT"]));
        }
        if (t) setTrades(JSON.parse(t));
        if (sig) setSignals(JSON.parse(sig));
      } catch (_) {}
    })();
  }, []);

  // Persist on change
  useEffect(() => {
    AsyncStorage.setItem("bot_settings", JSON.stringify(settings)).catch(() => {});
  }, [settings]);
  useEffect(() => {
    AsyncStorage.setItem("bot_trades", JSON.stringify(trades)).catch(() => {});
  }, [trades]);
  useEffect(() => {
    AsyncStorage.setItem("bot_signals", JSON.stringify(signals)).catch(() => {});
  }, [signals]);

  const currentPrice = candles.length > 0 ? candles[candles.length - 1].close : 0;

  // Compute stats
  const closedTrades = trades.filter(t => t.status === "closed" || t.status === "stopped");
  const wins = closedTrades.filter(t => t.status === "closed").length;
  const winRate = closedTrades.length > 0 ? (wins / closedTrades.length) * 100 : 0;
  const totalPnl = closedTrades.reduce((sum, t) => sum + (t.pnl ?? 0), 0);
  const openTradesCount = trades.filter(t => t.status === "open").length;

  // Bot tick
  useEffect(() => {
    if (!isRunning) return;
    const interval = setInterval(() => {
      // Update trend direction
      trendCountRef.current++;
      if (trendCountRef.current > 8 + Math.floor(Math.random() * 12)) {
        trendRef.current = (Math.random() - 0.5) * 2;
        trendCountRef.current = 0;
      }

      setCandles(prev => {
        const updated = [...prev, nextCandle(prev[prev.length - 1], trendRef.current)];
        if (updated.length > 120) updated.shift();

        // Monitor open trades against new price
        const newPrice = updated[updated.length - 1].close;
        setTrades(prevTrades => {
          const monitored = monitorOpenTrades(prevTrades, newPrice);
          const justClosed = monitored.filter((t, i) => t.status !== "open" && prevTrades[i]?.status === "open");
          if (justClosed.length > 0) {
            Haptics.notificationAsync(
              justClosed[0].status === "closed"
                ? Haptics.NotificationFeedbackType.Success
                : Haptics.NotificationFeedbackType.Warning
            ).catch(() => {});
          }
          return monitored;
        });

        // Detect signals (~every 3 ticks to avoid spam)
        if (Math.random() > 0.55) {
          const sig = runAllDetectors(updated, settingsRef.current.selectedPair);
          if (sig) {
            setSignals(prev => [sig, ...prev].slice(0, 50));

            // Auto-trade on high-confidence BUY/SELL signals
            if (sig.action !== "WATCH" && sig.confidence >= 75) {
              setTrades(prevTrades => {
                const openCount = prevTrades.filter(t => t.status === "open").length;
                if (openCount >= settingsRef.current.maxOpenTrades) return prevTrades;

                const curCandles = updated;
                const price = curCandles[curCandles.length - 1].close;
                const a = atr(curCandles);
                const slDist = a * 1.5;
                const tpDist = slDist * settingsRef.current.tpMultiplier;
                const isLong = sig.action === "BUY";
                const stopLoss = isLong ? price - slDist : price + slDist;
                const takeProfit = isLong ? price + tpDist : price - tpDist;
                const riskAmt = settingsRef.current.accountBalance * (settingsRef.current.riskPercent / 100);
                const size = Math.min(riskAmt / (slDist / price), settingsRef.current.accountBalance * 0.15);

                const trade: Trade = {
                  id: genId(),
                  pair: sig.pair,
                  direction: isLong ? "long" : "short",
                  entryPrice: price,
                  stopLoss,
                  takeProfit,
                  size,
                  status: "open",
                  openTime: Date.now(),
                  signalType: sig.type,
                };
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
                return [trade, ...prevTrades];
              });
            }
          }
        }

        // Update 24h change based on first vs last candle
        if (updated.length > 1) {
          const first = updated[0].close;
          const lastP = updated[updated.length - 1].close;
          setPriceChange24h(((lastP - first) / first) * 100);
        }

        return updated;
      });
    }, 3000);
    return () => clearInterval(interval);
  }, [isRunning]);

  const startBot = useCallback(() => {
    setIsRunning(true);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy).catch(() => {});
  }, []);

  const stopBot = useCallback(() => {
    setIsRunning(false);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
  }, []);

  const updateSettings = useCallback((s: Partial<BotSettings>) => {
    setSettings(prev => {
      const next = { ...prev, ...s };
      if (s.selectedPair && s.selectedPair !== prev.selectedPair) {
        setCandles(buildInitialCandles(PAIR_BASE[s.selectedPair] ?? PAIR_BASE["BTC/USDT"]));
        setIsRunning(false);
      }
      return next;
    });
  }, []);

  const clearHistory = useCallback(() => {
    setTrades([]);
    setSignals([]);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
  }, []);

  return (
    <BotContext.Provider
      value={{
        isRunning,
        candles,
        signals,
        trades,
        settings,
        currentPrice,
        priceChange24h,
        winRate,
        totalPnl,
        openTradesCount,
        startBot,
        stopBot,
        updateSettings,
        clearHistory,
      }}
    >
      {children}
    </BotContext.Provider>
  );
}

export function useBot(): BotContextValue {
  const ctx = useContext(BotContext);
  if (!ctx) throw new Error("useBot must be used within BotProvider");
  return ctx;
}
