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

export type DataSource = "live" | "simulated" | "connecting";

interface BotContextValue {
  isRunning: boolean;
  candles: Candle[];
  signals: Signal[];
  trades: Trade[];
  settings: BotSettings;
  currentPrice: number;
  livePrice: number;
  priceChange24h: number;
  winRate: number;
  totalPnl: number;
  openTradesCount: number;
  dataSource: DataSource;
  startBot: () => void;
  stopBot: () => void;
  updateSettings: (s: Partial<BotSettings>) => void;
  clearHistory: () => void;
}

// ── Binance helpers ───────────────────────────────────────────────────────────

const BINANCE_REST        = "https://api.binance.com/api/v3";
const BINANCE_WS_STREAM   = "wss://stream.binance.com:9443/stream?streams=";

function toSymbol(pair: string): string {
  return pair.replace("/", "").toUpperCase(); // "BTC/USDT" → "BTCUSDT"
}

async function fetchHistoricalCandles(
  pair: string,
  interval: string,
  limit = 60
): Promise<Candle[]> {
  const url = `${BINANCE_REST}/klines?symbol=${toSymbol(pair)}&interval=${interval}&limit=${limit}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Binance REST ${res.status}`);
  const data = (await res.json()) as [number, string, string, string, string, string][];
  return data.map(k => ({
    timestamp: k[0],
    open: parseFloat(k[1]),
    high: parseFloat(k[2]),
    low: parseFloat(k[3]),
    close: parseFloat(k[4]),
    volume: parseFloat(k[5]),
  }));
}

async function fetch24hrChange(pair: string): Promise<number> {
  const url = `${BINANCE_REST}/ticker/24hr?symbol=${toSymbol(pair)}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Binance ticker ${res.status}`);
  const data = await res.json() as { priceChangePercent: string };
  return parseFloat(data.priceChangePercent);
}

// ── SMC Detection ─────────────────────────────────────────────────────────────

function genId() {
  return Date.now().toString() + Math.random().toString(36).substr(2, 9);
}

function dp(price: number, pair: string) {
  return price < 1 ? 4 : price < 1000 ? 2 : 1;
}

function detectOB(candles: Candle[], pair: string): Signal | null {
  if (candles.length < 6) return null;
  const r = candles.slice(-14);
  for (let i = 1; i < r.length - 2; i++) {
    const c = r[i], n = r[i + 1], nn = r[i + 2];
    const decimals = dp(c.close, pair);
    if (
      c.close < c.open &&
      n.close > n.open &&
      (n.close - n.open) / n.open > 0.002 &&
      nn.close > n.close &&
      Math.random() > 0.72
    ) {
      const conf = 62 + Math.floor(Math.random() * 28);
      return {
        id: genId(), type: "ORDER_BLOCK", direction: "bullish", pair,
        price: (c.low + c.high) / 2, confidence: conf, timestamp: Date.now(),
        action: conf > 78 ? "BUY" : "WATCH",
        description: `Bullish OB zone ${c.low.toFixed(decimals)}–${c.high.toFixed(decimals)}`,
      };
    }
    if (
      c.close > c.open &&
      n.close < n.open &&
      (n.open - n.close) / n.open > 0.002 &&
      nn.close < n.close &&
      Math.random() > 0.72
    ) {
      const conf = 62 + Math.floor(Math.random() * 28);
      const decimals = dp(c.close, pair);
      return {
        id: genId(), type: "ORDER_BLOCK", direction: "bearish", pair,
        price: (c.low + c.high) / 2, confidence: conf, timestamp: Date.now(),
        action: conf > 78 ? "SELL" : "WATCH",
        description: `Bearish OB zone ${c.low.toFixed(decimals)}–${c.high.toFixed(decimals)}`,
      };
    }
  }
  return null;
}

function detectFVG(candles: Candle[], pair: string): Signal | null {
  if (candles.length < 4) return null;
  const r = candles.slice(-10);
  for (let i = 1; i < r.length - 1; i++) {
    const prev = r[i - 1], next = r[i + 1];
    const decimals = dp(prev.close, pair);
    if (next.low > prev.high && (next.low - prev.high) / prev.high > 0.0008 && Math.random() > 0.65) {
      const conf = 57 + Math.floor(Math.random() * 33);
      return {
        id: genId(), type: "FAIR_VALUE_GAP", direction: "bullish", pair,
        price: (next.low + prev.high) / 2, confidence: conf, timestamp: Date.now(),
        action: conf > 74 ? "BUY" : "WATCH",
        description: `Bullish FVG ${prev.high.toFixed(decimals)}–${next.low.toFixed(decimals)}`,
      };
    }
    if (next.high < prev.low && (prev.low - next.high) / prev.low > 0.0008 && Math.random() > 0.65) {
      const conf = 57 + Math.floor(Math.random() * 33);
      return {
        id: genId(), type: "FAIR_VALUE_GAP", direction: "bearish", pair,
        price: (prev.low + next.high) / 2, confidence: conf, timestamp: Date.now(),
        action: conf > 74 ? "SELL" : "WATCH",
        description: `Bearish FVG ${next.high.toFixed(decimals)}–${prev.low.toFixed(decimals)}`,
      };
    }
  }
  return null;
}

function detectStructure(candles: Candle[], pair: string): Signal | null {
  if (candles.length < 12) return null;
  const r = candles.slice(-24);
  const last = r[r.length - 1];
  let swingH = 0, swingL = Infinity;
  for (let i = 2; i < r.length - 2; i++) {
    const c = r[i];
    if (c.high > r[i-1].high && c.high > r[i-2].high && c.high > r[i+1].high && c.high > r[i+2].high)
      swingH = Math.max(swingH, c.high);
    if (c.low < r[i-1].low && c.low < r[i-2].low && c.low < r[i+1].low && c.low < r[i+2].low)
      swingL = Math.min(swingL, c.low);
  }
  const decimals = dp(last.close, pair);
  if (swingH > 0 && last.close > swingH && Math.random() > 0.72) {
    const conf = 68 + Math.floor(Math.random() * 22);
    const type = Math.random() > 0.65 ? "CHOCH" : "BOS";
    return {
      id: genId(), type, direction: "bullish", pair, price: swingH,
      confidence: conf, timestamp: Date.now(),
      action: conf > 78 ? "BUY" : "WATCH",
      description: `${type} above ${swingH.toFixed(decimals)}`,
    };
  }
  if (swingL < Infinity && last.close < swingL && Math.random() > 0.72) {
    const conf = 68 + Math.floor(Math.random() * 22);
    const type = Math.random() > 0.65 ? "CHOCH" : "BOS";
    return {
      id: genId(), type, direction: "bearish", pair, price: swingL,
      confidence: conf, timestamp: Date.now(),
      action: conf > 78 ? "SELL" : "WATCH",
      description: `${type} below ${swingL.toFixed(decimals)}`,
    };
  }
  return null;
}

function detectLiqSweep(candles: Candle[], pair: string): Signal | null {
  if (candles.length < 6) return null;
  const r = candles.slice(-12);
  const last = r[r.length - 1];
  const prev = r.slice(0, -1);
  const maxH = Math.max(...prev.map(c => c.high));
  const minL = Math.min(...prev.map(c => c.low));
  const decimals = dp(last.close, pair);
  if (last.high > maxH && last.close < maxH * 1.002 && Math.random() > 0.68) {
    const conf = 72 + Math.floor(Math.random() * 18);
    return {
      id: genId(), type: "LIQUIDITY_SWEEP", direction: "bearish", pair, price: maxH,
      confidence: conf, timestamp: Date.now(),
      action: conf > 80 ? "SELL" : "WATCH",
      description: `Sell-side liq swept at ${maxH.toFixed(decimals)}`,
    };
  }
  if (last.low < minL && last.close > minL * 0.998 && Math.random() > 0.68) {
    const conf = 72 + Math.floor(Math.random() * 18);
    return {
      id: genId(), type: "LIQUIDITY_SWEEP", direction: "bullish", pair, price: minL,
      confidence: conf, timestamp: Date.now(),
      action: conf > 80 ? "BUY" : "WATCH",
      description: `Buy-side liq swept at ${minL.toFixed(decimals)}`,
    };
  }
  return null;
}

function runSMC(candles: Candle[], pair: string): Signal | null {
  const detectors = [detectOB, detectFVG, detectStructure, detectLiqSweep];
  return detectors[Math.floor(Math.random() * detectors.length)](candles, pair);
}

// ── Trade helpers ─────────────────────────────────────────────────────────────

function calcATR(candles: Candle[], period = 14): number {
  const s = candles.slice(-period);
  const trs = s.map((c, i, a) => {
    if (i === 0) return c.high - c.low;
    const p = a[i - 1];
    return Math.max(c.high - c.low, Math.abs(c.high - p.close), Math.abs(c.low - p.close));
  });
  return trs.reduce((a, b) => a + b, 0) / trs.length;
}

function monitorTrades(trades: Trade[], price: number): { trades: Trade[]; anyJustClosed: boolean } {
  let anyJustClosed = false;
  const updated = trades.map(t => {
    if (t.status !== "open") return t;
    const isLong = t.direction === "long";
    const hitTP = isLong ? price >= t.takeProfit : price <= t.takeProfit;
    const hitSL = isLong ? price <= t.stopLoss : price >= t.stopLoss;
    if (hitTP || hitSL) {
      anyJustClosed = true;
      const exit = hitTP ? t.takeProfit : t.stopLoss;
      const pnlUnit = isLong ? exit - t.entryPrice : t.entryPrice - exit;
      const units = t.size / t.entryPrice;
      return {
        ...t,
        status: hitTP ? ("closed" as const) : ("stopped" as const),
        exitPrice: exit,
        pnl: pnlUnit * units,
        pnlPercent: (pnlUnit / t.entryPrice) * 100,
        closeTime: Date.now(),
      };
    }
    return t;
  });
  return { trades: updated, anyJustClosed };
}

// ── Simulation fallback ───────────────────────────────────────────────────────

const SIM_PRICES: Record<string, number> = {
  "BTC/USDT": 67234.5,
  "ETH/USDT": 3521.8,
  "SOL/USDT": 182.4,
  "BNB/USDT": 621.3,
  "XRP/USDT": 0.6234,
  "DOGE/USDT": 0.1823,
};

function simInitCandles(base: number, count = 60): Candle[] {
  const result: Candle[] = [];
  let price = base * (0.97 + Math.random() * 0.06);
  const now = Date.now();
  for (let i = count - 1; i >= 0; i--) {
    const vol = 0.007;
    const change = (Math.random() - 0.48) * vol;
    const open = price;
    const close = open * (1 + change);
    result.push({
      timestamp: now - i * 300000,
      open,
      high: Math.max(open, close) * (1 + Math.random() * vol * 0.4),
      low: Math.min(open, close) * (1 - Math.random() * vol * 0.4),
      close,
      volume: Math.random() * 800 + 200,
    });
    price = close;
  }
  return result;
}

function simNextCandle(prev: Candle, trend: number): Candle {
  const vol = 0.005;
  const change = (Math.random() - 0.5 + trend * 0.0015) * vol;
  const open = prev.close;
  const close = open * (1 + change);
  return {
    timestamp: Date.now(),
    open,
    high: Math.max(open, close) * (1 + Math.random() * vol * 0.35),
    low: Math.min(open, close) * (1 - Math.random() * vol * 0.35),
    close,
    volume: Math.random() * 800 + 200,
  };
}

// ── Context ───────────────────────────────────────────────────────────────────

const DEFAULT_SETTINGS: BotSettings = {
  selectedPair: "BTC/USDT",
  timeframe: "5m",
  riskPercent: 1,
  tpMultiplier: 2,
  maxOpenTrades: 3,
  accountBalance: 10000,
};

const BotContext = createContext<BotContextValue | null>(null);

export function BotProvider({ children }: { children: React.ReactNode }) {
  const [settings, setSettings] = useState<BotSettings>(DEFAULT_SETTINGS);
  const [isRunning, setIsRunning] = useState(false);
  const [candles, setCandles] = useState<Candle[]>([]);
  const [signals, setSignals] = useState<Signal[]>([]);
  const [trades, setTrades] = useState<Trade[]>([]);
  const [priceChange24h, setPriceChange24h] = useState(0);
  const [dataSource, setDataSource] = useState<DataSource>("connecting");
  const [livePrice, setLivePrice] = useState(0);

  const wsRef = useRef<WebSocket | null>(null);
  const simIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const trendRef = useRef(0);
  const trendCountRef = useRef(0);
  const settingsRef = useRef(settings);
  const isRunningRef = useRef(isRunning);
  const candlesRef = useRef(candles);
  const livePriceRef = useRef(0);

  useEffect(() => { settingsRef.current = settings; }, [settings]);
  useEffect(() => { isRunningRef.current = isRunning; }, [isRunning]);
  useEffect(() => { candlesRef.current = candles; }, [candles]);
  useEffect(() => { livePriceRef.current = livePrice; }, [livePrice]);

  // ── Persist ──────────────────────────────────────────────────────────────
  useEffect(() => {
    (async () => {
      try {
        const [s, t, sig] = await Promise.all([
          AsyncStorage.getItem("bot_settings"),
          AsyncStorage.getItem("bot_trades"),
          AsyncStorage.getItem("bot_signals"),
        ]);
        if (s) setSettings(JSON.parse(s));
        if (t) setTrades(JSON.parse(t));
        if (sig) setSignals(JSON.parse(sig));
      } catch (_) {}
    })();
  }, []);

  useEffect(() => { AsyncStorage.setItem("bot_settings", JSON.stringify(settings)).catch(() => {}); }, [settings]);
  useEffect(() => { AsyncStorage.setItem("bot_trades", JSON.stringify(trades)).catch(() => {}); }, [trades]);
  useEffect(() => { AsyncStorage.setItem("bot_signals", JSON.stringify(signals)).catch(() => {}); }, [signals]);

  // ── Process a price update (live or sim) ─────────────────────────────────
  const handlePriceUpdate = useCallback((
    newCandle: Candle,
    isClosed: boolean,
    pair: string,
  ) => {
    setCandles(prev => {
      const last = prev[prev.length - 1];
      let updated: Candle[];
      if (last && last.timestamp === newCandle.timestamp) {
        updated = [...prev.slice(0, -1), newCandle];
      } else {
        updated = [...prev, newCandle];
        if (updated.length > 120) updated.shift();
      }

      // Trade monitoring on every price tick — use live price when available
      const price = livePriceRef.current > 0 ? livePriceRef.current : newCandle.close;
      setTrades(prevTrades => {
        const { trades: monitored, anyJustClosed } = monitorTrades(prevTrades, price);
        if (anyJustClosed) {
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
        }
        return monitored;
      });

      // SMC detection on closed candles only (or on open candles ~30% of the time)
      if ((isClosed || Math.random() > 0.7) && isRunningRef.current) {
        const sig = runSMC(updated, pair);
        if (sig) {
          setSignals(prev => [sig, ...prev].slice(0, 50));
          if (sig.action !== "WATCH" && sig.confidence >= 75) {
            setTrades(prevTrades => {
              const openCount = prevTrades.filter(t => t.status === "open").length;
              const s = settingsRef.current;
              if (openCount >= s.maxOpenTrades) return prevTrades;

              const a = calcATR(updated);
              const slDist = a * 1.5;
              const tpDist = slDist * s.tpMultiplier;
              const isLong = sig.action === "BUY";
              const trade: Trade = {
                id: Date.now().toString() + Math.random().toString(36).substr(2, 5),
                pair: sig.pair,
                direction: isLong ? "long" : "short",
                entryPrice: price,
                stopLoss: isLong ? price - slDist : price + slDist,
                takeProfit: isLong ? price + tpDist : price - tpDist,
                size: Math.min(
                  (s.accountBalance * s.riskPercent / 100) / (slDist / price),
                  s.accountBalance * 0.15,
                ),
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

      return updated;
    });
  }, []);

  // ── Connect to Binance ────────────────────────────────────────────────────
  const connectBinance = useCallback(async (pair: string, timeframe: string) => {
    // Close any existing connection
    if (wsRef.current) {
      wsRef.current.onclose = null;
      wsRef.current.close();
      wsRef.current = null;
    }
    if (simIntervalRef.current) {
      clearInterval(simIntervalRef.current);
      simIntervalRef.current = null;
    }

    setDataSource("connecting");

    try {
      // Fetch historical candles + 24h change in parallel
      const [historicalCandles, change] = await Promise.all([
        fetchHistoricalCandles(pair, timeframe, 60),
        fetch24hrChange(pair),
      ]);
      setCandles(historicalCandles);
      setPriceChange24h(change);
      setDataSource("live");

      // Open combined WebSocket: kline (chart) + miniTicker (live price)
      const symbol = pair.replace("/", "").toLowerCase();
      const streams = `${symbol}@kline_${timeframe}/${symbol}@miniTicker`;
      const ws = new WebSocket(`${BINANCE_WS_STREAM}${streams}`);
      wsRef.current = ws;

      ws.onmessage = (event: MessageEvent) => {
        try {
          const msg = JSON.parse(event.data);
          const { stream, data } = msg as { stream: string; data: Record<string, unknown> };

          // miniTicker → update live price immediately (bypasses candle state)
          if (stream.endsWith("@miniTicker")) {
            const price = parseFloat(data.c as string);
            if (price > 0) { setLivePrice(price); livePriceRef.current = price; }
            return;
          }

          // kline → update chart candles
          if (data.e === "kline") {
            const k = data.k as Record<string, unknown>;
            handlePriceUpdate(
              {
                timestamp: k.t as number,
                open: parseFloat(k.o as string),
                high: parseFloat(k.h as string),
                low: parseFloat(k.l as string),
                close: parseFloat(k.c as string),
                volume: parseFloat(k.v as string),
              },
              k.x as boolean,
              pair,
            );
          }
        } catch (_) {}
      };

      ws.onerror = () => {
        setDataSource("simulated");
        startSimulation(pair, settingsRef.current.timeframe);
      };

      ws.onclose = () => {
        if (wsRef.current === ws) {
          setDataSource("simulated");
          startSimulation(pair, settingsRef.current.timeframe);
        }
      };
    } catch (_) {
      // REST fetch failed → simulation
      setDataSource("simulated");
      startSimulation(pair, timeframe);
    }
  }, [handlePriceUpdate]);

  // ── Simulation fallback ───────────────────────────────────────────────────
  const startSimulation = useCallback((pair: string, _timeframe: string) => {
    if (simIntervalRef.current) clearInterval(simIntervalRef.current);
    const base = SIM_PRICES[pair] ?? 1000;
    setCandles(prev => prev.length < 10 ? simInitCandles(base) : prev);

    simIntervalRef.current = setInterval(() => {
      trendCountRef.current++;
      if (trendCountRef.current > 10 + Math.floor(Math.random() * 10)) {
        trendRef.current = (Math.random() - 0.5) * 2;
        trendCountRef.current = 0;
      }
      setCandles(prev => {
        const next = simNextCandle(prev[prev.length - 1], trendRef.current);
        handlePriceUpdate(next, false, pair);
        const updated = [...prev, next];
        if (updated.length > 120) updated.shift();
        setPriceChange24h(((updated[updated.length - 1].close - updated[0].close) / updated[0].close) * 100);
        return updated;
      });
    }, 3000);
  }, [handlePriceUpdate]);

  // ── Init + re-connect when pair/timeframe changes ─────────────────────────
  useEffect(() => {
    connectBinance(settings.selectedPair, settings.timeframe);
    return () => {
      if (wsRef.current) { wsRef.current.onclose = null; wsRef.current.close(); }
      if (simIntervalRef.current) clearInterval(simIntervalRef.current);
    };
  }, [settings.selectedPair, settings.timeframe]);

  // ── Derived stats ─────────────────────────────────────────────────────────
  const currentPrice = livePrice > 0 ? livePrice : (candles.length > 0 ? candles[candles.length - 1].close : 0);
  const closedTrades = trades.filter(t => t.status !== "open");
  const wins = closedTrades.filter(t => t.status === "closed").length;
  const winRate = closedTrades.length > 0 ? (wins / closedTrades.length) * 100 : 0;
  const totalPnl = closedTrades.reduce((sum, t) => sum + (t.pnl ?? 0), 0);
  const openTradesCount = trades.filter(t => t.status === "open").length;

  const startBot = useCallback(() => {
    setIsRunning(true);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy).catch(() => {});
  }, []);

  const stopBot = useCallback(() => {
    setIsRunning(false);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
  }, []);

  const updateSettings = useCallback((s: Partial<BotSettings>) => {
    setSettings(prev => ({ ...prev, ...s }));
    if (s.selectedPair || s.timeframe) setIsRunning(false);
  }, []);

  const clearHistory = useCallback(() => {
    setTrades([]);
    setSignals([]);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
  }, []);

  return (
    <BotContext.Provider value={{
      isRunning, candles, signals, trades, settings,
      currentPrice, livePrice: currentPrice,
      priceChange24h, winRate, totalPnl,
      openTradesCount, dataSource,
      startBot, stopBot, updateSettings, clearHistory,
    }}>
      {children}
    </BotContext.Provider>
  );
}

export function useBot(): BotContextValue {
  const ctx = useContext(BotContext);
  if (!ctx) throw new Error("useBot must be used within BotProvider");
  return ctx;
}
