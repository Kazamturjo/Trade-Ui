import { useState, useEffect, useRef } from "react";
import axios from "axios";
import {
  LineChart,
  Line,
  AreaChart,
  Area,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  ReferenceLine,
  Legend,
} from "recharts";

// ─── Fetch real candle data from Binance directly for charts ─────────────────
async function fetchBinanceCandles(symbol, interval, limit = 60) {
  const url = `https://api.binance.com/api/v3/klines?symbol=${symbol}&interval=${interval}&limit=${limit}`;
  const { data } = await axios.get(url);
  return data.map((c) => ({
    time: new Date(c[0]).toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit",
    }),
    open: parseFloat(c[1]),
    high: parseFloat(c[2]),
    low: parseFloat(c[3]),
    close: parseFloat(c[4]),
    volume: parseFloat(c[5]),
  }));
}

// ─── Fetch 24h ticker stats from Binance ─────────────────────────────────────
async function fetchTicker24h(symbol) {
  const url = `https://api.binance.com/api/v3/ticker/24hr?symbol=${symbol}`;
  const { data } = await axios.get(url);
  return {
    high24h: parseFloat(data.highPrice),
    low24h: parseFloat(data.lowPrice),
    volume24h: parseFloat(data.quoteVolume),
    change24h: parseFloat(data.priceChangePercent),
  };
}

// ─── Simple RSI calculator for chart overlay ─────────────────────────────────
function calcRSI(closes, period = 14) {
  const results = new Array(period).fill(null);
  let gains = 0,
    losses = 0;
  for (let i = 1; i <= period; i++) {
    const diff = closes[i] - closes[i - 1];
    if (diff >= 0) gains += diff;
    else losses -= diff;
  }
  let avgGain = gains / period;
  let avgLoss = losses / period;
  results.push(
    avgLoss === 0 ? 100 : +(100 - 100 / (1 + avgGain / avgLoss)).toFixed(2),
  );
  for (let i = period + 1; i < closes.length; i++) {
    const diff = closes[i] - closes[i - 1];
    avgGain = (avgGain * (period - 1) + Math.max(diff, 0)) / period;
    avgLoss = (avgLoss * (period - 1) + Math.max(-diff, 0)) / period;
    results.push(
      avgLoss === 0 ? 100 : +(100 - 100 / (1 + avgGain / avgLoss)).toFixed(2),
    );
  }
  return results;
}

// ─── Simple EMA calculator ────────────────────────────────────────────────────
function calcEMA(closes, period = 14) {
  const k = 2 / (period + 1);
  const results = new Array(period - 1).fill(null);
  let ema = closes.slice(0, period).reduce((a, b) => a + b, 0) / period;
  results.push(+ema.toFixed(2));
  for (let i = period; i < closes.length; i++) {
    ema = closes[i] * k + ema * (1 - k);
    results.push(+ema.toFixed(2));
  }
  return results;
}

// ─── Simple MACD calculator ───────────────────────────────────────────────────
function calcMACD(closes) {
  const ema12 = calcEMA(closes, 12);
  const ema26 = calcEMA(closes, 26);
  return closes.map((_, i) => {
    const m =
      ema12[i] != null && ema26[i] != null
        ? +(ema12[i] - ema26[i]).toFixed(2)
        : null;
    return m;
  });
}

// ─── Sub-components ───────────────────────────────────────────────────────────
const GlowBadge = ({ label, color }) => (
  <span
    style={{
      background: `${color}22`,
      color,
      border: `1px solid ${color}44`,
      padding: "2px 10px",
      borderRadius: 999,
      fontSize: 11,
      fontWeight: 700,
      letterSpacing: "0.08em",
      textTransform: "uppercase",
      boxShadow: `0 0 8px ${color}33`,
    }}
  >
    {label}
  </span>
);

const StatBox = ({ label, value, accent }) => (
  <div
    style={{
      background: "rgba(255,255,255,0.03)",
      border: "1px solid rgba(255,255,255,0.07)",
      borderRadius: 12,
      padding: "14px 18px",
      flex: 1,
      minWidth: 110,
      transition: "all 0.2s",
      cursor: "default",
    }}
    onMouseEnter={(e) => {
      e.currentTarget.style.background = "rgba(255,255,255,0.06)";
      e.currentTarget.style.borderColor = accent + "44";
    }}
    onMouseLeave={(e) => {
      e.currentTarget.style.background = "rgba(255,255,255,0.03)";
      e.currentTarget.style.borderColor = "rgba(255,255,255,0.07)";
    }}
  >
    <div
      style={{
        fontSize: 11,
        color: "#666",
        textTransform: "uppercase",
        letterSpacing: "0.1em",
        marginBottom: 4,
      }}
    >
      {label}
    </div>
    <div
      style={{
        fontSize: 18,
        fontWeight: 700,
        color: accent || "#fff",
        fontFamily: "'Space Mono', monospace",
      }}
    >
      {value}
    </div>
  </div>
);

const SignalMeter = ({ label, value, max = 100, color, unit = "" }) => {
  const pct = Math.min((Math.abs(value) / max) * 100, 100);
  return (
    <div style={{ marginBottom: 10 }}>
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          marginBottom: 4,
        }}
      >
        <span style={{ fontSize: 12, color: "#888" }}>{label}</span>
        <span
          style={{
            fontSize: 12,
            fontWeight: 700,
            color,
            fontFamily: "'Space Mono', monospace",
          }}
        >
          {typeof value === "number" ? value.toFixed(2) : value}
          {unit}
        </span>
      </div>
      <div
        style={{
          height: 5,
          background: "rgba(255,255,255,0.06)",
          borderRadius: 99,
          overflow: "hidden",
        }}
      >
        <div
          style={{
            width: `${pct}%`,
            height: "100%",
            borderRadius: 99,
            background: `linear-gradient(90deg, ${color}88, ${color})`,
            boxShadow: `0 0 8px ${color}88`,
            transition: "width 1s cubic-bezier(0.4,0,0.2,1)",
          }}
        />
      </div>
    </div>
  );
};

const CustomTooltip = ({ active, payload, label }) => {
  if (!active || !payload?.length) return null;
  return (
    <div
      style={{
        background: "rgba(10,10,20,0.95)",
        border: "1px solid rgba(255,255,255,0.1)",
        borderRadius: 10,
        padding: "10px 14px",
        fontSize: 12,
        boxShadow: "0 8px 32px rgba(0,0,0,0.5)",
      }}
    >
      <div style={{ color: "#666", marginBottom: 4 }}>{label}</div>
      {payload.map((p, i) => (
        <div
          key={i}
          style={{ color: p.color, fontFamily: "'Space Mono', monospace" }}
        >
          {p.name}: {typeof p.value === "number" ? p.value.toFixed(2) : p.value}
        </div>
      ))}
    </div>
  );
};

// ─── Main App ─────────────────────────────────────────────────────────────────
export default function App() {
  const [symbol, setSymbol] = useState("BTCUSDT");
  const [interval, setInterval] = useState("1h");
  const [data, setData] = useState(null); // ← YOUR API response
  const [candles, setCandles] = useState([]); // ← Binance raw candles for charts
  const [ticker, setTicker] = useState(null); // ← Binance 24h stats
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [activeChart, setActiveChart] = useState("price");
  const [watchlist, setWatchlist] = useState(["BTCUSDT", "ETHUSDT", "SOLUSDT"]);
  const [newWatchItem, setNewWatchItem] = useState("");
  const [priceFlash, setPriceFlash] = useState(null);
  const tickRef = useRef(null);
  const prevPrice = useRef(null);

  // ── YOUR API + Binance candles + 24h ticker all fetched in parallel ─────────
  const fetchPrediction = async (sym = symbol, intv = interval) => {
    setLoading(true);
    setError(null);
    try {
      const [predRes, candleData, tickerData] = await Promise.all([
        // 1️⃣ YOUR backend — returns { symbol, interval, price, ema, rsi, direction, probability }
        axios.get(
          `http://localhost:9000/api/prediction?symbol=${sym}&interval=${intv}`,
        ),
        // 2️⃣ Binance candles for chart rendering
        fetchBinanceCandles(sym, intv, 60),
        // 3️⃣ Binance 24h ticker for stat boxes
        fetchTicker24h(sym),
      ]);

      const pred = predRes.data;

      // Price flash animation
      if (prevPrice.current !== null) {
        setPriceFlash(
          pred.price > prevPrice.current
            ? "up"
            : pred.price < prevPrice.current
              ? "down"
              : null,
        );
        setTimeout(() => setPriceFlash(null), 700);
      }
      prevPrice.current = pred.price;

      setData(pred);
      setCandles(candleData);
      setTicker(tickerData);
    } catch (err) {
      console.error(err);
      setError(
        err.response?.data?.error ||
          err.message ||
          "Failed to fetch prediction",
      );
    } finally {
      setLoading(false);
    }
  };

  // ── Live price polling from Binance every 3s ──────────────────────────────
  useEffect(() => {
    if (!data) return;
    clearInterval(tickRef.current);
    tickRef.current = setInterval(async () => {
      try {
        const { data: t } = await axios.get(
          `https://api.binance.com/api/v3/ticker/price?symbol=${data.symbol}`,
        );
        const newPrice = parseFloat(t.price);
        setPriceFlash(newPrice > prevPrice.current ? "up" : "down");
        setTimeout(() => setPriceFlash(null), 500);
        prevPrice.current = newPrice;
        setData((prev) => ({ ...prev, price: newPrice }));
      } catch (_) {}
    }, 3000);
    return () => clearInterval(tickRef.current);
  }, [data?.symbol]);

  // ── Derived values from YOUR API fields ────────────────────────────────────
  // direction: "UP" | "DOWN"  →  bullish boolean
  const bullish = data?.direction === "UP";
  const accentColor = bullish ? "#00ff9d" : "#ff4d6d";

  // Target & stop loss derived from YOUR API price + probability
  const targetPrice = data
    ? bullish
      ? +(data.price * (1 + 0.015 + (data.probability / 100) * 0.01)).toFixed(2)
      : +(data.price * (1 - 0.015 - (data.probability / 100) * 0.01)).toFixed(2)
    : null;
  const stopLoss = data
    ? bullish
      ? +(data.price * 0.985).toFixed(2)
      : +(data.price * 1.015).toFixed(2)
    : null;

  // RSI color zone from YOUR API rsi field
  const rsiColor = data
    ? data.rsi > 70
      ? "#ff4d6d"
      : data.rsi < 30
        ? "#00ff9d"
        : "#f0b429"
    : "#f0b429";

  const intervals = ["1m", "5m", "15m", "1h", "4h", "1d"];

  // ── Chart data computed from real Binance candles ─────────────────────────
  const closes = candles.map((c) => c.close);
  const rsiValues = closes.length > 14 ? calcRSI(closes) : [];
  const emaValues = closes.length > 14 ? calcEMA(closes, 14) : [];
  const macdValues = closes.length > 26 ? calcMACD(closes) : [];

  const priceData = candles.map((c, i) => ({
    time: c.time,
    price: c.close,
    ema: emaValues[i] ?? null,
  }));
  const volumeData = candles.map((c) => ({
    time: c.time,
    volume: +c.volume.toFixed(2),
    fill: c.close >= c.open ? "#00ff9d" : "#ff4d6d",
  }));
  const rsiData = candles
    .map((c, i) => ({
      time: c.time,
      rsi: rsiValues[i] ?? null,
    }))
    .filter((d) => d.rsi !== null);
  const macdData = candles
    .map((c, i) => {
      const macd = macdValues[i];
      const signal = macd != null && i >= 9 ? macdValues[i - 9] : null;
      return {
        time: c.time,
        macd: macd ?? null,
        signal: signal ?? null,
        hist:
          macd != null && signal != null ? +(macd - signal).toFixed(2) : null,
      };
    })
    .filter((d) => d.macd !== null);

  return (
    <div
      style={{
        minHeight: "100vh",
        background: "#07080f",
        color: "#e8eaed",
        fontFamily: "'Outfit', 'Segoe UI', sans-serif",
        backgroundImage:
          "radial-gradient(ellipse at 20% 20%, rgba(0,120,255,0.04) 0%, transparent 60%), radial-gradient(ellipse at 80% 80%, rgba(0,255,100,0.03) 0%, transparent 60%)",
      }}
    >
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Outfit:wght@300;400;600;700;900&family=Space+Mono:wght@400;700&display=swap');
        * { box-sizing: border-box; }
        ::-webkit-scrollbar { width: 4px; } ::-webkit-scrollbar-thumb { background: #333; border-radius: 4px; }
        @keyframes pulse-ring { 0%,100% { opacity:0.4; transform:scale(1); } 50% { opacity:1; transform:scale(1.15); } }
        @keyframes slide-in { from { opacity:0; transform:translateY(16px); } to { opacity:1; transform:translateY(0); } }
        @keyframes flash-up { 0%,100% { color:#e8eaed; } 50% { color:#00ff9d; text-shadow: 0 0 20px #00ff9d; } }
        @keyframes flash-down { 0%,100% { color:#e8eaed; } 50% { color:#ff4d6d; text-shadow: 0 0 20px #ff4d6d; } }
        @keyframes spin { to { transform:rotate(360deg); } }
        .btn-primary:hover { filter: brightness(1.2); transform: translateY(-1px); box-shadow: 0 4px 20px rgba(0,120,255,0.3) !important; }
        .tab-btn:hover { background: rgba(255,255,255,0.06) !important; }
        .wl-item:hover { background: rgba(255,255,255,0.06) !important; }
        .chart-tab:hover { color: #fff !important; }
      `}</style>

      <div style={{ maxWidth: 1280, margin: "0 auto", padding: "24px 20px" }}>
        {/* Header */}
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            marginBottom: 28,
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
            <div
              style={{
                width: 36,
                height: 36,
                borderRadius: 10,
                background: "linear-gradient(135deg, #0078ff, #00c6ff)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontSize: 18,
                boxShadow: "0 0 16px rgba(0,120,255,0.4)",
              }}
            >
              ◈
            </div>
            <div>
              <div
                style={{
                  fontSize: 18,
                  fontWeight: 900,
                  letterSpacing: "-0.02em",
                }}
              >
                Apex<span style={{ color: "#0078ff" }}>AI</span>
              </div>
              <div
                style={{
                  fontSize: 10,
                  color: "#444",
                  textTransform: "uppercase",
                  letterSpacing: "0.15em",
                }}
              >
                Trading Intelligence
              </div>
            </div>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <div
              style={{
                width: 7,
                height: 7,
                borderRadius: 99,
                background: "#00ff9d",
                animation: "pulse-ring 2s infinite",
                boxShadow: "0 0 8px #00ff9d",
              }}
            />
            <span style={{ fontSize: 11, color: "#00ff9d", fontWeight: 600 }}>
              LIVE
            </span>
            <span style={{ fontSize: 11, color: "#444", marginLeft: 8 }}>
              Binance · Auto-refresh 3s
            </span>
          </div>
        </div>

        <div style={{ display: "flex", gap: 18 }}>
          {/* Sidebar */}
          <div style={{ width: 220, flexShrink: 0 }}>
            {/* Watchlist */}
            <div
              style={{
                background: "rgba(255,255,255,0.02)",
                border: "1px solid rgba(255,255,255,0.06)",
                borderRadius: 14,
                padding: 16,
                marginBottom: 14,
              }}
            >
              <div
                style={{
                  fontSize: 11,
                  color: "#555",
                  textTransform: "uppercase",
                  letterSpacing: "0.12em",
                  marginBottom: 12,
                }}
              >
                Watchlist
              </div>
              {watchlist.map((sym) => (
                <div
                  key={sym}
                  className="wl-item"
                  onClick={() => {
                    setSymbol(sym);
                    fetchPrediction(sym, interval);
                  }}
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    padding: "8px 10px",
                    borderRadius: 8,
                    marginBottom: 4,
                    cursor: "pointer",
                    background:
                      symbol === sym ? "rgba(0,120,255,0.1)" : "transparent",
                    border: `1px solid ${symbol === sym ? "rgba(0,120,255,0.3)" : "transparent"}`,
                    transition: "all 0.15s",
                  }}
                >
                  <span style={{ fontSize: 12, fontWeight: 600 }}>
                    {sym.replace("USDT", "")}
                  </span>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      setWatchlist((w) => w.filter((x) => x !== sym));
                    }}
                    style={{
                      background: "none",
                      border: "none",
                      color: "#444",
                      cursor: "pointer",
                      fontSize: 14,
                      padding: 0,
                    }}
                  >
                    ×
                  </button>
                </div>
              ))}
              <div style={{ display: "flex", gap: 6, marginTop: 8 }}>
                <input
                  value={newWatchItem}
                  onChange={(e) =>
                    setNewWatchItem(e.target.value.toUpperCase())
                  }
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && newWatchItem) {
                      setWatchlist((w) => [
                        ...new Set([
                          ...w,
                          newWatchItem.includes("USDT")
                            ? newWatchItem
                            : newWatchItem + "USDT",
                        ]),
                      ]);
                      setNewWatchItem("");
                    }
                  }}
                  placeholder="Add symbol…"
                  style={{
                    flex: 1,
                    background: "rgba(255,255,255,0.04)",
                    border: "1px solid rgba(255,255,255,0.08)",
                    borderRadius: 7,
                    padding: "5px 8px",
                    color: "#fff",
                    fontSize: 11,
                    outline: "none",
                  }}
                />
                <button
                  onClick={() => {
                    if (newWatchItem) {
                      setWatchlist((w) => [
                        ...new Set([
                          ...w,
                          newWatchItem.includes("USDT")
                            ? newWatchItem
                            : newWatchItem + "USDT",
                        ]),
                      ]);
                      setNewWatchItem("");
                    }
                  }}
                  style={{
                    background: "rgba(0,120,255,0.3)",
                    border: "none",
                    borderRadius: 7,
                    color: "#fff",
                    cursor: "pointer",
                    padding: "5px 9px",
                    fontSize: 14,
                  }}
                >
                  +
                </button>
              </div>
            </div>

            {/* Intervals */}
            <div
              style={{
                background: "rgba(255,255,255,0.02)",
                border: "1px solid rgba(255,255,255,0.06)",
                borderRadius: 14,
                padding: 16,
                marginBottom: 14,
              }}
            >
              <div
                style={{
                  fontSize: 11,
                  color: "#555",
                  textTransform: "uppercase",
                  letterSpacing: "0.12em",
                  marginBottom: 10,
                }}
              >
                Interval
              </div>
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "1fr 1fr",
                  gap: 6,
                }}
              >
                {intervals.map((iv) => (
                  <button
                    key={iv}
                    onClick={() => {
                      setInterval(iv);
                      if (data) fetchPrediction(symbol, iv);
                    }}
                    className="tab-btn"
                    style={{
                      background:
                        interval === iv
                          ? "rgba(0,120,255,0.25)"
                          : "rgba(255,255,255,0.03)",
                      border: `1px solid ${interval === iv ? "rgba(0,120,255,0.5)" : "rgba(255,255,255,0.06)"}`,
                      borderRadius: 8,
                      padding: "7px 0",
                      color: interval === iv ? "#4daeff" : "#777",
                      fontSize: 12,
                      fontWeight: 600,
                      cursor: "pointer",
                      fontFamily: "'Space Mono', monospace",
                      transition: "all 0.2s",
                    }}
                  >
                    {iv}
                  </button>
                ))}
              </div>
            </div>

            {/* Signal Summary — all values from YOUR API */}
            {data && (
              <div
                style={{
                  background: "rgba(255,255,255,0.02)",
                  border: "1px solid rgba(255,255,255,0.06)",
                  borderRadius: 14,
                  padding: 16,
                  animation: "slide-in 0.4s ease",
                }}
              >
                <div
                  style={{
                    fontSize: 11,
                    color: "#555",
                    textTransform: "uppercase",
                    letterSpacing: "0.12em",
                    marginBottom: 12,
                  }}
                >
                  Signal Strength
                </div>

                {/* probability from YOUR API */}
                <SignalMeter
                  label="Probability"
                  value={data.probability}
                  max={100}
                  color={accentColor}
                  unit="%"
                />

                {/* rsi from YOUR API */}
                <SignalMeter
                  label="RSI (14)"
                  value={+data.rsi.toFixed(1)}
                  max={100}
                  color={rsiColor}
                />

                {/* EMA distance calculated from YOUR API ema + price */}
                <SignalMeter
                  label="EMA Distance"
                  value={+Math.abs(data.price - data.ema).toFixed(2)}
                  max={data.price * 0.05}
                  color="#a78bfa"
                />

                <div
                  style={{
                    marginTop: 14,
                    padding: "10px 12px",
                    borderRadius: 10,
                    background: `${accentColor}11`,
                    border: `1px solid ${accentColor}33`,
                    textAlign: "center",
                  }}
                >
                  {/* direction from YOUR API */}
                  <div
                    style={{
                      fontSize: 22,
                      fontWeight: 900,
                      color: accentColor,
                      letterSpacing: "0.05em",
                    }}
                  >
                    {data.direction === "UP" ? "LONG ↑" : "SHORT ↓"}
                  </div>
                  <div
                    style={{
                      fontSize: 10,
                      color: `${accentColor}99`,
                      marginTop: 2,
                    }}
                  >
                    AI Prediction
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Main Panel */}
          <div style={{ flex: 1, minWidth: 0 }}>
            {/* Search bar */}
            <div
              style={{
                display: "flex",
                gap: 10,
                marginBottom: 16,
                background: "rgba(255,255,255,0.02)",
                border: "1px solid rgba(255,255,255,0.06)",
                borderRadius: 14,
                padding: "12px 16px",
              }}
            >
              <input
                value={symbol}
                onChange={(e) => setSymbol(e.target.value.toUpperCase())}
                onKeyDown={(e) => e.key === "Enter" && fetchPrediction()}
                style={{
                  flex: 1,
                  background: "rgba(255,255,255,0.05)",
                  border: "1px solid rgba(255,255,255,0.1)",
                  borderRadius: 10,
                  padding: "10px 14px",
                  color: "#fff",
                  fontSize: 14,
                  outline: "none",
                  fontFamily: "'Space Mono', monospace",
                  fontWeight: 700,
                  letterSpacing: "0.05em",
                }}
                placeholder="Enter symbol (e.g. BTCUSDT)"
              />
              <button
                className="btn-primary"
                onClick={() => fetchPrediction()}
                disabled={loading}
                style={{
                  background: loading
                    ? "rgba(0,120,255,0.3)"
                    : "linear-gradient(135deg, #0078ff, #00c6ff)",
                  border: "none",
                  borderRadius: 10,
                  padding: "10px 24px",
                  color: "#fff",
                  fontWeight: 700,
                  fontSize: 14,
                  cursor: loading ? "not-allowed" : "pointer",
                  display: "flex",
                  alignItems: "center",
                  gap: 8,
                  whiteSpace: "nowrap",
                  transition: "all 0.2s",
                }}
              >
                {loading ? (
                  <>
                    <div
                      style={{
                        width: 14,
                        height: 14,
                        border: "2px solid rgba(255,255,255,0.3)",
                        borderTopColor: "#fff",
                        borderRadius: 99,
                        animation: "spin 0.7s linear infinite",
                      }}
                    />
                    Fetching…
                  </>
                ) : (
                  "⚡ Get Prediction"
                )}
              </button>
            </div>

            {/* Error banner */}
            {error && (
              <div
                style={{
                  background: "rgba(255,77,109,0.1)",
                  border: "1px solid rgba(255,77,109,0.3)",
                  borderRadius: 12,
                  padding: "14px 18px",
                  marginBottom: 14,
                  color: "#ff4d6d",
                  fontSize: 13,
                }}
              >
                ⚠️ {error} — make sure your backend is running on{" "}
                <code
                  style={{
                    fontFamily: "'Space Mono', monospace",
                    fontSize: 11,
                    background: "rgba(255,255,255,0.1)",
                    padding: "1px 6px",
                    borderRadius: 4,
                  }}
                >
                  localhost:9000
                </code>
              </div>
            )}

            {/* Empty state */}
            {!data && !error && (
              <div
                style={{
                  background: "rgba(255,255,255,0.02)",
                  border: "1px solid rgba(255,255,255,0.06)",
                  borderRadius: 14,
                  padding: "80px 40px",
                  textAlign: "center",
                }}
              >
                <div style={{ fontSize: 48, marginBottom: 16, opacity: 0.3 }}>
                  ◈
                </div>
                <div
                  style={{
                    fontSize: 22,
                    fontWeight: 700,
                    color: "#555",
                    marginBottom: 8,
                  }}
                >
                  No prediction loaded
                </div>
                <div style={{ fontSize: 14, color: "#333" }}>
                  Enter a symbol and click ⚡ Get Prediction to begin
                </div>
              </div>
            )}

            {/* Data loaded */}
            {data && (
              <div style={{ animation: "slide-in 0.4s ease" }}>
                {/* Price header */}
                <div
                  style={{
                    background: "rgba(255,255,255,0.02)",
                    border: "1px solid rgba(255,255,255,0.06)",
                    borderRadius: 14,
                    padding: "18px 22px",
                    marginBottom: 14,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    flexWrap: "wrap",
                    gap: 12,
                  }}
                >
                  <div
                    style={{ display: "flex", alignItems: "center", gap: 14 }}
                  >
                    <div
                      style={{
                        width: 46,
                        height: 46,
                        borderRadius: 12,
                        background:
                          "linear-gradient(135deg, rgba(0,120,255,0.3), rgba(0,198,255,0.3))",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        fontSize: 20,
                        border: "1px solid rgba(0,120,255,0.3)",
                      }}
                    >
                      {data.symbol?.includes("BTC")
                        ? "₿"
                        : data.symbol?.includes("ETH")
                          ? "Ξ"
                          : data.symbol?.includes("SOL")
                            ? "◎"
                            : "◈"}
                    </div>
                    <div>
                      <div
                        style={{
                          display: "flex",
                          alignItems: "center",
                          gap: 8,
                        }}
                      >
                        {/* symbol from YOUR API */}
                        <span
                          style={{
                            fontSize: 20,
                            fontWeight: 900,
                            letterSpacing: "-0.02em",
                          }}
                        >
                          {data.symbol?.replace("USDT", "")}
                        </span>
                        <span style={{ fontSize: 13, color: "#555" }}>
                          / USDT
                        </span>
                        {/* interval from YOUR API */}
                        <GlowBadge label={data.interval} color="#0078ff" />
                      </div>
                      <div style={{ fontSize: 11, color: "#444" }}>
                        Binance Spot · Real-time
                      </div>
                    </div>
                  </div>
                  <div style={{ textAlign: "right" }}>
                    {/* price from YOUR API, updated live every 3s */}
                    <div
                      style={{
                        fontSize: 32,
                        fontWeight: 900,
                        fontFamily: "'Space Mono', monospace",
                        animation:
                          priceFlash === "up"
                            ? "flash-up 0.6s ease"
                            : priceFlash === "down"
                              ? "flash-down 0.6s ease"
                              : "none",
                        letterSpacing: "-0.03em",
                      }}
                    >
                      $
                      {data.price.toLocaleString(undefined, {
                        minimumFractionDigits: 2,
                      })}
                    </div>
                    {ticker && (
                      <div
                        style={{
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "flex-end",
                          gap: 6,
                          marginTop: 2,
                        }}
                      >
                        {/* change24h from Binance 24h ticker */}
                        <span
                          style={{
                            fontSize: 14,
                            fontWeight: 700,
                            color:
                              ticker.change24h >= 0 ? "#00ff9d" : "#ff4d6d",
                          }}
                        >
                          {ticker.change24h >= 0 ? "▲" : "▼"}{" "}
                          {Math.abs(ticker.change24h).toFixed(2)}%
                        </span>
                        <span style={{ fontSize: 12, color: "#444" }}>24h</span>
                      </div>
                    )}
                  </div>
                </div>

                {/* Stat row */}
                {ticker && (
                  <div
                    style={{
                      display: "flex",
                      gap: 10,
                      marginBottom: 14,
                      flexWrap: "wrap",
                    }}
                  >
                    {/* high24h / low24h / volume24h from Binance ticker */}
                    <StatBox
                      label="24h High"
                      value={`$${ticker.high24h.toLocaleString()}`}
                      accent="#00ff9d"
                    />
                    <StatBox
                      label="24h Low"
                      value={`$${ticker.low24h.toLocaleString()}`}
                      accent="#ff4d6d"
                    />
                    <StatBox
                      label="Volume 24h"
                      value={`$${(ticker.volume24h / 1e9).toFixed(2)}B`}
                      accent="#a78bfa"
                    />
                    {/* ema from YOUR API */}
                    <StatBox
                      label="EMA (14)"
                      value={`$${data.ema.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`}
                      accent="#fbbf24"
                    />
                  </div>
                )}

                {/* Prediction banner */}
                <div
                  style={{
                    background: bullish
                      ? "linear-gradient(135deg, rgba(0,255,157,0.08), rgba(0,255,157,0.03))"
                      : "linear-gradient(135deg, rgba(255,77,109,0.08), rgba(255,77,109,0.03))",
                    border: `1px solid ${accentColor}33`,
                    borderRadius: 14,
                    padding: "16px 22px",
                    marginBottom: 14,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    flexWrap: "wrap",
                    gap: 12,
                    boxShadow: `0 0 30px ${accentColor}0a`,
                  }}
                >
                  <div
                    style={{ display: "flex", alignItems: "center", gap: 14 }}
                  >
                    <div
                      style={{
                        fontSize: 36,
                        lineHeight: 1,
                        filter: `drop-shadow(0 0 12px ${accentColor})`,
                      }}
                    >
                      {bullish ? "🚀" : "📉"}
                    </div>
                    <div>
                      <div
                        style={{
                          display: "flex",
                          alignItems: "center",
                          gap: 8,
                          marginBottom: 4,
                        }}
                      >
                        {/* direction from YOUR API */}
                        <span
                          style={{
                            fontSize: 26,
                            fontWeight: 900,
                            color: accentColor,
                            letterSpacing: "0.05em",
                          }}
                        >
                          {data.direction === "UP" ? "LONG" : "SHORT"}
                        </span>
                        {/* probability from YOUR API */}
                        <GlowBadge
                          label={`${data.probability}% Probability`}
                          color={accentColor}
                        />
                        {/* rsi zone badges from YOUR API rsi field */}
                        {data.rsi > 70 && (
                          <GlowBadge label="Overbought" color="#ff4d6d" />
                        )}
                        {data.rsi < 30 && (
                          <GlowBadge label="Oversold" color="#00ff9d" />
                        )}
                      </div>
                      <div style={{ fontSize: 13, color: "#666" }}>
                        EMA-14 crossover + RSI-14 · {candles.length} candles
                        analyzed
                      </div>
                    </div>
                  </div>
                  <div style={{ display: "flex", gap: 20 }}>
                    <div style={{ textAlign: "center" }}>
                      <div
                        style={{
                          fontSize: 11,
                          color: "#555",
                          marginBottom: 2,
                          textTransform: "uppercase",
                          letterSpacing: "0.1em",
                        }}
                      >
                        Target
                      </div>
                      {/* targetPrice derived from YOUR API price + probability */}
                      <div
                        style={{
                          fontSize: 18,
                          fontWeight: 800,
                          color: "#00ff9d",
                          fontFamily: "'Space Mono', monospace",
                        }}
                      >
                        ${targetPrice?.toLocaleString()}
                      </div>
                    </div>
                    <div
                      style={{ width: 1, background: "rgba(255,255,255,0.06)" }}
                    />
                    <div style={{ textAlign: "center" }}>
                      <div
                        style={{
                          fontSize: 11,
                          color: "#555",
                          marginBottom: 2,
                          textTransform: "uppercase",
                          letterSpacing: "0.1em",
                        }}
                      >
                        Stop Loss
                      </div>
                      {/* stopLoss derived from YOUR API price */}
                      <div
                        style={{
                          fontSize: 18,
                          fontWeight: 800,
                          color: "#ff4d6d",
                          fontFamily: "'Space Mono', monospace",
                        }}
                      >
                        ${stopLoss?.toLocaleString()}
                      </div>
                    </div>
                    <div
                      style={{ width: 1, background: "rgba(255,255,255,0.06)" }}
                    />
                    <div style={{ textAlign: "center" }}>
                      <div
                        style={{
                          fontSize: 11,
                          color: "#555",
                          marginBottom: 2,
                          textTransform: "uppercase",
                          letterSpacing: "0.1em",
                        }}
                      >
                        RSI
                      </div>
                      {/* rsi from YOUR API */}
                      <div
                        style={{
                          fontSize: 18,
                          fontWeight: 800,
                          color: rsiColor,
                          fontFamily: "'Space Mono', monospace",
                        }}
                      >
                        {data.rsi.toFixed(1)}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Chart panel */}
                <div
                  style={{
                    background: "rgba(255,255,255,0.02)",
                    border: "1px solid rgba(255,255,255,0.06)",
                    borderRadius: 14,
                    padding: "16px 20px",
                  }}
                >
                  <div style={{ display: "flex", gap: 6, marginBottom: 16 }}>
                    {["price", "volume", "rsi", "macd"].map((ct) => (
                      <button
                        key={ct}
                        className="chart-tab"
                        onClick={() => setActiveChart(ct)}
                        style={{
                          background:
                            activeChart === ct
                              ? "rgba(0,120,255,0.2)"
                              : "transparent",
                          border: `1px solid ${activeChart === ct ? "rgba(0,120,255,0.5)" : "rgba(255,255,255,0.08)"}`,
                          borderRadius: 8,
                          padding: "6px 14px",
                          fontSize: 12,
                          fontWeight: 600,
                          color: activeChart === ct ? "#4daeff" : "#555",
                          cursor: "pointer",
                          textTransform: "uppercase",
                          letterSpacing: "0.08em",
                          transition: "all 0.2s",
                        }}
                      >
                        {ct}
                      </button>
                    ))}
                  </div>

                  <ResponsiveContainer width="100%" height={280}>
                    {activeChart === "price" ? (
                      <AreaChart
                        data={priceData}
                        margin={{ top: 10, right: 10, left: 0, bottom: 0 }}
                      >
                        <defs>
                          <linearGradient
                            id="priceGrad"
                            x1="0"
                            y1="0"
                            x2="0"
                            y2="1"
                          >
                            <stop
                              offset="0%"
                              stopColor={accentColor}
                              stopOpacity={0.25}
                            />
                            <stop
                              offset="100%"
                              stopColor={accentColor}
                              stopOpacity={0}
                            />
                          </linearGradient>
                        </defs>
                        <CartesianGrid
                          strokeDasharray="3 3"
                          stroke="rgba(255,255,255,0.04)"
                        />
                        <XAxis
                          dataKey="time"
                          tick={{ fill: "#555", fontSize: 10 }}
                          axisLine={false}
                          tickLine={false}
                          interval={9}
                        />
                        <YAxis
                          tick={{ fill: "#555", fontSize: 10 }}
                          axisLine={false}
                          tickLine={false}
                          tickFormatter={(v) => `$${v.toLocaleString()}`}
                          width={80}
                        />
                        <Tooltip content={<CustomTooltip />} />
                        {/* targetPrice & stopLoss derived from YOUR API */}
                        <ReferenceLine
                          y={targetPrice}
                          stroke="#00ff9d"
                          strokeDasharray="4 4"
                          strokeWidth={1.5}
                          label={{
                            value: "Target",
                            fill: "#00ff9d",
                            fontSize: 10,
                          }}
                        />
                        <ReferenceLine
                          y={stopLoss}
                          stroke="#ff4d6d"
                          strokeDasharray="4 4"
                          strokeWidth={1.5}
                          label={{ value: "SL", fill: "#ff4d6d", fontSize: 10 }}
                        />
                        {/* ema from YOUR API as horizontal reference line */}
                        <ReferenceLine
                          y={data.ema}
                          stroke="#fbbf24"
                          strokeDasharray="2 4"
                          strokeWidth={1}
                          label={{
                            value: "EMA",
                            fill: "#fbbf24",
                            fontSize: 10,
                          }}
                        />
                        <Area
                          type="monotone"
                          dataKey="price"
                          stroke={accentColor}
                          strokeWidth={2}
                          fill="url(#priceGrad)"
                          dot={false}
                          name="Price"
                        />
                        <Line
                          type="monotone"
                          dataKey="ema"
                          stroke="#fbbf2488"
                          strokeWidth={1.5}
                          dot={false}
                          strokeDasharray="4 2"
                          name="EMA"
                        />
                      </AreaChart>
                    ) : activeChart === "volume" ? (
                      <BarChart
                        data={volumeData}
                        margin={{ top: 10, right: 10, left: 0, bottom: 0 }}
                      >
                        <CartesianGrid
                          strokeDasharray="3 3"
                          stroke="rgba(255,255,255,0.04)"
                        />
                        <XAxis
                          dataKey="time"
                          tick={{ fill: "#555", fontSize: 10 }}
                          axisLine={false}
                          tickLine={false}
                          interval={9}
                        />
                        <YAxis
                          tick={{ fill: "#555", fontSize: 10 }}
                          axisLine={false}
                          tickLine={false}
                          width={60}
                        />
                        <Tooltip content={<CustomTooltip />} />
                        <Bar
                          dataKey="volume"
                          radius={[2, 2, 0, 0]}
                          fill="#4daeff"
                          opacity={0.8}
                          name="Volume"
                        />
                      </BarChart>
                    ) : activeChart === "rsi" ? (
                      <LineChart
                        data={rsiData}
                        margin={{ top: 10, right: 10, left: 0, bottom: 0 }}
                      >
                        <CartesianGrid
                          strokeDasharray="3 3"
                          stroke="rgba(255,255,255,0.04)"
                        />
                        <XAxis
                          dataKey="time"
                          tick={{ fill: "#555", fontSize: 10 }}
                          axisLine={false}
                          tickLine={false}
                          interval={9}
                        />
                        <YAxis
                          domain={[0, 100]}
                          tick={{ fill: "#555", fontSize: 10 }}
                          axisLine={false}
                          tickLine={false}
                          width={35}
                        />
                        <Tooltip content={<CustomTooltip />} />
                        <ReferenceLine
                          y={70}
                          stroke="#ff4d6d"
                          strokeDasharray="4 3"
                          strokeWidth={1}
                          label={{
                            value: "OB 70",
                            fill: "#ff4d6d",
                            fontSize: 9,
                          }}
                        />
                        <ReferenceLine
                          y={30}
                          stroke="#00ff9d"
                          strokeDasharray="4 3"
                          strokeWidth={1}
                          label={{
                            value: "OS 30",
                            fill: "#00ff9d",
                            fontSize: 9,
                          }}
                        />
                        <ReferenceLine
                          y={50}
                          stroke="rgba(255,255,255,0.1)"
                          strokeWidth={1}
                        />
                        {/* Current RSI from YOUR API as a pinned reference line */}
                        <ReferenceLine
                          y={data.rsi}
                          stroke={rsiColor}
                          strokeWidth={1.5}
                          strokeDasharray="2 2"
                          label={{
                            value: `API: ${data.rsi.toFixed(1)}`,
                            fill: rsiColor,
                            fontSize: 9,
                          }}
                        />
                        <Line
                          type="monotone"
                          dataKey="rsi"
                          stroke="#f0b429"
                          strokeWidth={2}
                          dot={false}
                          name="RSI"
                        />
                      </LineChart>
                    ) : (
                      <BarChart
                        data={macdData}
                        margin={{ top: 10, right: 10, left: 0, bottom: 0 }}
                      >
                        <CartesianGrid
                          strokeDasharray="3 3"
                          stroke="rgba(255,255,255,0.04)"
                        />
                        <XAxis
                          dataKey="time"
                          tick={{ fill: "#555", fontSize: 10 }}
                          axisLine={false}
                          tickLine={false}
                          interval={9}
                        />
                        <YAxis
                          tick={{ fill: "#555", fontSize: 10 }}
                          axisLine={false}
                          tickLine={false}
                          width={45}
                        />
                        <Tooltip content={<CustomTooltip />} />
                        <ReferenceLine
                          y={0}
                          stroke="rgba(255,255,255,0.15)"
                          strokeWidth={1}
                        />
                        <Bar
                          dataKey="hist"
                          radius={[2, 2, 0, 0]}
                          fill="#a78bfa"
                          opacity={0.8}
                          name="Histogram"
                        />
                        <Line
                          type="monotone"
                          dataKey="macd"
                          stroke="#00c6ff"
                          strokeWidth={1.5}
                          dot={false}
                          name="MACD"
                        />
                        <Line
                          type="monotone"
                          dataKey="signal"
                          stroke="#ff9a3c"
                          strokeWidth={1.5}
                          dot={false}
                          name="Signal"
                        />
                        <Legend
                          formatter={(v) => (
                            <span style={{ fontSize: 11, color: "#666" }}>
                              {v}
                            </span>
                          )}
                        />
                      </BarChart>
                    )}
                  </ResponsiveContainer>
                </div>
              </div>
            )}
          </div>
        </div>

        <div
          style={{
            textAlign: "center",
            marginTop: 24,
            fontSize: 11,
            color: "#333",
          }}
        >
          ApexAI © 2025 · Powered by Binance API · For educational purposes only
          · Not financial advice
        </div>
      </div>
    </div>
  );
}
