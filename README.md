# SMC Crypto Trading Bot

A mobile trading bot built with Expo (React Native) that uses **Smart Money Concepts (SMC)** as its core strategy. Live market data is streamed directly from Binance — no API key required.

---

## Features

### SMC Strategy Engine
| Signal | Description |
|--------|-------------|
| **Order Block (OB)** | Last opposing candle before an impulsive move — marks institutional supply/demand zones |
| **Fair Value Gap (FVG)** | Price imbalance created between three candles — often retested before continuation |
| **Break of Structure (BOS)** | Price breaks a prior swing high/low in the direction of the trend |
| **Change of Character (CHoCH)** | Structure break against the current trend — early reversal signal |
| **Liquidity Sweep** | Wick beyond a swing high/low that reverses — stop-hunt entry |

### Live Market Data
- **Binance WebSocket** — combined stream (`kline` + `miniTicker`) for real-time candle updates and tick-level price display
- **Binance REST API** — 60 historical candles on startup and accurate 24h % change
- Automatic fallback to local simulation if the connection drops

### Paper Trading
- Virtual trades executed automatically when signal confidence ≥ 75%
- Entry, Stop Loss, and Take Profit calculated from ATR × risk multiplier
- Trade monitoring on every price tick — TP/SL hit detection with haptic feedback
- Configurable risk % per trade, TP multiplier, and max open trades

### Dashboard
- Real-time price ticker (updates on every Binance trade)
- Candlestick chart with open trade overlays (Entry / TP / SL lines)
- Account balance tracking with running P&L
- Win rate and open trade count

---

## Screens

| Screen | Description |
|--------|-------------|
| **Dashboard** | Price, bot toggle, balance, chart with trade overlays, recent signals |
| **Signals** | Full signal history filterable by BUY / SELL / WATCH with confidence bars |
| **Trades** | Trade history with entry/exit prices, P&L, and duration |
| **Settings** | Pair, timeframe, risk %, TP multiplier, balance editor |

---

## Tech Stack

- **Expo** (React Native) — mobile + web
- **expo-router** — file-based navigation
- **Binance Public API** — REST + WebSocket (no key needed)
- **AsyncStorage** — persistent settings, signals, and trade history
- **expo-haptics** — feedback on signal triggers and trade closes
- **TypeScript** — fully typed throughout

---

## Supported Pairs

`BTC/USDT` · `ETH/USDT` · `SOL/USDT` · `BNB/USDT` · `XRP/USDT` · `DOGE/USDT`

## Supported Timeframes

`1m` · `3m` · `5m` · `15m` · `1h` · `4h`

---

## Getting Started

```bash
# Install dependencies
pnpm install

# Start the Expo dev server
pnpm --filter @workspace/mobile run dev
```

Scan the QR code with **Expo Go** on your phone, or press `w` to open in a browser.

---

## Architecture

```
artifacts/mobile/
├── app/
│   ├── (tabs)/
│   │   ├── index.tsx        # Dashboard
│   │   ├── signals.tsx      # Signals list
│   │   ├── trades.tsx       # Trade history
│   │   └── settings.tsx     # Configuration
│   └── _layout.tsx          # Root layout + BotProvider
├── context/
│   └── BotContext.tsx       # Bot logic, Binance streams, SMC detection
├── components/
│   ├── MiniChart.tsx        # Candlestick chart with trade overlays
│   ├── SignalBadge.tsx      # Colour-coded signal type label
│   └── StatCard.tsx         # Stats display card
└── constants/
    └── colors.ts            # Dark theme token
```

### Data Flow

```
Binance REST  ──► 60 historical candles on load
Binance WS    ──► miniTicker  →  header price (real-time, every tick)
              └─► kline       →  chart candle updates + SMC detection
```

---

## Disclaimer

This is a **paper trading simulator**. No real funds are used. The SMC signals are generated algorithmically on simulated/live candle data and are for educational purposes only. Past performance of any strategy does not guarantee future results.
