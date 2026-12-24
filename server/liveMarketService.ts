import type {
  AssetType,
  Candle,
  ChartStructureMap,
  CorrelationStrength,
  CrossAssetCorrelationPair,
  CrossAssetCorrelationReport,
  CrossAssetNormalizedPoint,
  ExecutableSignal,
  FactorScoreItem,
  FibonacciAnalysis,
  FibonacciLevelItem,
  InstrumentForecast,
  InstrumentTrendSummary,
  LiveMarketResponse,
  MarketPulseEvent,
  MatrixTimeframeType,
  MtfRsiSnapshot,
  PreMoveAlphaItem,
  PriceClusterZone,
  ProbablePricePath,
  SignalActionType,
  SignalLiveStatus,
  SignalSymbol,
  StopHuntPool,
  StructuralWallZone,
  SupportResistanceZone,
  TimeframeTrendCell,
  TimeframeType,
  TrendBias,
  VolatilityConeHorizon,
  WalkForwardStats,
} from '../src/types/market.ts';

interface RawBar {
  tsSec: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
  hasRealVolume: boolean;
}

interface YahooChartFetched {
  regularMarketPrice: number;
  dayHigh: number;
  dayLow: number;
  prevClose: number;
  bars: RawBar[];
}

interface MacroQuoteLite {
  price: number;
  prevClose: number;
}

interface CboeMacroContext {
  gvz?: MacroQuoteLite;
  ovx?: MacroQuoteLite;
  vix?: MacroQuoteLite;
  us10y?: MacroQuoteLite;
}

interface InstrumentConfig {
  symbol: SignalSymbol;
  coreAsset?: AssetType;
  isCrypto?: boolean;
  nameAr: string;
  nameEn: string;
  categoryAr: string;
  categoryEn: string;
  decimals: number;
  yahooTicker: string;
  swissquotePair?: string;
  coinbasePair?: string;
  goldApiSymbol?: 'XAU' | 'XAG';
  defaultSpread: number;
  sourceLabel: string;
}

const INSTRUMENTS: InstrumentConfig[] = [
  {
    symbol: 'XAUUSD',
    coreAsset: 'XAUUSD',
    nameAr: 'الذهب الفوري (Spot Gold)',
    nameEn: 'Spot Gold / US Dollar',
    categoryAr: 'معادن',
    categoryEn: 'Precious Metals',
    decimals: 2,
    yahooTicker: 'GC=F',
    swissquotePair: 'XAU/USD',
    goldApiSymbol: 'XAU',
    defaultSpread: 0.45,
    sourceLabel: 'Swissquote Spot XAU/USD · COMEX',
  },
  {
    symbol: 'USOIL',
    coreAsset: 'USOIL',
    nameAr: 'خام غرب تكساس (WTI)',
    nameEn: 'WTI Crude Oil Spot',
    categoryAr: 'طاقة',
    categoryEn: 'Energy',
    decimals: 2,
    yahooTicker: 'CL=F',
    defaultSpread: 0.03,
    sourceLabel: 'NYMEX WTI Crude Live',
  },
  {
    symbol: 'BTCUSD',
    coreAsset: 'BTCUSD',
    isCrypto: true,
    nameAr: 'البيتكوين (BTC/USD)',
    nameEn: 'Bitcoin / US Dollar',
    categoryAr: 'عملات رقمية',
    categoryEn: 'Digital Assets',
    decimals: 2,
    yahooTicker: 'BTC-USD',
    coinbasePair: 'BTC-USD',
    defaultSpread: 18.0,
    sourceLabel: 'Coinbase Spot · BTC-USD Live',
  },
  {
    symbol: 'ETHUSD',
    coreAsset: 'ETHUSD',
    isCrypto: true,
    nameAr: 'الإيثيريوم (ETH/USD)',
    nameEn: 'Ethereum / US Dollar',
    categoryAr: 'عملات رقمية',
    categoryEn: 'Digital Assets',
    decimals: 2,
    yahooTicker: 'ETH-USD',
    coinbasePair: 'ETH-USD',
    defaultSpread: 1.5,
    sourceLabel: 'Coinbase Spot · ETH-USD Live',
  },
  {
    symbol: 'XAGUSD',
    nameAr: 'الفضة الفورية (Spot Silver)',
    nameEn: 'Spot Silver / US Dollar',
    categoryAr: 'معادن',
    categoryEn: 'Precious Metals',
    decimals: 3,
    yahooTicker: 'SI=F',
    swissquotePair: 'XAG/USD',
    goldApiSymbol: 'XAG',
    defaultSpread: 0.035,
    sourceLabel: 'Swissquote Spot XAG/USD · COMEX',
  },
  {
    symbol: 'UKOIL',
    nameAr: 'خام برنت (Brent)',
    nameEn: 'Brent Crude Oil',
    categoryAr: 'طاقة',
    categoryEn: 'Energy',
    decimals: 2,
    yahooTicker: 'BZ=F',
    defaultSpread: 0.03,
    sourceLabel: 'ICE Brent Crude Live',
  },
  {
    symbol: 'DXY',
    nameAr: 'مؤشر الدولار الأمريكي',
    nameEn: 'US Dollar Index (DXY)',
    categoryAr: 'مؤشرات',
    categoryEn: 'Macro Index',
    decimals: 3,
    yahooTicker: 'DX-Y.NYB',
    defaultSpread: 0.015,
    sourceLabel: 'ICE US Dollar Index Live',
  },
  {
    symbol: 'EURUSD',
    nameAr: 'اليورو مقابل الدولار',
    nameEn: 'Euro / US Dollar',
    categoryAr: 'عملات',
    categoryEn: 'FX Majors',
    decimals: 4,
    yahooTicker: 'EURUSD=X',
    swissquotePair: 'EUR/USD',
    defaultSpread: 0.00015,
    sourceLabel: 'Swissquote Spot EUR/USD',
  },
];

const FETCH_HEADERS = {
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
  Accept: 'application/json',
};

function roundTo(val: number, decimals: number): number {
  const factor = Math.pow(10, decimals);
  return Math.round(val * factor) / factor;
}

function clamp(val: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, val));
}

export function detectActiveMarketSession(now = new Date()): {
  sessionAr: string;
  sessionEn: string;
} {
  const day = now.getUTCDay();
  const hour = now.getUTCHours();

  if (day === 6 || (day === 5 && hour >= 22) || (day === 0 && hour < 22)) {
    return {
      sessionAr: 'إغلاق عطلة نهاية الأسبوع',
      sessionEn: 'Weekend Market Close',
    };
  }
  if (hour >= 12 && hour < 16) {
    return {
      sessionAr: 'ذروة تقاطع لندن ونيويورك',
      sessionEn: 'London–NY Liquidity Overlap',
    };
  }
  if (hour >= 7 && hour < 12) {
    return {
      sessionAr: 'جلسة لندن الأوروبية',
      sessionEn: 'London Institutional Session',
    };
  }
  if (hour >= 16 && hour < 21) {
    return {
      sessionAr: 'جلسة نيويورك الأمريكية',
      sessionEn: 'New York Session',
    };
  }
  return {
    sessionAr: 'جلسة آسيا وطوكيو',
    sessionEn: 'Asian Session',
  };
}

async function fetchSwissquoteBbo(
  pair: string
): Promise<{ bid: number; ask: number; mid: number } | null> {
  try {
    const res = await fetch(
      `https://forex-data-feed.swissquote.com/public-quotes/bboquotes/instrument/${pair}`,
      {
        headers: FETCH_HEADERS,
        signal: AbortSignal.timeout(5500),
      }
    );
    if (!res.ok) return null;
    const data = await res.json();
    const prices = data?.[0]?.spreadProfilePrices;
    if (!Array.isArray(prices) || prices.length === 0) return null;
    const best =
      prices.find((p: { spreadProfile?: string }) => p.spreadProfile === 'prime') ||
      prices.find((p: { spreadProfile?: string }) => p.spreadProfile === 'premium') ||
      prices[0];
    const bid = Number(best?.bid);
    const ask = Number(best?.ask);
    if (!Number.isFinite(bid) || !Number.isFinite(ask) || bid <= 0 || ask <= 0) return null;
    return { bid, ask, mid: (bid + ask) / 2 };
  } catch {
    return null;
  }
}

async function fetchGoldApiSpot(symbol: 'XAU' | 'XAG'): Promise<number | null> {
  try {
    const res = await fetch(`https://api.gold-api.com/price/${symbol}`, {
      headers: FETCH_HEADERS,
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) return null;
    const data = await res.json();
    const price = Number(data?.price);
    return Number.isFinite(price) && price > 0 ? price : null;
  } catch {
    return null;
  }
}

async function fetchCoinbaseSpot(pair: string): Promise<number | null> {
  try {
    const res = await fetch(`https://api.coinbase.com/v2/prices/${pair}/spot`, {
      headers: FETCH_HEADERS,
      signal: AbortSignal.timeout(4500),
    });
    if (!res.ok) return null;
    const json = (await res.json()) as any;
    const amount = Number(json?.data?.amount);
    return Number.isFinite(amount) && amount > 0 ? amount : null;
  } catch {
    return null;
  }
}

let cachedCboeMacro: { ts: number; ctx: CboeMacroContext } | null = null;

async function fetchSingleYahooQuoteLite(ticker: string): Promise<MacroQuoteLite | undefined> {
  try {
    const res = await fetch(
      `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(
        ticker
      )}?interval=15m&range=2d&includePrePost=true`,
      {
        headers: FETCH_HEADERS,
        signal: AbortSignal.timeout(4500),
      }
    );
    if (!res.ok) return undefined;
    const json = (await res.json()) as any;
    const meta = json?.chart?.result?.[0]?.meta;
    const price = Number(meta?.regularMarketPrice);
    const prevClose = Number(meta?.chartPreviousClose ?? meta?.previousClose ?? price);
    if (!Number.isFinite(price) || price <= 0) return undefined;
    return {
      price,
      prevClose: Number.isFinite(prevClose) && prevClose > 0 ? prevClose : price,
    };
  } catch {
    return undefined;
  }
}

async function fetchCboeMacroContext(): Promise<CboeMacroContext> {
  const now = Date.now();
  if (cachedCboeMacro && now - cachedCboeMacro.ts < 15_000) {
    return cachedCboeMacro.ctx;
  }
  const [gvz, ovx, vix, us10y] = await Promise.all([
    fetchSingleYahooQuoteLite('^GVZ'),
    fetchSingleYahooQuoteLite('^OVX'),
    fetchSingleYahooQuoteLite('^VIX'),
    fetchSingleYahooQuoteLite('^TNX'),
  ]);
  const ctx: CboeMacroContext = { gvz, ovx, vix, us10y };
  if (gvz || ovx || vix || us10y) {
    cachedCboeMacro = { ts: now, ctx };
  }
  return cachedCboeMacro?.ctx ?? ctx;
}

const yahooChartCache = new Map<string, { ts: number; data: YahooChartFetched }>();
const YAHOO_CHART_STALE_MS = 180_000;

function getIntervalSeconds(interval: '5m' | '15m' | '1h' | '1d'): number {
  if (interval === '5m') return 300;
  if (interval === '15m') return 900;
  if (interval === '1h') return 3600;
  return 86400;
}

function coalesceBarsByInterval(bars: RawBar[], intervalSec: number): RawBar[] {
  if (bars.length === 0) return bars;
  const buckets = new Map<number, RawBar>();
  for (const b of bars) {
    const bucketTs = Math.floor(b.tsSec / intervalSec) * intervalSec;
    const existing = buckets.get(bucketTs);
    if (!existing) {
      buckets.set(bucketTs, {
        tsSec: bucketTs,
        open: b.open,
        high: b.high,
        low: b.low,
        close: b.close,
        volume: b.volume,
        hasRealVolume: b.hasRealVolume,
      });
    } else {
      existing.high = Math.max(existing.high, b.high);
      existing.low = Math.min(existing.low, b.low);
      existing.close = b.close;
      existing.volume += b.volume;
      existing.hasRealVolume = existing.hasRealVolume || b.hasRealVolume;
    }
  }
  return Array.from(buckets.values()).sort((a, b) => a.tsSec - b.tsSec);
}

function getYahooFreshMs(interval: '5m' | '15m' | '1h' | '1d'): number {
  if (interval === '5m') return 3_000;
  if (interval === '15m') return 6_000;
  if (interval === '1h') return 12_000;
  return 45_000;
}

async function fetchYahooChart(
  ticker: string,
  interval: '5m' | '15m' | '1h' | '1d',
  range: '2d' | '5d' | '1mo' | '3mo' | '6mo'
): Promise<YahooChartFetched | null> {
  const cacheKey = `${ticker}_${interval}_${range}`;
  const now = Date.now();
  const cached = yahooChartCache.get(cacheKey);
  if (cached && now - cached.ts < getYahooFreshMs(interval)) {
    return cached.data;
  }
  try {
    const prePostParam = interval === '1d' ? '' : '&includePrePost=true';
    const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(
      ticker
    )}?interval=${interval}&range=${range}${prePostParam}`;
    const res = await fetch(url, {
      headers: FETCH_HEADERS,
      signal: AbortSignal.timeout(6500),
    });
    if (!res.ok) return null;
    const json = await res.json();
    const result = json?.chart?.result?.[0];
    if (!result) return null;

    const meta = result.meta || {};
    const timestamps: number[] = result.timestamp || [];
    const quote = result.indicators?.quote?.[0] || {};
    const opens: (number | null)[] = quote.open || [];
    const highs: (number | null)[] = quote.high || [];
    const lows: (number | null)[] = quote.low || [];
    const closes: (number | null)[] = quote.close || [];
    const volumes: (number | null)[] = quote.volume || [];

    const rawBars: RawBar[] = [];
    for (let i = 0; i < timestamps.length; i++) {
      const o = opens[i];
      const h = highs[i];
      const l = lows[i];
      const c = closes[i];
      if (
        o == null ||
        h == null ||
        l == null ||
        c == null ||
        !Number.isFinite(o) ||
        !Number.isFinite(h) ||
        !Number.isFinite(l) ||
        !Number.isFinite(c)
      ) {
        continue;
      }
      const rawV = volumes[i];
      const hasVol = typeof rawV === 'number' && Number.isFinite(rawV) && rawV > 0;
      rawBars.push({
        tsSec: timestamps[i],
        open: o,
        high: h,
        low: l,
        close: c,
        volume: hasVol ? (rawV as number) : 0,
        hasRealVolume: hasVol,
      });
    }

    const bars = coalesceBarsByInterval(rawBars, getIntervalSeconds(interval));
    if (bars.length === 0) return null;
    const lastBarClose = bars[bars.length - 1].close;
    const regularMarketPrice = Number(meta.regularMarketPrice) || lastBarClose;
    const dayHigh =
      Number(meta.regularMarketDayHigh) ||
      Math.max(regularMarketPrice, ...bars.slice(-24).map((b) => b.high));
    const dayLow =
      Number(meta.regularMarketDayLow) ||
      Math.min(regularMarketPrice, ...bars.slice(-24).map((b) => b.low));
    const prevClose =
      interval === '1d' && bars.length >= 2
        ? bars[bars.length - 2].close
        : Number(meta.chartPreviousClose) || bars[0].open;

    const parsedChart: YahooChartFetched = {
      regularMarketPrice,
      dayHigh,
      dayLow,
      prevClose,
      bars,
    };
    yahooChartCache.set(cacheKey, { ts: Date.now(), data: parsedChart });
    return parsedChart;
  } catch {
    if (cached && Date.now() - cached.ts < YAHOO_CHART_STALE_MS) {
      return cached.data;
    }
    return null;
  }
}

const spotFallbackChartCache = new Map<string, { ts: number; data: YahooChartFetched }>();

function isChartStaleVsNow(chart: YahooChartFetched | null, intervalSec: number): boolean {
  if (!chart || chart.bars.length === 0) return true;
  const lastTs = chart.bars[chart.bars.length - 1].tsSec;
  const nowSec = Math.floor(Date.now() / 1000);
  // Allow up to 15m on 5m/15m, or 2h on 1H, or 48h on 1D (weekends) before switching to 24/7 feed
  const maxLagSec = intervalSec >= 86400 ? 172_800 : Math.max(900, intervalSec * 2);
  return nowSec - lastTs > maxLagSec;
}

async function fetchBinanceOrOkxChart(
  binanceSym: string,
  okxInstId: string | undefined,
  interval: '5m' | '15m' | '1h' | '1d',
  limit: number
): Promise<YahooChartFetched | null> {
  const cacheKey = `${binanceSym}_${interval}_${limit}`;
  const now = Date.now();
  const cached = spotFallbackChartCache.get(cacheKey);
  if (cached && now - cached.ts < getYahooFreshMs(interval)) {
    return cached.data;
  }

  let rawBars: RawBar[] = [];
  try {
    const res = await fetch(
      `https://api.binance.com/api/v3/klines?symbol=${encodeURIComponent(
        binanceSym
      )}&interval=${interval}&limit=${limit}`,
      { headers: FETCH_HEADERS, signal: AbortSignal.timeout(5500) }
    );
    if (res.ok) {
      const rows = (await res.json()) as unknown[];
      if (Array.isArray(rows)) {
        for (const r of rows) {
          if (!Array.isArray(r) || r.length < 6) continue;
          const tsSec = Math.floor(Number(r[0]) / 1000);
          const open = Number(r[1]);
          const high = Number(r[2]);
          const low = Number(r[3]);
          const close = Number(r[4]);
          const vol = Number(r[5]);
          if (
            Number.isFinite(tsSec) &&
            Number.isFinite(open) &&
            Number.isFinite(high) &&
            Number.isFinite(low) &&
            Number.isFinite(close) &&
            open > 0 &&
            close > 0
          ) {
            rawBars.push({
              tsSec,
              open,
              high,
              low,
              close,
              volume: Number.isFinite(vol) && vol > 0 ? vol : 0,
              hasRealVolume: Number.isFinite(vol) && vol > 0,
            });
          }
        }
      }
    }
  } catch {
    // fallback to OKX below
  }

  if (rawBars.length < 10 && okxInstId) {
    try {
      const okxBar = interval === '1h' ? '1H' : interval === '1d' ? '1D' : interval;
      const res = await fetch(
        `https://www.okx.com/api/v5/market/candles?instId=${encodeURIComponent(
          okxInstId
        )}&bar=${okxBar}&limit=${Math.min(300, limit)}`,
        { headers: FETCH_HEADERS, signal: AbortSignal.timeout(5500) }
      );
      if (res.ok) {
        const json = (await res.json()) as { data?: unknown[][] };
        const rows = Array.isArray(json?.data) ? [...json.data].reverse() : [];
        rawBars = [];
        for (const r of rows) {
          if (!Array.isArray(r) || r.length < 6) continue;
          const tsSec = Math.floor(Number(r[0]) / 1000);
          const open = Number(r[1]);
          const high = Number(r[2]);
          const low = Number(r[3]);
          const close = Number(r[4]);
          const vol = Number(r[5]);
          if (
            Number.isFinite(tsSec) &&
            Number.isFinite(open) &&
            Number.isFinite(high) &&
            Number.isFinite(low) &&
            Number.isFinite(close) &&
            open > 0 &&
            close > 0
          ) {
            rawBars.push({
              tsSec,
              open,
              high,
              low,
              close,
              volume: Number.isFinite(vol) && vol > 0 ? vol : 0,
              hasRealVolume: Number.isFinite(vol) && vol > 0,
            });
          }
        }
      }
    } catch {
      // ignore
    }
  }

  if (rawBars.length === 0) {
    return cached && now - cached.ts < YAHOO_CHART_STALE_MS ? cached.data : null;
  }

  const bars = coalesceBarsByInterval(rawBars, getIntervalSeconds(interval));
  const lastClose = bars[bars.length - 1].close;
  const barsPerDay = interval === '5m' ? 288 : interval === '15m' ? 96 : interval === '1h' ? 24 : 2;
  const recent24h = bars.slice(-barsPerDay);
  const dayHigh = Math.max(...recent24h.map((b) => b.high));
  const dayLow = Math.min(...recent24h.map((b) => b.low));
  const prevClose =
    interval === '1d' && bars.length >= 2
      ? bars[bars.length - 2].close
      : bars[Math.max(0, bars.length - barsPerDay)].open;

  const parsed: YahooChartFetched = {
    regularMarketPrice: lastClose,
    dayHigh,
    dayLow,
    prevClose,
    bars,
  };
  spotFallbackChartCache.set(cacheKey, { ts: now, data: parsed });
  return parsed;
}

const liveTickBuckets = new Map<string, Map<number, RawBar>>();

function recordLiveSpotTick(symbol: SignalSymbol, price: number, nowSec: number, decimals: number): void {
  if (!Number.isFinite(price) || price <= 0) return;
  for (const periodSec of [300, 900, 3600]) {
    const key = `${symbol}_${periodSec}`;
    let map = liveTickBuckets.get(key);
    if (!map) {
      map = new Map<number, RawBar>();
      liveTickBuckets.set(key, map);
    }
    const bucketTs = Math.floor(nowSec / periodSec) * periodSec;
    const existing = map.get(bucketTs);
    if (!existing) {
      map.set(bucketTs, {
        tsSec: bucketTs,
        open: roundTo(price, decimals),
        high: roundTo(price, decimals),
        low: roundTo(price, decimals),
        close: roundTo(price, decimals),
        volume: 0,
        hasRealVolume: false,
      });
      if (map.size > 240) {
        const oldestKey = Math.min(...map.keys());
        map.delete(oldestKey);
      }
    } else {
      existing.high = roundTo(Math.max(existing.high, price), decimals);
      existing.low = roundTo(Math.min(existing.low, price), decimals);
      existing.close = roundTo(price, decimals);
    }
  }
}

function shiftBarsByBasis(bars: RawBar[], basisOffset: number, decimals: number): RawBar[] {
  if (Math.abs(basisOffset) < 1e-9) {
    return bars.map((b) => ({
      ...b,
      open: roundTo(b.open, decimals),
      high: roundTo(b.high, decimals),
      low: roundTo(b.low, decimals),
      close: roundTo(b.close, decimals),
    }));
  }
  return bars.map((b) => ({
    tsSec: b.tsSec,
    open: roundTo(b.open + basisOffset, decimals),
    high: roundTo(b.high + basisOffset, decimals),
    low: roundTo(b.low + basisOffset, decimals),
    close: roundTo(b.close + basisOffset, decimals),
    volume: b.volume,
    hasRealVolume: b.hasRealVolume,
  }));
}

function aggregate4HBars(bars1H: RawBar[], decimals: number): RawBar[] {
  const buckets = new Map<number, { bar: RawBar; count: number }>();
  for (const b of bars1H) {
    const bucketTs = Math.floor(b.tsSec / (4 * 3600)) * (4 * 3600);
    const entry = buckets.get(bucketTs);
    if (!entry) {
      buckets.set(bucketTs, {
        bar: {
          tsSec: bucketTs,
          open: roundTo(b.open, decimals),
          high: roundTo(b.high, decimals),
          low: roundTo(b.low, decimals),
          close: roundTo(b.close, decimals),
          volume: b.volume,
          hasRealVolume: b.hasRealVolume,
        },
        count: 1,
      });
    } else {
      entry.bar.high = roundTo(Math.max(entry.bar.high, b.high), decimals);
      entry.bar.low = roundTo(Math.min(entry.bar.low, b.low), decimals);
      entry.bar.close = roundTo(b.close, decimals);
      entry.bar.volume += b.volume;
      entry.bar.hasRealVolume = entry.bar.hasRealVolume || b.hasRealVolume;
      entry.count += 1;
    }
  }
  const sorted = Array.from(buckets.values()).sort((a, b) => a.bar.tsSec - b.bar.tsSec);
  // Drop isolated 1H pre-open maintenance flat stubs (except the live final bar) so ATR/ADX remain uncorrupted
  return sorted
    .filter((item, idx) => {
      const isLast = idx === sorted.length - 1;
      if (isLast) return true;
      const flatStub = item.count === 1 && Math.abs(item.bar.high - item.bar.low) <= Math.pow(10, -decimals);
      return !flatStub;
    })
    .map((x) => x.bar);
}

interface ComputedIndicators {
  ema9Series: number[];
  ema20Series: number[];
  ema50Series: number[];
  ema200Series: number[];
  atr14Series: number[];
  rsi14Series: number[];
  adx14Series: number[];
  plusDiSeries: number[];
  minusDiSeries: number[];
  rvolSeries: number[];
  squeezeSeries: boolean[];
  macdLineSeries: number[];
  macdSignalSeries: number[];
  macdHistSeries: number[];
  l3FastSeries: number[];
  l3SlowSeries: number[];
  latestEma9: number;
  latestEma20: number;
  latestEma50: number;
  latestEma200: number;
  latestAtr14: number;
  latestRsi14: number;
  latestAdx14: number;
  latestPlusDi: number;
  latestMinusDi: number;
  latestRvol: number;
  latestRvolSource: string;
  latestHasExchangeVol: boolean;
  latestInSqueeze: boolean;
  prevInSqueeze: boolean;
  latestMacdHist: number;
  prevMacdHist: number;
}

/**
 * Compute SMA-seeded Exponential Moving Average series across all bars cleanly.
 */
function computeSmaSeededEmaSeries(values: number[], period: number): number[] {
  const n = values.length;
  if (n === 0) return [];
  const k = 2 / (period + 1);
  const out = new Array<number>(n);

  if (n < period) {
    let sum = 0;
    for (let i = 0; i < n; i++) {
      sum += values[i];
      out[i] = sum / (i + 1);
    }
    return out;
  }

  let sum = 0;
  for (let i = 0; i < period; i++) {
    sum += values[i];
    out[i] = sum / (i + 1);
  }
  let ema = sum / period;
  out[period - 1] = ema;
  for (let i = period; i < n; i++) {
    ema = values[i] * k + ema * (1 - k);
    out[i] = ema;
  }
  return out;
}

/**
 * Full Institutional Quantitative Indicator Suite:
 * - SMA-seeded EMA(20), EMA(50), EMA(200)
 * - Exact Wilder-seeded ATR(14), RSI(14), ADX(14) (+DI / -DI)
 * - MACD(12, 26, 9) Histogram + Slope
 * - True TTM Squeeze (BB [20, 2.0σ] inside Keltner [20, 1.5×ATR])
 * - Institutional L3 Gemini Flow Oscillator (Volume-Weighted Climax + Stochastic Typical Pressure, independent from RSI 1978)
 * - Corrected Relative Volume (pace-adjusted live bars & range velocity proxy when FX zero-volume)
 */
function computeIndicators(bars: RawBar[], decimals: number, barPeriodSec = 3600): ComputedIndicators {
  if (bars.length === 0) {
    return {
      ema9Series: [],
      ema20Series: [],
      ema50Series: [],
      ema200Series: [],
      atr14Series: [],
      rsi14Series: [],
      adx14Series: [],
      plusDiSeries: [],
      minusDiSeries: [],
      rvolSeries: [],
      squeezeSeries: [],
      macdLineSeries: [],
      macdSignalSeries: [],
      macdHistSeries: [],
      l3FastSeries: [],
      l3SlowSeries: [],
      latestEma9: 0,
      latestEma20: 0,
      latestEma50: 0,
      latestEma200: 0,
      latestAtr14: 0,
      latestRsi14: 50,
      latestAdx14: 20,
      latestPlusDi: 20,
      latestMinusDi: 20,
      latestRvol: 1,
      latestRvolSource: 'Range Velocity',
      latestHasExchangeVol: false,
      latestInSqueeze: false,
      prevInSqueeze: false,
      latestMacdHist: 0,
      prevMacdHist: 0,
    };
  }

  const closes = bars.map((b) => b.close);
  const ema9Raw = computeSmaSeededEmaSeries(closes, 9);
  const ema12Raw = computeSmaSeededEmaSeries(closes, 12);
  const ema20Raw = computeSmaSeededEmaSeries(closes, 20);
  const ema26Raw = computeSmaSeededEmaSeries(closes, 26);
  const ema50Raw = computeSmaSeededEmaSeries(closes, 50);
  const ema200Raw = computeSmaSeededEmaSeries(closes, 200);
  const macdLines = ema12Raw.map((e12, idx) => e12 - ema26Raw[idx]);
  const macdSignalRaw = computeSmaSeededEmaSeries(macdLines, 9);

  const n = bars.length;
  const minTick = Math.pow(10, -decimals);

  // True Range & Directional Movement arrays
  const trArr = new Array<number>(n);
  const plusDmArr = new Array<number>(n);
  const minusDmArr = new Array<number>(n);
  const gains = new Array<number>(n).fill(0);
  const losses = new Array<number>(n).fill(0);

  for (let i = 0; i < n; i++) {
    const b = bars[i];
    const prev = i > 0 ? bars[i - 1] : b;
    trArr[i] = Math.max(
      b.high - b.low,
      i > 0 ? Math.abs(b.high - prev.close) : 0,
      i > 0 ? Math.abs(b.low - prev.close) : 0
    );
    const upMove = i > 0 ? b.high - prev.high : 0;
    const downMove = i > 0 ? prev.low - b.low : 0;
    plusDmArr[i] = upMove > downMove && upMove > 0 ? upMove : 0;
    minusDmArr[i] = downMove > upMove && downMove > 0 ? downMove : 0;
    if (i > 0) {
      const delta = b.close - prev.close;
      gains[i] = delta > 0 ? delta : 0;
      losses[i] = delta < 0 ? -delta : 0;
    }
  }

  // Exact Wilder Seeding over 1..14
  const atrRaw = new Array<number>(n);
  const rsi14Series = new Array<number>(n);
  const plusDiSeries = new Array<number>(n);
  const minusDiSeries = new Array<number>(n);
  const adx14Series = new Array<number>(n);

  let wilderAtr = trArr[0];
  let smoothTr = trArr[0];
  let smoothPlusDm = 0;
  let smoothMinusDm = 0;
  let avgGain = 0;
  let avgLoss = 0;
  const dxArr = new Array<number>(n).fill(0);

  for (let i = 0; i < n; i++) {
    if (i === 0) {
      wilderAtr = Math.max(minTick, trArr[0]);
      atrRaw[0] = wilderAtr;
      rsi14Series[0] = 50;
      plusDiSeries[0] = 20;
      minusDiSeries[0] = 20;
      dxArr[0] = 0;
      continue;
    }

    if (i <= 14) {
      // Build exact arithmetic seeds across the first 14 transitions
      const trSlice = trArr.slice(1, i + 1);
      wilderAtr = trSlice.reduce((s, x) => s + x, 0) / trSlice.length;
      smoothTr = trSlice.reduce((s, x) => s + x, 0);
      smoothPlusDm = plusDmArr.slice(1, i + 1).reduce((s, x) => s + x, 0);
      smoothMinusDm = minusDmArr.slice(1, i + 1).reduce((s, x) => s + x, 0);
      avgGain = gains.slice(1, i + 1).reduce((s, x) => s + x, 0) / i;
      avgLoss = losses.slice(1, i + 1).reduce((s, x) => s + x, 0) / i;
    } else {
      wilderAtr = (wilderAtr * 13 + trArr[i]) / 14;
      smoothTr = smoothTr - smoothTr / 14 + trArr[i];
      smoothPlusDm = smoothPlusDm - smoothPlusDm / 14 + plusDmArr[i];
      smoothMinusDm = smoothMinusDm - smoothMinusDm / 14 + minusDmArr[i];
      avgGain = (avgGain * 13 + gains[i]) / 14;
      avgLoss = (avgLoss * 13 + losses[i]) / 14;
    }

    atrRaw[i] = Math.max(minTick, wilderAtr);

    const pDi = smoothTr > 1e-8 ? (smoothPlusDm / smoothTr) * 100 : 20;
    const mDi = smoothTr > 1e-8 ? (smoothMinusDm / smoothTr) * 100 : 20;
    plusDiSeries[i] = roundTo(pDi, 1);
    minusDiSeries[i] = roundTo(mDi, 1);
    const diSum = pDi + mDi;
    dxArr[i] = diSum > 1e-6 ? (Math.abs(pDi - mDi) / diSum) * 100 : 0;

    if (avgGain === 0 && avgLoss === 0) {
      rsi14Series[i] = 50;
    } else if (avgLoss <= 1e-12) {
      rsi14Series[i] = 99;
    } else {
      const rs = avgGain / avgLoss;
      rsi14Series[i] = roundTo(100 - 100 / (1 + rs), 1);
    }
  }

  // Seed ADX properly over bars 14..27, then apply Wilder smoothing from 28+
  let runningAdx = 20;
  for (let i = 0; i < n; i++) {
    if (i < 14) {
      const validDx = dxArr.slice(1, i + 1);
      adx14Series[i] = validDx.length > 0 ? roundTo(validDx.reduce((a, b) => a + b, 0) / validDx.length, 1) : 20;
    } else if (i < 28) {
      const dxSlice = dxArr.slice(14, i + 1);
      runningAdx = dxSlice.reduce((a, b) => a + b, 0) / dxSlice.length;
      adx14Series[i] = roundTo(runningAdx, 1);
    } else {
      runningAdx = (runningAdx * 13 + dxArr[i]) / 14;
      adx14Series[i] = roundTo(runningAdx, 1);
    }
  }

  const closedRealVolCount = bars
    .slice(0, Math.max(0, n - 1))
    .filter((b) => b.hasRealVolume && b.volume > 0).length;
  const usesExchangeVolume = closedRealVolCount >= 6;

  const ema9Series = new Array<number>(n);
  const ema20Series = new Array<number>(n);
  const ema50Series = new Array<number>(n);
  const ema200Series = new Array<number>(n);
  const atr14Series = new Array<number>(n);
  const rvolSeries = new Array<number>(n);
  const squeezeSeries = new Array<boolean>(n);
  const macdLineSeries = new Array<number>(n);
  const macdSignalSeries = new Array<number>(n);
  const macdHistSeries = new Array<number>(n);
  const l3FastRaw = new Array<number>(n);

  for (let i = 0; i < n; i++) {
    const b = bars[i];
    const atr = atrRaw[i];
    const tr = trArr[i];
    const ema9 = ema9Raw[i];
    const ema20 = ema20Raw[i];
    const ema50 = ema50Raw[i];
    const ema200 = ema200Raw[i];
    const macdHist = macdLines[i] - macdSignalRaw[i];

    // Accurate RVOL calculation: prevents unfinished opening-minute candle volume collapse
    let rvol = 1.0;
    const rangeVelocity = atr > 0 ? clamp(tr / atr, 0.35, 3.6) : 1.0;

    if (usesExchangeVolume) {
      const volWinStart = Math.max(0, i - 20);
      let volSum = 0;
      let volCount = 0;
      for (let j = volWinStart; j < i; j++) {
        if (bars[j].hasRealVolume && bars[j].volume > 0) {
          volSum += bars[j].volume;
          volCount++;
        }
      }
      const volSma = volCount > 0 ? volSum / volCount : 0;
      if (volSma > 0) {
        if (i === n - 1) {
          let lastClosedVol = 0;
          for (let k = i - 1; k >= 0; k--) {
            if (bars[k].hasRealVolume && bars[k].volume > 0) {
              lastClosedVol = bars[k].volume;
              break;
            }
          }
          const closedRatio = lastClosedVol > 0 ? clamp(lastClosedVol / volSma, 0.4, 3.8) : 1.0;

          if (b.hasRealVolume && b.volume > 0) {
            const rawElapsedSec = Math.max(30, Date.now() / 1000 - b.tsSec);
            const elapsedFrac = clamp(rawElapsedSec / barPeriodSec, 0.03, 1.0);
            const paceProjectedRatio = clamp((b.volume / elapsedFrac) / volSma, 0.35, 3.8);
            // Smoothly transition from prior closed bar + live range velocity to full live pace as the bar matures
            const liveWeight = elapsedFrac >= 0.25 ? 0.85 : clamp(elapsedFrac * 2.8, 0.15, 0.7);
            const blended =
              paceProjectedRatio * liveWeight + (closedRatio * 0.55 + rangeVelocity * 0.45) * (1 - liveWeight);
            const floorFromImpulse = rangeVelocity >= 0.95 ? rangeVelocity : 0;
            rvol = roundTo(clamp(Math.max(blended, floorFromImpulse), 0.45, 3.8), 2);
          } else {
            rvol = roundTo(clamp(Math.max(closedRatio * 0.6 + rangeVelocity * 0.4, rangeVelocity >= 0.95 ? rangeVelocity : 0), 0.45, 3.6), 2);
          }
        } else if (b.hasRealVolume && b.volume > 0) {
          rvol = roundTo(clamp(b.volume / volSma, 0.3, 3.8), 2);
        } else {
          rvol = roundTo(rangeVelocity, 2);
        }
      } else {
        rvol = roundTo(rangeVelocity, 2);
      }
    } else {
      if (i === n - 1 && i > 0 && b.high - b.low < atr * 0.2) {
        const prevVel = rvolSeries[i - 1] ?? 1.0;
        rvol = roundTo(clamp(prevVel * 0.72 + rangeVelocity * 0.28, 0.45, 3.2), 2);
      } else {
        rvol = roundTo(rangeVelocity, 2);
      }
    }

    // True TTM Squeeze: BB(20, 2.0σ) inside KC(20, 1.5×ATR)
    const bbStart = Math.max(0, i - 19);
    const bbLen = i - bbStart + 1;
    let closeSum = 0;
    for (let j = bbStart; j <= i; j++) closeSum += bars[j].close;
    const sma20 = closeSum / bbLen;
    let sqDiffSum = 0;
    for (let j = bbStart; j <= i; j++) {
      const diff = bars[j].close - sma20;
      sqDiffSum += diff * diff;
    }
    const stdDev20 = Math.sqrt(sqDiffSum / bbLen);
    const bbUpper = sma20 + 2.0 * stdDev20;
    const bbLower = sma20 - 2.0 * stdDev20;
    const kcUpper = ema20 + 1.5 * atr;
    const kcLower = ema20 - 1.5 * atr;
    const inSqueeze =
      bbLen >= 10 ? bbUpper < kcUpper && bbLower > kcLower : b.high - b.low < atr * 0.78;

    // Genuine Institutional L3 Gemini Flow Oscillator:
    // Blends 14-bar Stochastic Range Position + Volume-Weighted Climax Money Flow CLV + Normalized MACD Velocity
    const stStart = Math.max(0, i - 13);
    let hh = b.high;
    let ll = b.low;
    let clvFlowSum = 0;
    let flowWeightSum = 0;
    for (let j = stStart; j <= i; j++) {
      const jb = bars[j];
      if (jb.high > hh) hh = jb.high;
      if (jb.low < ll) ll = jb.low;
      const span = Math.max(minTick, jb.high - jb.low);
      const clv = (jb.close - jb.low - (jb.high - jb.close)) / span; // [-1 .. +1] buying vs selling close pressure
      const w = jb.hasRealVolume && jb.volume > 0 ? jb.volume : span;
      clvFlowSum += clv * w;
      flowWeightSum += w;
    }
    const stochK = hh > ll ? ((b.close - ll) / (hh - ll)) * 100 : 50;
    const mfiFlow = flowWeightSum > 0 ? ((clvFlowSum / flowWeightSum) + 1) * 50 : 50; // [0..100]
    const emaImpulse = clamp(50 + ((b.close - ema20) / Math.max(minTick, atr)) * 12, 8, 92);
    l3FastRaw[i] = clamp(stochK * 0.45 + mfiFlow * 0.35 + emaImpulse * 0.2, 4, 96);

    ema9Series[i] = roundTo(ema9, decimals);
    ema20Series[i] = roundTo(ema20, decimals);
    ema50Series[i] = roundTo(ema50, decimals);
    ema200Series[i] = roundTo(ema200, decimals);
    atr14Series[i] = roundTo(atr, decimals);
    rvolSeries[i] = rvol;
    squeezeSeries[i] = inSqueeze;
    macdLineSeries[i] = roundTo(macdLines[i], decimals + 2);
    macdSignalSeries[i] = roundTo(macdSignalRaw[i], decimals + 2);
    macdHistSeries[i] = roundTo(macdHist, decimals + 2);
  }

  // Smooth L3 Fast (EMA 3) and Slow Signal (EMA 7) so crosses genuinely lead/lag price order flow
  const l3FastSmoothed = computeSmaSeededEmaSeries(l3FastRaw, 3);
  const l3SlowSmoothed = computeSmaSeededEmaSeries(l3FastSmoothed, 7);
  const l3FastSeries = l3FastSmoothed.map((v) => roundTo(clamp(v, 4, 96), 1));
  const l3SlowSeries = l3SlowSmoothed.map((v) => roundTo(clamp(v, 4, 96), 1));

  const lastIdx = n - 1;
  const lastBar = bars[lastIdx];
  const latestRvolSource = usesExchangeVolume
    ? lastBar.hasRealVolume && lastBar.volume > 0
      ? 'Live Pace Volume'
      : 'Closed Bar Vol + Range Velocity'
    : 'Range Velocity Proxy';

  return {
    ema9Series,
    ema20Series,
    ema50Series,
    ema200Series,
    atr14Series,
    rsi14Series,
    adx14Series,
    plusDiSeries,
    minusDiSeries,
    rvolSeries,
    squeezeSeries,
    macdLineSeries,
    macdSignalSeries,
    macdHistSeries,
    l3FastSeries,
    l3SlowSeries,
    latestEma9: ema9Series[lastIdx],
    latestEma20: ema20Series[lastIdx],
    latestEma50: ema50Series[lastIdx],
    latestEma200: ema200Series[lastIdx],
    latestAtr14: atr14Series[lastIdx],
    latestRsi14: rsi14Series[lastIdx],
    latestAdx14: adx14Series[lastIdx],
    latestPlusDi: plusDiSeries[lastIdx],
    latestMinusDi: minusDiSeries[lastIdx],
    latestRvol: rvolSeries[lastIdx],
    latestRvolSource,
    latestHasExchangeVol: usesExchangeVolume,
    latestInSqueeze: squeezeSeries[lastIdx],
    prevInSqueeze: lastIdx > 0 ? squeezeSeries[lastIdx - 1] : false,
    latestMacdHist: macdHistSeries[lastIdx],
    prevMacdHist: lastIdx > 0 ? macdHistSeries[lastIdx - 1] : macdHistSeries[lastIdx],
  };
}

interface UnmitigatedFvg {
  type: 'BULL' | 'BEAR';
  top: number;
  bottom: number;
  mid: number;
  barIndex: number;
}

function findUnmitigatedFvgs(bars: RawBar[], atr: number, decimals: number): UnmitigatedFvg[] {
  const found: UnmitigatedFvg[] = [];
  const start = Math.max(2, bars.length - 22);
  for (let i = start; i < bars.length; i++) {
    const c1 = bars[i - 2];
    const c3 = bars[i];

    // Bearish FVG: c1.low > c3.high, unmitigated if no subsequent bar closed above c1.low
    if (c1.low - c3.high >= atr * 0.08) {
      let mitigated = false;
      for (let k = i + 1; k < bars.length; k++) {
        if (bars[k].close > c1.low) {
          mitigated = true;
          break;
        }
      }
      if (!mitigated) {
        found.push({
          type: 'BEAR',
          top: roundTo(c1.low, decimals),
          bottom: roundTo(c3.high, decimals),
          mid: roundTo((c1.low + c3.high) / 2, decimals),
          barIndex: i,
        });
      }
    }

    // Bullish FVG: c3.low > c1.high, unmitigated if no subsequent bar closed below c1.high
    if (c3.low - c1.high >= atr * 0.08) {
      let mitigated = false;
      for (let k = i + 1; k < bars.length; k++) {
        if (bars[k].close < c1.high) {
          mitigated = true;
          break;
        }
      }
      if (!mitigated) {
        found.push({
          type: 'BULL',
          top: roundTo(c3.low, decimals),
          bottom: roundTo(c1.high, decimals),
          mid: roundTo((c3.low + c1.high) / 2, decimals),
          barIndex: i,
        });
      }
    }
  }
  return found;
}

function findRecentFractalSwings(bars: RawBar[]): { swingHigh: number; swingLow: number } {
  if (bars.length < 7) {
    const last = bars[bars.length - 1];
    return { swingHigh: last?.high ?? 0, swingLow: last?.low ?? 0 };
  }
  const end = bars.length - 2;
  const start = Math.max(2, bars.length - 24);
  let lastSwingHigh: number | null = null;
  let lastSwingLow: number | null = null;

  for (let i = end - 1; i >= start; i--) {
    const h = bars[i].high;
    const l = bars[i].low;
    if (
      lastSwingHigh === null &&
      h >= bars[i - 1].high &&
      h >= bars[i - 2].high &&
      h >= bars[i + 1].high
    ) {
      lastSwingHigh = h;
    }
    if (
      lastSwingLow === null &&
      l <= bars[i - 1].low &&
      l <= bars[i - 2].low &&
      l <= bars[i + 1].low
    ) {
      lastSwingLow = l;
    }
    if (lastSwingHigh !== null && lastSwingLow !== null) break;
  }

  const windowSlice = bars.slice(Math.max(0, bars.length - 16), bars.length - 1);
  return {
    swingHigh: lastSwingHigh ?? Math.max(...windowSlice.map((b) => b.high)),
    swingLow: lastSwingLow ?? Math.min(...windowSlice.map((b) => b.low)),
  };
}

function detectRsiDivergence(
  bars: RawBar[],
  rsiSeries: number[],
  atr: number
): 'BULLISH' | 'BEARISH' | 'NONE' {
  if (bars.length < 24 || rsiSeries.length !== bars.length) return 'NONE';
  const end = bars.length - 2;
  const start = Math.max(2, bars.length - 36);

  const swingHighs: { idx: number; price: number; rsi: number }[] = [];
  const swingLows: { idx: number; price: number; rsi: number }[] = [];

  for (let i = start; i <= end - 1; i++) {
    if (
      bars[i].high >= bars[i - 1].high &&
      bars[i].high >= bars[i - 2].high &&
      bars[i].high > bars[i + 1].high
    ) {
      swingHighs.push({ idx: i, price: bars[i].high, rsi: rsiSeries[i] });
    }
    if (
      bars[i].low <= bars[i - 1].low &&
      bars[i].low <= bars[i - 2].low &&
      bars[i].low < bars[i + 1].low
    ) {
      swingLows.push({ idx: i, price: bars[i].low, rsi: rsiSeries[i] });
    }
  }

  if (swingLows.length >= 2) {
    const p1 = swingLows[swingLows.length - 2];
    const p2 = swingLows[swingLows.length - 1];
    if (p2.price < p1.price - atr * 0.12 && p2.rsi > p1.rsi + 2.5 && p2.rsi < 48) {
      return 'BULLISH';
    }
  }
  if (swingHighs.length >= 2) {
    const p1 = swingHighs[swingHighs.length - 2];
    const p2 = swingHighs[swingHighs.length - 1];
    if (p2.price > p1.price + atr * 0.12 && p2.rsi < p1.rsi - 2.5 && p2.rsi > 52) {
      return 'BEARISH';
    }
  }
  return 'NONE';
}

function detectCandlePattern(bars: RawBar[], atr: number): string | null {
  if (bars.length < 4 || atr <= 0) return null;
  const b = bars[bars.length - 2]; // most recently closed bar
  const prev = bars[bars.length - 3];
  const body = Math.abs(b.close - b.open);
  const prevBody = Math.abs(prev.close - prev.open);
  const upperWick = b.high - Math.max(b.open, b.close);
  const lowerWick = Math.min(b.open, b.close) - b.low;

  if (
    prev.close < prev.open &&
    b.close > b.open &&
    b.close >= prev.open &&
    b.open <= prev.close &&
    body > prevBody * 1.05
  ) {
    return 'Bullish Engulfing';
  }
  if (
    prev.close > prev.open &&
    b.close < b.open &&
    b.open >= prev.close &&
    b.close <= prev.open &&
    body > prevBody * 1.05
  ) {
    return 'Bearish Engulfing';
  }
  if (lowerWick >= Math.max(body * 1.8, atr * 0.45) && upperWick <= Math.max(body * 0.6, atr * 0.2)) {
    return 'Bullish Pin Bar';
  }
  if (upperWick >= Math.max(body * 1.8, atr * 0.45) && lowerWick <= Math.max(body * 0.6, atr * 0.2)) {
    return 'Bearish Pin Bar';
  }
  if (body >= atr * 0.9) {
    return b.close > b.open ? 'Bullish Displacement' : 'Bearish Displacement';
  }
  return null;
}

function computeRealizedVolAnnualPct(bars1H: RawBar[], isCrypto247 = false): number {
  const closed = bars1H.slice(Math.max(0, bars1H.length - 120), Math.max(1, bars1H.length - 1));
  if (closed.length < 10) return isCrypto247 ? 48 : 18;
  const hourlyReturns: number[] = [];
  for (let i = 1; i < closed.length; i++) {
    const dtHours = (closed[i].tsSec - closed[i - 1].tsSec) / 3600;
    // Skip weekend gaps (> 3h) so gap jumps don't distort continuous annualized volatility
    if (dtHours > 0 && dtHours <= 3 && closed[i - 1].close > 0 && closed[i].close > 0) {
      hourlyReturns.push(Math.log(closed[i].close / closed[i - 1].close) / Math.sqrt(dtHours));
    }
  }
  if (hourlyReturns.length < 8) return isCrypto247 ? 48 : 18;
  const mean = hourlyReturns.reduce((a, b) => a + b, 0) / hourlyReturns.length;
  const variance =
    hourlyReturns.reduce((acc, r) => acc + Math.pow(r - mean, 2), 0) / Math.max(1, hourlyReturns.length - 1);
  const stdHourly = Math.sqrt(variance);
  const tradingHoursPerYear = isCrypto247 ? 365 * 24 : 252 * 23;
  return clamp(roundTo(stdHourly * Math.sqrt(tradingHoursPerYear) * 100, 2), 4, 185);
}

/**
 * Genuine Causal Walk-Forward Strategy Audit across historical real 1H bars.
 * Tests institutional Liquidity Sweep Reclaim + EMA200/MACD alignment with swing-wick SL (1.15-1.90x ATR)
 * and scaled 1.15R partial -> breakeven -> 2.10R runner rules (conservative SL-first bar resolution).
 */
function runWalkForwardBacktest(
  bars1H: RawBar[],
  ind1H: ComputedIndicators,
  decimals: number,
  spread: number
): WalkForwardStats {
  const endIdx = bars1H.length - 12;
  const startIdx = Math.max(52, bars1H.length - 320);
  if (endIdx <= startIdx) {
    return {
      lookbackBars: Math.max(0, bars1H.length - 1),
      totalSetups: 0,
      wins: 0,
      losses: 0,
      winRatePct: 0,
      profitFactor: 0,
      avgRMultiple: 0,
    };
  }

  let totalSetups = 0;
  let wins = 0;
  let losses = 0;
  let grossProfitR = 0;
  let grossLossR = 0;
  let nextAllowedIdx = startIdx;

  for (let i = startIdx; i < endIdx; i++) {
    if (i < nextAllowedIdx) continue;
    const bar = bars1H[i];
    const ema200 = ind1H.ema200Series[i] ?? ind1H.ema50Series[i];
    const atr = Math.max(Math.pow(10, -decimals) * 5, ind1H.atr14Series[i]);
    const rsi = ind1H.rsi14Series[i];
    const macdHist = ind1H.macdHistSeries[i];
    const prevMacd = i > 0 ? ind1H.macdHistSeries[i - 1] : macdHist;

    const prior8 = bars1H.slice(Math.max(0, i - 8), i);
    if (prior8.length < 4) continue;
    const lo8 = Math.min(...prior8.map((b) => b.low));
    const hi8 = Math.max(...prior8.map((b) => b.high));

    // Causal Liquidity Sweep + Institutional Reclaim (stop run of 8-bar pool + strong reclaim close)
    const bullSweep =
      bar.low < lo8 &&
      bar.close > lo8 &&
      bar.close > bar.open &&
      bar.close - bar.low >= atr * 0.62 &&
      (bar.close > ema200 || macdHist > prevMacd) &&
      rsi < 66;

    const bearSweep =
      bar.high > hi8 &&
      bar.close < hi8 &&
      bar.close < bar.open &&
      bar.high - bar.close >= atr * 0.62 &&
      (bar.close < ema200 || macdHist < prevMacd) &&
      rsi > 34;

    if (!bullSweep && !bearSweep) continue;
    if (bullSweep && bearSweep) continue;

    const dir = bullSweep ? 1 : -1;
    const entry = bar.close;
    const wickAnchor = dir === 1 ? bar.low - atr * 0.25 : bar.high + atr * 0.25;
    const rawRiskDist = Math.abs(entry - wickAnchor);
    const riskDist = clamp(rawRiskDist, atr * 1.2, atr * 1.95) + spread;

    let activeSl = entry - dir * riskDist;
    const tp1 = entry + dir * riskDist * 1.15;
    const tp2 = entry + dir * riskDist * 2.1;

    let tookTp1 = false;
    let outcomeR: number | null = null;
    const maxLookahead = Math.min(bars1H.length - 1, i + 36);

    for (let k = i + 1; k <= maxLookahead; k++) {
      const fBar = bars1H[k];
      if (dir === 1) {
        if (fBar.low <= activeSl) {
          outcomeR = tookTp1 ? 0.5 * 1.15 : -1.0;
          break;
        }
        if (!tookTp1 && fBar.high >= tp1) {
          tookTp1 = true;
          activeSl = entry + spread;
        }
        if (tookTp1 && fBar.high >= tp2) {
          outcomeR = 0.5 * 1.15 + 0.5 * 2.1;
          break;
        }
      } else {
        if (fBar.high >= activeSl) {
          outcomeR = tookTp1 ? 0.5 * 1.15 : -1.0;
          break;
        }
        if (!tookTp1 && fBar.low <= tp1) {
          tookTp1 = true;
          activeSl = entry - spread;
        }
        if (tookTp1 && fBar.low <= tp2) {
          outcomeR = 0.5 * 1.15 + 0.5 * 2.1;
          break;
        }
      }
    }

    if (outcomeR === null) {
      const exitClose = bars1H[maxLookahead].close;
      const openHalfR = clamp(((exitClose - entry) * dir) / riskDist, -1.0, 2.1);
      outcomeR = tookTp1 ? 0.5 * 1.15 + 0.5 * Math.max(0, openHalfR) : openHalfR;
    }

    totalSetups++;
    if (outcomeR > 0.05) {
      wins++;
      grossProfitR += outcomeR;
    } else if (outcomeR < -0.05) {
      losses++;
      grossLossR += Math.abs(outcomeR);
    }

    nextAllowedIdx = i + 5;
  }

  const winRatePct = totalSetups > 0 ? roundTo((wins / totalSetups) * 100, 1) : 0;
  const profitFactor =
    grossLossR > 0 ? roundTo(grossProfitR / grossLossR, 2) : grossProfitR > 0 ? 3.0 : 0;
  const avgRMultiple =
    totalSetups > 0 ? roundTo((grossProfitR - grossLossR) / totalSetups, 2) : 0;

  return {
    lookbackBars: endIdx - startIdx,
    totalSetups,
    wins,
    losses,
    winRatePct,
    profitFactor,
    avgRMultiple,
  };
}

function analyzeTimeframeTrend(
  timeframe: TimeframeType,
  bars: RawBar[],
  decimals: number,
  barPeriodSec: number
): {
  cell: TimeframeTrendCell;
  ind: ComputedIndicators;
  fvgs: UnmitigatedFvg[];
  swingHigh: number;
  swingLow: number;
} {
  const ind = computeIndicators(bars, decimals, barPeriodSec);
  if (bars.length < 5) {
    return {
      cell: {
        timeframe,
        bias: 'NEUTRAL',
        strength: 50,
        emaRelation: 'قرب المتوسط',
        emaRelationEn: 'Near EMA',
        structureCode: 'RANGE',
        momentumValue: 50,
        adx14: 20,
        rvol: 1,
        inSqueeze: false,
      },
      ind,
      fvgs: [],
      swingHigh: 0,
      swingLow: 0,
    };
  }

  const last = bars[bars.length - 1];
  const prevClosed = bars[bars.length - 2];
  const lookback3 = bars[Math.max(0, bars.length - 4)];
  const ema9 = ind.latestEma9;
  const ema20 = ind.latestEma20;
  const ema50 = ind.latestEma50;
  const atr = ind.latestAtr14 || 1;
  const rsi = ind.latestRsi14;
  const adx = ind.latestAdx14;
  const macdHist = ind.latestMacdHist;
  const prev2Macd =
    ind.macdHistSeries.length >= 3
      ? ind.macdHistSeries[ind.macdHistSeries.length - 3]
      : ind.prevMacdHist;
  const macdRising = macdHist > ind.prevMacdHist;
  const macdRising2 = macdHist > ind.prevMacdHist && ind.prevMacdHist > prev2Macd;
  const macdFalling = macdHist < ind.prevMacdHist;
  const macdFalling2 = macdHist < ind.prevMacdHist && ind.prevMacdHist < prev2Macd;
  const impulseAtr = (last.close - lookback3.close) / atr;
  const barDeltaAtr = (last.close - last.open) / atr;
  const diBull = ind.latestPlusDi > ind.latestMinusDi;
  const diBear = ind.latestMinusDi > ind.latestPlusDi;

  // Detect active fast reversal / breakout impulses that shouldn't wait 3 hours for EMA20/EMA50 to cross
  const bullReversalSurge =
    last.close > ema9 &&
    ((impulseAtr >= 0.52 && (macdRising || diBull || rsi >= 44)) ||
      (barDeltaAtr >= 0.45 && macdRising) ||
      (macdRising2 && last.close > prevClosed.high && impulseAtr >= 0.35));

  const bearReversalDrop =
    last.close < ema9 &&
    ((impulseAtr <= -0.52 && (macdFalling || diBear || rsi <= 56)) ||
      (barDeltaAtr <= -0.45 && macdFalling) ||
      (macdFalling2 && last.close < prevClosed.low && impulseAtr <= -0.35));

  // Prevent lagging EMA20/50 trend from staying frozen while price & MACD curl strongly against it
  const stallingAgainstBull =
    last.close < ema9 &&
    (macdFalling2 || impulseAtr <= -0.4 || (rsi > 72 && macdFalling));
  const stallingAgainstBear =
    last.close > ema9 &&
    (macdRising2 || impulseAtr >= 0.4 || (rsi < 28 && macdRising));

  let bias: TrendBias = 'NEUTRAL';
  let emaRelation = 'تقاطع عرضي / انتقال زخم';
  let emaRelationEn = 'Consolidating / Transition';

  if (bearReversalDrop && (ema20 >= ema50 || last.close > ema20)) {
    bias = 'BEARISH';
    emaRelation = 'انعكاس هابط سريع تحت EMA9';
    emaRelationEn = 'Fast Bearish Reversal (<EMA9)';
  } else if (bullReversalSurge && (ema20 <= ema50 || last.close < ema20)) {
    bias = 'BULLISH';
    emaRelation = 'انعكاس صاعد سريع فوق EMA9';
    emaRelationEn = 'Fast Bullish Reversal (>EMA9)';
  } else if (
    last.close > ema20 &&
    ema20 >= ema50 &&
    !stallingAgainstBull &&
    (rsi >= 50 || macdHist > 0 || macdRising || impulseAtr >= 0.35)
  ) {
    bias = 'BULLISH';
    emaRelation = 'فوق EMA 20/50';
    emaRelationEn = 'Above EMA 20/50';
  } else if (
    last.close < ema20 &&
    ema20 <= ema50 &&
    !stallingAgainstBear &&
    (rsi <= 50 || macdHist < 0 || macdFalling || impulseAtr <= -0.35)
  ) {
    bias = 'BEARISH';
    emaRelation = 'تحت EMA 20/50';
    emaRelationEn = 'Below EMA 20/50';
  } else if (
    last.close > ema9 &&
    ema9 > ema20 &&
    !stallingAgainstBull &&
    (impulseAtr >= 0.3 || macdRising || rsi >= 51)
  ) {
    bias = 'BULLISH';
    emaRelation = 'اختراق زخم EMA9/20';
    emaRelationEn = 'Fast EMA9/20 Surge';
  } else if (
    last.close < ema9 &&
    ema9 < ema20 &&
    !stallingAgainstBear &&
    (impulseAtr <= -0.3 || macdFalling || rsi <= 49)
  ) {
    bias = 'BEARISH';
    emaRelation = 'كسر زخم EMA9/20';
    emaRelationEn = 'Fast EMA9/20 Drop';
  } else if (impulseAtr >= 0.65 && last.close > ema9) {
    bias = 'BULLISH';
    emaRelation = 'انفجار سعري صاعد';
    emaRelationEn = 'Bullish Impulse Displacement';
  } else if (impulseAtr <= -0.65 && last.close < ema9) {
    bias = 'BEARISH';
    emaRelation = 'انفجار بيعي هابط';
    emaRelationEn = 'Bearish Impulse Displacement';
  } else if (last.close > ema20 && !stallingAgainstBull && rsi >= 52 && diBull && macdRising) {
    bias = 'BULLISH';
    emaRelation = 'فوق EMA 20';
    emaRelationEn = 'Above EMA 20';
  } else if (last.close < ema20 && !stallingAgainstBear && rsi <= 48 && diBear && macdFalling) {
    bias = 'BEARISH';
    emaRelation = 'تحت EMA 20';
    emaRelationEn = 'Below EMA 20';
  } else if (stallingAgainstBear) {
    emaRelation = 'ارتداد من قاع · زخم صاعد';
    emaRelationEn = 'Oversold/Bounce Transition';
  } else if (stallingAgainstBull) {
    emaRelation = 'تباطؤ قمة · ضغط تصحيحي';
    emaRelationEn = 'Overbought/Fade Transition';
  }

  const { swingHigh, swingLow } = findRecentFractalSwings(bars);
  const fvgs = findUnmitigatedFvgs(bars, atr, decimals);

  let structureCode: TimeframeTrendCell['structureCode'] = 'RANGE';
  if (last.close > swingHigh && (impulseAtr >= 0.25 || barDeltaAtr >= 0.2)) {
    structureCode = ema20 >= ema50 ? 'BOS ↑' : 'CHoCH ↑';
  } else if (last.close < swingLow && (impulseAtr <= -0.25 || barDeltaAtr <= -0.2)) {
    structureCode = ema20 <= ema50 ? 'BOS ↓' : 'CHoCH ↓';
  } else if (bullReversalSurge && (impulseAtr >= 0.7 || last.close > swingHigh)) {
    structureCode = ema20 >= ema50 ? 'BOS ↑' : 'CHoCH ↑';
  } else if (bearReversalDrop && (impulseAtr <= -0.7 || last.close < swingLow)) {
    structureCode = ema20 <= ema50 ? 'BOS ↓' : 'CHoCH ↓';
  } else if (fvgs.length > 0 && Math.abs(last.close - fvgs[fvgs.length - 1].mid) <= atr * 0.9 && bias !== 'NEUTRAL') {
    structureCode = 'FVG';
  } else if (bias === 'BULLISH' && (adx >= 20 || impulseAtr >= 0.5)) {
    structureCode = ema20 >= ema50 ? 'BOS ↑' : 'CHoCH ↑';
  } else if (bias === 'BEARISH' && (adx >= 20 || impulseAtr <= -0.5)) {
    structureCode = ema20 <= ema50 ? 'BOS ↓' : 'CHoCH ↓';
  }

  const distScore = Math.min(26, (Math.abs(last.close - ema50) / atr) * 11);
  const adxScore = Math.min(28, Math.max(0, (adx - 14) * 1.1));
  const rsiScore = Math.min(22, Math.abs(rsi - 50) * 0.9);
  const impulseBonus = Math.min(14, Math.abs(impulseAtr) * 8);
  const volBonus = ind.latestRvol >= 1.2 ? 8 : ind.latestRvol >= 1.0 ? 4 : 0;
  const strength =
    bias === 'NEUTRAL'
      ? Math.round(Math.min(58, Math.max(32, 34 + impulseBonus * 0.6)))
      : Math.round(Math.min(98, Math.max(38, 22 + distScore + adxScore + rsiScore + impulseBonus + volBonus)));

  return {
    cell: {
      timeframe,
      bias,
      strength,
      emaRelation,
      emaRelationEn,
      structureCode,
      momentumValue: rsi,
      adx14: adx,
      rvol: ind.latestRvol,
      inSqueeze: ind.latestInSqueeze,
    },
    ind,
    fvgs,
    swingHigh,
    swingLow,
  };
}

function summarizeOverallBias(
  trends: Record<MatrixTimeframeType, TimeframeTrendCell>,
  adx1H: number,
  trend5m?: TimeframeTrendCell
): {
  alignedCount: number;
  overallBias: TrendBias;
  overallLabelAr: string;
  overallLabelEn: string;
  regimeAr: string;
  regimeEn: string;
} {
  const cells = Object.values(trends);
  const bulls = cells.filter((c) => c.bias === 'BULLISH').length;
  const bears = cells.filter((c) => c.bias === 'BEARISH').length;

  const fastBullShift =
    trend5m?.bias === 'BULLISH' &&
    trends['15m'].bias === 'BULLISH' &&
    (trends['1H'].bias === 'BULLISH' || (trends['1H'].bias === 'NEUTRAL' && bears < 2));
  const fastBearShift =
    trend5m?.bias === 'BEARISH' &&
    trends['15m'].bias === 'BEARISH' &&
    (trends['1H'].bias === 'BEARISH' || (trends['1H'].bias === 'NEUTRAL' && bulls < 2));

  // Detect active intraday reversal against a lagging higher-timeframe trend (prevents stuck BULLISH/BEARISH labels)
  const intradayFlipAgainstBull =
    trend5m?.bias === 'BEARISH' && trends['15m'].bias === 'BEARISH';
  const intradayFlipAgainstBear =
    trend5m?.bias === 'BULLISH' && trends['15m'].bias === 'BULLISH';

  const regimeAr =
    fastBullShift || fastBearShift
      ? 'زخم لحظي نشط متزامن'
      : adx1H >= 28
      ? 'ترند مؤسساتي قوي'
      : adx1H >= 20
      ? 'اتجاه نشط منتظم'
      : trend5m && trend5m.bias !== 'NEUTRAL'
      ? 'تحول زخم لحظي سريع'
      : 'نطاق تجميع سيولة';
  const regimeEn =
    fastBullShift || fastBearShift
      ? 'Synchronized Intraday Impulse'
      : adx1H >= 28
      ? 'Strong Institutional Trend'
      : adx1H >= 20
      ? 'Active Directional Flow'
      : trend5m && trend5m.bias !== 'NEUTRAL'
      ? 'Fast Intraday Impulse'
      : 'Range Accumulation';

  if (bulls >= 3) {
    if (intradayFlipAgainstBull && trends['1D'].bias !== 'BULLISH') {
      return {
        alignedCount: 2,
        overallBias: 'NEUTRAL',
        overallLabelAr: 'تصحيح هابط لحظي (5m/15m) ضد 1H',
        overallLabelEn: 'Intraday Bearish Pullback (5m/15m) vs 1H',
        regimeAr,
        regimeEn,
      };
    }
    return {
      alignedCount: bulls,
      overallBias: 'BULLISH',
      overallLabelAr: bulls === 4 ? 'اتجاه صاعد كامل (4/4)' : 'اتجاه صاعد غالب (3/4)',
      overallLabelEn: bulls === 4 ? 'Full Bullish Alignment (4/4)' : 'Dominant Bullish Bias (3/4)',
      regimeAr,
      regimeEn,
    };
  }
  if (bears >= 3) {
    if (intradayFlipAgainstBear && trends['1D'].bias !== 'BEARISH') {
      return {
        alignedCount: 2,
        overallBias: 'NEUTRAL',
        overallLabelAr: 'ارتداد صاعد لحظي (5m/15m) ضد 1H',
        overallLabelEn: 'Intraday Bullish Bounce (5m/15m) vs 1H',
        regimeAr,
        regimeEn,
      };
    }
    return {
      alignedCount: bears,
      overallBias: 'BEARISH',
      overallLabelAr: bears === 4 ? 'اتجاه هابط كامل (4/4)' : 'اتجاه هابط غالب (3/4)',
      overallLabelEn: bears === 4 ? 'Full Bearish Alignment (4/4)' : 'Dominant Bearish Bias (3/4)',
      regimeAr,
      regimeEn,
    };
  }
  if (fastBullShift) {
    return {
      alignedCount: Math.max(2, bulls),
      overallBias: 'BULLISH',
      overallLabelAr: 'انطلاق صاعد سريع (5m/15m)',
      overallLabelEn: 'Live Bullish Reversal Impulse',
      regimeAr,
      regimeEn,
    };
  }
  if (fastBearShift) {
    return {
      alignedCount: Math.max(2, bears),
      overallBias: 'BEARISH',
      overallLabelAr: 'هبوط سريع متزامن (5m/15m)',
      overallLabelEn: 'Live Bearish Breakdown Impulse',
      regimeAr,
      regimeEn,
    };
  }
  if (bulls === 2 && bears === 2) {
    if (trends['1H'].bias === 'BULLISH' && (trends['15m'].bias === 'BULLISH' || trend5m?.bias === 'BULLISH') && trend5m?.bias !== 'BEARISH') {
      return {
        alignedCount: 2,
        overallBias: 'BULLISH',
        overallLabelAr: 'ارتداد صاعد لحظي',
        overallLabelEn: 'Intraday Bullish Rebound',
        regimeAr,
        regimeEn,
      };
    }
    if (trends['1H'].bias === 'BEARISH' && (trends['15m'].bias === 'BEARISH' || trend5m?.bias === 'BEARISH') && trend5m?.bias !== 'BULLISH') {
      return {
        alignedCount: 2,
        overallBias: 'BEARISH',
        overallLabelAr: 'تصحيح هابط لحظي',
        overallLabelEn: 'Intraday Bearish Pullback',
        regimeAr,
        regimeEn,
      };
    }
    return {
      alignedCount: 2,
      overallBias: 'NEUTRAL',
      overallLabelAr: 'تضارب فريمات — نطاق انتقالي',
      overallLabelEn: 'Mixed Multi-Timeframe — Transition',
      regimeAr,
      regimeEn,
    };
  }
  if (trends['1H'].bias === 'NEUTRAL' && bulls < 3 && bears < 3) {
    return {
      alignedCount: Math.max(bulls, bears),
      overallBias: 'NEUTRAL',
      overallLabelAr: 'نطاق عرضي متوازن (انتظار 1H)',
      overallLabelEn: 'Balanced Range (Awaiting 1H Break)',
      regimeAr,
      regimeEn,
    };
  }
  if ((trends['1H'].bias === 'BULLISH' && intradayFlipAgainstBull) || (trends['1H'].bias === 'BEARISH' && intradayFlipAgainstBear)) {
    return {
      alignedCount: Math.max(bulls, bears),
      overallBias: 'NEUTRAL',
      overallLabelAr: 'مراجعة تصحيح لحظي على 1H',
      overallLabelEn: '1H Intraday Pullback Review',
      regimeAr,
      regimeEn,
    };
  }
  const bullWeight = bulls + (trends['1H'].bias === 'BULLISH' ? 1 : 0);
  const bearWeight = bears + (trends['1H'].bias === 'BEARISH' ? 1 : 0);
  return {
    alignedCount: Math.max(bulls, bears),
    overallBias: bullWeight > bearWeight ? 'BULLISH' : bearWeight > bullWeight ? 'BEARISH' : 'NEUTRAL',
    overallLabelAr:
      bullWeight > bearWeight ? 'ميل صاعد نشط' : bearWeight > bullWeight ? 'ميل هابط نشط' : 'نطاق عرضي متوازن',
    overallLabelEn:
      bullWeight > bearWeight ? 'Active Bullish Tilt' : bearWeight > bullWeight ? 'Active Bearish Tilt' : 'Balanced Consolidation',
    regimeAr,
    regimeEn,
  };
}

function computeSessionVwap(bars15m: RawBar[], fallbackPrice: number, decimals: number): number {
  if (bars15m.length === 0) return roundTo(fallbackPrice, decimals);
  const lastTs = bars15m[bars15m.length - 1].tsSec;
  const d = new Date(lastTs * 1000);
  const utcDayStartSec = Math.floor(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()) / 1000);
  const sessionBars = bars15m.filter((b) => b.tsSec >= utcDayStartSec);
  // Require at least 6 bars (~1.5h) into UTC session before hard-anchoring solely to current day; otherwise extend gracefully to 24 bars
  const slice = sessionBars.length >= 6 ? sessionBars : bars15m.slice(-Math.min(24, bars15m.length));
  let pvSum = 0;
  let volSum = 0;
  for (const b of slice) {
    const typ = (b.high + b.low + b.close) / 3;
    const v = b.hasRealVolume && b.volume > 0 ? b.volume : Math.max(1e-6, b.high - b.low);
    pvSum += typ * v;
    volSum += v;
  }
  if (volSum <= 0) return roundTo(fallbackPrice, decimals);
  return roundTo(pvSum / volSum, decimals);
}

interface RawInstrumentBundle {
  cfg: InstrumentConfig;
  summary: InstrumentTrendSummary;
  bars5m: RawBar[];
  bars15m: RawBar[];
  bars1H: RawBar[];
  bars4H: RawBar[];
  bars1D: RawBar[];
  ind5m: ComputedIndicators;
  ind15m: ComputedIndicators;
  ind1H: ComputedIndicators;
  ind4H: ComputedIndicators;
  fvgs5m: UnmitigatedFvg[];
  fvgs15m: UnmitigatedFvg[];
  fvgs1H: UnmitigatedFvg[];
  swingHigh5m: number;
  swingLow5m: number;
  swingHigh15m: number;
  swingLow15m: number;
  swingHigh1H: number;
  swingLow1H: number;
  swingHigh4H: number;
  swingLow4H: number;
  realizedVolAnnualPct: number;
  rsiDivergence1H: 'BULLISH' | 'BEARISH' | 'NONE';
  candlePattern1H: string | null;
  spread: number;
  walkForward: WalkForwardStats;
}

function buildInstrumentForecast(
  bundle: RawInstrumentBundle,
  allBundlesMap: Map<SignalSymbol, RawInstrumentBundle>,
  macroCtx: CboeMacroContext
): InstrumentForecast {
  const { summary, ind15m, ind1H, fvgs1H, swingHigh1H, swingLow1H, realizedVolAnnualPct, rsiDivergence1H, candlePattern1H, walkForward } =
    bundle;
  const price = summary.price;
  const dec = summary.decimals;
  const atr = Math.max(Math.pow(10, -dec) * 10, summary.atr14);

  // 1. Macro Regime Factor (Weight 22%)
  let macroScore = 0;
  if (summary.trends['1D'].bias === 'BULLISH') macroScore += 32;
  else if (summary.trends['1D'].bias === 'BEARISH') macroScore -= 32;
  if (summary.trends['4H'].bias === 'BULLISH') macroScore += 28;
  else if (summary.trends['4H'].bias === 'BEARISH') macroScore -= 28;
  if (ind1H.latestEma200 > 0) {
    macroScore += price >= ind1H.latestEma200 ? 22 : -22;
  }
  const diDiff = ind1H.latestPlusDi - ind1H.latestMinusDi;
  macroScore += clamp(diDiff * 1.1, -18, 18);
  macroScore = Math.round(clamp(macroScore, -100, 100));

  // 2. Intraday Trend, 5m/15m Pulse & VWAP Factor (Weight 22%)
  let intradayScore = 0;
  if (summary.trends['1H'].bias === 'BULLISH') intradayScore += 28;
  else if (summary.trends['1H'].bias === 'BEARISH') intradayScore -= 28;
  if (summary.trends['15m'].bias === 'BULLISH') intradayScore += 22;
  else if (summary.trends['15m'].bias === 'BEARISH') intradayScore -= 22;
  if (summary.trend5m?.bias === 'BULLISH') intradayScore += 14;
  else if (summary.trend5m?.bias === 'BEARISH') intradayScore -= 14;
  intradayScore += price >= ind1H.latestEma9 ? 14 : -14;
  intradayScore += price >= ind1H.latestEma20 ? 12 : -12;
  intradayScore += price >= summary.vwap ? 16 : -16;
  intradayScore = Math.round(clamp(intradayScore, -100, 100));

  // Damp slow 1D/4H macro drag when fast timeframes & price action cleanly reverse intraday
  if (
    (intradayScore >= 36 && macroScore < -20 && summary.trend5m?.bias === 'BULLISH') ||
    (intradayScore <= -36 && macroScore > 20 && summary.trend5m?.bias === 'BEARISH')
  ) {
    macroScore = Math.round(macroScore * 0.45);
  }

  // 3. Momentum Slope, Exhaustion Relief & RSI Divergence Factor (Weight 18%)
  let momScore = 0;
  const macdAccel = ind1H.latestMacdHist - ind1H.prevMacdHist;
  const prev2Macd1H =
    ind1H.macdHistSeries.length >= 3
      ? ind1H.macdHistSeries[ind1H.macdHistSeries.length - 3]
      : ind1H.prevMacdHist;
  const macdCurlingUp = ind1H.latestMacdHist > ind1H.prevMacdHist && ind1H.prevMacdHist > prev2Macd1H;
  const macdCurlingDown = ind1H.latestMacdHist < ind1H.prevMacdHist && ind1H.prevMacdHist < prev2Macd1H;

  if (ind1H.latestMacdHist > 0) {
    momScore += macdAccel >= 0 ? 38 : macdCurlingDown ? -8 : 14;
  } else if (ind1H.latestMacdHist < 0) {
    momScore += macdAccel <= 0 ? -38 : macdCurlingUp ? 12 : -14;
  }

  const rsi1H = ind1H.latestRsi14;
  if (rsi1H >= 52 && rsi1H <= 71) momScore += 26;
  else if (rsi1H > 71) momScore += macdAccel < 0 ? -12 : 8; // stretched overbought cooling off
  else if (rsi1H <= 48 && rsi1H >= 29) momScore -= 26;
  else if (rsi1H < 29) momScore -= macdAccel > 0 ? -14 : 8; // extreme oversold snapback relief
  if (rsiDivergence1H === 'BULLISH') momScore += 32;
  else if (rsiDivergence1H === 'BEARISH') momScore -= 32;
  momScore = Math.round(clamp(momScore, -100, 100));

  // 4. Smart Money Structure & Headroom Factor (Weight 16%)
  let smcScore = 0;
  const code1H = summary.trends['1H'].structureCode;
  if (code1H === 'BOS ↑' || code1H === 'CHoCH ↑') smcScore += 34;
  else if (code1H === 'BOS ↓' || code1H === 'CHoCH ↓') smcScore -= 34;
  const nearBullFvg = fvgs1H.find((f) => f.type === 'BULL' && Math.abs(price - f.mid) <= atr * 1.4);
  const nearBearFvg = fvgs1H.find((f) => f.type === 'BEAR' && Math.abs(price - f.mid) <= atr * 1.4);
  if (nearBullFvg && !nearBearFvg) smcScore += 28;
  else if (nearBearFvg && !nearBullFvg) smcScore -= 28;
  if (candlePattern1H?.startsWith('Bullish')) smcScore += 26;
  else if (candlePattern1H?.startsWith('Bearish')) smcScore -= 26;
  // Penalize upside if pinned below R1 or downside if pinned on S1
  const distToR1 = summary.r1 - price;
  const distToS1 = price - summary.s1;
  if (distToR1 >= 0 && distToR1 < atr * 0.45 && smcScore > 0) smcScore -= 22;
  if (distToS1 >= 0 && distToS1 < atr * 0.45 && smcScore < 0) smcScore += 22;
  smcScore = Math.round(clamp(smcScore, -100, 100));

  // 5. Volume & TTM Squeeze Expansion Factor (Weight 12%)
  const rvolVal = ind1H.latestRvol;
  const dirSignForVol = macroScore + intradayScore >= 0 ? 1 : -1;
  let volScore = 0;
  if (rvolVal >= 1.2) volScore += dirSignForVol * 55;
  else if (rvolVal >= 0.95) volScore += dirSignForVol * 28;
  else volScore += dirSignForVol * -15; // low participation dampens conviction
  if (ind1H.prevInSqueeze && !ind1H.latestInSqueeze) {
    volScore += dirSignForVol * 35; // Squeeze fired!
  } else if (ind1H.latestInSqueeze) {
    volScore = Math.round(volScore * 0.5); // Compression before release
  }
  volScore = Math.round(clamp(volScore, -100, 100));

  // 6. Real-Time Cross-Asset Macro Wind Factor (Weight 14%)
  const dxyBundle = allBundlesMap.get('DXY');
  const ukOilBundle = allBundlesMap.get('UKOIL');
  const usOilBundle = allBundlesMap.get('USOIL');
  const dxyChangePct = dxyBundle?.summary.changePct ?? 0;
  const dxyBias = dxyBundle?.summary.overallBias ?? 'NEUTRAL';
  const us10yBps = macroCtx.us10y ? Math.round((macroCtx.us10y.price - macroCtx.us10y.prevClose) * 100) : 0;

  let crossScore = 0;
  let macroDriverAr = 'محرك السوق متوازن دون ضغط ماكرو متطرف';
  let macroDriverEn = 'Cross-asset macro flows are balanced without extreme yield/dollar stress';

  if (summary.symbol === 'XAUUSD' || summary.symbol === 'XAGUSD' || summary.symbol === 'EURUSD') {
    // Inverse USD + inverse US10Y yield correlation
    if (dxyChangePct > 0.12 || dxyBias === 'BULLISH') crossScore -= 45;
    else if (dxyChangePct < -0.12 || dxyBias === 'BEARISH') crossScore += 45;
    if (us10yBps >= 3) crossScore -= 35;
    else if (us10yBps <= -3) crossScore += 35;
    if (summary.symbol === 'XAUUSD' && macroCtx.vix && macroCtx.vix.price >= 21) {
      crossScore += 18; // safe-haven bid
    }
    macroDriverAr = `مؤشر الدولار DXY (${dxyChangePct >= 0 ? '+' : ''}${dxyChangePct}%) · عائد 10Y (${us10yBps >= 0 ? '+' : ''}${us10yBps} bps)${macroCtx.gvz ? ` · تذبذب الذهب GVZ ${macroCtx.gvz.price.toFixed(1)}%` : ''}`;
    macroDriverEn = `DXY (${dxyChangePct >= 0 ? '+' : ''}${dxyChangePct}%) · US10Y (${us10yBps >= 0 ? '+' : ''}${us10yBps} bps)${macroCtx.gvz ? ` · CBOE GVZ ${macroCtx.gvz.price.toFixed(1)}%` : ''}`;
  } else if (summary.symbol === 'USOIL' || summary.symbol === 'UKOIL') {
    const peer = summary.symbol === 'USOIL' ? ukOilBundle : usOilBundle;
    const peerChg = peer?.summary.changePct ?? 0;
    if (peer?.summary.overallBias === 'BULLISH' && peerChg > 0.2) crossScore += 55;
    else if (peer?.summary.overallBias === 'BEARISH' && peerChg < -0.2) crossScore -= 55;
    if (dxyChangePct > 0.25) crossScore -= 25;
    else if (dxyChangePct < -0.25) crossScore += 25;
    macroDriverAr = `${summary.symbol === 'USOIL' ? 'برنت' : 'WTI'} المرجعي (${peerChg >= 0 ? '+' : ''}${peerChg}%) · ${macroCtx.ovx ? `تذبذب الطاقة OVX ${macroCtx.ovx.price.toFixed(1)}%` : `ADX ${ind1H.latestAdx14}`}`;
    macroDriverEn = `${summary.symbol === 'USOIL' ? 'Brent' : 'WTI'} peer (${peerChg >= 0 ? '+' : ''}${peerChg}%) · ${macroCtx.ovx ? `CBOE OVX ${macroCtx.ovx.price.toFixed(1)}%` : `ADX ${ind1H.latestAdx14}`}`;
  } else if (summary.symbol === 'BTCUSD' || summary.symbol === 'ETHUSD') {
    const peerSym: SignalSymbol = summary.symbol === 'BTCUSD' ? 'ETHUSD' : 'BTCUSD';
    const peerCrypto = allBundlesMap.get(peerSym);
    const goldBundle = allBundlesMap.get('XAUUSD');
    const peerChg = peerCrypto?.summary.changePct ?? 0;
    const goldChg = goldBundle?.summary.changePct ?? 0;

    if (peerCrypto?.summary.overallBias === 'BULLISH' && peerChg > 0.35) crossScore += 38;
    else if (peerCrypto?.summary.overallBias === 'BEARISH' && peerChg < -0.35) crossScore -= 38;

    if (goldChg > 0.25) crossScore += 22;
    else if (goldChg < -0.25) crossScore -= 22;

    if (dxyChangePct > 0.15 || dxyBias === 'BULLISH') crossScore -= 32;
    else if (dxyChangePct < -0.15 || dxyBias === 'BEARISH') crossScore += 32;

    if (us10yBps >= 4) crossScore -= 20;
    else if (us10yBps <= -4) crossScore += 20;

    if (macroCtx.vix && macroCtx.vix.price >= 26) crossScore -= 14;

    macroDriverAr = `${peerSym === 'ETHUSD' ? 'الإيثيريوم' : 'البيتكوين'} (${peerChg >= 0 ? '+' : ''}${peerChg}%) · الذهب (${goldChg >= 0 ? '+' : ''}${goldChg}%) · DXY (${dxyChangePct >= 0 ? '+' : ''}${dxyChangePct}%) · VIX ${macroCtx.vix ? macroCtx.vix.price.toFixed(1) : '—'}`;
    macroDriverEn = `${peerSym} (${peerChg >= 0 ? '+' : ''}${peerChg}%) · Gold (${goldChg >= 0 ? '+' : ''}${goldChg}%) · DXY (${dxyChangePct >= 0 ? '+' : ''}${dxyChangePct}%) · VIX ${macroCtx.vix ? macroCtx.vix.price.toFixed(1) : '—'}`;
  } else {
    // DXY driven directly by US10Y yields and EURUSD inverse
    if (us10yBps >= 3) crossScore += 55;
    else if (us10yBps <= -3) crossScore -= 55;
    const eurBundle = allBundlesMap.get('EURUSD');
    if (eurBundle && eurBundle.summary.changePct < -0.2) crossScore += 30;
    else if (eurBundle && eurBundle.summary.changePct > 0.2) crossScore -= 30;
    macroDriverAr = `عائد الخزانة US10Y (${us10yBps >= 0 ? '+' : ''}${us10yBps} bps)${macroCtx.vix ? ` · VIX ${macroCtx.vix.price.toFixed(1)}` : ''}`;
    macroDriverEn = `US10Y Treasury Yield (${us10yBps >= 0 ? '+' : ''}${us10yBps} bps)${macroCtx.vix ? ` · VIX ${macroCtx.vix.price.toFixed(1)}` : ''}`;
  }
  crossScore = Math.round(clamp(crossScore, -100, 100));

  const factors: FactorScoreItem[] = [
    {
      key: 'MACRO_REGIME',
      nameAr: 'الهيكل الكلي و EMA 200',
      nameEn: 'Macro Regime & EMA 200',
      score: macroScore,
      weightPct: 22,
      bias: macroScore >= 18 ? 'BULLISH' : macroScore <= -18 ? 'BEARISH' : 'NEUTRAL',
      reading: `1D:${summary.trends['1D'].bias[0]} · 4H:${summary.trends['4H'].bias[0]} · EMA200:${roundTo(ind1H.latestEma200, dec)}`,
      detailAr: `السعر ${price >= ind1H.latestEma200 ? 'أعلى' : 'أسفل'} متوسط 200 ساعة (${roundTo(ind1H.latestEma200, dec)})، ومؤشر ADX=${ind1H.latestAdx14} (+DI ${ind1H.latestPlusDi} / -DI ${ind1H.latestMinusDi}).`,
      detailEn: `Price trades ${price >= ind1H.latestEma200 ? 'above' : 'below'} 1H EMA(200) (${roundTo(ind1H.latestEma200, dec)}); ADX=${ind1H.latestAdx14} (+DI ${ind1H.latestPlusDi} / -DI ${ind1H.latestMinusDi}).`,
    },
    {
      key: 'INTRADAY_TREND',
      nameAr: 'التوافق اللحظي و VWAP',
      nameEn: 'Intraday Flow & VWAP',
      score: intradayScore,
      weightPct: 18,
      bias: intradayScore >= 18 ? 'BULLISH' : intradayScore <= -18 ? 'BEARISH' : 'NEUTRAL',
      reading: `VWAP:${summary.vwap} · EMA20:${ind1H.latestEma20}`,
      detailAr: `السعر ${price >= summary.vwap ? 'أعلى' : 'أسفل'} VWAP الجلسة (${summary.vwap}) و${price >= ind1H.latestEma20 ? 'أعلى' : 'أسفل'} EMA20 (${ind1H.latestEma20}).`,
      detailEn: `Price is ${price >= summary.vwap ? 'above' : 'below'} Session VWAP (${summary.vwap}) and ${price >= ind1H.latestEma20 ? 'above' : 'below'} EMA20 (${ind1H.latestEma20}).`,
    },
    {
      key: 'MOMENTUM_DIV',
      nameAr: 'الزخم MACD والدايفرجنس',
      nameEn: 'MACD & RSI Divergence',
      score: momScore,
      weightPct: 18,
      bias: momScore >= 18 ? 'BULLISH' : momScore <= -18 ? 'BEARISH' : 'NEUTRAL',
      reading: `RSI ${rsi1H} · Div:${rsiDivergence1H}`,
      detailAr: `مؤشر القوة النسبية RSI=${rsi1H} مع MACD Hist=${ind1H.latestMacdHist}${rsiDivergence1H !== 'NONE' ? ` واكتشاف دايفرجنس ${rsiDivergence1H === 'BULLISH' ? 'إيجابي' : 'سلبي'}` : ''}.`,
      detailEn: `RSI(14)=${rsi1H} with MACD Hist=${ind1H.latestMacdHist}${rsiDivergence1H !== 'NONE' ? ` and ${rsiDivergence1H} RSI divergence detected` : ''}.`,
    },
    {
      key: 'SMC_STRUCTURE',
      nameAr: 'السيولة والـ FVG والشموع',
      nameEn: 'SMC Structure & Price Action',
      score: smcScore,
      weightPct: 16,
      bias: smcScore >= 18 ? 'BULLISH' : smcScore <= -18 ? 'BEARISH' : 'NEUTRAL',
      reading: `${code1H}${candlePattern1H ? ` · ${candlePattern1H}` : ''}`,
      detailAr: `${nearBullFvg || nearBearFvg ? `فجوة ${(nearBullFvg || nearBearFvg)!.type} FVG نشطة حول ${(nearBullFvg || nearBearFvg)!.mid}` : `بُعد السعر عن R1: ${roundTo(distToR1, dec)} وعن S1: ${roundTo(distToS1, dec)}`}${candlePattern1H ? ` · نمط شمعة: ${candlePattern1H}` : ''}.`,
      detailEn: `${nearBullFvg || nearBearFvg ? `Active ${(nearBullFvg || nearBearFvg)!.type} FVG at ${(nearBullFvg || nearBearFvg)!.mid}` : `Headroom R1: ${roundTo(distToR1, dec)} / S1: ${roundTo(distToS1, dec)}`}${candlePattern1H ? ` · Pattern: ${candlePattern1H}` : ''}.`,
    },
    {
      key: 'VOLUME_SQUEEZE',
      nameAr: 'السيولة النسبية و Squeeze',
      nameEn: 'RVOL & TTM Squeeze',
      score: volScore,
      weightPct: 12,
      bias: volScore >= 15 ? 'BULLISH' : volScore <= -15 ? 'BEARISH' : 'NEUTRAL',
      reading: `RVOL ${rvolVal}x · ${ind1H.latestInSqueeze ? 'SQZ ON' : 'EXPANSION'}`,
      detailAr: `السيولة النسبية ${rvolVal}x (${ind1H.latestHasExchangeVol ? 'حجم التداول الفعلي' : 'مقياس سرعة المدى'}) · ${ind1H.latestInSqueeze ? 'انضغاط TTM نشط يسبق انفجاراً سعرياً' : 'نطاق التوسع السعري مفتوح'}.`,
      detailEn: `Relative participation ${rvolVal}x (${ind1H.latestRvolSource}) · ${ind1H.latestInSqueeze ? 'TTM Squeeze compression active' : 'Volatility channels expanded'}.`,
    },
    {
      key: 'CROSS_ASSET',
      nameAr: 'الارتباط الماكرو والعوائد',
      nameEn: 'Cross-Asset Macro Wind',
      score: crossScore,
      weightPct: 14,
      bias: crossScore >= 15 ? 'BULLISH' : crossScore <= -15 ? 'BEARISH' : 'NEUTRAL',
      reading: `DXY ${dxyChangePct >= 0 ? '+' : ''}${dxyChangePct}%`,
      detailAr: macroDriverAr,
      detailEn: macroDriverEn,
    },
  ];

  const netQuantScore = Math.round(
    factors.reduce((acc, f) => acc + (f.score * f.weightPct) / 100, 0)
  );

  // Calibrated Probability Distribution (Bullish + Bearish + Range = 100%)
  const adxVal = ind1H.latestAdx14;
  const squeezeBoost = ind1H.latestInSqueeze ? 12 : 0;
  const adxChopBase = clamp(Math.round(42 - Math.max(0, adxVal - 13) * 1.15 - Math.abs(netQuantScore) * 0.22 + squeezeBoost), 10, 56);
  const directionalBudget = 100 - adxChopBase;
  const logisticBullShare = 1 / (1 + Math.exp(-netQuantScore / 26));
  let bullishProbPct = Math.round(directionalBudget * logisticBullShare);
  let bearishProbPct = Math.round(directionalBudget * (1 - logisticBullShare));
  const rangeProbPct = 100 - bullishProbPct - bearishProbPct;

  const bias: TrendBias =
    netQuantScore >= 16 && bullishProbPct > bearishProbPct + 8
      ? 'BULLISH'
      : netQuantScore <= -16 && bearishProbPct > bullishProbPct + 8
      ? 'BEARISH'
      : 'NEUTRAL';

  // Volatility Cones (4H & 24H) using Live CBOE Implied Vol blended with Realized Vol
  let annualVolPct = realizedVolAnnualPct;
  let volSource = `Realized 1H σ (${realizedVolAnnualPct}%)`;

  if ((summary.symbol === 'XAUUSD' || summary.symbol === 'XAGUSD') && macroCtx.gvz) {
    const mult = summary.symbol === 'XAGUSD' ? 1.55 : 1.0;
    const gvzAdj = roundTo(macroCtx.gvz.price * mult, 2);
    annualVolPct = roundTo(gvzAdj * 0.65 + realizedVolAnnualPct * 0.35, 2);
    volSource = `CBOE ^GVZ (${macroCtx.gvz.price.toFixed(1)}%) + Realized σ`;
  } else if ((summary.symbol === 'USOIL' || summary.symbol === 'UKOIL') && macroCtx.ovx) {
    annualVolPct = roundTo(macroCtx.ovx.price * 0.65 + realizedVolAnnualPct * 0.35, 2);
    volSource = `CBOE ^OVX (${macroCtx.ovx.price.toFixed(1)}%) + Realized σ`;
  }

  const isCrypto = summary.symbol === 'BTCUSD' || summary.symbol === 'ETHUSD';
  const cones: VolatilityConeHorizon[] = ([
    { label: '4H' as const, hours: 4 },
    { label: '24H' as const, hours: 24 },
  ]).map(({ label, hours }) => {
    const tFrac = hours / (isCrypto ? 365 * 24 : 252 * 24);
    const sigmaMove = price * (annualVolPct / 100) * Math.sqrt(tFrac);
    // Damp drift slightly if spot is overextended > 2.2 ATR from 1H EMA20
    const distFromEma = Math.abs(price - ind1H.latestEma20) / atr;
    const extensionDamping = distFromEma > 2.2 ? 0.55 : 1.0;
    const driftFactor = (netQuantScore / 100) * 0.34 * extensionDamping;
    const expectedMean = roundTo(price + sigmaMove * driftFactor, dec);
    return {
      horizonLabel: label,
      expectedMean,
      upper1Sigma: roundTo(expectedMean + sigmaMove, dec),
      lower1Sigma: roundTo(expectedMean - sigmaMove, dec),
      upper2Sigma: roundTo(expectedMean + sigmaMove * 2, dec),
      lower2Sigma: roundTo(expectedMean - sigmaMove * 2, dec),
      impliedMovePct: roundTo((sigmaMove / Math.max(1e-8, price)) * 100, 2),
      volSource,
    };
  });

  const cone24 = cones[1];
  const isBullLead = netQuantScore >= 0;

  let target1: number;
  let target2: number;
  let invalidationTriggerPrice: number;

  if (bias === 'BULLISH') {
    const resNear = Math.max(summary.r1, swingHigh1H);
    const t1Candidate = resNear > price + atr * 0.5 ? Math.min(resNear, cone24.upper1Sigma) : price + atr * 1.15;
    target1 = roundTo(Math.max(price + atr * 0.8, Math.min(cone24.upper1Sigma, t1Candidate)), dec);
    target2 = roundTo(Math.max(target1 + atr * 0.85, cone24.upper1Sigma), dec);
    invalidationTriggerPrice = roundTo(
      Math.min(price - atr * 1.1, Math.min(swingLow1H - atr * 0.2, ind1H.latestEma50 - atr * 0.35)),
      dec
    );
  } else if (bias === 'BEARISH') {
    const supNear = Math.min(summary.s1, swingLow1H);
    const t1Candidate = supNear < price - atr * 0.5 ? Math.max(supNear, cone24.lower1Sigma) : price - atr * 1.15;
    target1 = roundTo(Math.min(price - atr * 0.8, Math.max(cone24.lower1Sigma, t1Candidate)), dec);
    target2 = roundTo(Math.min(target1 - atr * 0.85, cone24.lower1Sigma), dec);
    invalidationTriggerPrice = roundTo(
      Math.max(price + atr * 1.1, Math.max(swingHigh1H + atr * 0.2, ind1H.latestEma50 + atr * 0.35)),
      dec
    );
  } else {
    // Neutral / Range Regime: project upper range resistance (target1) & lower range support (target2) symmetrically
    target1 = roundTo(Math.max(price + atr * 0.85, Math.min(summary.r1, cone24.upper1Sigma)), dec);
    target2 = roundTo(Math.min(price - atr * 0.85, Math.max(summary.s1, cone24.lower1Sigma)), dec);
    invalidationTriggerPrice = roundTo(
      isBullLead
        ? Math.min(summary.s1 - atr * 0.35, price - atr * 1.5)
        : Math.max(summary.r1 + atr * 0.35, price + atr * 1.5),
      dec
    );
  }

  const primaryScenarioAr =
    bias === 'BULLISH'
      ? `السيناريو المرجح (${bullishProbPct}%): استمرار الزخم الصاعد نحو ${target1} ثم ${target2} بدعم من تمركز السعر فوق ${price >= summary.vwap ? 'VWAP' : 'الدعم المؤسساتي'}.`
      : bias === 'BEARISH'
      ? `السيناريو المرجح (${bearishProbPct}%): استمرار الضغط البيعي لاختبار ${target1} ثم ${target2} مع تراجع الزخم الكمي (${netQuantScore}).`
      : `السيناريو المرجح (نطاق عرضي ${rangeProbPct}%): تذبذب محصور بين ${target2} و ${target1} لحين خروج مؤشر ADX (${adxVal}) من التجميع.`;

  const primaryScenarioEn =
    bias === 'BULLISH'
      ? `Primary Forecast (${bullishProbPct}% Bullish): Upside continuation toward ${target1} and ${target2} supported by quant score +${netQuantScore}.`
      : bias === 'BEARISH'
      ? `Primary Forecast (${bearishProbPct}% Bearish): Downside continuation toward ${target1} and ${target2} driven by quant score ${netQuantScore}.`
      : `Primary Forecast (${rangeProbPct}% Range): Mean-reverting rotation between ${target2} floor and ${target1} cap until ADX (${adxVal}) breaks consolidation.`;

  const invalidationScenarioAr =
    bias === 'NEUTRAL'
      ? `كسر حد النطاق ${isBullLead ? `هبوطاً دون ${invalidationTriggerPrice}` : `صعوداً فوق ${invalidationTriggerPrice}`} ينهي التجميع ويطلق موجة اتجاهية جديدة.`
      : isBullLead
      ? `إغلاق شمعة 1H صريحة دون ${invalidationTriggerPrice} يُلغي فرضية الصعود ويفتح موجة هبوط نحو ${roundTo(cone24.lower1Sigma, dec)}.`
      : `إغلاق شمعة 1H صريحة أعلى ${invalidationTriggerPrice} يُلغي فرضية الهبوط ويعكس التوقع نحو ${roundTo(cone24.upper1Sigma, dec)}.`;

  const invalidationScenarioEn =
    bias === 'NEUTRAL'
      ? `A decisive 1H breakout beyond ${invalidationTriggerPrice} terminates range consolidation and initiates directional expansion.`
      : isBullLead
      ? `A decisive 1H close below ${invalidationTriggerPrice} invalidates bullish expectancy and opens ${roundTo(cone24.lower1Sigma, dec)}.`
      : `A decisive 1H close above ${invalidationTriggerPrice} invalidates bearish expectancy and shifts focus to ${roundTo(cone24.upper1Sigma, dec)}.`;

  return {
    bullishProbPct,
    bearishProbPct,
    rangeProbPct,
    netQuantScore,
    bias,
    primaryScenarioAr,
    primaryScenarioEn,
    invalidationTriggerPrice,
    invalidationScenarioAr,
    invalidationScenarioEn,
    target1,
    target2,
    cones,
    factors,
    walkForward,
    macroDriverAr,
    macroDriverEn,
    rsiDivergence: rsiDivergence1H,
    candlePattern: candlePattern1H,
  };
}

function stampSignalAge(id: string, action: SignalActionType): number {
  const now = Date.now();
  const prev = signalStateCache.get(id);
  if (!prev || prev.action !== action) {
    signalStateCache.set(id, { action, changedAtMs: now });
    return 0;
  }
  return Math.max(0, Math.floor((now - prev.changedAtMs) / 60_000));
}

function isMacdDirectionAligned(ind: ComputedIndicators, isBull: boolean): boolean {
  const cur = ind.latestMacdHist;
  const prev = ind.prevMacdHist;
  const prev2 =
    ind.macdHistSeries.length >= 3 ? ind.macdHistSeries[ind.macdHistSeries.length - 3] : prev;
  const rising2 = cur > prev && prev > prev2;
  const falling2 = cur < prev && prev < prev2;
  if (isBull) {
    if (falling2 && cur < 0) return false;
    if (falling2 && cur <= prev) return false;
    return cur >= 0 || cur > prev;
  } else {
    if (rising2 && cur > 0) return false;
    if (rising2 && cur >= prev) return false;
    return cur <= 0 || cur < prev;
  }
}

function isRsiSafeForEntry(
  ind: ComputedIndicators,
  isBull: boolean,
  strongBreakdownOrBreakout: boolean
): boolean {
  const rsi = ind.latestRsi14;
  const adx = ind.latestAdx14;
  const macdRising = ind.latestMacdHist > ind.prevMacdHist;
  const macdFalling = ind.latestMacdHist < ind.prevMacdHist;
  if (isBull) {
    if (rsi >= 74) return false;
    if (rsi >= 71.5 && !(strongBreakdownOrBreakout && adx >= 25 && macdRising)) return false;
    if (rsi >= 68 && macdFalling) return false;
    return rsi >= 34;
  } else {
    if (rsi <= 26) return false;
    if (rsi <= 28.5 && !(strongBreakdownOrBreakout && adx >= 25 && macdFalling)) return false;
    if (rsi <= 32 && macdRising) return false;
    return rsi <= 66;
  }
}

function resolveBoundedTargets(params: {
  entry: number;
  slDist: number;
  isBull: boolean;
  candidates: number[];
  dec: number;
  tp1MinR?: number;
  tp1MaxR?: number;
  tp1DefaultR?: number;
  tp2MinR?: number;
  tp2MaxR?: number;
  tp2DefaultR?: number;
}): { tp1: number; tp2: number; rr: number } {
  const {
    entry,
    slDist,
    isBull,
    candidates,
    dec,
    tp1MinR = 1.35,
    tp1MaxR = 2.15,
    tp1DefaultR = 1.55,
    tp2MinR = 2.15,
    tp2MaxR = 3.5,
    tp2DefaultR = 2.5,
  } = params;
  const safeSl = Math.max(1e-6, slDist);
  const valid = Array.from(
    new Set(
      candidates.filter((lvl) => Number.isFinite(lvl) && (isBull ? lvl > entry : lvl < entry))
    )
  ).sort((a, b) => (isBull ? a - b : b - a));

  const tp1Cand = valid.find((lvl) => {
    const r = Math.abs(lvl - entry) / safeSl;
    return r >= tp1MinR && r <= tp1MaxR;
  });
  const tp1Raw = tp1Cand ?? (isBull ? entry + safeSl * tp1DefaultR : entry - safeSl * tp1DefaultR);
  const tp1 = roundTo(tp1Raw, dec);
  const tp1R = Math.abs(tp1 - entry) / safeSl;

  const minTp2Dist = Math.max(safeSl * tp2MinR, Math.abs(tp1 - entry) + safeSl * 0.55);
  const tp2Cand = valid.find((lvl) => {
    const dist = Math.abs(lvl - entry);
    const r = dist / safeSl;
    return dist >= minTp2Dist && r <= tp2MaxR;
  });
  const fallbackTp2Dist = Math.min(
    safeSl * tp2MaxR,
    Math.max(minTp2Dist, safeSl * Math.max(tp2DefaultR, tp1R + 0.75))
  );
  const tp2 = roundTo(
    tp2Cand ?? (isBull ? entry + fallbackTp2Dist : entry - fallbackTp2Dist),
    dec
  );
  const rr = roundTo(Math.abs(tp2 - entry) / safeSl, 2);
  return { tp1, tp2, rr };
}

function buildExecutableSignalsFromLiveData(
  bundle: RawInstrumentBundle,
  forecast: InstrumentForecast,
  sessionInfo: { sessionAr: string; sessionEn: string }
): ExecutableSignal[] {
  const {
    summary,
    bars5m,
    bars15m,
    bars4H,
    ind5m,
    ind15m,
    ind1H,
    ind4H,
    fvgs5m,
    fvgs15m,
    fvgs1H,
    swingHigh5m,
    swingLow5m,
    swingHigh15m,
    swingLow15m,
    swingHigh1H,
    swingLow1H,
    swingHigh4H,
    swingLow4H,
    spread,
    walkForward,
  } = bundle;

  const out: ExecutableSignal[] = [];
  const isCrypto = Boolean(bundle.cfg.isCrypto);
  const effectiveSession = isCrypto
    ? {
        sessionAr:
          sessionInfo.sessionEn === 'Weekend Market Close'
            ? 'سيولة رقمية مستمرة 24/7'
            : `${sessionInfo.sessionAr} · كريبتو 24/7`,
        sessionEn:
          sessionInfo.sessionEn === 'Weekend Market Close'
            ? '24/7 Crypto Spot Liquidity'
            : `${sessionInfo.sessionEn} · 24/7 Spot`,
      }
    : sessionInfo;
  const price = summary.price;
  const dec = summary.decimals;
  const minTick = Math.pow(10, -dec);
  const atr1H = Math.max(minTick * 10, ind1H.latestAtr14 || summary.atr14);
  const atr15m = Math.max(minTick * 5, ind15m.latestAtr14 || atr1H * 0.45);
  const atr5m = Math.max(minTick * 3, ind5m.latestAtr14 || atr15m * 0.55);
  const atr4H = Math.max(minTick * 18, ind4H.latestAtr14 || atr1H * 2.1);

  // ───────────────────────────────────────────────────────────────────────────
  // 1. ULTRA-FAST 5m IMPULSE / LIQUIDITY SWEEP SIGNAL (Zero-Lag Surge Catcher)
  // ───────────────────────────────────────────────────────────────────────────
  if (bars5m.length >= 10) {
    const t5 = summary.trend5m;
    const lb5 = bars5m[Math.max(0, bars5m.length - 4)];
    const prevClosed5 = bars5m[bars5m.length - 2];
    const delta5 = roundTo(price - lb5.close, dec);
    const impulse5 = (price - lb5.close) / atr5m;
    const macdRising5 = ind5m.latestMacdHist > ind5m.prevMacdHist;
    const macdFalling5 = ind5m.latestMacdHist < ind5m.prevMacdHist;

    // Detect liquidity wick sweep + fast reclaim on 5m
    const bullSweep5m =
      prevClosed5.low < swingLow5m && prevClosed5.close > swingLow5m && price >= ind5m.latestEma9;
    const bearSweep5m =
      prevClosed5.high > swingHigh5m && prevClosed5.close < swingHigh5m && price <= ind5m.latestEma9;

    // Determine instantaneous 5m direction without locking onto stale bias when price & MACD oppose it
    const isBull5 = bullSweep5m
      ? true
      : bearSweep5m
      ? false
      : impulse5 >= 0.48 && price > ind5m.latestEma9 && macdRising5
      ? true
      : impulse5 <= -0.48 && price < ind5m.latestEma9 && macdFalling5
      ? false
      : t5?.bias === 'BULLISH'
      ? true
      : t5?.bias === 'BEARISH'
      ? false
      : delta5 >= 0;

    // Hard check: signal direction cannot contradict live 3-bar delta or EMA9/MACD momentum!
    const instantContra5 = isBull5
      ? (!bullSweep5m && delta5 < -atr5m * 0.08) || (delta5 < -atr5m * 0.2 && price < ind5m.latestEma9)
      : (!bearSweep5m && delta5 > atr5m * 0.08) || (delta5 > atr5m * 0.2 && price > ind5m.latestEma9);
    const chop5m =
      !bullSweep5m &&
      !bearSweep5m &&
      t5?.structureCode === 'RANGE' &&
      ind5m.latestAdx14 < 17.5 &&
      Math.abs(impulse5) < 0.55;

    const entry5 = roundTo(price, dec);
    const matchingFvg5 = [...fvgs5m]
      .reverse()
      .find(
        (g) =>
          ((isBull5 && g.type === 'BULL') || (!isBull5 && g.type === 'BEAR')) &&
          Math.abs(price - g.mid) <= atr5m * 1.4
      );

    const sl5Raw = isBull5
      ? Math.min(
          entry5 - (atr5m * 0.95 + spread),
          Math.max(entry5 - atr5m * 1.85, Math.min(swingLow5m - atr5m * 0.18, matchingFvg5 ? matchingFvg5.bottom - atr5m * 0.25 : entry5))
        )
      : Math.max(
          entry5 + (atr5m * 0.95 + spread),
          Math.min(entry5 + atr5m * 1.85, Math.max(swingHigh5m + atr5m * 0.18, matchingFvg5 ? matchingFvg5.top + atr5m * 0.25 : entry5))
        );
    const sl5 = roundTo(sl5Raw, dec);
    const slDist5 = Math.max(minTick * 4, Math.abs(entry5 - sl5));

    const { tp1: tp1_5, tp2: tp2_5, rr: rr5 } = resolveBoundedTargets({
      entry: entry5,
      slDist: slDist5,
      isBull: isBull5,
      candidates: [
        summary.vwap,
        summary.pivot,
        summary.r1,
        summary.s1,
        swingHigh5m,
        swingLow5m,
        swingHigh15m,
        swingLow15m,
        ...fvgs5m
          .filter((f) => (isBull5 ? f.type === 'BEAR' && f.mid > entry5 : f.type === 'BULL' && f.mid < entry5))
          .map((f) => f.mid),
      ],
      dec,
      tp1MinR: 1.35,
      tp1MaxR: 2.05,
      tp1DefaultR: 1.55,
      tp2MinR: 2.15,
      tp2MaxR: 3.35,
      tp2DefaultR: 2.45,
    });

    const diOk5 = isBull5 ? ind5m.latestPlusDi >= ind5m.latestMinusDi : ind5m.latestMinusDi >= ind5m.latestPlusDi;
    const macdOk5 = isMacdDirectionAligned(ind5m, isBull5);
    const rsiOk5 = isRsiSafeForEntry(ind5m, isBull5, Math.abs(impulse5) >= 0.85 && macdOk5);
    const ext5m = roundTo(
      (isBull5 ? price - ind5m.latestEma20 : ind5m.latestEma20 - price) / atr5m,
      2
    );
    const overExtended5m = !bullSweep5m && !bearSweep5m && ext5m >= 1.45;
    const div15mLocal = detectRsiDivergence(bars15m, ind15m.rsi14Series, atr15m);
    const divConflict5m =
      (!isBull5 && (div15mLocal === 'BULLISH' || forecast.rsiDivergence === 'BULLISH') && ind5m.latestRsi14 <= 36) ||
      (isBull5 && (div15mLocal === 'BEARISH' || forecast.rsiDivergence === 'BEARISH') && ind5m.latestRsi14 >= 64);

    let conf5 = 0;
    if (!chop5m && t5?.bias === (isBull5 ? 'BULLISH' : 'BEARISH') && !instantContra5) conf5++;
    if ((diOk5 || Math.abs(impulse5) >= 0.65) && macdOk5 && rsiOk5) conf5++;
    if (ind5m.latestRvol >= 0.9 || Math.abs(impulse5) >= 0.75) conf5++;
    if (atr5m > spread * 2.2 && rr5 >= 1.45) conf5++;
    if (ind5m.latestAdx14 >= 18 || Math.abs(impulse5) >= 0.65 || ((ind5m.latestInSqueeze || ind5m.prevInSqueeze) && Math.abs(impulse5) >= 0.4)) conf5++;
    if (summary.trends['15m'].bias === (isBull5 ? 'BULLISH' : 'BEARISH') || summary.trends['1H'].bias === (isBull5 ? 'BULLISH' : 'BEARISH')) conf5++;
    if (bullSweep5m || bearSweep5m || matchingFvg5 || (!chop5m && (isBull5 ? price >= summary.vwap : price <= summary.vwap))) conf5++;

    const htfStronglyBull5 =
      summary.trends['1H'].bias === 'BULLISH' && summary.trends['4H'].bias === 'BULLISH';
    const htfStronglyBear5 =
      summary.trends['1H'].bias === 'BEARISH' && summary.trends['4H'].bias === 'BEARISH';
    const counterHtfBlocked5m =
      (isBull5 && htfStronglyBear5 && !(bullSweep5m && ind1H.latestRsi14 <= 30 && conf5 >= 5)) ||
      (!isBull5 && htfStronglyBull5 && !(bearSweep5m && ind1H.latestRsi14 >= 70 && conf5 >= 5));

    const active5m =
      !instantContra5 &&
      !chop5m &&
      !counterHtfBlocked5m &&
      !overExtended5m &&
      !divConflict5m &&
      macdOk5 &&
      rsiOk5 &&
      (Boolean(bullSweep5m || bearSweep5m) ||
        (t5 && t5.bias === (isBull5 ? 'BULLISH' : 'BEARISH') && (ind5m.latestAdx14 >= 17.5 || Math.abs(impulse5) >= 0.55 || ind5m.latestRvol >= 1.05))) &&
      conf5 >= 5 &&
      rr5 >= 1.45;

    // Emit 5m signal for core assets always, and for Macro peers whenever active!
    if (summary.coreAsset || active5m) {
      const action5: SignalActionType = active5m ? (isBull5 ? 'BUY' : 'SELL') : 'WAIT';
      const sigId5 = `live-${summary.symbol.toLowerCase()}-5m`;
      const trigger5Ar =
        action5 === 'WAIT'
          ? divConflict5m
            ? `دايفرجنس ارتدادي مبكر 5m/15m — تحذير من انعكاس قريب`
            : overExtended5m
            ? `ممتد +${ext5m}×ATR عن EMA20 — لا تطارد الحركة، انتظر التصحيح`
            : counterHtfBlocked5m
            ? `تصحيح لحظي معاكس لاتجاه 1H/4H — انتظار عودة الموجة الأساسية`
            : instantContra5
            ? `تضارب زخم 5m (${delta5 >= 0 ? '+' : ''}${delta5}) — انتظار استقرار الاتجاه`
            : !rsiOk5
            ? `تشبع 5m (RSI ${ind5m.latestRsi14}) — تجنب ملاحقة القمة/القاع`
            : `نبض 5m عرضي (ADX ${ind5m.latestAdx14}) — انتظار كسر النطاق`
          : bullSweep5m
          ? `صيد سيولة صاعد 5m (Sweep + Reclaim ${roundTo(swingLow5m, dec)})`
          : bearSweep5m
          ? `صيد سيولة هابط 5m (Sweep + Rejection ${roundTo(swingHigh5m, dec)})`
          : matchingFvg5
          ? `${isBull5 ? 'اندفاع FVG صاعد 5m' : 'كسر FVG هابط 5m'} (${delta5 >= 0 ? '+' : ''}${delta5})`
          : `${t5?.structureCode || (isBull5 ? 'BOS ↑' : 'BOS ↓')} · نبض 5m سريع (${delta5 >= 0 ? '+' : ''}${delta5})`;

      const trigger5En =
        action5 === 'WAIT'
          ? divConflict5m
            ? `Early Reversal Divergence Detected — Stop Chasing Exhausted Side`
            : overExtended5m
            ? `Extended +${ext5m}×ATR from EMA20 — Anti-Chase Active, Await Pullback`
            : counterHtfBlocked5m
            ? `5m Counter-Trend Pullback vs 1H/4H — Standing Aside`
            : instantContra5
            ? `5m Momentum Conflict (${delta5 >= 0 ? '+' : ''}${delta5}) — Stand Aside`
            : !rsiOk5
            ? `5m RSI Exhaustion (${ind5m.latestRsi14}) — Avoid Chasing`
            : `5m Consolidation (ADX ${ind5m.latestAdx14}) — Await Surge`
          : bullSweep5m
          ? `5m Bullish Stop Sweep & Reclaim (${roundTo(swingLow5m, dec)})`
          : bearSweep5m
          ? `5m Bearish Stop Sweep & Rejection (${roundTo(swingHigh5m, dec)})`
          : matchingFvg5
          ? `5m ${isBull5 ? 'Bullish' : 'Bearish'} FVG Impulse (${delta5 >= 0 ? '+' : ''}${delta5})`
          : `5m ${t5?.structureCode || (isBull5 ? 'BOS ↑' : 'BOS ↓')} Live Impulse (${delta5 >= 0 ? '+' : ''}${delta5})`;

      const confPct5 = clamp(
        Math.round(36 + conf5 * 7.5 + Math.min(12, Math.abs(impulse5) * 6) + (bullSweep5m || bearSweep5m ? 6 : 0)),
        30,
        95
      );

      out.push({
        id: sigId5,
        symbol: summary.symbol,
        coreAsset: summary.coreAsset,
        nameAr: summary.nameAr,
        nameEn: summary.nameEn,
        decimals: dec,
        timeframe: '5m',
        signalKind: bullSweep5m || bearSweep5m ? 'SWEEP_REVERSAL' : 'MOMENTUM',
        action: action5,
        status: action5 === 'WAIT' ? 'MONITORING' : 'ACTIVE',
        triggerTagAr: trigger5Ar,
        triggerTagEn: trigger5En,
        currentPrice: price,
        entryPrice: entry5,
        stopLoss: sl5,
        tp1: tp1_5,
        tp2: tp2_5,
        riskReward: rr5,
        confluenceScore: conf5,
        confidencePct: confPct5,
        expectedHitProbPct: clamp(Math.round(confPct5 * 0.86), 34, 86),
        adx14: ind5m.latestAdx14,
        rvol: ind5m.latestRvol,
        rvolSourceLabel: ind5m.latestRvolSource,
        invalidationNoteAr: isBull5
          ? `يلغى الزخم الصاعد بكسر ${sl5} وإغلاق 5m أسفله`
          : `يلغى الزخم الهابط باختراق ${sl5} وإغلاق 5m أعلاه`,
        invalidationNoteEn: isBull5
          ? `5m bullish impulse invalidated on close below ${sl5}`
          : `5m bearish impulse invalidated on close above ${sl5}`,
        structuralReasonAr: `متابعة لحظية سريعة على فريم 5m (EMA9 ${ind5m.latestEma9} · RSI ${ind5m.latestRsi14} · بعد عن EMA20 ${ext5m}×ATR).`,
        structuralReasonEn: `Zero-lag 5m order-flow tracking (EMA9 ${ind5m.latestEma9} · RSI ${ind5m.latestRsi14} · EMA20 dist ${ext5m}×ATR).`,
        isExtended: overExtended5m,
        extensionAtr: ext5m,
        updatedMinutesAgo: stampSignalAge(sigId5, action5),
        sessionAr: `${effectiveSession.sessionAr} · 5m سريع`,
        sessionEn: `${effectiveSession.sessionEn} · 5m Pulse`,
      });
    }
  }

  // ───────────────────────────────────────────────────────────────────────────
  // 2. ACTIVE 15m BREAKOUT / INTRADAY MOMENTUM SIGNAL (Immediate Execution)
  // ───────────────────────────────────────────────────────────────────────────
  if (bars15m.length >= 10) {
    const t15 = summary.trends['15m'];
    const lb15 = bars15m[Math.max(0, bars15m.length - 4)];
    const impulse15 = (price - lb15.close) / atr15m;
    const isBull15 =
      t15.bias === 'BULLISH'
        ? true
        : t15.bias === 'BEARISH'
        ? false
        : Math.abs(impulse15) >= 0.45
        ? impulse15 > 0
        : summary.trends['1H'].bias !== 'NEUTRAL'
        ? summary.trends['1H'].bias === 'BULLISH'
        : summary.overallBias !== 'NEUTRAL'
        ? summary.overallBias === 'BULLISH'
        : forecast.netQuantScore >= 0;
    const macdOk15 = isMacdDirectionAligned(ind15m, isBull15);
    const rsiOk15 = isRsiSafeForEntry(ind15m, isBull15, Math.abs(impulse15) >= 0.9 && macdOk15);
    const contra15 = isBull15
      ? impulse15 < -0.3 && price < ind15m.latestEma9
      : impulse15 > 0.3 && price > ind15m.latestEma9;

    const entry15Active = roundTo(price, dec);
    const sl15ActiveRaw = isBull15
      ? Math.min(entry15Active - (atr15m * 1.0 + spread), Math.max(entry15Active - atr15m * 1.9, swingLow15m - atr15m * 0.2))
      : Math.max(entry15Active + (atr15m * 1.0 + spread), Math.min(entry15Active + atr15m * 1.9, swingHigh15m + atr15m * 0.2));
    const sl15Active = roundTo(sl15ActiveRaw, dec);
    const slDist15Active = Math.max(minTick * 4, Math.abs(entry15Active - sl15Active));

    const { tp1: tp1_15A, tp2: tp2_15A, rr: rr15A } = resolveBoundedTargets({
      entry: entry15Active,
      slDist: slDist15Active,
      isBull: isBull15,
      candidates: [
        summary.vwap,
        summary.pivot,
        summary.r1,
        summary.r2,
        summary.s1,
        summary.s2,
        swingHigh15m,
        swingLow15m,
        swingHigh1H,
        swingLow1H,
        ...fvgs15m
          .filter((f) => (isBull15 ? f.type === 'BEAR' && f.mid > entry15Active : f.type === 'BULL' && f.mid < entry15Active))
          .map((f) => f.mid),
      ],
      dec,
      tp1MinR: 1.35,
      tp1MaxR: 2.15,
      tp1DefaultR: 1.55,
      tp2MinR: 2.15,
      tp2MaxR: 3.5,
      tp2DefaultR: 2.45,
    });

    let conf15A = 0;
    if (t15.bias === (isBull15 ? 'BULLISH' : 'BEARISH') && !contra15) conf15A++;
    if (
      macdOk15 &&
      rsiOk15 &&
      (isBull15 ? ind15m.latestPlusDi >= ind15m.latestMinusDi : ind15m.latestMinusDi >= ind15m.latestPlusDi)
    ) {
      conf15A++;
    }
    if (ind15m.latestRvol >= 0.85 || Math.abs(impulse15) >= 0.65 || ind15m.latestAdx14 >= 20) conf15A++;
    if (atr15m > spread * 2.5 && rr15A >= 1.5) conf15A++;
    if (ind15m.latestInSqueeze || ind15m.prevInSqueeze || ind15m.latestAdx14 >= 18 || Math.abs(impulse15) >= 0.65) conf15A++;
    if (summary.trends['1H'].bias === (isBull15 ? 'BULLISH' : 'BEARISH') || summary.trend5m?.bias === (isBull15 ? 'BULLISH' : 'BEARISH')) conf15A++;
    if (isBull15 ? price >= summary.vwap : price <= summary.vwap) conf15A++;

    const adxOrBreakout15 =
      ind15m.latestAdx14 >= 16 || (Math.abs(impulse15) >= 0.65 && ind15m.latestRvol >= 1.05);

    const htfOpposes15Active =
      (isBull15 &&
        ((summary.trends['1H'].bias === 'BEARISH' && summary.trends['4H'].bias === 'BEARISH') ||
          (summary.trends['1H'].bias !== 'BULLISH' &&
            summary.trends['4H'].bias === 'BEARISH' &&
            summary.trends['1D'].bias === 'BEARISH'))) ||
      (!isBull15 &&
        ((summary.trends['1H'].bias === 'BULLISH' && summary.trends['4H'].bias === 'BULLISH') ||
          (summary.trends['1H'].bias !== 'BEARISH' &&
            summary.trends['4H'].bias === 'BULLISH' &&
            summary.trends['1D'].bias === 'BULLISH')));

    const ext15m = roundTo(
      (isBull15 ? price - ind15m.latestEma20 : ind15m.latestEma20 - price) / atr15m,
      2
    );
    const overExtended15m = ext15m >= 1.35;
    const div15m = detectRsiDivergence(bars15m, ind15m.rsi14Series, atr15m);
    const oppDiv15m =
      (!isBull15 && (div15m === 'BULLISH' || forecast.rsiDivergence === 'BULLISH')) ||
      (isBull15 && (div15m === 'BEARISH' || forecast.rsiDivergence === 'BEARISH'));

    const active15 =
      t15.bias !== 'NEUTRAL' &&
      !contra15 &&
      !htfOpposes15Active &&
      !overExtended15m &&
      !oppDiv15m &&
      macdOk15 &&
      rsiOk15 &&
      conf15A >= 4 &&
      rr15A >= 1.5 &&
      adxOrBreakout15;

    if (summary.coreAsset || active15) {
      const action15A: SignalActionType = active15 ? (isBull15 ? 'BUY' : 'SELL') : 'WAIT';
      const sigId15A = `live-${summary.symbol.toLowerCase()}-15m`;
      const isBreakout = t15.structureCode === 'BOS ↑' || t15.structureCode === 'BOS ↓' || t15.structureCode === 'CHoCH ↑' || t15.structureCode === 'CHoCH ↓';
      const confPct15A = clamp(Math.round(38 + conf15A * 7 + Math.min(12, Math.max(0, ind15m.latestAdx14 - 16) * 0.7)), 32, 95);

      out.push({
        id: sigId15A,
        symbol: summary.symbol,
        coreAsset: summary.coreAsset,
        nameAr: summary.nameAr,
        nameEn: summary.nameEn,
        decimals: dec,
        timeframe: '15m',
        signalKind: isBreakout ? 'BREAKOUT' : 'MOMENTUM',
        action: action15A,
        status: action15A === 'WAIT' ? 'MONITORING' : 'ACTIVE',
        triggerTagAr:
          action15A === 'WAIT'
            ? oppDiv15m
              ? `دايفرجنس RSI معاكس (${div15m !== 'NONE' ? div15m : forecast.rsiDivergence}) — لا تطارد السوق، ارتداد محتمل`
              : overExtended15m
              ? `سعر ممتد +${ext15m}×ATR عن EMA20 — توقف عن المطاردة، استعمل الأمر المعلق`
              : htfOpposes15Active
              ? `معارضة 15m لاتجاه 1H/4H القوي — انتظار توافق الفريمات`
              : !rsiOk15
              ? `تشبع 15m (RSI ${ind15m.latestRsi14}) — انتظار تصحيح أو تأكيد`
              : !macdOk15 || contra15
              ? `تضارب MACD/الزخم على 15m — مراقبة التحول`
              : `تجميع 15m (ADX ${ind15m.latestAdx14}) — بانتظار اختراق`
            : `${t15.structureCode} على 15m · ${t15.emaRelation}`,
        triggerTagEn:
          action15A === 'WAIT'
            ? oppDiv15m
              ? `Opposite RSI Divergence (${div15m !== 'NONE' ? div15m : forecast.rsiDivergence}) — Early Reversal Warning`
              : overExtended15m
              ? `Overextended +${ext15m}×ATR from EMA20 — Anti-Chase Guard, Use Limit`
              : htfOpposes15Active
              ? `15m Opposes Strong 1H/4H Flow — Standing Aside`
              : !rsiOk15
              ? `15m RSI Exhaustion (${ind15m.latestRsi14}) — Wait Pullback`
              : !macdOk15 || contra15
              ? `15m MACD/Price Divergence — Monitoring Shift`
              : `15m Range Consolidation (ADX ${ind15m.latestAdx14})`
            : `15m ${t15.structureCode} · ${t15.emaRelationEn || t15.emaRelation}`,
        currentPrice: price,
        entryPrice: entry15Active,
        stopLoss: sl15Active,
        tp1: tp1_15A,
        tp2: tp2_15A,
        riskReward: rr15A,
        confluenceScore: conf15A,
        confidencePct: confPct15A,
        expectedHitProbPct: clamp(Math.round(confPct15A * 0.86), 34, 86),
        adx14: ind15m.latestAdx14,
        rvol: ind15m.latestRvol,
        rvolSourceLabel: ind15m.latestRvolSource,
        invalidationNoteAr: isBull15
          ? `يلغى الشراء بإغلاق 15m صريح أسفل ${sl15Active}`
          : `يلغى البيع بإغلاق 15m صريح أعلى ${sl15Active}`,
        invalidationNoteEn: isBull15
          ? `15m Bullish setup invalidated on close below ${sl15Active}`
          : `15m Bearish setup invalidated on close above ${sl15Active}`,
        structuralReasonAr: `زخم تنفيذي على 15m (ADX ${ind15m.latestAdx14} · RSI ${ind15m.latestRsi14} · ابتعاد ${ext15m}×ATR عن EMA20).`,
        structuralReasonEn: `15m intraday execution filter (ADX ${ind15m.latestAdx14} · RSI ${ind15m.latestRsi14} · ${ext15m}×ATR from EMA20).`,
        isExtended: overExtended15m,
        extensionAtr: ext15m,
        updatedMinutesAgo: stampSignalAge(sigId15A, action15A),
        sessionAr: effectiveSession.sessionAr,
        sessionEn: effectiveSession.sessionEn,
      });
    }
  }

  // ───────────────────────────────────────────────────────────────────────────
  // 3. PRIMARY 1H INSTITUTIONAL SIGNAL (Zero-Lag Reversal & Exhaustion Protection)
  // ───────────────────────────────────────────────────────────────────────────
  const t1HBias = summary.trends['1H'].bias;
  // Let live 1H bias + intraday MACD/5m/15m override stale 1D-weighted netQuantScore on directional flips
  const isBullLead =
    t1HBias === 'BULLISH' && (summary.trends['15m'].bias === 'BULLISH' || ind1H.latestMacdHist > ind1H.prevMacdHist)
      ? true
      : t1HBias === 'BEARISH' && (summary.trends['15m'].bias === 'BEARISH' || ind1H.latestMacdHist < ind1H.prevMacdHist)
      ? false
      : forecast.netQuantScore >= 0;

  const matchingFvg1H = [...fvgs1H]
    .reverse()
    .find(
      (g) =>
        ((isBullLead && g.type === 'BULL') || (!isBullLead && g.type === 'BEAR')) &&
        Math.abs(price - g.mid) <= atr1H * 1.4
    );

  const entry1H =
    matchingFvg1H && Math.abs(matchingFvg1H.mid - price) <= atr1H * 0.35
      ? matchingFvg1H.mid
      : roundTo(price, dec);

  const structuralSlRaw = isBullLead
    ? Math.min(
        entry1H - (atr1H * 0.85 + spread),
        Math.max(entry1H - atr1H * 1.95, Math.min(swingLow1H - atr1H * 0.22, matchingFvg1H ? matchingFvg1H.bottom - atr1H * 0.3 : entry1H))
      )
    : Math.max(
        entry1H + (atr1H * 0.85 + spread),
        Math.min(entry1H + atr1H * 1.95, Math.max(swingHigh1H + atr1H * 0.22, matchingFvg1H ? matchingFvg1H.top + atr1H * 0.3 : entry1H))
      );

  const sl1H = roundTo(structuralSlRaw, dec);
  const slDist1H = Math.max(minTick * 4, Math.abs(entry1H - sl1H));

  const oppFvgs = fvgs1H
    .filter((f) => (isBullLead ? f.type === 'BEAR' && f.mid > entry1H : f.type === 'BULL' && f.mid < entry1H))
    .map((f) => f.mid);

  const { tp1: tp1_1H, tp2: tp2_1H, rr: rr1H } = resolveBoundedTargets({
    entry: entry1H,
    slDist: slDist1H,
    isBull: isBullLead,
    candidates: [
      summary.pivot,
      summary.r1,
      summary.r2,
      summary.s1,
      summary.s2,
      swingHigh1H,
      swingLow1H,
      forecast.cones[0]?.expectedMean ?? entry1H,
      forecast.cones[0]?.[isBullLead ? 'upper1Sigma' : 'lower1Sigma'] ?? entry1H,
      forecast.cones[1]?.[isBullLead ? 'upper1Sigma' : 'lower1Sigma'] ?? entry1H,
      ...oppFvgs,
    ],
    dec,
    tp1MinR: 1.25,
    tp1MaxR: 2.35,
    tp1DefaultR: 1.55,
    tp2MinR: 2.0,
    tp2MaxR: 3.75,
    tp2DefaultR: 2.5,
  });

  const nearestBlockingWall = isBullLead
    ? [summary.r1, summary.r2, swingHigh1H].filter((x) => x > price).sort((a, b) => a - b)[0]
    : [summary.s1, summary.s2, swingLow1H].filter((x) => x < price).sort((a, b) => b - a)[0];
  const headroomToWall =
    nearestBlockingWall !== undefined ? Math.abs(nearestBlockingWall - price) : atr1H * 3;
  const blockedByWall =
    headroomToWall < slDist1H * 0.72 &&
    Math.abs(forecast.netQuantScore) < 38 &&
    ind1H.latestAdx14 < 20 &&
    ind1H.latestRvol < 1.05;

  const diAligned1H = isBullLead
    ? ind1H.latestPlusDi >= ind1H.latestMinusDi
    : ind1H.latestMinusDi >= ind1H.latestPlusDi;
  const macdAligned1H = isMacdDirectionAligned(ind1H, isBullLead);
  const structLabel = summary.trends['1H'].structureCode;
  const hasRealBreakout1H = structLabel === 'BOS ↑' || structLabel === 'BOS ↓' || structLabel === 'CHoCH ↑' || structLabel === 'CHoCH ↓';
  const lowerTfExhausted =
    (!isBullLead && ind1H.latestRsi14 <= 26.5 && ind5m.latestRsi14 <= 22.5 && ind15m.latestRsi14 <= 22.5) ||
    (isBullLead && ind1H.latestRsi14 >= 73.5 && ind5m.latestRsi14 >= 77.5 && ind15m.latestRsi14 >= 77.5);
  const rsiSafe1H =
    !lowerTfExhausted &&
    isRsiSafeForEntry(
      ind1H,
      isBullLead,
      hasRealBreakout1H && (isBullLead ? ind1H.latestMacdHist > ind1H.prevMacdHist : ind1H.latestMacdHist < ind1H.prevMacdHist)
    );

  const lb1H = bundle.bars1H[Math.max(0, bundle.bars1H.length - 4)];
  const impulse1H = lb1H ? (price - lb1H.close) / atr1H : 0;

  // Prevent firing 1H trades when short-term intraday order flow (5m/15m or EMA9+MACD curl) has flipped against it!
  const intradayConflict1H = isBullLead
    ? (summary.trend5m?.bias === 'BEARISH' && (summary.trends['15m'].bias === 'BEARISH' || price < ind1H.latestEma9)) ||
      (price < ind1H.latestEma9 && ind1H.latestMacdHist < ind1H.prevMacdHist && impulse1H < -0.22) ||
      impulse1H <= -0.55
    : (summary.trend5m?.bias === 'BULLISH' && (summary.trends['15m'].bias === 'BULLISH' || price > ind1H.latestEma9)) ||
      (price > ind1H.latestEma9 && ind1H.latestMacdHist > ind1H.prevMacdHist && impulse1H > 0.22) ||
      impulse1H >= 0.55;

  // Prevent firing active trades in dead low-ADX RANGE consolidation (do not bypass via prevInSqueeze unless real expansion impulse is occurring)
  const deadRange1H = structLabel === 'RANGE' && ind1H.latestAdx14 < 19.5 && t1HBias === 'NEUTRAL';
  const weakSideways1H = structLabel === 'RANGE' && ind1H.latestAdx14 < 19.0 && Math.abs(impulse1H) < 0.65;

  let conf1H = 0;
  if (!weakSideways1H && t1HBias === (isBullLead ? 'BULLISH' : 'BEARISH')) conf1H++;
  if (diAligned1H && macdAligned1H && rsiSafe1H) conf1H++;
  if (ind1H.latestRvol >= 0.85 || ind1H.latestAdx14 >= 20 || Math.abs(impulse1H) >= 0.7) conf1H++;
  if (atr1H > spread * 3.0 && rr1H >= 1.5) conf1H++;
  if (ind1H.latestAdx14 >= 19 || ((ind1H.latestInSqueeze || ind1H.prevInSqueeze) && Math.abs(impulse1H) >= 0.45)) conf1H++;
  if (
    summary.trends['4H'].bias === (isBullLead ? 'BULLISH' : 'BEARISH') ||
    summary.trends['1D'].bias === (isBullLead ? 'BULLISH' : 'BEARISH')
  ) {
    conf1H++;
  }
  if (
    !weakSideways1H &&
    !blockedByWall &&
    !intradayConflict1H &&
    (matchingFvg1H ||
      (isBullLead && price >= summary.vwap) ||
      (!isBullLead && price <= summary.vwap))
  ) {
    conf1H++;
  }

  const ema20Aligned1H = isBullLead
    ? price >= ind1H.latestEma20 ||
      ((structLabel === 'CHoCH ↑' || structLabel === 'BOS ↑') &&
        price > ind1H.latestEma9 &&
        ind1H.latestMacdHist > ind1H.prevMacdHist &&
        price >= summary.vwap)
    : price <= ind1H.latestEma20 ||
      ((structLabel === 'CHoCH ↓' || structLabel === 'BOS ↓') &&
        price < ind1H.latestEma9 &&
        ind1H.latestMacdHist < ind1H.prevMacdHist &&
        price <= summary.vwap);

  const ext1H = roundTo(
    (isBullLead ? price - ind1H.latestEma20 : ind1H.latestEma20 - price) / atr1H,
    2
  );
  const overExtended1H = ext1H >= 1.35;
  const oppDiv1H =
    (!isBullLead && forecast.rsiDivergence === 'BULLISH') ||
    (isBullLead && forecast.rsiDivergence === 'BEARISH');

  const isChopOrBlocked =
    t1HBias === 'NEUTRAL' ||
    deadRange1H ||
    weakSideways1H ||
    intradayConflict1H ||
    !ema20Aligned1H ||
    !macdAligned1H ||
    !rsiSafe1H ||
    overExtended1H ||
    oppDiv1H ||
    (ind1H.latestAdx14 < 15 && !ind1H.latestInSqueeze && Math.abs(forecast.netQuantScore) < 28) ||
    conf1H < 4 ||
    rr1H < 1.45 ||
    blockedByWall;

  const action1H: SignalActionType = isChopOrBlocked ? 'WAIT' : isBullLead ? 'BUY' : 'SELL';
  const status1H: SignalLiveStatus =
    action1H === 'WAIT'
      ? 'MONITORING'
      : Math.abs(price - entry1H) <= atr1H * 0.35
      ? 'ACTIVE'
      : 'APPROACHING';

  const confidencePct1H = clamp(
    Math.round(
      34 +
        conf1H * 6.8 +
        Math.min(18, Math.abs(forecast.netQuantScore) * 0.25) +
        (ind1H.latestAdx14 >= 21 ? 6 : -5) -
        (blockedByWall ? 12 : 0) -
        (isChopOrBlocked ? 10 : 0)
    ),
    26,
    96
  );

  const emaCheckAr = price >= ind1H.latestEma20 ? 'أعلى EMA20' : 'أسفل EMA20';
  const vwapCheckAr = price >= summary.vwap ? 'أعلى VWAP' : 'أسفل VWAP';
  const emaCheckEn = price >= ind1H.latestEma20 ? 'Above EMA20' : 'Below EMA20';
  const vwapCheckEn = price >= summary.vwap ? 'Above VWAP' : 'Below VWAP';

  let trigger1HAr = `${structLabel} · ${emaCheckAr} و ${vwapCheckAr}`;
  let trigger1HEn = `${structLabel} · ${emaCheckEn} & ${vwapCheckEn}`;

  if (action1H === 'WAIT') {
    trigger1HAr = oppDiv1H
      ? `تحذير مبكر: دايفرجنس RSI ${forecast.rsiDivergence === 'BULLISH' ? 'صاعد' : 'هابط'} على 1H — لا تبع القاع / لا تشترِ القمة`
      : overExtended1H
      ? `ممتد +${ext1H}×ATR عن EMA20 — منع مطاردة الحركة، استعمل الأمر المعلق`
      : blockedByWall
      ? `مواجهة جدار ${isBullLead ? 'مقاومة' : 'دعم'} (${roundTo(nearestBlockingWall!, dec)}) — انتظار كسر صريح`
      : !ema20Aligned1H
      ? isBullLead
        ? `السعر لا يزال أسفل 1H EMA20 — انتظار اختراق صاعد`
        : `السعر لا يزال أعلى 1H EMA20 — انتظار كسر وإغلاق هابط`
      : !rsiSafe1H
      ? `تشبع RSI حرج على 1H (${ind1H.latestRsi14}) — تحذير ارتداد قريب`
      : intradayConflict1H
      ? `تحول لحظي معاكس (5m/15m + VWAP) — انتظار استقرار 1H`
      : !macdAligned1H
      ? `تباطؤ MACD على 1H — انتظار تأكيد الزخم`
      : `نطاق تجميع 1H (ADX ${ind1H.latestAdx14}) — انتظار اختراق واضح`;
    trigger1HEn = oppDiv1H
      ? `Early Reversal Warning: 1H ${forecast.rsiDivergence} RSI Divergence — Halt Trend Chasing`
      : overExtended1H
      ? `Extended +${ext1H}×ATR Beyond 1H EMA20 — Anti-Chase Guard, Use Pullback Limit`
      : blockedByWall
      ? `Pinned at ${isBullLead ? 'Resistance' : 'Support'} Wall (${roundTo(nearestBlockingWall!, dec)}) — Wait for Breakout`
      : !ema20Aligned1H
      ? isBullLead
        ? `Price Below 1H EMA20 — Await Bullish Reclaim`
        : `Price Above 1H EMA20 — Await Close Below EMA20`
      : !rsiSafe1H
      ? `1H RSI Exhaustion (${ind1H.latestRsi14}) — Reversal Bounce Caution`
      : intradayConflict1H
      ? `Intraday 5m/15m + VWAP Flip Conflict — Standing Aside`
      : !macdAligned1H
      ? `1H MACD Momentum Curling Against Bias — Wait Alignment`
      : `1H Consolidation Chop (ADX ${ind1H.latestAdx14}) — Await Directional Expansion`;
  } else if (matchingFvg1H) {
    trigger1HAr = isBullLead
      ? `ارتداد FVG صاعد (${matchingFvg1H.mid}) · ${emaCheckAr}`
      : `رفض FVG هابط (${matchingFvg1H.mid}) · ${emaCheckAr}`;
    trigger1HEn = isBullLead
      ? `Bullish FVG Rebound (${matchingFvg1H.mid}) · ${emaCheckEn}`
      : `Bearish FVG Rejection (${matchingFvg1H.mid}) · ${emaCheckEn}`;
  }

  const structuralReasonAr = blockedByWall
    ? `المسافة إلى الحاجز (${roundTo(headroomToWall, dec)}) أقل من هامش المخاطرة مع ADX ضعيف؛ ننتظر الكسر.`
    : action1H === 'WAIT'
    ? `حماية استباقية حية: ${trigger1HAr} · مؤشر RSI=${ind1H.latestRsi14} · ابتعاد عن EMA20=${ext1H}×ATR.`
    : `نقطة الدخول محسوبة حول ${entry1H} مع وقف هيكلي خلف القاع/القمة (${sl1H}) وأهداف ${tp1_1H} / ${tp2_1H}.`;
  const structuralReasonEn = blockedByWall
    ? `Headroom to barrier (${roundTo(headroomToWall, dec)}) is tighter than risk on low ADX; await close beyond level.`
    : action1H === 'WAIT'
    ? `Proactive Live Guard: ${trigger1HEn} · RSI=${ind1H.latestRsi14} · EMA20 dist=${ext1H}×ATR.`
    : `Anchored to structural invalidation (${sl1H}) targeting structural magnets ${tp1_1H} / ${tp2_1H}.`;

  const invalidationNoteAr = isBullLead
    ? `تُلغى النظرة الصاعدة بإغلاق شمعة 1H صريحة دون ${sl1H}`
    : `تُلغى النظرة الهابطة بإغلاق شمعة 1H صريحة أعلى ${sl1H}`;
  const invalidationNoteEn = isBullLead
    ? `Bullish structure invalidated on a decisive 1H close below ${sl1H}`
    : `Bearish structure invalidated on a decisive 1H close above ${sl1H}`;

  const expectedHitProbPct =
    walkForward.totalSetups >= 3
      ? clamp(Math.round(walkForward.winRatePct * 0.45 + confidencePct1H * 0.55), 34, 88)
      : Math.round(confidencePct1H * 0.85);

  const sigId1H = `live-${summary.symbol.toLowerCase()}-1h`;
  out.push({
    id: sigId1H,
    symbol: summary.symbol,
    coreAsset: summary.coreAsset,
    nameAr: summary.nameAr,
    nameEn: summary.nameEn,
    decimals: dec,
    timeframe: '1H',
    signalKind: structLabel.includes('BOS') || structLabel.includes('CHoCH') ? 'BREAKOUT' : 'MOMENTUM',
    action: action1H,
    status: status1H,
    triggerTagAr: trigger1HAr,
    triggerTagEn: trigger1HEn,
    currentPrice: price,
    entryPrice: entry1H,
    stopLoss: sl1H,
    tp1: tp1_1H,
    tp2: tp2_1H,
    riskReward: rr1H,
    confluenceScore: conf1H,
    confidencePct: confidencePct1H,
    expectedHitProbPct,
    adx14: ind1H.latestAdx14,
    rvol: ind1H.latestRvol,
    rvolSourceLabel: ind1H.latestRvolSource,
    invalidationNoteAr,
    invalidationNoteEn,
    structuralReasonAr,
    structuralReasonEn,
    isExtended: overExtended1H,
    extensionAtr: ext1H,
    updatedMinutesAgo: stampSignalAge(sigId1H, action1H),
    sessionAr: effectiveSession.sessionAr,
    sessionEn: effectiveSession.sessionEn,
  });

  // ───────────────────────────────────────────────────────────────────────────
  // 4. TACTICAL 15m PULLBACK LIMIT SETUP (Core Assets — Direction-Synchronized)
  // ───────────────────────────────────────────────────────────────────────────
  if (summary.coreAsset && bars15m.length >= 10) {
    const t15Bias = summary.trends['15m'].bias;
    const t1HBiasNow = summary.trends['1H'].bias;
    const t4HBiasNow = summary.trends['4H'].bias;
    const isBull4H =
      t1HBiasNow === 'BULLISH' && t15Bias === 'BULLISH'
        ? true
        : t1HBiasNow === 'BEARISH' && t15Bias === 'BEARISH'
        ? false
        : t15Bias !== 'NEUTRAL'
        ? t15Bias === 'BULLISH'
        : t4HBiasNow !== 'NEUTRAL'
        ? t4HBiasNow === 'BULLISH'
        : forecast.netQuantScore >= 0;

    const fvg15 = [...fvgs15m]
      .reverse()
      .find((g) =>
        isBull4H
          ? g.type === 'BULL' && g.mid < price - atr15m * 0.25
          : g.type === 'BEAR' && g.mid > price + atr15m * 0.25
      );

    const rawLimitCandidate = fvg15
      ? fvg15.mid
      : isBull4H
      ? Math.min(ind15m.latestEma20, price - atr15m * 0.62)
      : Math.max(ind15m.latestEma20, price + atr15m * 0.62);
    const enforcedLimit = isBull4H
      ? Math.min(rawLimitCandidate, price - atr15m * 0.35)
      : Math.max(rawLimitCandidate, price + atr15m * 0.35);

    const entry15 = roundTo(enforcedLimit, dec);
    const sl15Anchor = isBull4H
      ? Math.min(
          entry15 - (atr15m * 1.0 + spread),
          Math.max(entry15 - atr15m * 2.0, (fvg15 ? fvg15.bottom : swingLow15m) - atr15m * 0.22)
        )
      : Math.max(
          entry15 + (atr15m * 1.0 + spread),
          Math.min(entry15 + atr15m * 2.0, (fvg15 ? fvg15.top : swingHigh15m) + atr15m * 0.22)
        );
    const sl15 = roundTo(sl15Anchor, dec);
    const slDist15 = Math.max(minTick * 4, Math.abs(entry15 - sl15));

    const { tp1: tp1_15, tp2: tp2_15, rr: rr15 } = resolveBoundedTargets({
      entry: entry15,
      slDist: slDist15,
      isBull: isBull4H,
      candidates: [
        summary.vwap,
        summary.pivot,
        summary.r1,
        summary.r2,
        summary.s1,
        summary.s2,
        swingHigh15m,
        swingLow15m,
        swingHigh1H,
        swingLow1H,
        ...fvgs15m
          .filter((f) => (isBull4H ? f.type === 'BEAR' && f.mid > entry15 : f.type === 'BULL' && f.mid < entry15))
          .map((f) => f.mid),
      ],
      dec,
      tp1MinR: 1.35,
      tp1MaxR: 2.2,
      tp1DefaultR: 1.6,
      tp2MinR: 2.15,
      tp2MaxR: 3.55,
      tp2DefaultR: 2.55,
    });

    const expectedBias15 = isBull4H ? 'BULLISH' : 'BEARISH';
    const oppositeBias15 = isBull4H ? 'BEARISH' : 'BULLISH';
    const rsiSafe15Lim = isRsiSafeForEntry(ind15m, isBull4H, false);
    const macdAligned15Lim = isMacdDirectionAligned(ind15m, isBull4H);
    const intradayFlipConflict =
      t15Bias === oppositeBias15 && summary.trend5m?.bias === oppositeBias15;
    const htfOpposing15Lim =
      t1HBiasNow === oppositeBias15 && t4HBiasNow === oppositeBias15;

    let conf15 = 0;
    if (t15Bias === expectedBias15 && t1HBiasNow === expectedBias15) conf15++;
    if (rsiSafe15Lim && macdAligned15Lim) conf15++;
    if (ind15m.latestRvol >= 0.85 || ind15m.latestAdx14 >= 19) conf15++;
    if (atr15m > spread * 3 && rr15 >= 1.55) conf15++;
    if (ind15m.latestAdx14 >= 19 || ((ind15m.latestInSqueeze || ind15m.prevInSqueeze) && macdAligned15Lim)) conf15++;
    if (t4HBiasNow === expectedBias15 || summary.trends['1D'].bias === expectedBias15) conf15++;
    if (fvg15 || (isBull4H && entry15 >= summary.s1) || (!isBull4H && entry15 <= summary.r1)) conf15++;

    const confPct15 = clamp(
      Math.round(36 + conf15 * 7.2 + Math.min(14, Math.max(0, ind15m.latestAdx14 - 16) * 0.8) + (fvg15 ? 6 : 0)),
      30,
      94
    );

    const lb15Lim = bars15m[Math.max(0, bars15m.length - 4)];
    const impulse15Lim = lb15Lim ? (price - lb15Lim.close) / atr15m : 0;
    const adx15LimOk =
      ind15m.latestAdx14 >= 16 || (Math.abs(impulse15Lim) >= 0.65 && ind15m.latestRvol >= 1.05);

    const pullbackAction: SignalActionType =
      conf15 < 4 ||
      !adx15LimOk ||
      rr15 < 1.55 ||
      !rsiSafe15Lim ||
      intradayFlipConflict ||
      htfOpposing15Lim
        ? 'WAIT'
        : isBull4H
        ? 'PENDING_BUY'
        : 'PENDING_SELL';
    const sigId15Lim = `live-${summary.symbol.toLowerCase()}-15m-limit`;

    out.push({
      id: sigId15Lim,
      symbol: summary.symbol,
      coreAsset: summary.coreAsset,
      nameAr: summary.nameAr,
      nameEn: summary.nameEn,
      decimals: dec,
      timeframe: '15m',
      signalKind: 'PULLBACK_LIMIT',
      action: pullbackAction,
      status: pullbackAction === 'WAIT' ? 'MONITORING' : 'APPROACHING',
      triggerTagAr:
        pullbackAction === 'WAIT'
          ? intradayFlipConflict || htfOpposing15Lim
            ? `تعارض هيكل 15m مع التدفق اللحظي — انتظار استقرار`
            : !rsiSafe15Lim
            ? `تشبع RSI على 15m (${ind15m.latestRsi14}) — تأجيل الأمر المعلق`
            : `نطاق 15m ضعيف (ADX ${ind15m.latestAdx14}) — انتظار ارتداد واضح`
          : fvg15
          ? isBull4H
            ? `أمر ارتداد FVG شرائي 15m (${fvg15.mid})`
            : `أمر رفض FVG بيعي 15m (${fvg15.mid})`
          : isBull4H
          ? `ارتداد طلب EMA20 على 15m (${entry15})`
          : `ارتداد عرض EMA20 على 15m (${entry15})`,
      triggerTagEn:
        pullbackAction === 'WAIT'
          ? intradayFlipConflict || htfOpposing15Lim
            ? `15m Structure Diverges from Intraday Flow — Stand Aside`
            : !rsiSafe15Lim
            ? `15m RSI Stretched (${ind15m.latestRsi14}) — Limit Delayed`
            : `15m Low ADX Consolidation (${ind15m.latestAdx14}) — Wait`
          : fvg15
          ? isBull4H
            ? `15m Bullish FVG Limit (${fvg15.mid})`
            : `15m Bearish FVG Limit (${fvg15.mid})`
          : isBull4H
          ? `15m Demand / EMA20 Retest (${entry15})`
          : `15m Supply / EMA20 Retest (${entry15})`,
      currentPrice: price,
      entryPrice: entry15,
      stopLoss: sl15,
      tp1: tp1_15,
      tp2: tp2_15,
      riskReward: rr15,
      confluenceScore: conf15,
      confidencePct: confPct15,
      expectedHitProbPct: clamp(Math.round(confPct15 * 0.88), 32, 85),
      adx14: ind15m.latestAdx14,
      rvol: ind15m.latestRvol,
      rvolSourceLabel: ind15m.latestRvolSource,
      invalidationNoteAr: isBull4H
        ? `يلغى الأمر المعلق إذا كُسر قاع السيولة ${sl15}`
        : `يلغى الأمر المعلق إذا اخترق السعر قمة السيولة ${sl15}`,
      invalidationNoteEn: isBull4H
        ? `Limit order invalidated on break below ${sl15}`
        : `Limit order invalidated on break above ${sl15}`,
      structuralReasonAr: `محطة إعادة اختبار هيكلية على فريم 15m (ADX ${ind15m.latestAdx14}) بعائد 1:${rr15}.`,
      structuralReasonEn: `15m structural pullback zone (ADX ${ind15m.latestAdx14}) calibrated to 1:${rr15} R:R.`,
      updatedMinutesAgo: stampSignalAge(sigId15Lim, pullbackAction),
      sessionAr: 'أمر معلق مؤسساتي',
      sessionEn: 'Tactical Limit Order',
    });
  }

  // ───────────────────────────────────────────────────────────────────────────
  // 5. MACRO SWING 4H SETUP (Core Tradable Assets when 4H Structure Active)
  // ───────────────────────────────────────────────────────────────────────────
  if (summary.coreAsset && bars4H.length >= 12 && summary.trends['4H'].bias !== 'NEUTRAL') {
    const isBull4 = summary.trends['4H'].bias === 'BULLISH';
    const macdOk4 = isMacdDirectionAligned(ind4H, isBull4);
    const rsiOk4 = isRsiSafeForEntry(ind4H, isBull4, false);
    const entry4 = roundTo(price, dec);
    const sl4Raw = isBull4
      ? Math.min(entry4 - (atr4H * 0.9 + spread), Math.max(entry4 - atr4H * 1.75, swingLow4H - atr4H * 0.2))
      : Math.max(entry4 + (atr4H * 0.9 + spread), Math.min(entry4 + atr4H * 1.75, swingHigh4H + atr4H * 0.2));
    const sl4 = roundTo(sl4Raw, dec);
    const slDist4 = Math.max(minTick * 10, Math.abs(entry4 - sl4));

    const { tp1: tp1_4, tp2: tp2_4, rr: rr4 } = resolveBoundedTargets({
      entry: entry4,
      slDist: slDist4,
      isBull: isBull4,
      candidates: [
        summary.r1,
        summary.r2,
        summary.s1,
        summary.s2,
        swingHigh4H,
        swingLow4H,
        summary.pivot,
      ],
      dec,
      tp1MinR: 1.35,
      tp1MaxR: 2.35,
      tp1DefaultR: 1.6,
      tp2MinR: 2.15,
      tp2MaxR: 3.75,
      tp2DefaultR: 2.5,
    });

    const lowerTfExhausted4H =
      (!isBull4 && ind1H.latestRsi14 <= 25 && ind15m.latestRsi14 <= 22.5) ||
      (isBull4 && ind1H.latestRsi14 >= 75 && ind15m.latestRsi14 >= 77.5);
    const weakRange4H = summary.trends['4H'].structureCode === 'RANGE' && ind4H.latestAdx14 < 18.5;

    let conf4 = 2; // 4H bias active + atr/spread valid
    if ((isBull4 ? ind4H.latestPlusDi >= ind4H.latestMinusDi : ind4H.latestMinusDi >= ind4H.latestPlusDi) && macdOk4) conf4++;
    if (ind4H.latestRvol >= 0.85 || ind4H.latestAdx14 >= 20) conf4++;
    if (summary.trends['1D'].bias === summary.trends['4H'].bias) conf4++;
    if (summary.trends['1H'].bias === summary.trends['4H'].bias) conf4++;
    if (rr4 >= 1.6 && rsiOk4 && !lowerTfExhausted4H) conf4++;

    const intradayConflict4H = isBull4
      ? (summary.trend5m?.bias === 'BEARISH' && summary.trends['15m'].bias === 'BEARISH') ||
        (price < ind1H.latestEma9 && ind1H.latestMacdHist < ind1H.prevMacdHist && summary.trend5m?.bias === 'BEARISH')
      : (summary.trend5m?.bias === 'BULLISH' && summary.trends['15m'].bias === 'BULLISH') ||
        (price > ind1H.latestEma9 && ind1H.latestMacdHist > ind1H.prevMacdHist && summary.trend5m?.bias === 'BULLISH');

    const ext4H = roundTo(
      (isBull4 ? price - ind4H.latestEma20 : ind4H.latestEma20 - price) / atr4H,
      2
    );
    const oppDiv4H =
      (!isBull4 && forecast.rsiDivergence === 'BULLISH') ||
      (isBull4 && forecast.rsiDivergence === 'BEARISH');

    const confPct4 = clamp(Math.round(38 + conf4 * 7.5 + (ind4H.latestAdx14 >= 22 ? 6 : 0)), 36, 94);
    const act4: SignalActionType =
      conf4 >= 5 &&
      rr4 >= 1.5 &&
      rsiOk4 &&
      !lowerTfExhausted4H &&
      !weakRange4H &&
      !intradayConflict4H &&
      !oppDiv4H &&
      ext4H < 1.5 &&
      macdOk4 &&
      summary.trends['1H'].bias !== (isBull4 ? 'BEARISH' : 'BULLISH')
        ? isBull4
          ? 'BUY'
          : 'SELL'
        : 'WAIT';
    const sigId4H = `live-${summary.symbol.toLowerCase()}-4h`;

    out.push({
      id: sigId4H,
      symbol: summary.symbol,
      coreAsset: summary.coreAsset,
      nameAr: summary.nameAr,
      nameEn: summary.nameEn,
      decimals: dec,
      timeframe: '4H',
      signalKind: 'MACRO_SWING',
      action: act4,
      status: act4 === 'WAIT' ? 'MONITORING' : 'ACTIVE',
      triggerTagAr:
        act4 === 'WAIT'
          ? oppDiv4H
            ? `دايفرجنس 1H معاكس لموجة 4H (${forecast.rsiDivergence}) — انتظار تأكيد الاستمرار أو الانعكاس`
            : ext4H >= 1.5
            ? `سوينغ 4H ممتد (+${ext4H}×ATR عن EMA20) — لا تطارد، انتظر التصحيح`
            : lowerTfExhausted4H || !rsiOk4
            ? `تشبع 4H/1H (${ind1H.latestRsi14}) — تجنب ملاحقة القمة/القاع`
            : weakRange4H
            ? `نطاق 4H عرضي (ADX ${ind4H.latestAdx14}) — انتظار توسع`
            : `موجة 4H قيد التصحيح/المراجعة (1H مختلف) — انتظار تأكيد`
          : `موجة هيكلية 4H · ${summary.trends['4H'].structureCode} (${summary.trends['4H'].emaRelation})`,
      triggerTagEn:
        act4 === 'WAIT'
          ? oppDiv4H
            ? `1H ${forecast.rsiDivergence} Divergence Opposes 4H Swing — Early Turn Watch`
            : ext4H >= 1.5
            ? `4H Extended (+${ext4H}×ATR from EMA20) — Anti-Chase Wait`
            : lowerTfExhausted4H || !rsiOk4
            ? `4H/1H Exhaustion (RSI ${ind1H.latestRsi14}) — Avoid Chasing`
            : weakRange4H
            ? `4H Consolidation (ADX ${ind4H.latestAdx14}) — Await Expansion`
            : `4H Swing Under Intraday Review — Await 1H Re-Alignment`
          : `4H Structural Swing · ${summary.trends['4H'].structureCode} (${summary.trends['4H'].emaRelationEn || summary.trends['4H'].emaRelation})`,
      currentPrice: price,
      entryPrice: entry4,
      stopLoss: sl4,
      tp1: tp1_4,
      tp2: tp2_4,
      riskReward: rr4,
      confluenceScore: conf4,
      confidencePct: confPct4,
      expectedHitProbPct: clamp(Math.round(confPct4 * 0.88), 36, 86),
      adx14: ind4H.latestAdx14,
      rvol: ind4H.latestRvol,
      rvolSourceLabel: ind4H.latestRvolSource,
      invalidationNoteAr: isBull4
        ? `يلغى اتجاه 4H الصاعد بإغلاق شمعة 4 ساعات دون ${sl4}`
        : `يلغى اتجاه 4H الهابط بإغلاق شمعة 4 ساعات أعلى ${sl4}`,
      invalidationNoteEn: isBull4
        ? `4H bullish wave invalidated on 4H close below ${sl4}`
        : `4H bearish wave invalidated on 4H close above ${sl4}`,
      structuralReasonAr: `رؤية سوينغ مؤسساتية على فريم 4 ساعات متوافقة مع ${summary.trends['1D'].bias}.`,
      structuralReasonEn: `Institutional 4H macro wave anchored to ${summary.trends['1D'].bias} daily bias.`,
      isExtended: ext4H >= 1.5,
      extensionAtr: ext4H,
      updatedMinutesAgo: stampSignalAge(sigId4H, act4),
      sessionAr: 'موجة سوينغ 4H',
      sessionEn: '4H Macro Swing',
    });
  }

  const baseMtf = summary.mtfRsi;
  if (baseMtf) {
    for (const sig of out) {
      const isSigBull = sig.action === 'BUY' || sig.action === 'PENDING_BUY';
      const isSigBear = sig.action === 'SELL' || sig.action === 'PENDING_SELL';
      const oppDiv = isSigBull ? 'BEARISH' : isSigBear ? 'BULLISH' : null;
      const opposingDivCount = oppDiv
        ? [baseMtf.div15m, baseMtf.div1H, baseMtf.div4H].filter((d) => d === oppDiv).length
        : 0;
      const stretchedAgainst =
        (isSigBull && baseMtf.rsi15m >= 72 && baseMtf.rsi1H >= 69) ||
        (isSigBear && baseMtf.rsi15m <= 28 && baseMtf.rsi1H <= 31);
      sig.mtfRsi = {
        ...baseMtf,
        opposingDivCount,
        isAlignedClean:
          sig.action !== 'WAIT' &&
          opposingDivCount === 0 &&
          !stretchedAgainst &&
          !sig.isExtended,
      };
    }
  }

  return out;
}

interface CachedMarketBundle {
  timestampMs: number;
  response: LiveMarketResponse;
  rawSeriesBySymbol: Record<
    SignalSymbol,
    {
      '5m': RawBar[];
      '15m': RawBar[];
      '1H': RawBar[];
      '4H': RawBar[];
      '1D': RawBar[];
      summary: InstrumentTrendSummary;
    }
  >;
}

let cachedBundle: CachedMarketBundle | null = null;
let inflightPromise: Promise<CachedMarketBundle> | null = null;
const CACHE_TTL_MS = 2_000;
const STALE_WHILE_REVALIDATE_MS = 12_000;
const signalStateCache = new Map<string, { action: SignalActionType; changedAtMs: number }>();
const candlesPayloadCache = new Map<string, { bundleTs: number; payload: NonNullable<Awaited<ReturnType<typeof getLiveAssetCandles>>> }>();

// Real-Time Signal & Volatility Pulse Ring Buffer + SSE Subscribers
const pulseHistory: MarketPulseEvent[] = [];
const lastPulseKeyAtMs = new Map<string, number>();
const prevPulseSnapshot = new Map<
  SignalSymbol,
  {
    price: number;
    action1H?: SignalActionType;
    action5m?: SignalActionType;
    bias5m?: TrendBias;
    bias15m?: TrendBias;
    atr5m: number;
  }
>();
const sseSubscribers = new Set<(resp: LiveMarketResponse) => void>();

export function subscribeMarketUpdates(cb: (resp: LiveMarketResponse) => void): () => void {
  sseSubscribers.add(cb);
  return () => {
    sseSubscribers.delete(cb);
  };
}

export function getCachedMarketResponseSync(): LiveMarketResponse | null {
  return cachedBundle?.response ?? null;
}

function pushPulseEvent(ev: MarketPulseEvent, dedupeKey: string, cooldownMs = 60_000): void {
  const now = Date.now();
  const prevTs = lastPulseKeyAtMs.get(dedupeKey) ?? 0;
  if (now - prevTs < cooldownMs) return;
  lastPulseKeyAtMs.set(dedupeKey, now);
  pulseHistory.unshift(ev);
  if (pulseHistory.length > 20) {
    pulseHistory.length = 20;
  }
}

function seedInitialPulseEvents(bundles: RawInstrumentBundle[], signals: ExecutableSignal[]): void {
  if (pulseHistory.length > 0) return;
  const seeded: (MarketPulseEvent & { sortTs: number })[] = [];

  for (const b of bundles) {
    const bars = b.bars5m.length >= 12 ? b.bars5m : b.bars15m;
    const tf: TimeframeType = b.bars5m.length >= 12 ? '5m' : '15m';
    const atr = Math.max(Math.pow(10, -b.summary.decimals) * 3, b.ind5m.latestAtr14 || b.ind15m.latestAtr14 || b.summary.atr14 * 0.25);
    const start = Math.max(2, bars.length - 14);

    for (let i = bars.length - 1; i >= start; i--) {
      const bar = bars[i];
      const delta = roundTo(bar.close - bar.open, b.summary.decimals);
      if (Math.abs(delta) >= atr * 0.95) {
        const isUp = delta > 0;
        const pct = bar.open > 0 ? roundTo((delta / bar.open) * 100, 2) : 0;
        const tsMs = bar.tsSec * 1000;
        const clock = new Date(tsMs).toLocaleTimeString('en-GB', { hour12: false, hour: '2-digit', minute: '2-digit', second: '2-digit' });
        seeded.push({
          sortTs: tsMs,
          id: `pulse-seed-${b.summary.symbol}-${tf}-${bar.tsSec}`,
          timestampIso: new Date(tsMs).toISOString(),
          timeDisplay: clock,
          symbol: b.summary.symbol,
          coreAsset: b.summary.coreAsset,
          timeframe: tf,
          severity: 'IMPULSE',
          bias: isUp ? 'BULLISH' : 'BEARISH',
          price: roundTo(bar.close, b.summary.decimals),
          decimals: b.summary.decimals,
          moveDelta: delta,
          movePct: pct,
          titleAr: `${b.summary.symbol} · ${isUp ? 'اندفاع شرائي' : 'ضغط بيعي'} (${tf})`,
          titleEn: `${b.summary.symbol} · ${isUp ? 'Bullish Impulse' : 'Bearish Flush'} (${tf})`,
          detailAr: `تحرك ${isUp ? '+' : ''}${delta} (${pct >= 0 ? '+' : ''}${pct}%) عند ${roundTo(bar.close, b.summary.decimals)}`,
          detailEn: `Moved ${isUp ? '+' : ''}${delta} (${pct >= 0 ? '+' : ''}${pct}%) to ${roundTo(bar.close, b.summary.decimals)}`,
        });
        break;
      }
    }

    const active1H = signals.find((s) => s.symbol === b.summary.symbol && s.timeframe === '1H' && s.action !== 'WAIT');
    if (active1H) {
      const now = Date.now();
      const clock = new Date(now).toLocaleTimeString('en-GB', { hour12: false, hour: '2-digit', minute: '2-digit', second: '2-digit' });
      const isBuy = active1H.action === 'BUY' || active1H.action === 'PENDING_BUY';
      seeded.push({
        sortTs: now - 1000,
        id: `pulse-seed-sig-${b.summary.symbol}-1h`,
        timestampIso: new Date(now).toISOString(),
        timeDisplay: clock,
        symbol: b.summary.symbol,
        coreAsset: b.summary.coreAsset,
        timeframe: '1H',
        severity: 'BREAKOUT',
        bias: isBuy ? 'BULLISH' : 'BEARISH',
        price: b.summary.price,
        decimals: b.summary.decimals,
        moveDelta: b.summary.change,
        movePct: b.summary.changePct,
        titleAr: `${b.summary.symbol} · إشارة ${active1H.action} نشطة (${active1H.confluenceScore}/7)`,
        titleEn: `${b.summary.symbol} · Active ${active1H.action} (${active1H.confluenceScore}/7)`,
        detailAr: active1H.triggerTagAr,
        detailEn: active1H.triggerTagEn || active1H.triggerTagAr,
      });
    }
  }

  seeded.sort((a, b) => b.sortTs - a.sortTs);
  for (const item of seeded.slice(0, 8)) {
    const { sortTs: _ignored, ...clean } = item;
    pulseHistory.push(clean);
  }
}

function detectLivePulseTransitions(bundles: RawInstrumentBundle[], signals: ExecutableSignal[]): void {
  const nowIso = new Date().toISOString();
  const clock = new Date().toLocaleTimeString('en-GB', { hour12: false, hour: '2-digit', minute: '2-digit', second: '2-digit' });

  for (const b of bundles) {
    const sym = b.summary.symbol;
    const dec = b.summary.decimals;
    const price = b.summary.price;
    const atr5m = Math.max(Math.pow(10, -dec) * 4, b.ind5m.latestAtr14 || b.ind15m.latestAtr14 * 0.5 || b.summary.atr14 * 0.2);
    const sig1H = signals.find((s) => s.symbol === sym && s.timeframe === '1H');
    const sig5m = signals.find((s) => s.symbol === sym && s.timeframe === '5m');
    const prev = prevPulseSnapshot.get(sym);

    if (prev) {
      const tickDelta = roundTo(price - prev.price, dec);
      if (Math.abs(tickDelta) >= atr5m * 0.38) {
        const isUp = tickDelta > 0;
        const pct = prev.price > 0 ? roundTo((tickDelta / prev.price) * 100, 2) : 0;
        pushPulseEvent(
          {
            id: `pulse-imp-${sym}-${Date.now()}`,
            timestampIso: nowIso,
            timeDisplay: clock,
            symbol: sym,
            coreAsset: b.summary.coreAsset,
            timeframe: '5m',
            severity: 'IMPULSE',
            bias: isUp ? 'BULLISH' : 'BEARISH',
            price,
            decimals: dec,
            moveDelta: tickDelta,
            movePct: pct,
            titleAr: `${sym} · ${isUp ? 'قفزة سعرية حادة ▲' : 'هبوط سريع مفاجئ ▼'}`,
            titleEn: `${sym} · ${isUp ? 'Rapid Surge ▲' : 'Sharp Drop ▼'}`,
            detailAr: `حركة فورية ${isUp ? '+' : ''}${tickDelta} (${pct >= 0 ? '+' : ''}${pct}%) نحو ${price}`,
            detailEn: `Instant move ${isUp ? '+' : ''}${tickDelta} (${pct >= 0 ? '+' : ''}${pct}%) to ${price}`,
          },
          `imp-${sym}-${isUp ? 'up' : 'dn'}`,
          45_000
        );
      }

      if (sig5m && prev.action5m && sig5m.action !== prev.action5m && sig5m.action !== 'WAIT') {
        const isBuy = sig5m.action === 'BUY' || sig5m.action === 'PENDING_BUY';
        pushPulseEvent(
          {
            id: `pulse-flip5-${sym}-${Date.now()}`,
            timestampIso: nowIso,
            timeDisplay: clock,
            symbol: sym,
            coreAsset: b.summary.coreAsset,
            timeframe: '5m',
            severity: 'SIGNAL_FLIP',
            bias: isBuy ? 'BULLISH' : 'BEARISH',
            price,
            decimals: dec,
            moveDelta: roundTo(price - prev.price, dec),
            movePct: b.summary.changePct,
            titleAr: `${sym} · تحول إشارة 5m إلى ${sig5m.action}`,
            titleEn: `${sym} · 5m Signal Flipped to ${sig5m.action}`,
            detailAr: sig5m.triggerTagAr,
            detailEn: sig5m.triggerTagEn || sig5m.triggerTagAr,
          },
          `flip5-${sym}-${sig5m.action}`,
          50_000
        );
      }

      if (sig1H && prev.action1H && sig1H.action !== prev.action1H && sig1H.action !== 'WAIT') {
        const isBuy = sig1H.action === 'BUY' || sig1H.action === 'PENDING_BUY';
        pushPulseEvent(
          {
            id: `pulse-flip1h-${sym}-${Date.now()}`,
            timestampIso: nowIso,
            timeDisplay: clock,
            symbol: sym,
            coreAsset: b.summary.coreAsset,
            timeframe: '1H',
            severity: 'SIGNAL_FLIP',
            bias: isBuy ? 'BULLISH' : 'BEARISH',
            price,
            decimals: dec,
            moveDelta: roundTo(price - prev.price, dec),
            movePct: b.summary.changePct,
            titleAr: `${sym} · تفعيل إشارة 1H (${sig1H.action} · ${sig1H.confluenceScore}/7)`,
            titleEn: `${sym} · 1H Signal Activated (${sig1H.action} · ${sig1H.confluenceScore}/7)`,
            detailAr: sig1H.triggerTagAr,
            detailEn: sig1H.triggerTagEn || sig1H.triggerTagAr,
          },
          `flip1h-${sym}-${sig1H.action}`,
          60_000
        );
      }

      const bias5Now = b.summary.trend5m?.bias;
      if (bias5Now && prev.bias5m && bias5Now !== prev.bias5m && bias5Now !== 'NEUTRAL') {
        pushPulseEvent(
          {
            id: `pulse-tf5-${sym}-${Date.now()}`,
            timestampIso: nowIso,
            timeDisplay: clock,
            symbol: sym,
            coreAsset: b.summary.coreAsset,
            timeframe: '5m',
            severity: 'BREAKOUT',
            bias: bias5Now,
            price,
            decimals: dec,
            moveDelta: roundTo(price - prev.price, dec),
            movePct: b.summary.changePct,
            titleAr: `${sym} · تغير اتجاه 5m إلى ${bias5Now === 'BULLISH' ? 'صاعد ▲' : 'هابط ▼'}`,
            titleEn: `${sym} · 5m Trend Shifted ${bias5Now}`,
            detailAr: `${b.summary.trend5m?.structureCode} · ${b.summary.trend5m?.emaRelation}`,
            detailEn: `${b.summary.trend5m?.structureCode} · ${b.summary.trend5m?.emaRelationEn || b.summary.trend5m?.emaRelation}`,
          },
          `tf5-${sym}-${bias5Now}`,
          55_000
        );
      }
    }

    prevPulseSnapshot.set(sym, {
      price,
      action1H: sig1H?.action,
      action5m: sig5m?.action,
      bias5m: b.summary.trend5m?.bias,
      bias15m: b.summary.trends['15m'].bias,
      atr5m,
    });
  }
}

async function fetchSingleInstrumentLive(
  cfg: InstrumentConfig
): Promise<RawInstrumentBundle | null> {
  const [sqBbo, goldApiPrice, coinbasePrice, y5mRaw, y15mRaw, y1hRaw, y1dRaw] = await Promise.all([
    cfg.swissquotePair ? fetchSwissquoteBbo(cfg.swissquotePair) : Promise.resolve(null),
    cfg.goldApiSymbol ? fetchGoldApiSpot(cfg.goldApiSymbol) : Promise.resolve(null),
    cfg.coinbasePair ? fetchCoinbaseSpot(cfg.coinbasePair) : Promise.resolve(null),
    fetchYahooChart(cfg.yahooTicker, '5m', '2d'),
    fetchYahooChart(cfg.yahooTicker, '15m', '5d'),
    fetchYahooChart(cfg.yahooTicker, '1h', '1mo'),
    fetchYahooChart(cfg.yahooTicker, '1d', '6mo'),
  ]);

  let y5m = y5mRaw;
  let y15m = y15mRaw;
  let y1h = y1hRaw;
  let y1d = y1dRaw;
  let usedSpotProxyFeed = false;

  // When COMEX Gold Futures (GC=F) or Crypto charts lag behind real time (>15m on 5m/15m, >2h on 1H),
  // switch seamlessly to live 24/7 Binance/OKX continuous bars anchored to the exact live spot quote.
  if (cfg.symbol === 'XAUUSD') {
    const need5 = isChartStaleVsNow(y5m, 300);
    const need15 = isChartStaleVsNow(y15m, 900);
    const need1h = isChartStaleVsNow(y1h, 3600);
    const need1d = !y1d || y1d.bars.length < 30;
    if (need5 || need15 || need1h || need1d) {
      const [p5, p15, p1h, p1d] = await Promise.all([
        need5 ? fetchBinanceOrOkxChart('PAXGUSDT', 'XAUT-USDT', '5m', 420) : Promise.resolve(null),
        need15 ? fetchBinanceOrOkxChart('PAXGUSDT', 'XAUT-USDT', '15m', 360) : Promise.resolve(null),
        need1h ? fetchBinanceOrOkxChart('PAXGUSDT', 'XAUT-USDT', '1h', 500) : Promise.resolve(null),
        need1d ? fetchBinanceOrOkxChart('PAXGUSDT', 'XAUT-USDT', '1d', 180) : Promise.resolve(null),
      ]);
      if (p5 && p5.bars.length >= 20) {
        y5m = p5;
        usedSpotProxyFeed = true;
      }
      if (p15 && p15.bars.length >= 20) {
        y15m = p15;
        usedSpotProxyFeed = true;
      }
      if (p1h && p1h.bars.length >= 24) {
        y1h = p1h;
        usedSpotProxyFeed = true;
      }
      if (p1d && p1d.bars.length >= 20) {
        y1d = p1d;
      }
    }
  } else if (cfg.symbol === 'BTCUSD' || cfg.symbol === 'ETHUSD') {
    const binSym = cfg.symbol === 'BTCUSD' ? 'BTCUSDT' : 'ETHUSDT';
    const okxId = cfg.symbol === 'BTCUSD' ? 'BTC-USDT' : 'ETH-USDT';
    const need5 = isChartStaleVsNow(y5m, 300);
    const need15 = isChartStaleVsNow(y15m, 900);
    const need1h = isChartStaleVsNow(y1h, 3600);
    if (need5 || need15 || need1h) {
      const [p5, p15, p1h] = await Promise.all([
        need5 ? fetchBinanceOrOkxChart(binSym, okxId, '5m', 420) : Promise.resolve(null),
        need15 ? fetchBinanceOrOkxChart(binSym, okxId, '15m', 360) : Promise.resolve(null),
        need1h ? fetchBinanceOrOkxChart(binSym, okxId, '1h', 500) : Promise.resolve(null),
      ]);
      if (p5 && p5.bars.length >= 20) y5m = p5;
      if (p15 && p15.bars.length >= 20) y15m = p15;
      if (p1h && p1h.bars.length >= 24) y1h = p1h;
    }
  }

  const refChart = y5m || y15m || y1h || y1d;
  if (!refChart && !sqBbo && !goldApiPrice && !coinbasePrice) {
    return null;
  }

  let livePrice: number;
  let bid: number;
  let ask: number;

  const validSq =
    sqBbo && sqBbo.bid < sqBbo.ask && sqBbo.ask - sqBbo.bid < sqBbo.mid * 0.015 ? sqBbo : null;

  if (validSq) {
    livePrice = roundTo(validSq.mid, cfg.decimals);
    bid = roundTo(validSq.bid, cfg.decimals);
    ask = roundTo(validSq.ask, cfg.decimals);
  } else if (coinbasePrice) {
    livePrice = roundTo(coinbasePrice, cfg.decimals);
    bid = roundTo(livePrice - cfg.defaultSpread / 2, cfg.decimals);
    ask = roundTo(livePrice + cfg.defaultSpread / 2, cfg.decimals);
  } else if (goldApiPrice) {
    livePrice = roundTo(goldApiPrice, cfg.decimals);
    bid = roundTo(livePrice - cfg.defaultSpread / 2, cfg.decimals);
    ask = roundTo(livePrice + cfg.defaultSpread / 2, cfg.decimals);
  } else {
    livePrice = roundTo(refChart!.regularMarketPrice, cfg.decimals);
    bid = roundTo(livePrice - cfg.defaultSpread / 2, cfg.decimals);
    ask = roundTo(livePrice + cfg.defaultSpread / 2, cfg.decimals);
  }

  const nowSec = Math.floor(Date.now() / 1000);
  recordLiveSpotTick(cfg.symbol, livePrice, nowSec, cfg.decimals);

  const spread = roundTo(Math.max(0, ask - bid), cfg.decimals + 1);
  const shiftSeriesToLiveBasis = (chart: YahooChartFetched | null): RawBar[] => {
    if (!chart || chart.bars.length === 0) return [];
    const refPx = usedSpotProxyFeed
      ? chart.bars[chart.bars.length - 1].close
      : chart.regularMarketPrice;
    const rawBasis = validSq || goldApiPrice || coinbasePrice ? livePrice - refPx : 0;
    const basis = Math.abs(rawBasis) <= Math.max(1e-6, livePrice * 0.035) ? rawBasis : 0;
    return shiftBarsByBasis(chart.bars, basis, cfg.decimals);
  };

  const yahooLiveRef = refChart ? refChart.regularMarketPrice : livePrice;
  const rawBasisGlobal = validSq || goldApiPrice || coinbasePrice ? livePrice - yahooLiveRef : 0;
  const basisOffset = Math.abs(rawBasisGlobal) <= Math.max(1e-6, livePrice * 0.035) ? rawBasisGlobal : 0;

  const raw15m = shiftSeriesToLiveBasis(y15m);
  const raw5m = y5m ? shiftSeriesToLiveBasis(y5m) : raw15m;
  const raw1H = y1h ? shiftSeriesToLiveBasis(y1h) : raw15m;
  const raw4H = raw1H.length > 0 ? aggregate4HBars(raw1H, cfg.decimals) : [];
  const raw1D = y1d ? shiftSeriesToLiveBasis(y1d) : raw4H;

  const mergeLivePriceIntoSeries = (
    bars: RawBar[],
    periodSec: number,
    is247: boolean
  ) => {
    if (bars.length === 0) return;
    const tickMap = liveTickBuckets.get(`${cfg.symbol}_${periodSec}`);
    const lastBarTs = bars[bars.length - 1].tsSec;

    // Append real server-recorded tick candles after last upstream bar when upstream stalls
    if (tickMap && tickMap.size > 0) {
      const sortedTicks = Array.from(tickMap.values()).sort((a, b) => a.tsSec - b.tsSec);
      for (const tb of sortedTicks) {
        if (tb.tsSec > lastBarTs) {
          bars.push({ ...tb });
        }
      }
    }

    const currentBucket = Math.floor(nowSec / periodSec) * periodSec;
    const last = bars[bars.length - 1];
    const lastBucket = Math.floor(last.tsSec / periodSec) * periodSec;

    if (currentBucket === lastBucket) {
      last.close = livePrice;
      last.high = roundTo(Math.max(last.high, livePrice), cfg.decimals);
      last.low = roundTo(Math.min(last.low, livePrice), cfg.decimals);
    } else if (
      currentBucket > lastBucket &&
      (is247 ? currentBucket - lastBucket <= periodSec * 4 : currentBucket - lastBucket <= periodSec * 2)
    ) {
      bars.push({
        tsSec: currentBucket,
        open: last.close,
        high: roundTo(Math.max(last.close, livePrice), cfg.decimals),
        low: roundTo(Math.min(last.close, livePrice), cfg.decimals),
        close: livePrice,
        volume: 0,
        hasRealVolume: false,
      });
    } else if (currentBucket > lastBucket) {
      // Upstream chart lagged >2 intervals (e.g. futures off-hours): start a fresh honest bar at currentBucket instead of mutating a stale bar
      bars.push({
        tsSec: currentBucket,
        open: livePrice,
        high: livePrice,
        low: livePrice,
        close: livePrice,
        volume: 0,
        hasRealVolume: false,
      });
    }
  };

  const is247 = Boolean(cfg.isCrypto) || usedSpotProxyFeed;
  mergeLivePriceIntoSeries(raw5m, 300, is247);
  mergeLivePriceIntoSeries(raw15m, 900, is247);
  mergeLivePriceIntoSeries(raw1H, 3600, is247);
  mergeLivePriceIntoSeries(raw4H, 14400, is247);
  mergeLivePriceIntoSeries(raw1D, 86400, is247);

  const rolling24H = raw1H.slice(-24);
  const prevCloseRaw =
    usedSpotProxyFeed && rolling24H.length >= 24
      ? rolling24H[0].open
      : y1d && y1d.bars.length >= 2
      ? y1d.bars[y1d.bars.length - 2].close + basisOffset
      : (refChart?.prevClose ?? livePrice) + basisOffset;
  const prevClose = roundTo(prevCloseRaw, cfg.decimals);

  const high24h =
    usedSpotProxyFeed && rolling24H.length > 0
      ? roundTo(Math.max(livePrice, ...rolling24H.map((b) => b.high)), cfg.decimals)
      : roundTo(Math.max(livePrice, refChart ? refChart.dayHigh + basisOffset : livePrice), cfg.decimals);
  const low24h =
    usedSpotProxyFeed && rolling24H.length > 0
      ? roundTo(Math.min(livePrice, ...rolling24H.map((b) => b.low)), cfg.decimals)
      : roundTo(Math.min(livePrice, refChart ? refChart.dayLow + basisOffset : livePrice), cfg.decimals);

  const change = roundTo(livePrice - prevClose, cfg.decimals);
  const changePct = prevClose > 0 ? roundTo((change / prevClose) * 100, 2) : 0;

  const t5m = analyzeTimeframeTrend('5m', raw5m, cfg.decimals, 300);
  const t15 = analyzeTimeframeTrend('15m', raw15m, cfg.decimals, 900);
  const t1H = analyzeTimeframeTrend('1H', raw1H, cfg.decimals, 3600);
  const t4H = analyzeTimeframeTrend('4H', raw4H, cfg.decimals, 14400);
  const t1D = analyzeTimeframeTrend('1D', raw1D, cfg.decimals, 86400);

  const trends: Record<MatrixTimeframeType, TimeframeTrendCell> = {
    '15m': t15.cell,
    '1H': t1H.cell,
    '4H': t4H.cell,
    '1D': t1D.cell,
  };

  const atr14 =
    t1H.ind.latestAtr14 ||
    t1D.ind.latestAtr14 ||
    roundTo(Math.abs(high24h - low24h), cfg.decimals);

  const prevDayBar =
    raw1D.length >= 2 ? raw1D[raw1D.length - 2] : { high: high24h, low: low24h, close: prevClose };
  const pivot = roundTo((prevDayBar.high + prevDayBar.low + prevDayBar.close) / 3, cfg.decimals);
  const r1 = roundTo(2 * pivot - prevDayBar.low, cfg.decimals);
  const s1 = roundTo(2 * pivot - prevDayBar.high, cfg.decimals);
  const r2 = roundTo(pivot + (prevDayBar.high - prevDayBar.low), cfg.decimals);
  const s2 = roundTo(pivot - (prevDayBar.high - prevDayBar.low), cfg.decimals);
  const vwap = computeSessionVwap(raw15m.length > 0 ? raw15m : raw1H, livePrice, cfg.decimals);

  const sliceLen = Math.min(30, raw1H.length);
  const startIdx = Math.max(0, raw1H.length - sliceLen);
  const candles1H = raw1H.slice(startIdx).map((b, idx) => ({
    open: b.open,
    high: b.high,
    low: b.low,
    close: b.close,
    ema20: t1H.ind.ema20Series[startIdx + idx] ?? b.close,
    ema50: t1H.ind.ema50Series[startIdx + idx] ?? b.close,
  }));

  const sparkBars = (raw5m.length >= 28 ? raw5m : raw15m.length >= 24 ? raw15m : raw1H).slice(-28);
  const sparkline = sparkBars.map((b) => b.close);

  const { alignedCount, overallBias, overallLabelAr, overallLabelEn, regimeAr, regimeEn } =
    summarizeOverallBias(trends, t1H.ind.latestAdx14, t5m.cell);

  const summary: InstrumentTrendSummary = {
    symbol: cfg.symbol,
    coreAsset: cfg.coreAsset,
    nameAr: cfg.nameAr,
    nameEn: cfg.nameEn,
    categoryAr: cfg.categoryAr,
    categoryEn: cfg.categoryEn,
    decimals: cfg.decimals,
    price: livePrice,
    bid,
    ask,
    spread,
    prevClose,
    change,
    changePct,
    high24h,
    low24h,
    atr14,
    adx14: t1H.ind.latestAdx14,
    rvol: t1H.ind.latestRvol,
    ema200: t1H.ind.latestEma200,
    macdHist: t1H.ind.latestMacdHist,
    rsi14: t1H.ind.latestRsi14,
    vwap,
    pivot,
    r1,
    r2,
    s1,
    s2,
    sparkline,
    candles1H,
    trends,
    trend5m: t5m.cell,
    alignedCount,
    overallBias,
    overallLabelAr,
    overallLabelEn,
    regimeAr,
    regimeEn,
    sourceLabel: cfg.sourceLabel,
  };

  const realizedVolAnnualPct = computeRealizedVolAnnualPct(raw1H, Boolean(cfg.isCrypto));
  const atr15Ref = Math.max(Math.pow(10, -cfg.decimals) * 4, t15.ind.latestAtr14 || atr14 * 0.45);
  const atr4HRef = Math.max(Math.pow(10, -cfg.decimals) * 12, t4H.ind.latestAtr14 || atr14 * 2);
  const rsiDiv15m = detectRsiDivergence(raw15m, t15.ind.rsi14Series, atr15Ref);
  const rsiDivergence1H = detectRsiDivergence(raw1H, t1H.ind.rsi14Series, atr14);
  const rsiDiv4H = detectRsiDivergence(raw4H, t4H.ind.rsi14Series, atr4HRef);

  const mtfRsi: MtfRsiSnapshot = {
    rsi5m: t5m.ind.latestRsi14,
    rsi15m: t15.ind.latestRsi14,
    rsi1H: t1H.ind.latestRsi14,
    rsi4H: t4H.ind.latestRsi14,
    div15m: rsiDiv15m,
    div1H: rsiDivergence1H,
    div4H: rsiDiv4H,
    hasAnyDivergence: rsiDiv15m !== 'NONE' || rsiDivergence1H !== 'NONE' || rsiDiv4H !== 'NONE',
    isAlignedClean:
      rsiDiv15m === 'NONE' &&
      rsiDivergence1H === 'NONE' &&
      rsiDiv4H === 'NONE' &&
      t15.ind.latestRsi14 > 28 &&
      t15.ind.latestRsi14 < 72,
    opposingDivCount: 0,
  };
  summary.mtfRsi = mtfRsi;

  const candlePattern1H = detectCandlePattern(raw1H, atr14);
  const walkForward = runWalkForwardBacktest(raw1H, t1H.ind, cfg.decimals, spread);

  return {
    cfg,
    summary,
    bars5m: raw5m,
    bars15m: raw15m,
    bars1H: raw1H,
    bars4H: raw4H,
    bars1D: raw1D,
    ind5m: t5m.ind,
    ind15m: t15.ind,
    ind1H: t1H.ind,
    ind4H: t4H.ind,
    fvgs5m: t5m.fvgs,
    fvgs15m: t15.fvgs,
    fvgs1H: t1H.fvgs,
    swingHigh5m: t5m.swingHigh,
    swingLow5m: t5m.swingLow,
    swingHigh15m: t15.swingHigh,
    swingLow15m: t15.swingLow,
    swingHigh1H: t1H.swingHigh,
    swingLow1H: t1H.swingLow,
    swingHigh4H: t4H.swingHigh,
    swingLow4H: t4H.swingLow,
    realizedVolAnnualPct,
    rsiDivergence1H,
    candlePattern1H,
    spread,
    walkForward,
  };
}

function computePearsonAndBeta(xs: number[], ys: number[]): { r: number; beta: number; n: number } {
  const n = Math.min(xs.length, ys.length);
  if (n < 5) return { r: 0, beta: 0, n };
  let sumX = 0;
  let sumY = 0;
  for (let i = 0; i < n; i++) {
    sumX += xs[i];
    sumY += ys[i];
  }
  const meanX = sumX / n;
  const meanY = sumY / n;
  let cov = 0;
  let varX = 0;
  let varY = 0;
  for (let i = 0; i < n; i++) {
    const dx = xs[i] - meanX;
    const dy = ys[i] - meanY;
    cov += dx * dy;
    varX += dx * dx;
    varY += dy * dy;
  }
  const denom = Math.sqrt(varX * varY);
  const r = denom > 1e-12 ? clamp(roundTo(cov / denom, 2), -1, 1) : 0;
  const beta = varY > 1e-12 ? clamp(roundTo(cov / varY, 2), -8, 8) : 0;
  return { r, beta, n };
}

function getAlignedHourReturns(barsA: RawBar[], barsB: RawBar[], maxHours = 72): { x: number[]; y: number[] } {
  const mapA = new Map<number, number>();
  const mapB = new Map<number, number>();
  for (const b of barsA) {
    if (b.close > 0) mapA.set(Math.floor(b.tsSec / 3600) * 3600, b.close);
  }
  for (const b of barsB) {
    if (b.close > 0) mapB.set(Math.floor(b.tsSec / 3600) * 3600, b.close);
  }
  const commonTs = Array.from(mapA.keys())
    .filter((ts) => mapB.has(ts))
    .sort((a, b) => a - b)
    .slice(-maxHours);

  const x: number[] = [];
  const y: number[] = [];
  for (let i = 1; i < commonTs.length; i++) {
    const dtH = (commonTs[i] - commonTs[i - 1]) / 3600;
    if (dtH > 0 && dtH <= 4) {
      const a0 = mapA.get(commonTs[i - 1])!;
      const a1 = mapA.get(commonTs[i])!;
      const b0 = mapB.get(commonTs[i - 1])!;
      const b1 = mapB.get(commonTs[i])!;
      if (a0 > 0 && a1 > 0 && b0 > 0 && b1 > 0) {
        x.push(Math.log(a1 / a0));
        y.push(Math.log(b1 / b0));
      }
    }
  }
  return { x, y };
}

function getAlignedDailyReturns(barsA: RawBar[], barsB: RawBar[], maxDays = 40): { x: number[]; y: number[] } {
  const mapA = new Map<string, number>();
  const mapB = new Map<string, number>();
  for (const b of barsA) {
    if (b.close > 0) {
      const key = new Date(b.tsSec * 1000).toISOString().slice(0, 10);
      mapA.set(key, b.close);
    }
  }
  for (const b of barsB) {
    if (b.close > 0) {
      const key = new Date(b.tsSec * 1000).toISOString().slice(0, 10);
      mapB.set(key, b.close);
    }
  }
  const commonDates = Array.from(mapA.keys())
    .filter((d) => mapB.has(d))
    .sort()
    .slice(-maxDays);

  const x: number[] = [];
  const y: number[] = [];
  for (let i = 1; i < commonDates.length; i++) {
    const a0 = mapA.get(commonDates[i - 1])!;
    const a1 = mapA.get(commonDates[i])!;
    const b0 = mapB.get(commonDates[i - 1])!;
    const b1 = mapB.get(commonDates[i])!;
    if (a0 > 0 && a1 > 0 && b0 > 0 && b1 > 0) {
      x.push(Math.log(a1 / a0));
      y.push(Math.log(b1 / b0));
    }
  }
  return { x, y };
}

function classifyCorrStrength(r: number): CorrelationStrength {
  if (r >= 0.6) return 'STRONG_POS';
  if (r >= 0.3) return 'MODERATE_POS';
  if (r <= -0.6) return 'STRONG_NEG';
  if (r <= -0.3) return 'MODERATE_NEG';
  return 'WEAK';
}

function computeCrossAssetCorrelations(
  bundlesMap: Map<SignalSymbol, RawInstrumentBundle>
): CrossAssetCorrelationReport | undefined {
  const btc = bundlesMap.get('BTCUSD');
  const eth = bundlesMap.get('ETHUSD');
  const xau = bundlesMap.get('XAUUSD');
  const oil = bundlesMap.get('USOIL');
  const dxy = bundlesMap.get('DXY');

  if (!btc && !eth) return undefined;

  const pairSpecs: {
    id: string;
    a: RawInstrumentBundle | undefined;
    b: RawInstrumentBundle | undefined;
    labelAr: string;
    labelEn: string;
  }[] = [
    { id: 'btc-xau', a: btc, b: xau, labelAr: 'البيتكوين مقابل الذهب', labelEn: 'Bitcoin vs Gold' },
    { id: 'eth-xau', a: eth, b: xau, labelAr: 'الإيثيريوم مقابل الذهب', labelEn: 'Ethereum vs Gold' },
    { id: 'btc-usoil', a: btc, b: oil, labelAr: 'البيتكوين مقابل النفط WTI', labelEn: 'Bitcoin vs WTI Oil' },
    { id: 'eth-usoil', a: eth, b: oil, labelAr: 'الإيثيريوم مقابل النفط WTI', labelEn: 'Ethereum vs WTI Oil' },
    { id: 'btc-eth', a: btc, b: eth, labelAr: 'البيتكوين مقابل الإيثيريوم', labelEn: 'Bitcoin vs Ethereum' },
    { id: 'btc-dxy', a: btc, b: dxy, labelAr: 'البيتكوين مقابل الدولار DXY', labelEn: 'Bitcoin vs US Dollar DXY' },
  ];

  const pairs: CrossAssetCorrelationPair[] = [];

  for (const spec of pairSpecs) {
    if (!spec.a || !spec.b) continue;
    const hRet = getAlignedHourReturns(spec.a.bars1H, spec.b.bars1H, 72);
    const dRet = getAlignedDailyReturns(spec.a.bars1D, spec.b.bars1D, 40);
    const hStats = computePearsonAndBeta(hRet.x, hRet.y);
    const dStats = computePearsonAndBeta(dRet.x, dRet.y);

    // Primary regime metric anchors on 30D daily unless daily sample is tiny
    const anchorR = dStats.n >= 10 ? dStats.r : hStats.r;
    const betaAtoB = dStats.n >= 10 && Math.abs(dStats.beta) > 0 ? dStats.beta : hStats.beta;
    const strength = classifyCorrStrength(anchorR);

    const diffShortLong = roundTo(hStats.r - dStats.r, 2);
    const regimeShiftAr =
      Math.abs(diffShortLong) >= 0.35
        ? hStats.r > dStats.r
          ? 'تقارب وترابط لحظي متصاعد'
          : 'انفكاك لحظي عن المسار الشهري'
        : Math.abs(anchorR) < 0.25
        ? 'حركة مستقلة (انفكاك)'
        : 'اتساق مستقر بين الفريمين';
    const regimeShiftEn =
      Math.abs(diffShortLong) >= 0.35
        ? hStats.r > dStats.r
          ? 'Tightening Short-Term Coupling'
          : 'Intraday Decoupling vs 30D Regime'
        : Math.abs(anchorR) < 0.25
        ? 'Independent / Decoupled Flow'
        : 'Stable Cross-Horizon Regime';

    let interpretationAr = '';
    let interpretationEn = '';

    if (spec.id === 'btc-eth') {
      interpretationAr =
        anchorR >= 0.65
          ? `ترابط قيادي قوي جداً (r=${anchorR})؛ ETH يتحرك بمضاعف بيتا ${betaAtoB === 0 ? '1.1' : roundTo(1 / Math.max(0.25, Math.abs(betaAtoB)), 2)}× مقارنة بـ BTC.`
          : `ترابط ${anchorR} يظهر تبايناً انتقائياً في السيولة بين بيتكوين وإيثيريوم.`;
      interpretationEn =
        anchorR >= 0.65
          ? `Tight intra-crypto leadership (r=${anchorR}); liquidity rotates symmetrically across BTC and ETH.`
          : `Moderate correlation (r=${anchorR}) highlights selective beta rotation between BTC and ETH.`;
    } else if (spec.id === 'btc-dxy') {
      interpretationAr =
        anchorR <= -0.25
          ? `ارتباط عكسي كلاسيكي مع الدولار (r=${anchorR}): ضعف DXY يغذي سيولة البيتكوين والعكس.`
          : `تأثر محايد نسبياً بالدولار حالياً (r=${anchorR}) مع هيمنة التدفقات الفورية للكريبتو.`;
      interpretationEn =
        anchorR <= -0.25
          ? `Inverse USD liquidity sensitivity (r=${anchorR}): DXY softening acts as a tailwind for BTC.`
          : `Low direct sensitivity to DXY right now (r=${anchorR}) as crypto spot flows dominate.`;
    } else if (anchorR >= 0.45) {
      interpretationAr = `ترابط طردي واضح (30D r=${dStats.r} · 1H r=${hStats.r}): يتحركان في نفس الاتجاه كأصول تحوط وسيولة عالمية (حساسية ${betaAtoB}×).`;
      interpretationEn = `Positive co-movement (30D r=${dStats.r} · 1H r=${hStats.r}): both assets track shared global liquidity winds (${betaAtoB}× beta).`;
    } else if (anchorR >= 0.25) {
      interpretationAr = `ترابط طردي متوسط (30D r=${dStats.r} · 1H r=${hStats.r}): يظهر تقاطع جزئي مع حركة ${spec.b.summary.symbol} وقت موجات السيولة.`;
      interpretationEn = `Moderate positive linkage (30D r=${dStats.r} · 1H r=${hStats.r}): partial co-movement with ${spec.b.summary.symbol} during liquidity waves.`;
    } else if (anchorR <= -0.45) {
      interpretationAr = `ترابط عكسي قوي (30D r=${dStats.r} · 1H r=${hStats.r}): صعود أحدهما يقابله جني أرباح أو ضغط على الآخر (دوران سيولة).`;
      interpretationEn = `Inverse capital rotation (30D r=${dStats.r} · 1H r=${hStats.r}): strength in one coincides with pressure in the other.`;
    } else if (anchorR <= -0.25) {
      interpretationAr = `ارتباط عكسي خفيف إلى متوسط (30D r=${dStats.r} · 1H r=${hStats.r}): تميل السيولة أحياناً للتدوير بينهما في الجلسات الكبرى.`;
      interpretationEn = `Moderate inverse tilt (30D r=${dStats.r} · 1H r=${hStats.r}): periodic capital rotation appears across major sessions.`;
    } else if (Math.abs(hStats.r) >= 0.42) {
      interpretationAr = `انفكاك على المدى الشهري (r=${dStats.r}) مع ${hStats.r > 0 ? 'ترابط طردي لحظي' : 'علاقة عكسية لحظية'} خلال ساعات التداول (${hStats.r}).`;
      interpretationEn = `Macro 30D decoupling (r=${dStats.r}) paired with active ${hStats.r > 0 ? 'positive' : 'inverse'} 1H intraday linkage (${hStats.r}).`;
    } else {
      interpretationAr = `انفكاك إحصائي واضح (30D r=${dStats.r} · 1H r=${hStats.r}): حركة العملات الرقمية مستقلة حالياً ولا تتبع ${spec.b.summary.symbol} مباشرة.`;
      interpretationEn = `Statistically decoupled (30D r=${dStats.r} · 1H r=${hStats.r}): crypto order flow is trading independently from ${spec.b.summary.symbol}.`;
    }

    pairs.push({
      id: spec.id,
      assetA: spec.a.summary.symbol,
      assetB: spec.b.summary.symbol,
      labelAr: spec.labelAr,
      labelEn: spec.labelEn,
      intradayCorr1H: hStats.r,
      intradaySamples: hStats.n,
      dailyCorr30D: dStats.r,
      dailySamples: dStats.n,
      betaAtoB,
      strength,
      regimeShiftAr,
      regimeShiftEn,
      interpretationAr,
      interpretationEn,
    });
  }

  // Build normalized % performance overlay (last ~36h anchored on BTC hourly buckets, forward-filling Gold/Oil during off-hours)
  const btcBars = (btc?.bars1H ?? eth?.bars1H ?? []).slice(-36);
  const ethMap = new Map<number, number>();
  const xauList = (xau?.bars1H ?? []).map((b) => ({ ts: Math.floor(b.tsSec / 3600) * 3600, c: b.close }));
  const oilList = (oil?.bars1H ?? []).map((b) => ({ ts: Math.floor(b.tsSec / 3600) * 3600, c: b.close }));
  for (const b of eth?.bars1H ?? []) {
    ethMap.set(Math.floor(b.tsSec / 3600) * 3600, b.close);
  }

  const lookupLatestAtOrBefore = (list: { ts: number; c: number }[], targetTs: number, fallback: number): number => {
    let best = fallback;
    for (let i = 0; i < list.length; i++) {
      if (list[i].ts <= targetTs) best = list[i].c;
      else break;
    }
    return best;
  };

  const normalizedSeries24H: CrossAssetNormalizedPoint[] = [];
  if (btcBars.length >= 6) {
    const t0 = Math.floor(btcBars[0].tsSec / 3600) * 3600;
    const baseBtc = btcBars[0].close || 1;
    const baseEth = ethMap.get(t0) || eth?.bars1H[0]?.close || eth?.summary.price || 1;
    const baseXau = lookupLatestAtOrBefore(xauList, t0, xauList[0]?.c || xau?.summary.price || 1);
    const baseOil = lookupLatestAtOrBefore(oilList, t0, oilList[0]?.c || oil?.summary.price || 1);

    let lastEth = baseEth;
    for (const bar of btcBars) {
      const ts = Math.floor(bar.tsSec / 3600) * 3600;
      const curEth = ethMap.get(ts) ?? lastEth;
      lastEth = curEth;
      const curXau = lookupLatestAtOrBefore(xauList, ts, baseXau);
      const curOil = lookupLatestAtOrBefore(oilList, ts, baseOil);

      const d = new Date(ts * 1000);
      const timeLabel = `${String(d.getUTCDate()).padStart(2, '0')}/${String(d.getUTCMonth() + 1).padStart(2, '0')} ${String(
        d.getUTCHours()
      ).padStart(2, '0')}:00`;

      normalizedSeries24H.push({
        timeLabel,
        btcPct: roundTo(((bar.close - baseBtc) / baseBtc) * 100, 2),
        ethPct: roundTo(((curEth - baseEth) / baseEth) * 100, 2),
        goldPct: roundTo(((curXau - baseXau) / baseXau) * 100, 2),
        oilPct: roundTo(((curOil - baseOil) / baseOil) * 100, 2),
      });
    }
  }

  const btcGold = pairs.find((p) => p.id === 'btc-xau');
  const btcOil = pairs.find((p) => p.id === 'btc-usoil');
  const btcEth = pairs.find((p) => p.id === 'btc-eth');

  const rGold = btcGold?.dailyCorr30D ?? 0;
  const rGold1H = btcGold?.intradayCorr1H ?? 0;
  const rOil = btcOil?.dailyCorr30D ?? 0;
  const rOil1H = btcOil?.intradayCorr1H ?? 0;

  const summaryVerdictAr = `معامل ارتباط بيتكوين/الذهب: شهرياً (r=${rGold}) ولحظياً (r=${rGold1H}) · بيتكوين/البترول: شهرياً (r=${rOil}) ولحظياً (r=${rOil1H}). ${
    Math.abs(rGold) >= 0.4 || Math.abs(rGold1H) >= 0.4
      ? rGold >= 0 || rGold1H >= 0
        ? 'يتشارك الكريبتو والذهب موجة السيولة وضعف الدولار بصورة طردية.'
        : 'تشهد السيولة دوراناً عكسياً بين الذهب كملاذ تقليدي والبيتكوين.'
      : 'العملات الرقمية تتحرك باستقلالية نسبية (Decoupled) عن الذهب والطاقة حالياً، بينما يظل الترابط بين BTC و ETH الأعلى.'
  }`;

  const summaryVerdictEn = `BTC vs Gold Pearson r: ${rGold} (30D) / ${rGold1H} (1H) · BTC vs WTI Oil r: ${rOil} (30D) / ${rOil1H} (1H). ${
    Math.abs(rGold) >= 0.4 || Math.abs(rGold1H) >= 0.4
      ? rGold >= 0 || rGold1H >= 0
        ? 'Crypto and Gold are currently tracking shared macro liquidity and USD flows.'
        : 'Capital rotation shows inverse flow between safe-haven Gold and Digital Assets.'
      : 'Digital assets are trading largely decoupled from Gold and Oil order flow, led internally by BTC-ETH correlation.'
  }`;

  const sortedByAbs = [...pairs]
    .filter((p) => p.id !== 'btc-eth')
    .sort((a, b) => Math.abs(b.dailyCorr30D) - Math.abs(a.dailyCorr30D));
  const topExternal = sortedByAbs[0];

  const dominantLinkAr = topExternal
    ? `أقوى ارتباط ماكرو خارجي: ${topExternal.labelAr} (r=${topExternal.dailyCorr30D})${btcEth ? ` · BTC/ETH r=${btcEth.dailyCorr30D}` : ''}`
    : btcEth
    ? `القيادة الداخلية للكريبتو: BTC/ETH r=${btcEth.dailyCorr30D}`
    : 'تحليل الارتباط المباشر';

  const dominantLinkEn = topExternal
    ? `Strongest External Macro Link: ${topExternal.labelEn} (r=${topExternal.dailyCorr30D})${btcEth ? ` · BTC/ETH r=${btcEth.dailyCorr30D}` : ''}`
    : btcEth
    ? `Crypto Leadership Benchmark: BTC/ETH r=${btcEth.dailyCorr30D}`
    : 'Live Cross-Asset Correlation';

  return {
    updatedAtIso: new Date().toISOString(),
    window1HLabel: `${pairs[0]?.intradaySamples ?? 48}× 1H`,
    window1DLabel: `${pairs[0]?.dailySamples ?? 30}× 1D`,
    summaryVerdictAr,
    summaryVerdictEn,
    dominantLinkAr,
    dominantLinkEn,
    pairs,
    normalizedSeries24H,
  };
}

function buildPreMoveAlphaRadar(
  valid: RawInstrumentBundle[],
  bundlesMap: Map<SignalSymbol, RawInstrumentBundle>,
  macroCtx: CboeMacroContext
): PreMoveAlphaItem[] {
  const alerts: PreMoveAlphaItem[] = [];

  for (const b of valid) {
    const s = b.summary;
    const dec = s.decimals;
    const px = s.price;
    const atr1H = Math.max(Math.pow(10, -dec) * 6, b.ind1H.latestAtr14 || s.atr14);
    const atr15m = Math.max(Math.pow(10, -dec) * 4, b.ind15m.latestAtr14 || atr1H * 0.45);
    const isCore = Boolean(s.coreAsset);

    // 1. VOLATILITY COMPRESSION / SQUEEZE COIL (Alerts BEFORE Breakout Expansion)
    const coilBars15 = b.bars15m.slice(-9, -1);
    const coilBars1H = b.bars1H.slice(-7, -1);
    const nearMean15 = Math.abs(px - b.ind15m.latestEma20) / atr15m <= 1.25;
    const nearMean1H = Math.abs(px - b.ind1H.latestEma20) / atr1H <= 1.25;
    const squeeze15 =
      nearMean15 &&
      (b.ind15m.latestInSqueeze ||
        (coilBars15.length >= 6 &&
          (Math.max(...coilBars15.map((x) => x.high)) - Math.min(...coilBars15.map((x) => x.low))) / atr15m <= 2.45));
    const squeeze1H =
      nearMean1H &&
      (b.ind1H.latestInSqueeze ||
        (coilBars1H.length >= 5 &&
          (Math.max(...coilBars1H.map((x) => x.high)) - Math.min(...coilBars1H.map((x) => x.low))) / atr1H <= 2.35));

    if (squeeze15 || squeeze1H) {
      const use1H = squeeze1H && coilBars1H.length >= 5;
      const tf: TimeframeType = use1H ? '1H' : '15m';
      const indRef = use1H ? b.ind1H : b.ind15m;
      const atrRef = use1H ? atr1H : atr15m;
      const slice = use1H ? coilBars1H : coilBars15;
      const coilHi = roundTo(Math.max(...slice.map((x) => x.high)), dec);
      const coilLo = roundTo(Math.min(...slice.map((x) => x.low)), dec);
      const macdRising = indRef.latestMacdHist > indRef.prevMacdHist;
      const macdFalling = indRef.latestMacdHist < indRef.prevMacdHist;
      const leanBull = indRef.latestEma9 >= indRef.latestEma20 && macdRising;
      const leanBear = indRef.latestEma9 <= indRef.latestEma20 && macdFalling;
      const expectedBias: TrendBias = leanBull ? 'BULLISH' : leanBear ? 'BEARISH' : 'NEUTRAL';
      const distHi = Math.max(0.04, (coilHi - px) / atrRef);
      const distLo = Math.max(0.04, (px - coilLo) / atrRef);
      const trigUp = expectedBias === 'BULLISH' || (expectedBias === 'NEUTRAL' && distHi <= distLo);
      const primaryTrigger = trigUp ? coilHi : coilLo;
      const altTrigger = trigUp ? coilLo : coilHi;
      const distAtr = roundTo(trigUp ? distHi : distLo, 2);
      const urgency = clamp(
        Math.round((isCore ? 66 : 54) + (indRef.latestInSqueeze ? 12 : 6) + Math.max(0, 14 - distAtr * 18)),
        52,
        94
      );

      alerts.push({
        id: `premove-squeeze-${s.symbol.toLowerCase()}-${tf}`,
        symbol: s.symbol,
        coreAsset: s.coreAsset,
        nameAr: s.nameAr,
        nameEn: s.nameEn || s.nameAr,
        decimals: dec,
        timeframe: tf,
        kind: 'SQUEEZE_COIL',
        expectedBias,
        urgencyPct: urgency,
        currentPrice: px,
        triggerPrice: primaryTrigger,
        secondaryTriggerPrice: altTrigger,
        invalidationPrice: altTrigger,
        targetPrice: roundTo(trigUp ? primaryTrigger + atrRef * 1.65 : primaryTrigger - atrRef * 1.65, dec),
        distanceAtr: distAtr,
        titleAr: `ضغط وتجميع ${tf} قبل الانفجار (${indRef.latestInSqueeze ? 'Squeeze نشط' : 'نطاق ضيق'})`,
        titleEn: `${tf} Volatility Coil Before Expansion (${indRef.latestInSqueeze ? 'TTM Squeeze' : 'Tight Box'})`,
        conditionAr: `الاختراق المتوقع: إغلاق ${tf} أعلى ${coilHi} يطلق موجة صعود، أو كسر ${coilLo} يطلق هبوطاً.`,
        conditionEn: `Pre-Breakout Trigger: ${tf} close above ${coilHi} triggers upside burst; below ${coilLo} triggers drop.`,
        edgeNoteAr: `ميزة استباقية: الدخول بأمر معلق (Buy/Sell Stop) عند حدود الضغط بدلاً من الشراء بعد فوات الانفجار.`,
        edgeNoteEn: `Pre-Move Edge: Stage stop-entry outside the coil range BEFORE momentum expands.`,
      });
    }

    // 2. EXHAUSTION & DIVERGENCE EARLY REVERSAL WARNING (Alerts BEFORE EMA20 Crosses)
    const div15m = detectRsiDivergence(b.bars15m, b.ind15m.rsi14Series, atr15m);
    const divMain = b.rsiDivergence1H !== 'NONE' ? b.rsiDivergence1H : div15m;
    const ext1H = Math.abs(px - b.ind1H.latestEma20) / atr1H;
    const ext15 = Math.abs(px - b.ind15m.latestEma20) / atr15m;
    const isStretchedBull = (px > b.ind1H.latestEma20 && ext1H >= 1.38 && b.ind1H.latestRsi14 >= 68) || b.ind15m.latestRsi14 >= 74;
    const isStretchedBear = (px < b.ind1H.latestEma20 && ext1H >= 1.38 && b.ind1H.latestRsi14 <= 32) || b.ind15m.latestRsi14 <= 26;

    if (divMain !== 'NONE' || isStretchedBull || isStretchedBear) {
      const turnBull = divMain === 'BULLISH' || (divMain === 'NONE' && isStretchedBear);
      const tf: TimeframeType = b.rsiDivergence1H !== 'NONE' || ext1H >= 1.38 ? '1H' : '15m';
      const indRef = tf === '1H' ? b.ind1H : b.ind15m;
      const atrRef = tf === '1H' ? atr1H : atr15m;
      const triggerPx = roundTo(indRef.latestEma9, dec);
      const distAtr = roundTo(Math.abs(px - triggerPx) / atrRef, 2);
      const urgency = clamp(
        Math.round((isCore ? 70 : 58) + (divMain !== 'NONE' ? 14 : 6) + (b.ind15m.latestRsi14 >= 76 || b.ind15m.latestRsi14 <= 24 ? 8 : 0)),
        58,
        96
      );

      alerts.push({
        id: `premove-div-${s.symbol.toLowerCase()}-${tf}`,
        symbol: s.symbol,
        coreAsset: s.coreAsset,
        nameAr: s.nameAr,
        nameEn: s.nameEn || s.nameAr,
        decimals: dec,
        timeframe: tf,
        kind: 'EXHAUSTION_DIVERGENCE',
        expectedBias: turnBull ? 'BULLISH' : 'BEARISH',
        urgencyPct: urgency,
        currentPrice: px,
        triggerPrice: triggerPx,
        invalidationPrice: roundTo(turnBull ? b.swingLow15m - atr15m * 0.25 : b.swingHigh15m + atr15m * 0.25, dec),
        targetPrice: roundTo(indRef.latestEma20, dec),
        distanceAtr: distAtr,
        titleAr:
          divMain !== 'NONE'
            ? `تحذير انعكاس استباقي: دايفرجنس RSI ${turnBull ? 'صاعد' : 'هابط'} (${tf})`
            : `تشبع حاد وتمدد سعري (${tf} RSI ${indRef.latestRsi14}) — قرب ارتداد`,
        titleEn:
          divMain !== 'NONE'
            ? `Early Reversal Alert: ${tf} ${turnBull ? 'Bullish' : 'Bearish'} RSI Divergence`
            : `Overextension Guard (${tf} RSI ${indRef.latestRsi14}) — Mean Reversion Risk`,
        conditionAr: turnBull
          ? `لا تبع في القاع! ثبات أعلى ${triggerPx} (EMA9) يبدأ موجة ارتداد نحو ${roundTo(indRef.latestEma20, dec)}.`
          : `لا تشترِ في القمة! كسر ${triggerPx} (EMA9) يطلق تصحيحاً نحو ${roundTo(indRef.latestEma20, dec)}.`,
        conditionEn: turnBull
          ? `Stop chasing shorts! Reclaim of ${triggerPx} (EMA9) triggers snapback toward ${roundTo(indRef.latestEma20, dec)}.`
          : `Avoid top chasing! Break below ${triggerPx} (EMA9) initiates pullback toward ${roundTo(indRef.latestEma20, dec)}.`,
        edgeNoteAr: `ميزة استباقية: حماية من فخ الدخول المتأخر وتنبيه لأول إشارة انعكاس قبل كسر المتوسط.`,
        edgeNoteEn: `Pre-Move Edge: Blocks late FOMO entries & marks exact EMA9 confirmation trigger for early turn.`,
      });
    }

    // 3. LIQUIDITY MAGNET APPROACH (Alerts BEFORE Stop Sweep / Liquidity Run Hits)
    const upMagnets = [b.swingHigh1H, s.r1, s.high24h]
      .filter((lvl) => Number.isFinite(lvl) && lvl > px)
      .sort((a, b2) => a - b2);
    const dnMagnets = [b.swingLow1H, s.s1, s.low24h]
      .filter((lvl) => Number.isFinite(lvl) && lvl < px)
      .sort((a, b2) => b2 - a);

    const nearestUp = upMagnets[0];
    const nearestDn = dnMagnets[0];
    const upDistAtr = nearestUp !== undefined ? (nearestUp - px) / atr1H : 99;
    const dnDistAtr = nearestDn !== undefined ? (px - nearestDn) / atr1H : 99;

    const pickUp = upDistAtr >= 0.14 && upDistAtr <= 1.05 && (dnDistAtr > 1.05 || upDistAtr <= dnDistAtr);
    const pickDn = !pickUp && dnDistAtr >= 0.14 && dnDistAtr <= 1.05;

    if (isCore && (pickUp || pickDn)) {
      const targetLvl = roundTo(pickUp ? nearestUp! : nearestDn!, dec);
      const distAtr = roundTo(pickUp ? upDistAtr : dnDistAtr, 2);
      const expectedBias: TrendBias = pickUp
        ? b.ind1H.latestRsi14 >= 64
          ? 'BEARISH'
          : 'BULLISH'
        : b.ind1H.latestRsi14 <= 36
        ? 'BULLISH'
        : 'BEARISH';
      const urgency = clamp(Math.round(64 + Math.max(0, (1.1 - distAtr) * 26)), 58, 93);

      alerts.push({
        id: `premove-magnet-${s.symbol.toLowerCase()}`,
        symbol: s.symbol,
        coreAsset: s.coreAsset,
        nameAr: s.nameAr,
        nameEn: s.nameEn || s.nameAr,
        decimals: dec,
        timeframe: '1H',
        kind: 'LIQUIDITY_MAGNET',
        expectedBias,
        urgencyPct: urgency,
        currentPrice: px,
        triggerPrice: targetLvl,
        targetPrice: roundTo(pickUp ? (expectedBias === 'BEARISH' ? s.vwap : targetLvl + atr1H * 0.85) : (expectedBias === 'BULLISH' ? s.vwap : targetLvl - atr1H * 0.85), dec),
        invalidationPrice: roundTo(pickUp ? targetLvl + atr1H * 0.45 : targetLvl - atr1H * 0.45, dec),
        distanceAtr: distAtr,
        titleAr: pickUp
          ? `اقتراب من تجمع سيولة بيعي (BSL @ ${targetLvl})`
          : `اقتراب من تجمع سيولة شرائي (SSL @ ${targetLvl})`,
        titleEn: pickUp
          ? `Approaching Buy-Side Liquidity Pool (BSL @ ${targetLvl})`
          : `Approaching Sell-Side Liquidity Pool (SSL @ ${targetLvl})`,
        conditionAr: pickUp
          ? `يبعد ${distAtr}×ATR: عند ملامسة ${targetLvl} راقب ذيل رفض للانعكاس أو إغلاق RVOL>1.2 للاختراق.`
          : `${distAtr}×ATR away: at ${targetLvl} watch wick sweep for bullish reclaim or heavy breakdown.`,
        conditionEn: pickUp
          ? `${distAtr}×ATR away: watch ${targetLvl} for either rejection wick sweep or RVOL>1.2 breakout close.`
          : `${distAtr}×ATR away: watch ${targetLvl} for either bullish sweep reclaim or heavy breakdown.`,
        edgeNoteAr: `ميزة استباقية: مراقبة سحب الستوبات عند ${targetLvl} لالتقاط أفضل سعر دخول بدلاً من اللحاق المتأخر.`,
        edgeNoteEn: `Pre-Move Edge: Stalk stop-hunt reaction at ${targetLvl} before retail enters.`,
      });
    }
  }

  // 4. CROSS-ASSET INTERMARKET LEAD-LAG SIGNALS (Leading asset moves BEFORE lagging follower)
  const dxy = bundlesMap.get('DXY');
  const xau = bundlesMap.get('XAUUSD');
  const eur = bundlesMap.get('EURUSD');
  const btc = bundlesMap.get('BTCUSD');
  const eth = bundlesMap.get('ETHUSD');

  const barImpulseRatio = (b: RawInstrumentBundle): number => {
    if (b.bars15m.length < 4) return 0;
    const prev = b.bars15m[b.bars15m.length - 4];
    const atr = Math.max(Math.pow(10, -b.summary.decimals) * 4, b.ind15m.latestAtr14 || 0.001);
    return (b.summary.price - prev.close) / atr;
  };

  if (dxy && xau) {
    const dxyImp = barImpulseRatio(dxy);
    const xauImp = barImpulseRatio(xau);
    if (Math.abs(dxyImp) >= 0.48 && Math.abs(xauImp) < 0.28) {
      const dxyUp = dxyImp > 0;
      const xauBearWait = dxyUp;
      const xauSlice = xau.bars15m.slice(-5);
      const triggerPx = roundTo(
        xauBearWait ? Math.min(...xauSlice.map((x) => x.low)) : Math.max(...xauSlice.map((x) => x.high)),
        xau.summary.decimals
      );
      alerts.push({
        id: 'premove-lead-dxy-xauusd',
        symbol: 'XAUUSD',
        coreAsset: 'XAUUSD',
        nameAr: xau.summary.nameAr,
        nameEn: xau.summary.nameEn || 'Gold Spot',
        decimals: xau.summary.decimals,
        timeframe: '15m',
        kind: 'INTERMARKET_LEAD',
        expectedBias: xauBearWait ? 'BEARISH' : 'BULLISH',
        urgencyPct: clamp(Math.round(72 + Math.min(20, Math.abs(dxyImp) * 14)), 68, 95),
        currentPrice: xau.summary.price,
        triggerPrice: triggerPx,
        targetPrice: roundTo(
          xauBearWait
            ? triggerPx - xau.ind15m.latestAtr14 * 1.4
            : triggerPx + xau.ind15m.latestAtr14 * 1.4,
          xau.summary.decimals
        ),
        distanceAtr: roundTo(Math.abs(xau.summary.price - triggerPx) / Math.max(0.1, xau.ind15m.latestAtr14), 2),
        titleAr: `إشارة قيادية: اندفاع DXY (${dxyImp > 0 ? '+' : ''}${dxyImp.toFixed(2)}×ATR) يسبق الذهب`,
        titleEn: `Intermarket Lead: DXY Impulse (${dxyImp > 0 ? '+' : ''}${dxyImp.toFixed(2)}×ATR) Ahead of Gold`,
        conditionAr: `الدولار تحرك بقوة بينما الذهب متأخر (${xauImp.toFixed(2)}×ATR) — كسر ${triggerPx} يطلق موجة ${
          xauBearWait ? 'هبوط' : 'صعود'
        } للذهب.`,
        conditionEn: `DXY already moved while XAUUSD lags (${xauImp.toFixed(2)}×ATR) — break of ${triggerPx} accelerates ${
          xauBearWait ? 'selloff' : 'rally'
        }.`,
        edgeNoteAr: `ميزة قيادية: قراءة حركة الدولار والسندات (${macroCtx.us10y?.price ? `${roundTo(macroCtx.us10y.price, 2)}%` : 'US10Y'}) لاقتناص حركة الذهب قبل استكماله التسعير.`,
        edgeNoteEn: `Intermarket Alpha: Trade DXY/${macroCtx.us10y?.price ? `US10Y ${roundTo(macroCtx.us10y.price, 2)}%` : 'US10Y'} lead impulse before Gold finishes repricing.`,
      });
    }
  }

  if (dxy && eur) {
    const dxyImp = barImpulseRatio(dxy);
    const eurImp = barImpulseRatio(eur);
    if (Math.abs(dxyImp) >= 0.52 && Math.abs(eurImp) < 0.25) {
      const dxyUp = dxyImp > 0;
      const eurSlice = eur.bars15m.slice(-5);
      const triggerPx = roundTo(
        dxyUp ? Math.min(...eurSlice.map((x) => x.low)) : Math.max(...eurSlice.map((x) => x.high)),
        eur.summary.decimals
      );
      alerts.push({
        id: 'premove-lead-dxy-eurusd',
        symbol: 'EURUSD',
        nameAr: eur.summary.nameAr,
        nameEn: eur.summary.nameEn || 'EUR/USD',
        decimals: eur.summary.decimals,
        timeframe: '15m',
        kind: 'INTERMARKET_LEAD',
        expectedBias: dxyUp ? 'BEARISH' : 'BULLISH',
        urgencyPct: 76,
        currentPrice: eur.summary.price,
        triggerPrice: triggerPx,
        distanceAtr: 0.2,
        titleAr: `إشارة قيادية: اندفاع DXY يسبق تسعير EURUSD`,
        titleEn: `Intermarket Lead: DXY Move Leading EURUSD`,
        conditionAr: `DXY تحرك (${dxyImp > 0 ? '+' : ''}${dxyImp.toFixed(2)}×ATR) قبل استجابة اليورو — راقب ${triggerPx}.`,
        conditionEn: `DXY moved (${dxyImp > 0 ? '+' : ''}${dxyImp.toFixed(2)}×ATR) ahead of EURUSD — watch ${triggerPx}.`,
        edgeNoteAr: `ميزة قيادية: اليورو غالباً يتبع اندفاع الدولار خلال الشموع اللاحقة.`,
        edgeNoteEn: `Intermarket Alpha: EURUSD typically follows sharp DXY impulses.`,
      });
    }
  }

  if (btc && eth) {
    const btcImp = barImpulseRatio(btc);
    const ethImp = barImpulseRatio(eth);
    if (Math.abs(btcImp) >= 0.52 && Math.abs(ethImp) < Math.abs(btcImp) * 0.55) {
      const btcUp = btcImp > 0;
      const ethSlice = eth.bars15m.slice(-5);
      const triggerPx = roundTo(
        btcUp ? Math.max(...ethSlice.map((x) => x.high)) : Math.min(...ethSlice.map((x) => x.low)),
        eth.summary.decimals
      );
      alerts.push({
        id: 'premove-lead-btc-ethusd',
        symbol: 'ETHUSD',
        coreAsset: 'ETHUSD',
        nameAr: eth.summary.nameAr,
        nameEn: eth.summary.nameEn || 'Ethereum',
        decimals: eth.summary.decimals,
        timeframe: '15m',
        kind: 'INTERMARKET_LEAD',
        expectedBias: btcUp ? 'BULLISH' : 'BEARISH',
        urgencyPct: clamp(Math.round(70 + Math.min(22, Math.abs(btcImp) * 14)), 68, 94),
        currentPrice: eth.summary.price,
        triggerPrice: triggerPx,
        targetPrice: roundTo(
          btcUp ? triggerPx + eth.ind15m.latestAtr14 * 1.45 : triggerPx - eth.ind15m.latestAtr14 * 1.45,
          eth.summary.decimals
        ),
        distanceAtr: roundTo(Math.abs(eth.summary.price - triggerPx) / Math.max(0.1, eth.ind15m.latestAtr14), 2),
        titleAr: `إشارة قيادية: اندفاع BTC (${btcImp > 0 ? '+' : ''}${btcImp.toFixed(2)}×ATR) قبل ETH`,
        titleEn: `Crypto Lead-Lag: BTC Impulse (${btcImp > 0 ? '+' : ''}${btcImp.toFixed(2)}×ATR) Before ETH`,
        conditionAr: `البيتكوين سبق بالتحرك بينما ETH لا يزال متأخراً (${ethImp.toFixed(2)}×ATR) — كسر ${triggerPx} يلحق ETH بالموجة.`,
        conditionEn: `BTC broke first while ETH lags (${ethImp.toFixed(2)}×ATR) — break of ${triggerPx} catches ETH catch-up move.`,
        edgeNoteAr: `ميزة استباقية: اقتناص موجة ETH بناءً على قيادة سيولة BTC اللحظية.`,
        edgeNoteEn: `Pre-Move Edge: Anticipate ETH beta catch-up move led by live BTC impulse.`,
      });
    }
  }

  // Keep highest-urgency alerts first (prioritize core 4 instruments, cap at 8 clean non-noisy setups)
  return alerts
    .sort((a, b) => {
      const coreScore = (b.coreAsset ? 10 : 0) - (a.coreAsset ? 10 : 0);
      if (coreScore !== 0 && Math.abs(b.urgencyPct - a.urgencyPct) < 12) return coreScore;
      return b.urgencyPct - a.urgencyPct;
    })
    .slice(0, 8);
}

async function refreshLiveMarketBundle(): Promise<CachedMarketBundle> {
  const sessionInfo = detectActiveMarketSession(new Date());
  const [macroCtx, ...results] = await Promise.all([
    fetchCboeMacroContext(),
    ...INSTRUMENTS.map((cfg) => fetchSingleInstrumentLive(cfg)),
  ]);

  const valid = results.filter((r): r is RawInstrumentBundle => r !== null);

  if (valid.length === 0 && cachedBundle) {
    return cachedBundle;
  }

  const bundlesMap = new Map<SignalSymbol, RawInstrumentBundle>();
  for (const b of valid) {
    bundlesMap.set(b.summary.symbol, b);
  }

  const instruments: InstrumentTrendSummary[] = [];
  const signals: ExecutableSignal[] = [];

  for (const b of valid) {
    const forecast = buildInstrumentForecast(b, bundlesMap, macroCtx);
    b.summary.forecast = forecast;
    instruments.push(b.summary);
    const sigs = buildExecutableSignalsFromLiveData(b, forecast, sessionInfo);
    signals.push(...sigs);
  }

  const preMoveAlerts = buildPreMoveAlphaRadar(valid, bundlesMap, macroCtx);

  seedInitialPulseEvents(valid, signals);
  detectLivePulseTransitions(valid, signals);

  const rawSeriesBySymbol = {} as CachedMarketBundle['rawSeriesBySymbol'];
  for (const v of valid) {
    rawSeriesBySymbol[v.summary.symbol] = {
      '5m': v.bars5m,
      '15m': v.bars15m,
      '1H': v.bars1H,
      '4H': v.bars4H,
      '1D': v.bars1D,
      summary: v.summary,
    };
  }

  const correlations = computeCrossAssetCorrelations(bundlesMap);

  const response: LiveMarketResponse = {
    isLive: valid.length > 0,
    updatedAtIso: new Date().toISOString(),
    sourceSummary: 'بث حي فوري (Swissquote Spot · Coinbase Spot · COMEX · NYMEX · ICE)',
    sourceSummaryEn: 'Real-Time Institutional Feed (Swissquote Spot · Coinbase Spot · COMEX · NYMEX · ICE)',
    activeSessionAr: sessionInfo.sessionAr,
    activeSessionEn: sessionInfo.sessionEn,
    instruments,
    signals,
    preMoveAlerts,
    pulseEvents: pulseHistory.slice(0, 14),
    correlations,
  };

  const bundle: CachedMarketBundle = {
    timestampMs: Date.now(),
    response,
    rawSeriesBySymbol,
  };

  cachedBundle = bundle;
  candlesPayloadCache.clear();
  for (const sub of sseSubscribers) {
    try {
      sub(response);
    } catch {
      // ignore closed listener
    }
  }
  return bundle;
}

function triggerBackgroundBundleRefresh() {
  if (!inflightPromise) {
    inflightPromise = refreshLiveMarketBundle()
      .catch((err) => {
        console.warn('Background market refresh warning:', (err as Error).message);
        return cachedBundle as CachedMarketBundle;
      })
      .finally(() => {
        inflightPromise = null;
      });
  }
}

export async function getLiveMarketSnapshot(forceRefresh = false): Promise<LiveMarketResponse> {
  const now = Date.now();
  if (!forceRefresh && cachedBundle) {
    const age = now - cachedBundle.timestampMs;
    if (age < CACHE_TTL_MS) {
      return cachedBundle.response;
    }
    if (age < STALE_WHILE_REVALIDATE_MS) {
      triggerBackgroundBundleRefresh();
      return cachedBundle.response;
    }
  }
  if (!inflightPromise) {
    inflightPromise = refreshLiveMarketBundle().finally(() => {
      inflightPromise = null;
    });
  }
  const bundle = await inflightPromise;
  return bundle.response;
}

function formatCompactVolume(val: number): string {
  if (!Number.isFinite(val) || val <= 0) return '0';
  if (val >= 1_000_000) return `${(val / 1_000_000).toFixed(2)}M`;
  if (val >= 1_000) return `${(val / 1_000).toFixed(1)}K`;
  return String(Math.round(val));
}

function buildChartStructureMap(params: {
  asset: AssetType;
  timeframe: TimeframeType;
  rawBars: RawBar[];
  visibleBars: RawBar[];
  summary: InstrumentTrendSummary;
  ind: ComputedIndicators;
  dec: number;
}): { structureMap: ChartStructureMap; zones: SupportResistanceZone[] } {
  const { asset, timeframe, rawBars, visibleBars, summary, ind, dec } = params;
  const spot = summary.price || (visibleBars[visibleBars.length - 1]?.close ?? 0);
  const atr = Math.max(ind.latestAtr14 || summary.atr14 || spot * 0.004, spot * 0.0005);
  const analysisBars = rawBars.slice(-Math.min(100, rawBars.length));

  // ── 1. Auto-Fibonacci Retracement & Extensions on visible bars ───────────
  let maxIdx = 0;
  let minIdx = 0;
  for (let i = 1; i < visibleBars.length; i++) {
    if (visibleBars[i].high > visibleBars[maxIdx].high) maxIdx = i;
    if (visibleBars[i].low < visibleBars[minIdx].low) minIdx = i;
  }
  const anchorHigh = roundTo(visibleBars[maxIdx]?.high ?? Math.max(summary.high24h, spot + atr), dec);
  const anchorLow = roundTo(visibleBars[minIdx]?.low ?? Math.min(summary.low24h, spot - atr), dec);
  const fibRange = Math.max(anchorHigh - anchorLow, atr * 1.5);
  const fibDirection: 'UPSWING' | 'DOWNSWING' = maxIdx >= minIdx ? 'UPSWING' : 'DOWNSWING';

  const fibSpecs: {
    ratio: number;
    label: string;
    isGoldenPocket: boolean;
    isExtension: boolean;
    roleAr: string;
    roleEn: string;
  }[] = [
    {
      ratio: -0.618,
      label: '-61.8% Ext',
      isGoldenPocket: false,
      isExtension: true,
      roleAr: 'امتداد مؤسساتي ثانٍ (هدف اندفاع كامل)',
      roleEn: 'Secondary Institutional Extension (-61.8% Target)',
    },
    {
      ratio: -0.272,
      label: '-27.2% Ext',
      isGoldenPocket: false,
      isExtension: true,
      roleAr: 'هدف الامتداد الأول بعد كسر القمة/القاع',
      roleEn: 'Primary Breakout Extension Objective (-27.2%)',
    },
    {
      ratio: 0,
      label: '0.0%',
      isGoldenPocket: false,
      isExtension: false,
      roleAr: fibDirection === 'UPSWING' ? 'قمة التأرجح المرجعية (Swing High)' : 'قاع التأرجح المرجعي (Swing Low)',
      roleEn: fibDirection === 'UPSWING' ? 'Reference Impulse High (0%)' : 'Reference Impulse Low (0%)',
    },
    {
      ratio: 0.236,
      label: '23.6%',
      isGoldenPocket: false,
      isExtension: false,
      roleAr: 'تصحيح ضحل في الاتجاهات عالية الزخم',
      roleEn: 'Shallow momentum pullback shelf',
    },
    {
      ratio: 0.382,
      label: '38.2%',
      isGoldenPocket: false,
      isExtension: false,
      roleAr: 'أول منطقة تجميع اتجاهي (Trend Continuation)',
      roleEn: 'First structural trend-continuation pullback',
    },
    {
      ratio: 0.5,
      label: '50.0%',
      isGoldenPocket: false,
      isExtension: false,
      roleAr: 'منتصف المدى العادل (Equilibrium 50%)',
      roleEn: 'Mid-Range Fair Equilibrium (50%)',
    },
    {
      ratio: 0.618,
      label: '61.8%',
      isGoldenPocket: true,
      isExtension: false,
      roleAr: 'بداية الجيب الذهبي (Golden Pocket Entry)',
      roleEn: 'Golden Pocket Upper Anchor (61.8% High-Prob)',
    },
    {
      ratio: 0.65,
      label: '65.0%',
      isGoldenPocket: true,
      isExtension: false,
      roleAr: 'قاع الجيب الذهبي لتصفية الأوامر المؤسساتية',
      roleEn: 'Golden Pocket Deep Institutional Fill (65.0%)',
    },
    {
      ratio: 0.786,
      label: '78.6%',
      isGoldenPocket: false,
      isExtension: false,
      roleAr: 'آخر خط دفاع مؤسساتي قبل كسر الهيكل',
      roleEn: 'Last institutional discount/premium defense before BOS',
    },
    {
      ratio: 1,
      label: '100.0%',
      isGoldenPocket: false,
      isExtension: false,
      roleAr: fibDirection === 'UPSWING' ? 'نقطة انطلاق الموجة الصاعدة (100%)' : 'نقطة انطلاق الموجة الهابطة (100%)',
      roleEn: fibDirection === 'UPSWING' ? 'Impulse Origin Low (100% Invalidation)' : 'Impulse Origin High (100% Invalidation)',
    },
  ];

  const rawFibLevels: FibonacciLevelItem[] = fibSpecs.map((spec) => {
    const price = roundTo(
      fibDirection === 'UPSWING' ? anchorHigh - fibRange * spec.ratio : anchorLow + fibRange * spec.ratio,
      dec
    );
    const distancePct = roundTo(((price - spot) / Math.max(spot, 0.0001)) * 100, 2);
    return {
      ratio: spec.ratio,
      label: spec.label,
      price,
      isGoldenPocket: spec.isGoldenPocket,
      isExtension: spec.isExtension,
      isCurrentNearest: false,
      distancePct,
      roleAr: spec.roleAr,
      roleEn: spec.roleEn,
    };
  });

  let nearestIdx = 0;
  let minDist = Infinity;
  rawFibLevels.forEach((lvl, idx) => {
    const d = Math.abs(lvl.price - spot);
    if (d < minDist) {
      minDist = d;
      nearestIdx = idx;
    }
  });
  if (rawFibLevels[nearestIdx]) {
    rawFibLevels[nearestIdx].isCurrentNearest = true;
  }

  const gp618 = rawFibLevels.find((l) => l.ratio === 0.618)?.price ?? spot;
  const gp65 = rawFibLevels.find((l) => l.ratio === 0.65)?.price ?? spot;
  const fib50 = rawFibLevels.find((l) => l.ratio === 0.5)?.price ?? spot;
  const gpHigh = Math.max(gp618, gp65);
  const gpLow = Math.min(gp618, gp65);

  const retracePos =
    fibDirection === 'UPSWING'
      ? (anchorHigh - spot) / fibRange
      : (spot - anchorLow) / fibRange;

  let currentZoneLabelAr = '';
  let currentZoneLabelEn = '';
  if (retracePos < 0) {
    currentZoneLabelAr = `السعر في منطقة الامتداد السعري (${roundTo(retracePos * 100, 1)}%)`;
    currentZoneLabelEn = `Price trading in Breakout Extension (${roundTo(retracePos * 100, 1)}%)`;
  } else if (retracePos >= 0.6 && retracePos <= 0.67) {
    currentZoneLabelAr = 'السعر داخل الجيب الذهبي 61.8%–65.0% (منطقة ارتداد عالية الحساسية)';
    currentZoneLabelEn = 'Spot inside 61.8%–65.0% Golden Pocket (High-Probability Reaction Zone)';
  } else if (retracePos <= 0.5) {
    currentZoneLabelAr =
      fibDirection === 'UPSWING'
        ? `نطاق Premium تصحيحي خفيف (${roundTo(retracePos * 100, 1)}%) أعلى من 50%`
        : `نطاق Discount ارتدادي خفيف (${roundTo(retracePos * 100, 1)}%) أسفل 50%`;
    currentZoneLabelEn =
      fibDirection === 'UPSWING'
        ? `Shallow Pullback Zone (${roundTo(retracePos * 100, 1)}%) above 50% Equilibrium`
        : `Shallow Bounce Zone (${roundTo(retracePos * 100, 1)}%) below 50% Equilibrium`;
  } else {
    currentZoneLabelAr = `نطاق تصحيح عميق (${roundTo(retracePos * 100, 1)}%) قرب مستويات الخصم الكبرى`;
    currentZoneLabelEn = `Deep Retracement (${roundTo(retracePos * 100, 1)}%) near major institutional levels`;
  }

  const fibonacci: FibonacciAnalysis = {
    direction: fibDirection,
    anchorHigh,
    anchorLow,
    anchorHighIndex: maxIdx,
    anchorLowIndex: minIdx,
    goldenPocketHigh: gpHigh,
    goldenPocketLow: gpLow,
    currentZoneLabelAr,
    currentZoneLabelEn,
    levels: rawFibLevels,
    summaryAr:
      fibDirection === 'UPSWING'
        ? `تم رصد موجة صعود مرجعية من ${anchorLow} إلى ${anchorHigh}. منطقة الجيب الذهبي الشرائية تتركز بين ${gpLow} و ${gpHigh}، ونقطة التوازن 50% عند ${fib50}.`
        : `تم رصد موجة هبوط مرجعية من ${anchorHigh} إلى ${anchorLow}. منطقة الجيب الذهبي البيعية تتركز بين ${gpLow} و ${gpHigh}، ونقطة التوازن 50% عند ${fib50}.`,
    summaryEn:
      fibDirection === 'UPSWING'
        ? `Active Upswing measured from ${anchorLow} to ${anchorHigh}. Institutional Golden Pocket sits at ${gpLow}–${gpHigh}, with 50% Equilibrium at ${fib50}.`
        : `Active Downswing measured from ${anchorHigh} to ${anchorLow}. Institutional Golden Pocket supply sits at ${gpLow}–${gpHigh}, with 50% Equilibrium at ${fib50}.`,
  };

  // ── 2. Volume-at-Price Buy & Sell Clusters (last up to 100 bars) ─────────
  const closedVols = analysisBars.filter((b) => b.hasRealVolume && b.volume > 0).map((b) => b.volume);
  const hasAnyRealVol = closedVols.length >= Math.max(5, Math.floor(analysisBars.length * 0.3));
  const avgClosedVol =
    closedVols.length > 0 ? closedVols.reduce((a, b) => a + b, 0) / closedVols.length : 1200;
  const volumeUnitLabel = hasAnyRealVol
    ? asset === 'XAUUSD'
      ? 'Contracts (COMEX)'
      : asset === 'USOIL'
      ? 'Contracts (NYMEX)'
      : asset === 'BTCUSD'
      ? 'Spot Vol (BTC)'
      : 'Spot Vol (ETH)'
    : 'Range-Weighted Flow';

  const profileLow = Math.min(...analysisBars.map((b) => b.low));
  const profileHigh = Math.max(...analysisBars.map((b) => b.high));
  const profileSpan = Math.max(profileHigh - profileLow, atr * 1.5);
  const binCount = 24;
  const binSize = profileSpan / binCount;

  interface VolumeBin {
    idx: number;
    low: number;
    high: number;
    mid: number;
    buyVol: number;
    sellVol: number;
    totalVol: number;
    touches: number;
  }

  const bins: VolumeBin[] = Array.from({ length: binCount }, (_, idx) => {
    const low = profileLow + idx * binSize;
    const high = low + binSize;
    return {
      idx,
      low,
      high,
      mid: (low + high) / 2,
      buyVol: 0,
      sellVol: 0,
      totalVol: 0,
      touches: 0,
    };
  });

  for (const bar of analysisBars) {
    const effVol =
      bar.hasRealVolume && bar.volume > 0
        ? bar.volume
        : Math.min(
            avgClosedVol * 1.35,
            Math.max(avgClosedVol * 0.25, ((bar.high - bar.low) / Math.max(atr, 0.0001)) * avgClosedVol * 0.75)
          );
    const barSpan = Math.max(bar.high - bar.low, binSize * 0.25);
    const closeLoc = Math.min(0.9, Math.max(0.1, (bar.close - bar.low) / barSpan));
    const buyShare = closeLoc;
    const sellShare = 1 - closeLoc;

    const startBin = Math.max(0, Math.floor((bar.low - profileLow) / binSize));
    const endBin = Math.min(binCount - 1, Math.floor((bar.high - profileLow) / binSize));
    const touchedBins = Math.max(1, endBin - startBin + 1);
    const volPerBin = effVol / touchedBins;

    for (let bi = startBin; bi <= endBin; bi++) {
      bins[bi].buyVol += volPerBin * buyShare;
      bins[bi].sellVol += volPerBin * sellShare;
      bins[bi].totalVol += volPerBin;
      bins[bi].touches += 1;
    }
  }

  const grandTotalVol = Math.max(1, bins.reduce((sum, b) => sum + b.totalVol, 0));

  const toCluster = (
    bin: VolumeBin,
    side: PriceClusterZone['side'],
    rank: number
  ): PriceClusterZone => {
    const pLow = roundTo(bin.low, dec);
    const pHigh = roundTo(bin.high, dec);
    const pMid = roundTo(bin.mid, dec);
    const volumeSharePct = roundTo((bin.totalVol / grandTotalVol) * 100, 1);
    const netDeltaPct = roundTo(((bin.buyVol - bin.sellVol) / Math.max(bin.totalVol, 1)) * 100, 1);
    const distPct = roundTo(((pMid - spot) / Math.max(spot, 0.0001)) * 100, 2);
    const strengthScore = Math.min(97, Math.round(45 + volumeSharePct * 3.8 + bin.touches * 1.1));

    if (side === 'POC_BALANCE') {
      return {
        id: `cluster-poc-${bin.idx}`,
        side,
        priceHigh: pHigh,
        priceLow: pLow,
        midPrice: pMid,
        volumeSharePct,
        volumeFormatted: formatCompactVolume(bin.totalVol),
        netDeltaPct,
        touches: bin.touches,
        strengthScore,
        distancePct: distPct,
        titleAr: `نقطة التمركز السعري القصوى POC (${pLow} – ${pHigh})`,
        titleEn: `Point of Control Volume Node POC (${pLow} – ${pHigh})`,
        impactAr:
          netDeltaPct >= 0
            ? `أعلى تكتل حجمي بالمدى (${volumeSharePct}% من السيولة) بدلتا إيجابية (${netDeltaPct}%) — مغناطيس سعري وقاعدة ارتكاز.`
            : `أعلى تكتل حجمي بالمدى (${volumeSharePct}% من السيولة) بدلتا سلبية (${netDeltaPct}%) — سقف توازن وتصريف مؤسساتي.`,
        impactEn:
          netDeltaPct >= 0
            ? `Highest traded node (${volumeSharePct}% of volume) with net buying delta (+${netDeltaPct}%) — institutional magnet & value floor.`
            : `Highest traded node (${volumeSharePct}% of volume) with net selling delta (${netDeltaPct}%) — heavy fair-value supply anchor.`,
      };
    }

    if (side === 'BUY_CLUSTER') {
      return {
        id: `cluster-buy-${rank}-${bin.idx}`,
        side,
        priceHigh: pHigh,
        priceLow: pLow,
        midPrice: pMid,
        volumeSharePct,
        volumeFormatted: formatCompactVolume(bin.totalVol),
        netDeltaPct,
        touches: bin.touches,
        strengthScore,
        distancePct: distPct,
        titleAr: `تكتل شرائي مؤسساتي #${rank} (${pLow} – ${pHigh})`,
        titleEn: `Institutional Buy Cluster #${rank} (${pLow} – ${pHigh})`,
        impactAr:
          spot >= pLow
            ? `منطقة امتصاص وطلب شرائي صاعد (${volumeSharePct}% سيولة، دلتا ${netDeltaPct >= 0 ? `+${netDeltaPct}` : netDeltaPct}%). الهبوط إليها يجذب أوامر شراء.`
            : `كتلة طلب سابقة تحولت لعائق فوق السعر إذا فشل الاختراق.`,
        impactEn:
          spot >= pLow
            ? `Accumulation demand pocket (${volumeSharePct}% flow, delta ${netDeltaPct >= 0 ? `+${netDeltaPct}` : netDeltaPct}%). Pullbacks tend to absorb selling here.`
            : `Former buy pocket now testing overhead absorption for reclaim.`,
      };
    }

    return {
      id: `cluster-sell-${rank}-${bin.idx}`,
      side: 'SELL_CLUSTER',
      priceHigh: pHigh,
      priceLow: pLow,
      midPrice: pMid,
      volumeSharePct,
      volumeFormatted: formatCompactVolume(bin.totalVol),
      netDeltaPct,
      touches: bin.touches,
      strengthScore,
      distancePct: distPct,
      titleAr: `تكتل بيعي مؤسساتي #${rank} (${pLow} – ${pHigh})`,
      titleEn: `Institutional Sell Cluster #${rank} (${pLow} – ${pHigh})`,
      impactAr:
        spot <= pHigh
          ? `منطقة عرض وتصريف بيعي (${volumeSharePct}% سيولة، دلتا ${netDeltaPct}%). الصعود إليها يواجه جدار أوامر بيع معلق.`
          : `منطقة عرض سابقة تم اختراقها صعوداً؛ إعادة اختبارها تدعم التثبيت.`,
      impactEn:
        spot <= pHigh
          ? `Supply distribution node (${volumeSharePct}% flow, delta ${netDeltaPct}%). Rallies into this shelf face resting ask walls.`
          : `Cleared supply node; retests from above may act as flipped demand.`,
    };
  };

  const sortedByTotal = [...bins].sort((a, b) => b.totalVol - a.totalVol);
  const pocBin = sortedByTotal[0];
  const usedBinIndices = new Set<number>();
  if (pocBin) usedBinIndices.add(pocBin.idx);

  const isSeparated = (idx: number) => {
    for (const u of usedBinIndices) {
      if (Math.abs(u - idx) < 2) return false;
    }
    return true;
  };

  const clusters: PriceClusterZone[] = [];
  if (pocBin) clusters.push(toCluster(pocBin, 'POC_BALANCE', 1));

  const positiveBuyBins = [...bins]
    .filter((b) => b.totalVol > 0 && b.buyVol >= b.sellVol && isSeparated(b.idx))
    .sort((a, b) => b.buyVol * (b.mid <= spot + atr ? 1.15 : 0.85) - a.buyVol * (a.mid <= spot + atr ? 1.15 : 0.85));
  const fallbackBuyBins = [...bins]
    .filter((b) => b.totalVol > 0 && isSeparated(b.idx))
    .sort((a, b) => b.buyVol - a.buyVol);

  let buyRank = 0;
  for (const bin of [...positiveBuyBins, ...fallbackBuyBins]) {
    if (buyRank >= 2) break;
    if (!isSeparated(bin.idx)) continue;
    buyRank++;
    usedBinIndices.add(bin.idx);
    clusters.push(toCluster(bin, 'BUY_CLUSTER', buyRank));
  }

  const negativeSellBins = [...bins]
    .filter((b) => b.totalVol > 0 && b.sellVol > b.buyVol && isSeparated(b.idx))
    .sort((a, b) => b.sellVol * (b.mid >= spot - atr ? 1.15 : 0.85) - a.sellVol * (a.mid >= spot - atr ? 1.15 : 0.85));
  const fallbackSellBins = [...bins]
    .filter((b) => b.totalVol > 0 && isSeparated(b.idx))
    .sort((a, b) => b.sellVol - a.sellVol);

  let sellRank = 0;
  for (const bin of [...negativeSellBins, ...fallbackSellBins]) {
    if (sellRank >= 2) break;
    if (!isSeparated(bin.idx)) continue;
    sellRank++;
    usedBinIndices.add(bin.idx);
    clusters.push(toCluster(bin, 'SELL_CLUSTER', sellRank));
  }

  clusters.sort((a, b) => b.midPrice - a.midPrice);

  // ── 3. Strong S/R & Institutional Brick Walls ─────────────────────────────
  const bandHalf = roundTo(atr * 0.18, dec);
  const resMajor = Math.max(summary.high24h, summary.r1);
  const supMajor = Math.min(summary.low24h, summary.s1);
  const r2Wall = resMajor >= summary.r2 ? roundTo(resMajor + atr * 0.45, dec) : summary.r2;
  const s2Wall = supMajor <= summary.s2 ? roundTo(supMajor - atr * 0.45, dec) : summary.s2;

  const measureZoneMetrics = (pLow: number, pHigh: number) => {
    let touches = 0;
    const pad = atr * 0.08;
    for (const bar of analysisBars) {
      if (bar.high >= pLow - pad && bar.low <= pHigh + pad) touches++;
    }
    const overlapVol = bins
      .filter((b) => b.high >= pLow - pad && b.low <= pHigh + pad)
      .reduce((s, b) => s + b.totalVol, 0);
    const volSharePct = roundTo((overlapVol / grandTotalVol) * 100, 1);
    return { touches: Math.max(1, touches), volSharePct };
  };

  interface WallSeed {
    id: string;
    type: 'SUPPORT' | 'RESISTANCE';
    center: number;
    low: number;
    high: number;
    tf: TimeframeType;
    titleAr: string;
    titleEn: string;
    tfWeight: number;
  }

  const wallSeeds: WallSeed[] = [
    {
      id: `${asset.toLowerCase()}-live-r2`,
      type: 'RESISTANCE',
      center: r2Wall,
      low: roundTo(r2Wall - bandHalf, dec),
      high: roundTo(r2Wall + bandHalf, dec),
      tf: '1D',
      titleAr: `جدار مقاومة محوري أعلى R2 (${r2Wall})`,
      titleEn: `Major Daily Resistance Brick R2 (${r2Wall})`,
      tfWeight: 16,
    },
    {
      id: `${asset.toLowerCase()}-live-r1`,
      type: 'RESISTANCE',
      center: resMajor,
      low: roundTo(resMajor - bandHalf, dec),
      high: roundTo(resMajor + bandHalf, dec),
      tf: '4H',
      titleAr: `قمة الجلسة / جدار R1 (${resMajor})`,
      titleEn: `Session High / R1 Supply Brick (${resMajor})`,
      tfWeight: 10,
    },
    {
      id: `${asset.toLowerCase()}-live-s1`,
      type: 'SUPPORT',
      center: supMajor,
      low: roundTo(supMajor - bandHalf, dec),
      high: roundTo(supMajor + bandHalf, dec),
      tf: '4H',
      titleAr: `قاع الجلسة / جدار S1 (${supMajor})`,
      titleEn: `Session Low / S1 Demand Brick (${supMajor})`,
      tfWeight: 10,
    },
    {
      id: `${asset.toLowerCase()}-live-s2`,
      type: 'SUPPORT',
      center: s2Wall,
      low: roundTo(s2Wall - bandHalf, dec),
      high: roundTo(s2Wall + bandHalf, dec),
      tf: '1D',
      titleAr: `جدار دعم محوري رئيسي S2 (${s2Wall})`,
      titleEn: `Major Daily Support Brick S2 (${s2Wall})`,
      tfWeight: 16,
    },
  ];

  // Add strongest unmitigated FVG if not overlapping existing walls
  const activeFvgs = findUnmitigatedFvgs(analysisBars, atr, dec);
  const topFvg = activeFvgs[activeFvgs.length - 1];
  if (topFvg && !wallSeeds.some((w) => Math.abs(w.center - topFvg.mid) < atr * 0.4)) {
    wallSeeds.push({
      id: `${asset.toLowerCase()}-fvg-wall`,
      type: topFvg.type === 'BULL' ? 'SUPPORT' : 'RESISTANCE',
      center: topFvg.mid,
      low: topFvg.bottom,
      high: topFvg.top,
      tf: timeframe,
      titleAr:
        topFvg.type === 'BULL'
          ? `فجوة FVG شرائية غير مغلقة (${topFvg.bottom}–${topFvg.top})`
          : `فجوة FVG بيعية غير مغلقة (${topFvg.bottom}–${topFvg.top})`,
      titleEn:
        topFvg.type === 'BULL'
          ? `Unmitigated Bullish FVG Wall (${topFvg.bottom}–${topFvg.top})`
          : `Unmitigated Bearish FVG Wall (${topFvg.bottom}–${topFvg.top})`,
      tfWeight: 8,
    });
  }

  const walls: StructuralWallZone[] = wallSeeds
    .map((w) => {
      const m = measureZoneMetrics(w.low, w.high);
      const strengthScore = Math.min(
        98,
        Math.round(52 + m.touches * 5.2 + m.volSharePct * 1.4 + w.tfWeight)
      );
      const wallStrength: StructuralWallZone['wallStrength'] =
        strengthScore >= 82 ? 'BRICK_WALL' : strengthScore >= 68 ? 'STRONG_ZONE' : 'TESTED_SHELF';
      const isBroken = w.type === 'RESISTANCE' ? spot > w.high : spot < w.low;
      const distPct = roundTo(((w.center - spot) / Math.max(spot, 0.0001)) * 100, 2);
      const reactionAr = isBroken
        ? w.type === 'RESISTANCE'
          ? 'تم اختراق المقاومة صعوداً وتتحول لدعم اختبار عند أي تراجع.'
          : 'تم كسر الدعم هبوطاً ويتحول لسقف مقاومة عند إعادة الاختبار.'
        : w.type === 'RESISTANCE'
        ? `جدار عرض متماسك (${m.touches} ارتكازات). الاختراق يتطلب فوليوم RVOL ≥ 1.25× وإلا فالارتداد مرجح.`
        : `جدار طلب متماسك (${m.touches} ارتكازات). وصول السعر بشمعة رفض يولد ارتداداً مؤسساتياً.`;
      const reactionEn = isBroken
        ? w.type === 'RESISTANCE'
          ? 'Cleared resistance — flips to reactive support on pullback retests.'
          : 'Broken support floor — flips into overhead supply on bounces.'
        : w.type === 'RESISTANCE'
        ? `Intact supply wall (${m.touches} touches). Needs high-RVOL expansion close to clear; watch for rejection.`
        : `Intact demand wall (${m.touches} touches). Watch for lower-wick absorption & bullish displacement.`;

      return {
        id: w.id,
        type: w.type,
        wallStrength,
        priceHigh: w.high,
        priceLow: w.low,
        midPrice: roundTo(w.center, dec),
        timeframe: w.tf,
        touchCount: m.touches,
        strengthScore,
        volumeSharePct: m.volSharePct,
        distancePct: distPct,
        isBroken,
        titleAr: w.titleAr,
        titleEn: w.titleEn,
        reactionAr,
        reactionEn,
      };
    })
    .sort((a, b) => b.midPrice - a.midPrice);

  const zones: SupportResistanceZone[] = walls.slice(0, 4).map((w) => ({
    id: w.id,
    type: w.type,
    priceHigh: w.priceHigh,
    priceLow: w.priceLow,
    timeframe: w.timeframe,
    touchCount: w.touchCount,
    isBrick: w.wallStrength !== 'TESTED_SHELF',
    strengthScore: w.strengthScore,
    label: w.titleAr,
    labelEn: w.titleEn,
    isBroken: w.isBroken,
    volumeSharePct: w.volumeSharePct,
    distancePct: w.distancePct,
    reactionAr: w.reactionAr,
    reactionEn: w.reactionEn,
  }));

  // ── 4. Stop-Hunt & Liquidity Sweep Pools (BSL & SSL) ─────────────────────
  const scanBars = rawBars.slice(-Math.min(80, rawBars.length));
  const pivotHighs: { price: number; idx: number }[] = [];
  const pivotLows: { price: number; idx: number }[] = [];

  for (let i = 2; i < scanBars.length - 2; i++) {
    const h = scanBars[i].high;
    const l = scanBars[i].low;
    if (h >= scanBars[i - 1].high && h >= scanBars[i - 2].high && h >= scanBars[i + 1].high && h >= scanBars[i + 2].high) {
      pivotHighs.push({ price: roundTo(h, dec), idx: i });
    }
    if (l <= scanBars[i - 1].low && l <= scanBars[i - 2].low && l <= scanBars[i + 1].low && l <= scanBars[i + 2].low) {
      pivotLows.push({ price: roundTo(l, dec), idx: i });
    }
  }

  const stopHuntPools: StopHuntPool[] = [];
  const eqTol = atr * 0.42;

  // Check Equal Highs strictly above spot (BSL)
  const aboveHighs = pivotHighs.filter((p) => p.price > spot + atr * 0.12).sort((a, b) => a.price - b.price);
  for (let i = 0; i < aboveHighs.length; i++) {
    const p1 = aboveHighs[i];
    const eqMatch = aboveHighs.find((p2, j) => j > i && Math.abs(p2.price - p1.price) <= eqTol);
    const trigger = roundTo(eqMatch ? Math.max(p1.price, eqMatch.price) : p1.price, dec);
    if (trigger <= spot + atr * 0.08) continue;
    if (stopHuntPools.some((x) => x.side === 'BSL_ABOVE' && Math.abs(x.triggerPrice - trigger) < atr * 0.65)) continue;
    const distAtr = Math.abs(trigger - spot) / atr;
    const sweepProb = Math.min(86, Math.max(34, Math.round(74 - distAtr * 9 + (eqMatch ? 12 : 0))));
    stopHuntPools.push({
      id: `bsl-${stopHuntPools.length + 1}`,
      side: 'BSL_ABOVE',
      patternType: eqMatch ? 'EQUAL_HIGHS' : 'SWING_HIGH_POOL',
      triggerPrice: trigger,
      sweepZoneHigh: roundTo(trigger + atr * 0.42, dec),
      sweepZoneLow: trigger,
      distancePct: roundTo(((trigger - spot) / Math.max(spot, 0.0001)) * 100, 2),
      poolSize: eqMatch ? 'EXTREME' : distAtr < 1.8 ? 'HIGH' : 'MODERATE',
      sweepProbabilityPct: sweepProb,
      postSweepBias: 'BEARISH_REVERSAL',
      titleAr: eqMatch
        ? `مجمع سيولة شراء BSL / قمم متساوية (${trigger})`
        : `مجمع سيولة فوق قمة سابقة BSL (${trigger})`,
      titleEn: eqMatch
        ? `Equal Highs BSL Stop Pool (${trigger})`
        : `Swing High BSL Liquidity Pool (${trigger})`,
      explanationAr: eqMatch
        ? `تتكدس ستوبات البيع وأوامر الشراء الاختراقية فوق القمتين المتساويتين عند ${trigger}. غالباً يصعد السعر لاصطياد السيولة حتى ${roundTo(trigger + atr * 0.42, dec)} ثم يرتد هبوطاً إذا أغلق بذيل علوي.`
        : `تتراكم أوامر وقف الخسارة للشورت فوق ${trigger}. راقب كسراً كاذباً سريعاً (Liquidity Sweep) يعقبه إغلاق هابط.`,
      explanationEn: eqMatch
        ? `Retail short Stop-Losses & breakout Buy-Stops are densely clustered above Equal Highs (${trigger}). Expect a rapid wick raid up to ${roundTo(trigger + atr * 0.42, dec)} followed by bearish reversal if candle closes back below.`
        : `Resting buy-side stops sit immediately above Swing High ${trigger}. Watch for a stop-run wick followed by rejection close back under the level.`,
    });
    if (stopHuntPools.filter((x) => x.side === 'BSL_ABOVE').length >= 2) break;
  }

  // Fallback BSL above spot if none extracted
  if (!stopHuntPools.some((x) => x.side === 'BSL_ABOVE')) {
    const trig = roundTo(Math.max(summary.high24h, anchorHigh, spot + atr * 0.8), dec);
    stopHuntPools.push({
      id: 'bsl-fallback',
      side: 'BSL_ABOVE',
      patternType: 'SWING_HIGH_POOL',
      triggerPrice: trig,
      sweepZoneHigh: roundTo(trig + atr * 0.45, dec),
      sweepZoneLow: trig,
      distancePct: roundTo(((trig - spot) / Math.max(spot, 0.0001)) * 100, 2),
      poolSize: 'HIGH',
      sweepProbabilityPct: 58,
      postSweepBias: 'BEARISH_REVERSAL',
      titleAr: `مجمع سيولة قمة الجلسة BSL (${trig})`,
      titleEn: `Session High BSL Stop Pool (${trig})`,
      explanationAr: `سيولة الشراء وأوامر وقف البائعين تتجمع مباشرة فوق قمة ${trig}. أي اختراق بذيل دون تثبيت جسم شمعة يعد صيد ستوبات.`,
      explanationEn: `Short stops cluster directly above ${trig}. A spike through with weak body close signals classic stop-hunt absorption.`,
    });
  }

  // Check Equal Lows strictly below spot (SSL)
  const belowLows = pivotLows.filter((p) => p.price < spot - atr * 0.12).sort((a, b) => b.price - a.price);
  for (let i = 0; i < belowLows.length; i++) {
    const p1 = belowLows[i];
    const eqMatch = belowLows.find((p2, j) => j > i && Math.abs(p2.price - p1.price) <= eqTol);
    const trigger = roundTo(eqMatch ? Math.min(p1.price, eqMatch.price) : p1.price, dec);
    if (trigger >= spot - atr * 0.08) continue;
    if (stopHuntPools.some((x) => x.side === 'SSL_BELOW' && Math.abs(x.triggerPrice - trigger) < atr * 0.65)) continue;
    const distAtr = Math.abs(spot - trigger) / atr;
    const sweepProb = Math.min(86, Math.max(34, Math.round(74 - distAtr * 9 + (eqMatch ? 12 : 0))));
    stopHuntPools.push({
      id: `ssl-${stopHuntPools.length + 1}`,
      side: 'SSL_BELOW',
      patternType: eqMatch ? 'EQUAL_LOWS' : 'SWING_LOW_POOL',
      triggerPrice: trigger,
      sweepZoneHigh: trigger,
      sweepZoneLow: roundTo(trigger - atr * 0.42, dec),
      distancePct: roundTo(((trigger - spot) / Math.max(spot, 0.0001)) * 100, 2),
      poolSize: eqMatch ? 'EXTREME' : distAtr < 1.8 ? 'HIGH' : 'MODERATE',
      sweepProbabilityPct: sweepProb,
      postSweepBias: 'BULLISH_REVERSAL',
      titleAr: eqMatch
        ? `مجمع سيولة بيع SSL / قيعان متساوية (${trigger})`
        : `مجمع سيولة أسفل قاع سابق SSL (${trigger})`,
      titleEn: eqMatch
        ? `Equal Lows SSL Stop Pool (${trigger})`
        : `Swing Low SSL Liquidity Pool (${trigger})`,
      explanationAr: eqMatch
        ? `تتكدس ستوبات المشترين وأوامر البيع الكسرية أسفل القيعان المتساوية (${trigger}). قد يسحب السعر السيولة حتى ${roundTo(trigger - atr * 0.42, dec)} ثم ينطلق صعوداً بقوة.`
        : `أوامر وقف الخسارة للشراء تتركز تحت القاع ${trigger}. راقب سحب السيولة بذيل سفلي طويل للارتداد الشرائي.`,
      explanationEn: eqMatch
        ? `Long Stop-Losses & breakdown Sell-Stops rest directly under Equal Lows (${trigger}). Watch for a quick wick sweep to ${roundTo(trigger - atr * 0.42, dec)} before an institutional bullish reclaim.`
        : `Long liquidity rests immediately below Swing Low ${trigger}. A sharp stop-sweep with bullish reclaim confirms accumulation.`,
    });
    if (stopHuntPools.filter((x) => x.side === 'SSL_BELOW').length >= 2) break;
  }

  if (!stopHuntPools.some((x) => x.side === 'SSL_BELOW')) {
    const trig = roundTo(Math.min(summary.low24h, anchorLow, spot - atr * 0.8), dec);
    stopHuntPools.push({
      id: 'ssl-fallback',
      side: 'SSL_BELOW',
      patternType: 'SWING_LOW_POOL',
      triggerPrice: trig,
      sweepZoneHigh: trig,
      sweepZoneLow: roundTo(trig - atr * 0.45, dec),
      distancePct: roundTo(((trig - spot) / Math.max(spot, 0.0001)) * 100, 2),
      poolSize: 'HIGH',
      sweepProbabilityPct: 58,
      postSweepBias: 'BULLISH_REVERSAL',
      titleAr: `مجمع سيولة قاع الجلسة SSL (${trig})`,
      titleEn: `Session Low SSL Stop Pool (${trig})`,
      explanationAr: `تتركز ستوبات الشراء تحت ${trig}. كسر سريع للأسفل مع إغلاق صاعد يشير لعملية صيد سيولة (Stop Hunt).`,
      explanationEn: `Long stop clusters rest beneath ${trig}. Rapid downside spike + reclaim signals institutional sell-side liquidity grab.`,
    });
  }

  stopHuntPools.sort((a, b) => b.triggerPrice - a.triggerPrice);

  // ── 5. Probable Price Paths (3 Quantitative Forward Scenarios) ───────────
  const isBullBias = ind.latestEma20 > ind.latestEma50 || (spot > fib50 && ind.latestRsi14 >= 52);
  const nearestBsl = stopHuntPools
    .filter((p) => p.side === 'BSL_ABOVE')
    .sort((a, b) => a.triggerPrice - b.triggerPrice)[0];
  const nearestSsl = stopHuntPools
    .filter((p) => p.side === 'SSL_BELOW')
    .sort((a, b) => b.triggerPrice - a.triggerPrice)[0];

  const primaryRes =
    [...walls].reverse().find((w) => w.midPrice > spot + atr * 0.25) ?? {
      midPrice: roundTo(spot + atr * 1.4, dec),
      priceHigh: roundTo(spot + atr * 1.6, dec),
    };
  const primarySup =
    walls.find((w) => w.midPrice < spot - atr * 0.25) ?? {
      midPrice: roundTo(spot - atr * 1.4, dec),
      priceLow: roundTo(spot - atr * 1.6, dec),
    };

  const fibExt272 = rawFibLevels.find((l) => l.ratio === -0.272)?.price ?? roundTo(spot + (isBullBias ? atr * 2.2 : -atr * 2.2), dec);
  const fibExt618 = rawFibLevels.find((l) => l.ratio === -0.618)?.price ?? roundTo(spot + (isBullBias ? atr * 3.1 : -atr * 3.1), dec);

  const bullPrimaryTarget = roundTo(
    Math.max(spot + atr * 1.1, primaryRes.midPrice, nearestBsl?.triggerPrice ?? spot + atr * 1.6),
    dec
  );
  const bearPrimaryTarget = roundTo(
    Math.min(spot - atr * 1.1, primarySup.midPrice, nearestSsl?.triggerPrice ?? spot - atr * 1.6),
    dec
  );

  const bullExtMid = roundTo(
    Math.max(spot + atr * 1.6, primaryRes.priceHigh, fibDirection === 'UPSWING' ? fibExt272 : summary.r2),
    dec
  );
  const bullExtFinal = roundTo(
    Math.max(bullExtMid + atr * 0.9, fibDirection === 'UPSWING' ? fibExt618 : summary.r2 + atr * 1.2),
    dec
  );

  const bearExtMid = roundTo(
    Math.min(spot - atr * 1.6, primarySup.priceLow, fibDirection === 'DOWNSWING' ? fibExt272 : summary.s2),
    dec
  );
  const bearExtFinal = roundTo(
    Math.min(bearExtMid - atr * 0.9, fibDirection === 'DOWNSWING' ? fibExt618 : summary.s2 - atr * 1.2),
    dec
  );

  const primaryProbRaw = Math.min(64, Math.max(46, Math.round(48 + Math.max(0, ind.latestAdx14 - 18) * 0.55)));
  const sweepProbRaw = Math.min(34, Math.max(20, Math.round(32 - (primaryProbRaw - 48) * 0.5)));
  const extProbRaw = Math.max(12, 100 - primaryProbRaw - sweepProbRaw);

  const bullPullbackNode = roundTo(
    Math.min(spot - atr * 0.35, Math.max(primarySup.midPrice, (gpHigh + fib50) / 2)),
    dec
  );
  const bearPullbackNode = roundTo(
    Math.max(spot + atr * 0.35, Math.min(primaryRes.midPrice, (gpLow + fib50) / 2)),
    dec
  );

  const pricePaths: ProbablePricePath[] = isBullBias
    ? [
        {
          id: 'path-primary-bull',
          kind: 'PRIMARY',
          bias: 'BULLISH',
          probabilityPct: primaryProbRaw,
          targetPrice: bullPrimaryTarget,
          invalidationPrice: roundTo(primarySup.priceLow, dec),
          waypoints: [
            roundTo(spot, dec),
            bullPullbackNode,
            roundTo((spot + bullPrimaryTarget) / 2, dec),
            bullPrimaryTarget,
          ],
          titleAr: 'المسار الأساسي: تجميع فوق الدعم واستهداف السيولة العليا',
          titleEn: 'Primary Path: Higher-Low Accumulation to Overhead Supply',
          narrativeAr: `تراجع محدود لاختبار التكتل الشرائي / الفيبوناتشي قرب ${bullPullbackNode} ثم صعود تدريجي نحو المقاومة وBSL عند ${bullPrimaryTarget}.`,
          narrativeEn: `Controlled pullback into demand/Fib pocket near ${bullPullbackNode}, followed by higher-low continuation toward resistance & BSL (${bullPrimaryTarget}).`,
        },
        {
          id: 'path-sweep-reversal',
          kind: 'SWEEP_REVERSAL',
          bias: 'BEARISH',
          probabilityPct: sweepProbRaw,
          targetPrice: roundTo(pocBin && pocBin.mid < spot ? pocBin.mid : primarySup.midPrice, dec),
          invalidationPrice: roundTo((nearestBsl?.sweepZoneHigh ?? spot + atr * 1.6) + atr * 0.45, dec),
          waypoints: [
            roundTo(spot, dec),
            nearestBsl?.sweepZoneHigh ?? roundTo(spot + atr * 0.9, dec),
            roundTo(spot - atr * 0.25, dec),
            roundTo(pocBin && pocBin.mid < spot ? pocBin.mid : primarySup.midPrice, dec),
          ],
          titleAr: 'مسار صيد الاستوبات: ضرب BSL العليا ثم ارتداد عكسي',
          titleEn: 'Stop-Hunt Path: Overhead BSL Raid -> Sharp Reversal',
          narrativeAr: `اندفاع سريع يصطاد استوبات ${nearestBsl?.triggerPrice ?? spot} حتى ${nearestBsl?.sweepZoneHigh ?? roundTo(spot + atr * 0.9, dec)}، وعند فشل الثبات يهبط لتفريغ الاختلال عند ${roundTo(pocBin && pocBin.mid < spot ? pocBin.mid : primarySup.midPrice, dec)}.`,
          narrativeEn: `Sharp liquidity spike raids ${nearestBsl?.triggerPrice ?? spot} up to ${nearestBsl?.sweepZoneHigh ?? roundTo(spot + atr * 0.9, dec)}; failure to close above triggers fast rotation back to ${roundTo(pocBin && pocBin.mid < spot ? pocBin.mid : primarySup.midPrice, dec)}.`,
        },
        {
          id: 'path-breakout-ext',
          kind: 'BREAKOUT_EXTENSION',
          bias: 'BULLISH',
          probabilityPct: extProbRaw,
          targetPrice: bullExtFinal,
          invalidationPrice: roundTo(spot - atr * 1.2, dec),
          waypoints: [
            roundTo(spot, dec),
            roundTo(primaryRes.priceHigh, dec),
            bullExtMid,
            bullExtFinal,
          ],
          titleAr: 'مسار الاختراق العنيف: كسر جدار المقاومة لامتداد الفيبوناتشي',
          titleEn: 'Breakout Impulse: High-RVOL Expansion to Fib Extension',
          narrativeAr: `اختراق حاسم بإغلاق فوليوم مؤسساتي فوق جدار ${primaryRes.priceHigh} يفتح الطريق المباشر نحو ${bullExtMid} ثم ${bullExtFinal}.`,
          narrativeEn: `High-RVOL displacement close above ${primaryRes.priceHigh} unlocks direct acceleration into ${bullExtMid} then ${bullExtFinal}.`,
        },
      ]
    : [
        {
          id: 'path-primary-bear',
          kind: 'PRIMARY',
          bias: 'BEARISH',
          probabilityPct: primaryProbRaw,
          targetPrice: bearPrimaryTarget,
          invalidationPrice: roundTo(primaryRes.priceHigh, dec),
          waypoints: [
            roundTo(spot, dec),
            bearPullbackNode,
            roundTo((spot + bearPrimaryTarget) / 2, dec),
            bearPrimaryTarget,
          ],
          titleAr: 'المسار الأساسي: إعادة اختبار المقاومة وهبوط نحو السيولة السفلى',
          titleEn: 'Primary Path: Lower-High Supply Rejection to SSL Floor',
          narrativeAr: `ارتداد تصحيحي نحو الجدار البيعي / الفيبوناتشي قرب ${bearPullbackNode} ثم استكمال الهبوط نحو الدعم وSSL عند ${bearPrimaryTarget}.`,
          narrativeEn: `Corrective bounce into supply/Fib resistance near ${bearPullbackNode}, followed by bearish continuation targeting support & SSL (${bearPrimaryTarget}).`,
        },
        {
          id: 'path-sweep-reversal',
          kind: 'SWEEP_REVERSAL',
          bias: 'BULLISH',
          probabilityPct: sweepProbRaw,
          targetPrice: roundTo(pocBin && pocBin.mid > spot ? pocBin.mid : primaryRes.midPrice, dec),
          invalidationPrice: roundTo((nearestSsl?.sweepZoneLow ?? spot - atr * 1.6) - atr * 0.45, dec),
          waypoints: [
            roundTo(spot, dec),
            nearestSsl?.sweepZoneLow ?? roundTo(spot - atr * 0.9, dec),
            roundTo(spot + atr * 0.25, dec),
            roundTo(pocBin && pocBin.mid > spot ? pocBin.mid : primaryRes.midPrice, dec),
          ],
          titleAr: 'مسار صيد الاستوبات: ضرب SSL السفلى ثم انعكاس صاعد',
          titleEn: 'Stop-Hunt Path: Downside SSL Sweep -> Sharp Bullish Reclaim',
          narrativeAr: `كسر كاذب يسحب ستوبات ${nearestSsl?.triggerPrice ?? spot} حتى ${nearestSsl?.sweepZoneLow ?? roundTo(spot - atr * 0.9, dec)} ثم ارتداد شرائي نحو ${roundTo(pocBin && pocBin.mid > spot ? pocBin.mid : primaryRes.midPrice, dec)}.`,
          narrativeEn: `Downside wick sweep hunts stops beneath ${nearestSsl?.triggerPrice ?? spot} to ${nearestSsl?.sweepZoneLow ?? roundTo(spot - atr * 0.9, dec)}, followed by aggressive institutional reclaim toward ${roundTo(pocBin && pocBin.mid > spot ? pocBin.mid : primaryRes.midPrice, dec)}.`,
        },
        {
          id: 'path-breakout-ext',
          kind: 'BREAKOUT_EXTENSION',
          bias: 'BEARISH',
          probabilityPct: extProbRaw,
          targetPrice: bearExtFinal,
          invalidationPrice: roundTo(spot + atr * 1.2, dec),
          waypoints: [
            roundTo(spot, dec),
            roundTo(primarySup.priceLow, dec),
            bearExtMid,
            bearExtFinal,
          ],
          titleAr: 'مسار الكسر المتسارع: اختراق جدار الدعم نحو امتداد الفيبوناتشي',
          titleEn: 'Breakdown Impulse: High-RVOL Flush to Fib Extension',
          narrativeAr: `كسر صريح بإغلاق قوي أسفل جدار ${primarySup.priceLow} يفعل موجة امتداد هابطة إلى ${bearExtMid} ثم ${bearExtFinal}.`,
          narrativeEn: `Impulsive close below ${primarySup.priceLow} unlocks downward acceleration toward ${bearExtMid} and ${bearExtFinal}.`,
        },
      ];

  return {
    structureMap: {
      asset,
      timeframe,
      currentPrice: spot,
      atr14: roundTo(atr, dec),
      decimals: dec,
      volumeUnitLabel,
      analyzedBarsCount: analysisBars.length,
      fibonacci,
      clusters,
      walls,
      stopHuntPools,
      pricePaths,
    },
    zones,
  };
}

export async function getLiveAssetCandles(
  asset: AssetType,
  timeframe: TimeframeType
): Promise<{
  asset: AssetType;
  timeframe: TimeframeType;
  livePrice: number;
  bid: number;
  ask: number;
  change24h: number;
  changePct24h: number;
  high24h: number;
  low24h: number;
  atr14: number;
  candles: Candle[];
  zones: SupportResistanceZone[];
  structureMap: ChartStructureMap;
} | null> {
  const now = Date.now();
  if (!cachedBundle) {
    if (!inflightPromise) {
      inflightPromise = refreshLiveMarketBundle().finally(() => {
        inflightPromise = null;
      });
    }
    await inflightPromise;
  } else {
    const age = now - cachedBundle.timestampMs;
    if (age >= CACHE_TTL_MS && age < STALE_WHILE_REVALIDATE_MS) {
      triggerBackgroundBundleRefresh();
    } else if (age >= STALE_WHILE_REVALIDATE_MS) {
      if (!inflightPromise) {
        inflightPromise = refreshLiveMarketBundle().finally(() => {
          inflightPromise = null;
        });
      }
      await inflightPromise;
    }
  }

  const bundleRef = cachedBundle;
  const record = bundleRef?.rawSeriesBySymbol?.[asset];
  if (!bundleRef || !record) return null;

  const cacheKey = `${asset}_${timeframe}`;
  const memoized = candlesPayloadCache.get(cacheKey);
  if (memoized && memoized.bundleTs === bundleRef.timestampMs) {
    return memoized.payload;
  }

  const summary = record.summary;
  const dec = summary.decimals;
  const rawBars = record[timeframe]?.length > 0 ? record[timeframe] : record['1H'];
  const barSec =
    timeframe === '5m'
      ? 300
      : timeframe === '15m'
      ? 900
      : timeframe === '1H'
      ? 3600
      : timeframe === '4H'
      ? 14400
      : 86400;
  const ind = computeIndicators(rawBars, dec, barSec);

  const sliceCount = Math.min(140, rawBars.length);
  const startIdx = Math.max(0, rawBars.length - sliceCount);
  const sliced = rawBars.slice(startIdx);

  const candles: Candle[] = sliced.map((b, i) => {
    const gIdx = startIdx + i;
    const ema9 = ind.ema9Series[gIdx] ?? b.close;
    const ema20 = ind.ema20Series[gIdx] ?? b.close;
    const ema50 = ind.ema50Series[gIdx] ?? b.close;
    const ema200 = ind.ema200Series[gIdx] ?? ema50;
    const atr14 = ind.atr14Series[gIdx] ?? summary.atr14;
    const rsi = ind.rsi14Series[gIdx] ?? 50;
    const adx14 = ind.adx14Series[gIdx] ?? 20;
    const rvol = ind.rvolSeries[gIdx] ?? 1;
    const macdLine = ind.macdLineSeries[gIdx] ?? 0;
    const macdSignal = ind.macdSignalSeries[gIdx] ?? 0;
    const macdHist = ind.macdHistSeries[gIdx] ?? 0;
    const inSqueeze = ind.squeezeSeries[gIdx] ?? false;

    const l3Fast = ind.l3FastSeries[gIdx] ?? 50;
    const l3Slow = ind.l3SlowSeries[gIdx] ?? 50;

    const isInstVol = rvol >= 1.15 || Math.abs(b.close - b.open) >= atr14 * 0.65;

    let structureEvent: Candle['structureEvent'] = null;
    let eventDescription: string | undefined;
    let eventDescriptionEn: string | undefined;

    if (i >= 6) {
      const prevWindow = sliced.slice(Math.max(0, i - 8), i);
      const localHigh = Math.max(...prevWindow.map((x) => x.high));
      const localLow = Math.min(...prevWindow.map((x) => x.low));
      if (b.close > localHigh && isInstVol) {
        structureEvent = ema20 >= ema50 ? 'BOS' : 'CHoCH';
        eventDescription =
          structureEvent === 'BOS'
            ? 'كسر هيكل صاعد حقيقي (BOS) مدعوم بسيولة المؤسسات'
            : 'تغير اتجاه صاعد (CHoCH) على الشارت الفوري';
        eventDescriptionEn =
          structureEvent === 'BOS'
            ? 'Bullish Break of Structure (BOS) backed by institutional RVOL'
            : 'Bullish Change of Character (CHoCH) on live feed';
      } else if (b.close < localLow && isInstVol) {
        structureEvent = ema20 <= ema50 ? 'BOS' : 'CHoCH';
        eventDescription =
          structureEvent === 'BOS'
            ? 'كسر هيكل هابط حقيقي (BOS) مدعوم بسيولة المؤسسات'
            : 'تغير اتجاه هابط (CHoCH) على الشارت الفوري';
        eventDescriptionEn =
          structureEvent === 'BOS'
            ? 'Bearish Break of Structure (BOS) backed by institutional RVOL'
            : 'Bearish Change of Character (CHoCH) on live feed';
      }
    }

    const d = new Date(b.tsSec * 1000);
    const timeLabel =
      timeframe === '1D'
        ? d.toLocaleDateString('en-GB', { month: 'short', day: 'numeric' })
        : d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false });

    return {
      time: timeLabel,
      timestamp: b.tsSec * 1000,
      open: b.open,
      high: b.high,
      low: b.low,
      close: b.close,
      volume: Math.round(b.volume),
      hasRealVolume: b.hasRealVolume,
      rvol,
      adx14,
      isInstitutionalVolume: isInstVol,
      ema9,
      ema20,
      ema50,
      ema200,
      macdLine,
      macdSignal,
      macdHist,
      atr14,
      l3GeminiFast: l3Fast,
      l3GeminiSlow: l3Slow,
      rsi1978: rsi,
      inSqueeze,
      structureEvent,
      eventDescription,
      eventDescriptionEn,
    };
  });

  const { structureMap, zones } = buildChartStructureMap({
    asset,
    timeframe,
    rawBars,
    visibleBars: sliced,
    summary,
    ind,
    dec,
  });

  const payload = {
    asset,
    timeframe,
    livePrice: summary.price,
    bid: summary.bid,
    ask: summary.ask,
    change24h: summary.change,
    changePct24h: summary.changePct,
    high24h: summary.high24h,
    low24h: summary.low24h,
    atr14: summary.atr14,
    candles,
    zones,
    structureMap,
  };
  candlesPayloadCache.set(cacheKey, { bundleTs: bundleRef.timestampMs, payload });
  return payload;
}
