import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import {
  Activity,
  AlertTriangle,
  Layers,
  ShieldAlert,
  SlidersHorizontal,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import {
  AssetType,
  Candle,
  ChartStructureMap,
  ExecutableSignal,
  InstrumentTrendSummary,
  LiveMacroResponse,
  MirrorDrawingLine,
  PreMoveAlphaItem,
  SupportResistanceZone,
  TimeframeType,
  TradeSetup,
} from '../types/market';
import { ASSETS_DATA, getSampleZones } from '../data/marketData';
import { runAutomatedMarketEngine } from '../data/autoEngine';
import { CONTRACT_SPECS, calculateDetailedPositionSize } from '../data/signalsEngine';
import { InstantDecisionEngine } from './InstantDecisionEngine';
import { LiquidityStructureDeck } from './LiquidityStructureDeck';
import { PriceSimulatorBar } from './PriceSimulatorBar';
import { TradingViewProCanvas } from './TradingViewProCanvas';
import { computeVisibleVolumeProfile } from '../utils/volumeProfile';
import {
  computeAssetNewsProjection,
  groupSimultaneousEvents,
  isEventRelevantToAsset,
} from '../utils/newsImpactPredictor';
import {
  evaluateSimulatedTrade,
  ScenarioType,
  SimMode,
  SimPaperTrade,
  simulateForwardScenario,
} from '../utils/priceSimulator';
import { useLanguage } from '../i18n/LanguageContext';

interface MarketChartProps {
  asset: AssetType;
  requestedTimeframe?: { tf: TimeframeType; seq: number } | null;
  accountBalance?: number;
  riskPercent?: number;
  onChangeAccountBalance?: (bal: number) => void;
  onChangeRiskPercent?: (risk: number) => void;
  mirrorLines?: MirrorDrawingLine[];
  liveInstrument?: InstrumentTrendSummary;
  liveSignals?: ExecutableSignal[];
  preMoveAlerts?: PreMoveAlphaItem[];
  liveMacro?: LiveMacroResponse | null;
  onSelectAsset: (asset: AssetType) => void;
  onTradeAuditRequest: (candle: Candle) => void;
  onDirectRecordTrade?: (trade: TradeSetup) => void;
}

type ChartPresetMode = 'PRO' | 'LIQUIDITY' | 'CLEAN';

export const MarketChart: React.FC<MarketChartProps> = ({
  asset,
  requestedTimeframe,
  accountBalance,
  riskPercent,
  onChangeAccountBalance,
  onChangeRiskPercent,
  mirrorLines = [],
  liveInstrument,
  liveSignals = [],
  preMoveAlerts = [],
  liveMacro,
  onSelectAsset,
  onTradeAuditRequest,
  onDirectRecordTrade,
}) => {
  const { lang, t } = useLanguage();
  const [timeframe, setTimeframe] = useState<TimeframeType>(requestedTimeframe?.tf ?? '1H');
  const [candles, setCandles] = useState<Candle[]>([]);
  const [loadedKey, setLoadedKey] = useState<string | null>(null);
  const [zones, setZones] = useState<SupportResistanceZone[]>([]);
  const [structureMap, setStructureMap] = useState<ChartStructureMap | null>(null);

  useEffect(() => {
    if (requestedTimeframe?.tf) {
      setTimeframe(requestedTimeframe.tf);
    }
  }, [requestedTimeframe]);

  const [presetMode, setPresetMode] = useState<ChartPresetMode>('PRO');
  const [showLayersMenu, setShowLayersMenu] = useState<boolean>(false);
  const [showEma, setShowEma] = useState<boolean>(true);
  const [showTradeLevels, setShowTradeLevels] = useState<boolean>(true);
  const [showVolumeProfile, setShowVolumeProfile] = useState<boolean>(true);
  const [showRsi, setShowRsi] = useState<boolean>(true);
  const [showMacd, setShowMacd] = useState<boolean>(true);
  const [showFibonacci, setShowFibonacci] = useState<boolean>(true);
  const [showZones, setShowZones] = useState<boolean>(false);
  const [showStructureEvents, setShowStructureEvents] = useState<boolean>(true);
  const [showProjectedPaths, setShowProjectedPaths] = useState<boolean>(true);
  const [showMirrorLines, setShowMirrorLines] = useState<boolean>(true);
  const [showL3Gemini, setShowL3Gemini] = useState<boolean>(false);

  const [simMode, setSimMode] = useState<SimMode>('LIVE');
  const [replayCursor, setReplayCursor] = useState<number>(30);
  const [isPlayingReplay, setIsPlayingReplay] = useState<boolean>(false);
  const [replaySpeed, setReplaySpeed] = useState<1 | 2 | 4>(1);
  const [scenarioType, setScenarioType] = useState<ScenarioType>('MONTE_CARLO');
  const [scenarioSteps, setScenarioSteps] = useState<8 | 12 | 18>(12);
  const [scenarioSeed, setScenarioSeed] = useState<number>(1);
  const [simPaperTrade, setSimPaperTrade] = useState<SimPaperTrade | null>(null);
  const [selectedCandleIdx, setSelectedCandleIdx] = useState<number | null>(null);

  const [liveMeta, setLiveMeta] = useState<{
    livePrice: number;
    changePct24h: number;
    bid: number;
    ask: number;
  } | null>(null);

  const assetInfo = ASSETS_DATA[asset];
  const decimals = CONTRACT_SPECS[asset]?.decimals ?? 2;

  const applyPresetMode = (mode: ChartPresetMode) => {
    setPresetMode(mode);
    if (mode === 'PRO') {
      setShowEma(true);
      setShowTradeLevels(true);
      setShowVolumeProfile(true);
      setShowFibonacci(false);
      setShowZones(false);
      setShowStructureEvents(true);
      setShowProjectedPaths(true);
      setShowRsi(true);
      setShowMacd(true);
    } else if (mode === 'LIQUIDITY') {
      setShowEma(true);
      setShowTradeLevels(true);
      setShowVolumeProfile(true);
      setShowFibonacci(true);
      setShowZones(true);
      setShowStructureEvents(true);
      setShowProjectedPaths(true);
    } else {
      setShowEma(true);
      setShowTradeLevels(false);
      setShowVolumeProfile(false);
      setShowFibonacci(false);
      setShowZones(false);
      setShowStructureEvents(false);
      setShowProjectedPaths(false);
      setShowRsi(false);
      setShowMacd(false);
    }
  };

  const currentKey = `${asset}_${timeframe}`;

  const displayCandles = useMemo(() => {
    if (loadedKey !== currentKey || candles.length === 0) {
      return [] as Candle[];
    }
    if (!liveInstrument?.price || liveInstrument.price <= 0) {
      return candles;
    }
    const lastIdx = candles.length - 1;
    const last = candles[lastIdx];
    const prev = lastIdx > 0 ? candles[lastIdx - 1] : last;
    const livePx = liveInstrument.price;
    if (Math.abs(last.close - livePx) < 1e-8 && livePx <= last.high && livePx >= last.low) {
      return candles;
    }
    const next = candles.slice();
    const newHigh = Math.max(last.high, livePx);
    const newLow = Math.min(last.low, livePx);

    const k9 = 2 / 10;
    const k12 = 2 / 13;
    const k20 = 2 / 21;
    const k26 = 2 / 27;
    const k50 = 2 / 51;
    const baseEma9 = prev.ema9 ?? prev.ema20;
    const liveEma9 = Number((livePx * k9 + baseEma9 * (1 - k9)).toFixed(decimals));
    const liveEma20 = Number((livePx * k20 + prev.ema20 * (1 - k20)).toFixed(decimals));
    const liveEma50 = Number((livePx * k50 + prev.ema50 * (1 - k50)).toFixed(decimals));

    const atrRef = Math.max(0.0001, last.atr14 || Math.abs(newHigh - newLow) || livePx * 0.002);
    const pxShift = livePx - last.close;
    const normDelta = Math.max(-1.6, Math.min(1.6, pxShift / atrRef));
    const liveRsi = Number(Math.max(2, Math.min(98, last.rsi1978 + normDelta * 4.5)).toFixed(2));

    const liveMacdLine =
      last.macdLine !== undefined
        ? Number((last.macdLine + (k12 - k26) * pxShift).toFixed(4))
        : undefined;
    const liveMacdSignal =
      last.macdSignal !== undefined && liveMacdLine !== undefined
        ? Number((last.macdSignal + k9 * (liveMacdLine - (last.macdLine ?? liveMacdLine))).toFixed(4))
        : undefined;
    const liveMacdHist =
      liveMacdLine !== undefined && liveMacdSignal !== undefined
        ? Number((liveMacdLine - liveMacdSignal).toFixed(4))
        : last.macdHist !== undefined
        ? Number((last.macdHist + (k12 - k26) * pxShift * (1 - k9)).toFixed(4))
        : undefined;

    const span = Math.max(0.0001, newHigh - newLow);
    const liveClv = ((livePx - newLow - (newHigh - livePx)) / span + 1) * 50;
    const liveL3Fast = Number(
      Math.max(4, Math.min(96, last.l3GeminiFast * 0.65 + liveClv * 0.35)).toFixed(1)
    );

    next[lastIdx] = {
      ...last,
      close: livePx,
      high: newHigh,
      low: newLow,
      ema9: liveEma9,
      ema20: liveEma20,
      ema50: liveEma50,
      rsi1978: liveRsi,
      macdLine: liveMacdLine,
      macdSignal: liveMacdSignal,
      macdHist: liveMacdHist,
      l3GeminiFast: liveL3Fast,
    };
    return next;
  }, [candles, loadedKey, currentKey, liveInstrument?.price, decimals]);

  const simulationPack = useMemo(() => {
    if (simMode !== 'SCENARIO' || displayCandles.length < 4) return null;
    return simulateForwardScenario(
      displayCandles,
      scenarioType,
      scenarioSteps,
      scenarioSeed,
      timeframe,
      decimals
    );
  }, [simMode, displayCandles, scenarioType, scenarioSteps, scenarioSeed, timeframe, decimals]);

  const { activeCandles, realCandleCount } = useMemo(() => {
    if (displayCandles.length === 0) {
      return { activeCandles: displayCandles, realCandleCount: 0 };
    }
    if (simMode === 'REPLAY') {
      const safeEnd = Math.max(
        Math.min(21, displayCandles.length),
        Math.min(displayCandles.length, replayCursor + 1)
      );
      const sliced = displayCandles.slice(0, safeEnd);
      return { activeCandles: sliced, realCandleCount: sliced.length };
    }
    if (simMode === 'SCENARIO' && simulationPack) {
      return {
        activeCandles: [...displayCandles, ...simulationPack.simulatedCandles],
        realCandleCount: displayCandles.length,
      };
    }
    return { activeCandles: displayCandles, realCandleCount: displayCandles.length };
  }, [displayCandles, simMode, replayCursor, simulationPack]);

  const currentClose =
    activeCandles.length > 0 ? activeCandles[activeCandles.length - 1].close : assetInfo.currentPrice;
  const currentAtr =
    activeCandles.length > 0 ? activeCandles[activeCandles.length - 1].atr14 : assetInfo.typicalAtr;
  const activeMirrorLines = (mirrorLines || []).filter((l) => l.asset === asset && l.isActive);
  const nearbyAlertLine = activeMirrorLines.find((l) => Math.abs(currentClose - l.price) <= currentAtr * 0.85);

  const activeAbortRef = useRef<AbortController | null>(null);
  const lastSyncedSnapPxRef = useRef<number | null>(null);

  const loadRealLiveCandles = useCallback(async (targetAsset: AssetType, targetTf: TimeframeType) => {
    if (activeAbortRef.current) {
      activeAbortRef.current.abort();
    }
    const ctrl = new AbortController();
    activeAbortRef.current = ctrl;
    try {
      const res = await fetch(
        `/api/live-candles?asset=${encodeURIComponent(targetAsset)}&timeframe=${encodeURIComponent(targetTf)}`,
        { cache: 'no-store', signal: ctrl.signal }
      );
      if (!res.ok) throw new Error('Live candle fetch failed');
      const data = await res.json();
      if (ctrl.signal.aborted) return;
      if (Array.isArray(data.candles) && data.candles.length > 0) {
        setCandles(data.candles);
        setLoadedKey(`${targetAsset}_${targetTf}`);
        setZones(Array.isArray(data.zones) ? data.zones : getSampleZones(targetAsset));
        setStructureMap(data.structureMap || null);
        setSelectedCandleIdx(data.candles.length - 1);
        setLiveMeta({
          livePrice: data.livePrice,
          changePct24h: data.changePct24h,
          bid: data.bid,
          ask: data.ask,
        });
      }
    } catch (err) {
      if ((err as Error)?.name !== 'AbortError') {
        console.warn('Live candle sync warning:', err);
      }
    }
  }, []);

  useEffect(() => {
    setIsPlayingReplay(false);
    setSimPaperTrade(null);
    lastSyncedSnapPxRef.current = null;
    loadRealLiveCandles(asset, timeframe);
    return () => {
      activeAbortRef.current?.abort();
    };
  }, [asset, timeframe, loadRealLiveCandles]);

  useEffect(() => {
    if (displayCandles.length === 0) return;
    const minC = Math.min(20, displayCandles.length - 1);
    const maxC = displayCandles.length - 1;
    setReplayCursor((prev) => Math.max(minC, Math.min(maxC, prev)));
  }, [displayCandles.length]);

  useEffect(() => {
    if (simMode !== 'REPLAY' || !isPlayingReplay || displayCandles.length < 2) return;
    const maxC = displayCandles.length - 1;
    const intervalMs = Math.round(760 / replaySpeed);
    const timer = setInterval(() => {
      setReplayCursor((prev) => {
        if (prev >= maxC) {
          setIsPlayingReplay(false);
          return maxC;
        }
        return prev + 1;
      });
    }, intervalMs);
    return () => clearInterval(timer);
  }, [simMode, isPlayingReplay, replaySpeed, displayCandles.length]);

  const handleChangeSimMode = (nextMode: SimMode) => {
    setIsPlayingReplay(false);
    setSimMode(nextMode);
    if (nextMode === 'REPLAY' && displayCandles.length > 0) {
      const minC = Math.min(20, displayCandles.length - 1);
      const maxC = displayCandles.length - 1;
      setReplayCursor((prev) =>
        prev >= maxC || prev < minC ? Math.max(minC, Math.min(maxC, Math.floor(displayCandles.length * 0.55))) : prev
      );
      setSelectedCandleIdx(null);
    } else if (nextMode !== 'REPLAY') {
      setSimPaperTrade(null);
    }
  };

  useEffect(() => {
    if (simMode === 'REPLAY' || !liveInstrument?.price) return;
    const prevPx = lastSyncedSnapPxRef.current;
    const atrStep = Math.max(0.0001, (liveInstrument.atr14 || currentAtr || 1) * 0.22);
    if (prevPx !== null && Math.abs(liveInstrument.price - prevPx) >= atrStep) {
      lastSyncedSnapPxRef.current = liveInstrument.price;
      loadRealLiveCandles(asset, timeframe);
    } else if (prevPx === null) {
      lastSyncedSnapPxRef.current = liveInstrument.price;
    }
  }, [liveInstrument?.price, liveInstrument?.atr14, currentAtr, simMode, asset, timeframe, loadRealLiveCandles]);

  useEffect(() => {
    const poll = setInterval(() => {
      if (!document.hidden && simMode !== 'REPLAY') {
        loadRealLiveCandles(asset, timeframe);
      }
    }, 5000);
    const onVis = () => {
      if (!document.hidden && simMode !== 'REPLAY') {
        loadRealLiveCandles(asset, timeframe);
      }
    };
    document.addEventListener('visibilitychange', onVis);
    return () => {
      clearInterval(poll);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [asset, timeframe, loadRealLiveCandles, simMode]);

  // Quantitative Linear Regression, Z-Score & Volatility Diagnostics (last 36 bars)
  const geometryStats = useMemo(() => {
    const n = activeCandles.length;
    if (n < 12) return null;

    const windowLen = Math.min(36, n);
    const sub = activeCandles.slice(n - windowLen);

    let sumX = 0;
    let sumY = 0;
    let sumXX = 0;
    let sumXY = 0;
    for (let i = 0; i < windowLen; i++) {
      const y = (sub[i].high + sub[i].low + sub[i].close) / 3;
      sumX += i;
      sumY += y;
      sumXX += i * i;
      sumXY += i * y;
    }

    const meanX = sumX / windowLen;
    const meanY = sumY / windowLen;
    const denom = sumXX - windowLen * meanX * meanX || 1;
    const slope = (sumXY - windowLen * meanX * meanY) / denom;
    const intercept = meanY - slope * meanX;

    let ssRes = 0;
    let ssTot = 0;
    for (let i = 0; i < windowLen; i++) {
      const y = sub[i].close;
      const yHat = slope * i + intercept;
      ssRes += (y - yHat) ** 2;
      ssTot += (y - meanY) ** 2;
    }

    const rSquared = ssTot > 0 ? Math.max(0, Math.min(1, 1 - ssRes / ssTot)) : 0;
    const stdDev = Math.sqrt(ssRes / Math.max(1, windowLen - 2));
    const yEnd = slope * (windowLen - 1) + intercept;
    const lastClose = sub[windowLen - 1].close;
    const zScore = stdDev > 0 ? Number(((lastClose - yEnd) / stdDev).toFixed(2)) : 0;
    const slopeNormAtr = currentAtr > 0 ? Number(((slope / currentAtr) * 100).toFixed(1)) : 0;

    const pivotHighs: { idx: number; price: number }[] = [];
    const pivotLows: { idx: number; price: number }[] = [];
    for (let i = 2; i < n - 2; i++) {
      const cur = activeCandles[i];
      if (
        cur.high >= activeCandles[i - 1].high &&
        cur.high >= activeCandles[i - 2].high &&
        cur.high >= activeCandles[i + 1].high &&
        cur.high >= activeCandles[i + 2].high
      ) {
        pivotHighs.push({ idx: i, price: cur.high });
      }
      if (
        cur.low <= activeCandles[i - 1].low &&
        cur.low <= activeCandles[i - 2].low &&
        cur.low <= activeCandles[i + 1].low &&
        cur.low <= activeCandles[i + 2].low
      ) {
        pivotLows.push({ idx: i, price: cur.low });
      }
    }

    let resistanceRay: { projectedAtEnd: number; brokenUp: boolean } | null = null;
    if (pivotHighs.length >= 2) {
      const p2 = pivotHighs[pivotHighs.length - 1];
      const p1 = [...pivotHighs]
        .slice(0, -1)
        .reverse()
        .find((p) => p2.idx - p.idx >= 4);
      if (p1) {
        const m = (p2.price - p1.price) / (p2.idx - p1.idx);
        const projectedAtEnd = p1.price + m * (n - 1 - p1.idx);
        resistanceRay = {
          projectedAtEnd: Number(projectedAtEnd.toFixed(decimals)),
          brokenUp: lastClose > projectedAtEnd + currentAtr * 0.08,
        };
      }
    }

    let supportRay: { projectedAtEnd: number; brokenDown: boolean } | null = null;
    if (pivotLows.length >= 2) {
      const p2 = pivotLows[pivotLows.length - 1];
      const p1 = [...pivotLows]
        .slice(0, -1)
        .reverse()
        .find((p) => p2.idx - p.idx >= 4);
      if (p1) {
        const m = (p2.price - p1.price) / (p2.idx - p1.idx);
        const projectedAtEnd = p1.price + m * (n - 1 - p1.idx);
        supportRay = {
          projectedAtEnd: Number(projectedAtEnd.toFixed(decimals)),
          brokenDown: lastClose < projectedAtEnd - currentAtr * 0.08,
        };
      }
    }

    const latestBar = activeCandles[n - 1];
    const barRange = Math.max(0.01, latestBar.high - latestBar.low);
    const barAtrRatio = currentAtr > 0 ? Number((barRange / currentAtr).toFixed(2)) : 1;
    const recent10High = Math.max(...activeCandles.slice(-10).map((c) => c.high));
    const recent10Low = Math.min(...activeCandles.slice(-10).map((c) => c.low));
    const expansion10Atr = currentAtr > 0 ? Number(((recent10High - recent10Low) / currentAtr).toFixed(2)) : 1;
    const isSevereVolSpike = barAtrRatio >= 1.65 || expansion10Atr >= 4.2;

    return {
      rSquaredPct: Math.round(rSquared * 100),
      slopePerBar: Number(slope.toFixed(3)),
      slopeNormAtr,
      zScore,
      upper2: Number((yEnd + 2 * stdDev).toFixed(decimals)),
      lower2: Number((yEnd - 2 * stdDev).toFixed(decimals)),
      resistanceRay,
      supportRay,
      barAtrRatio,
      expansion10Atr,
      isSevereVolSpike,
    };
  }, [activeCandles, currentAtr, decimals]);

  const volumeProfile = useMemo(() => {
    if (!showVolumeProfile || activeCandles.length < 4) return null;
    const realSlice =
      simMode === 'SCENARIO' ? activeCandles.slice(0, realCandleCount) : activeCandles;
    return computeVisibleVolumeProfile(realSlice, 26, decimals);
  }, [showVolumeProfile, activeCandles, simMode, realCandleCount, decimals]);

  const { l3FastPoints, l3SlowPoints, momentumSeries } = useMemo(() => {
    if (activeCandles.length === 0) {
      return {
        l3FastPoints: '',
        l3SlowPoints: '',
        momentumSeries: {
          rsi: [] as number[],
          rsiSignal: [] as number[],
          macd: [] as number[],
          macdSignal: [] as number[],
          macdHist: [] as number[],
          rsiDivergence: 'NONE' as 'BULLISH' | 'BEARISH' | 'NONE',
          macdCross: 'NONE' as 'BULL_CROSS' | 'BEAR_CROSS' | 'NONE',
        },
      };
    }
    const len = activeCandles.length;
    const nDenom = Math.max(1, len - 1);
    const l3f: string[] = [];
    const l3s: string[] = [];

    const hasWarmRsi = activeCandles.every((c) => Number.isFinite(c.rsi1978));
    const hasWarmMacd = activeCandles.every(
      (c) =>
        typeof c.macdLine === 'number' &&
        typeof c.macdSignal === 'number' &&
        typeof c.macdHist === 'number'
    );

    const rsiPeriod = 14;
    const rsiArr: number[] = new Array(len).fill(50);
    if (hasWarmRsi) {
      for (let i = 0; i < len; i++) {
        rsiArr[i] = Number(Math.max(0, Math.min(100, activeCandles[i].rsi1978)).toFixed(2));
      }
    } else {
      let avgGain = 0;
      let avgLoss = 0;
      for (let i = 1; i < len; i++) {
        const diff = activeCandles[i].close - activeCandles[i - 1].close;
        const gain = diff > 0 ? diff : 0;
        const loss = diff < 0 ? -diff : 0;
        if (i <= rsiPeriod) {
          avgGain = (avgGain * (i - 1) + gain) / i;
          avgLoss = (avgLoss * (i - 1) + loss) / i;
        } else {
          avgGain = (avgGain * (rsiPeriod - 1) + gain) / rsiPeriod;
          avgLoss = (avgLoss * (rsiPeriod - 1) + loss) / rsiPeriod;
        }
        const rsVal =
          avgLoss === 0 ? (avgGain === 0 ? 50 : 100) : 100 - 100 / (1 + avgGain / avgLoss);
        rsiArr[i] = Number(Math.max(0, Math.min(100, rsVal)).toFixed(2));
      }
      rsiArr[0] = rsiArr[1] ?? 50;
    }

    const rsiSigArr: number[] = new Array(len).fill(rsiArr[0]);
    const kRsiSig = 2 / 10;
    for (let i = 1; i < len; i++) {
      rsiSigArr[i] = Number((rsiArr[i] * kRsiSig + rsiSigArr[i - 1] * (1 - kRsiSig)).toFixed(2));
    }

    const k12 = 2 / 13;
    const k26 = 2 / 27;
    const k9 = 2 / 10;
    let ema12 = activeCandles[0].close;
    let ema26 = activeCandles[0].close;
    const macdArr: number[] = [];
    const macdSigArr: number[] = [];
    const macdHistArr: number[] = [];

    for (let i = 0; i < len; i++) {
      const c = activeCandles[i];
      const pctX = ((i / nDenom) * 100).toFixed(1);
      l3f.push(`${pctX},${(100 - c.l3GeminiFast).toFixed(1)}`);
      l3s.push(`${pctX},${(100 - c.l3GeminiSlow).toFixed(1)}`);

      let macdVal: number;
      let sigVal: number;
      let histVal: number;
      if (hasWarmMacd) {
        macdVal = c.macdLine as number;
        sigVal = c.macdSignal as number;
        histVal = c.macdHist as number;
      } else {
        if (i > 0) {
          ema12 = c.close * k12 + ema12 * (1 - k12);
          ema26 = c.close * k26 + ema26 * (1 - k26);
        }
        macdVal = ema12 - ema26;
        sigVal = i === 0 ? macdVal : macdVal * k9 + macdSigArr[i - 1] * (1 - k9);
        histVal = macdVal - sigVal;
      }
      macdArr.push(macdVal);
      macdSigArr.push(sigVal);
      macdHistArr.push(histVal);
    }

    let rsiDivergence: 'BULLISH' | 'BEARISH' | 'NONE' = 'NONE';
    if (len >= 16) {
      const pivotHighs: { px: number; rsi: number }[] = [];
      const pivotLows: { px: number; rsi: number }[] = [];
      for (let i = 2; i < len - 1; i++) {
        if (activeCandles[i].high >= activeCandles[i - 1].high && activeCandles[i].high >= activeCandles[i + 1].high) {
          pivotHighs.push({ px: activeCandles[i].high, rsi: rsiArr[i] });
        }
        if (activeCandles[i].low <= activeCandles[i - 1].low && activeCandles[i].low <= activeCandles[i + 1].low) {
          pivotLows.push({ px: activeCandles[i].low, rsi: rsiArr[i] });
        }
      }
      if (pivotHighs.length >= 2) {
        const a = pivotHighs[pivotHighs.length - 2];
        const b = pivotHighs[pivotHighs.length - 1];
        if (b.px > a.px && b.rsi < a.rsi - 2.5 && b.rsi >= 55) rsiDivergence = 'BEARISH';
      }
      if (rsiDivergence === 'NONE' && pivotLows.length >= 2) {
        const a = pivotLows[pivotLows.length - 2];
        const b = pivotLows[pivotLows.length - 1];
        if (b.px < a.px && b.rsi > a.rsi + 2.5 && b.rsi <= 45) rsiDivergence = 'BULLISH';
      }
    }

    let macdCross: 'BULL_CROSS' | 'BEAR_CROSS' | 'NONE' = 'NONE';
    if (len >= 2) {
      const prevH = macdHistArr[len - 2];
      const currH = macdHistArr[len - 1];
      if (prevH <= 0 && currH > 0) macdCross = 'BULL_CROSS';
      else if (prevH >= 0 && currH < 0) macdCross = 'BEAR_CROSS';
    }

    return {
      l3FastPoints: l3f.join(' '),
      l3SlowPoints: l3s.join(' '),
      momentumSeries: {
        rsi: rsiArr,
        rsiSignal: rsiSigArr,
        macd: macdArr,
        macdSignal: macdSigArr,
        macdHist: macdHistArr,
        rsiDivergence,
        macdCross,
      },
    };
  }, [activeCandles]);

  const latestCandle = activeCandles[activeCandles.length - 1];
  const activeIdx =
    selectedCandleIdx !== null && activeCandles[selectedCandleIdx]
      ? selectedCandleIdx
      : activeCandles.length - 1;
  const inspectedCandle = activeCandles[activeIdx] || latestCandle;

  // Match the exact server ExecutableSignal for (asset, timeframe) in LIVE mode so SignalsHub & Chart agree 1:1
  const matchedServerSignal = useMemo(() => {
    if (simMode === 'REPLAY' || liveSignals.length === 0) return null;
    return (
      liveSignals.find(
        (s) => s.symbol === asset && s.timeframe === timeframe && s.signalKind !== 'PULLBACK_LIMIT'
      ) ||
      liveSignals.find((s) => s.symbol === asset && s.timeframe === timeframe) ||
      null
    );
  }, [simMode, liveSignals, asset, timeframe]);

  const automatedVerdict = useMemo(
    () =>
      runAutomatedMarketEngine(
        asset,
        activeCandles,
        timeframe,
        zones,
        simMode === 'REPLAY'
          ? { macro: liveMacro }
          : {
              instrument: liveInstrument,
              macro: liveMacro,
              matchedSignal: matchedServerSignal,
            }
      ),
    [asset, activeCandles, timeframe, zones, simMode, liveInstrument, liveMacro, matchedServerSignal]
  );

  const paperTradeEval = useMemo(
    () => (simMode === 'REPLAY' ? evaluateSimulatedTrade(activeCandles, simPaperTrade, asset) : null),
    [simMode, activeCandles, simPaperTrade, asset]
  );

  const handleOpenPaperTrade = (dir: 'BUY' | 'SELL', useEngineLevels: boolean) => {
    if (activeCandles.length === 0) return;
    const entryBar = activeCandles[activeCandles.length - 1];
    const entryPrice = Number(entryBar.close.toFixed(decimals));
    const atrPad = Math.max(currentAtr * 1.4, entryPrice * 0.0025);

    let sl =
      dir === 'BUY'
        ? Number((entryPrice - atrPad).toFixed(decimals))
        : Number((entryPrice + atrPad).toFixed(decimals));
    let tp1 =
      dir === 'BUY'
        ? Number((entryPrice + atrPad * 1.6).toFixed(decimals))
        : Number((entryPrice - atrPad * 1.6).toFixed(decimals));
    let tp2 =
      dir === 'BUY'
        ? Number((entryPrice + atrPad * 2.6).toFixed(decimals))
        : Number((entryPrice - atrPad * 2.6).toFixed(decimals));

    if (
      useEngineLevels &&
      automatedVerdict.stopLoss > 0 &&
      automatedVerdict.takeProfit > 0 &&
      ((dir === 'BUY' && automatedVerdict.stopLoss < entryPrice) ||
        (dir === 'SELL' && automatedVerdict.stopLoss > entryPrice))
    ) {
      sl = Number(automatedVerdict.stopLoss.toFixed(decimals));
      tp1 = Number(automatedVerdict.takeProfit.toFixed(decimals));
      const risk = Math.abs(entryPrice - sl);
      tp2 = Number((dir === 'BUY' ? entryPrice + risk * 2.6 : entryPrice - risk * 2.6).toFixed(decimals));
    }

    const riskDistSim = Math.max(0.0001, Math.abs(entryPrice - sl));
    const simSizing = calculateDetailedPositionSize({
      symbol: asset,
      accountBalance: accountBalance || 5000,
      riskPercent: riskPercent || 1,
      stopDistancePrice: riskDistSim,
      rewardRatio: Math.abs(tp1 - entryPrice) / riskDistSim,
    });

    setSimPaperTrade({
      direction: dir,
      entryIdx: activeCandles.length - 1,
      entryTime: entryBar.time,
      entryPrice,
      stopLoss: sl,
      takeProfit1: tp1,
      takeProfit2: tp2,
      lots: simSizing.standardLots,
    });
  };

  const gvzVal = liveMacro?.volatilityGauges.find((g) => g.symbol === 'GVZ')?.value;
  const ovxVal = liveMacro?.volatilityGauges.find((g) => g.symbol === 'OVX')?.value;
  const vixVal = liveMacro?.volatilityGauges.find((g) => g.symbol === 'VIX')?.value;
  const activeImpliedVol =
    asset === 'XAUUSD' ? gvzVal : asset === 'USOIL' ? ovxVal : vixVal;

  const imminentNewsAlert = useMemo(() => {
    if (!liveMacro?.events || liveMacro.events.length === 0) return null;
    const now = Date.now();
    const relevant = liveMacro.events.filter(
      (ev) =>
        ev.impact === 'HIGH' &&
        ev.actualFormatted === null &&
        isEventRelevantToAsset(ev, asset) &&
        ev.timestampMs - now <= 6 * 3600_000 &&
        ev.timestampMs - now >= -15 * 60_000
    );
    if (relevant.length === 0) return null;
    const cluster = groupSimultaneousEvents(relevant, now);
    if (!cluster.primaryEvent || cluster.diffMs === null) return null;
    const projection = computeAssetNewsProjection(
      cluster.primaryEvent,
      asset,
      liveInstrument,
      liveMacro,
      now
    );
    const totalMins = Math.max(0, Math.round(cluster.diffMs / 60_000));
    const countdownShort =
      cluster.diffMs <= 0
        ? t('الآن', 'NOW')
        : totalMins >= 60
        ? `${Math.floor(totalMins / 60)}${t('س', 'h')} ${totalMins % 60}${t('د', 'm')}`
        : `${totalMins}${t('د', 'm')}`;

    return {
      event: cluster.primaryEvent,
      clusterCount: cluster.clusterEvents.length,
      projection,
      countdownShort,
    };
  }, [liveMacro, asset, liveInstrument, t]);

  const spotDisplay =
    liveInstrument?.price ?? liveMeta?.livePrice ?? latestCandle?.close ?? assetInfo.currentPrice;
  const changePctDisplay =
    liveInstrument?.changePct ?? liveMeta?.changePct24h ?? assetInfo.change24h;

  return (
    <div className="space-y-5">
      {/* 1. Unified Instant Decision & Position Engine (Synced 1:1 with Server Signal Desk) */}
      <InstantDecisionEngine
        asset={asset}
        verdict={automatedVerdict}
        accountBalance={accountBalance}
        riskPercent={riskPercent}
        onChangeAccountBalance={onChangeAccountBalance}
        onChangeRiskPercent={onChangeRiskPercent}
        onConsultAudit={() => onTradeAuditRequest(latestCandle || inspectedCandle)}
        onRecordTrade={(calc) => {
          if (onDirectRecordTrade && latestCandle) {
            const isBuy = automatedVerdict.signal === 'BUY';
            onDirectRecordTrade({
              id: `trade-${Date.now()}`,
              date: new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }),
              asset,
              direction: isBuy ? 'BUY' : 'SELL',
              timeframe,
              entryPrice: automatedVerdict.entryPrice,
              stopLoss: automatedVerdict.stopLoss,
              takeProfit: automatedVerdict.takeProfit2 ?? automatedVerdict.takeProfit,
              tp1Price: automatedVerdict.takeProfit,
              riskReward: automatedVerdict.riskRewardRatio,
              score: automatedVerdict.score,
              approved: automatedVerdict.score >= 5,
              status: 'OPEN',
              lotSize: calc?.recommendedLotSize,
              riskUsd: calc?.riskAmountUsd,
              strategyBadge: t('النظام الكمي الموحد (7 طبقات)', 'Unified Quant System (7-Layer)'),
              layers: {
                trend: automatedVerdict.layersDetail[0].passed,
                trendDetail: automatedVerdict.layersDetail[0].reason,
                momentum: automatedVerdict.layersDetail[1].passed,
                momentumDetail: automatedVerdict.layersDetail[1].reason,
                volume: automatedVerdict.layersDetail[2].passed,
                volumeDetail: automatedVerdict.layersDetail[2].reason,
                volatility: automatedVerdict.layersDetail[3].passed,
                volatilityDetail: automatedVerdict.layersDetail[3].reason,
                squeeze: automatedVerdict.layersDetail[4].passed,
                squeezeDetail: automatedVerdict.layersDetail[4].reason,
                multiTimeframe: automatedVerdict.layersDetail[5].passed,
                multiTimeframeDetail: automatedVerdict.layersDetail[5].reason,
                smartMoney: automatedVerdict.layersDetail[6].passed,
                smartMoneyDetail: automatedVerdict.layersDetail[6].reason,
              },
              notes: t(
                'صفقة مسجلة مباشرة من محرك القرار الموحد',
                'Logged directly from Unified Decision Terminal'
              ),
            });
          } else if (latestCandle) {
            onTradeAuditRequest(latestCandle);
          }
        }}
      />

      {/* 2. Chart Workstation Frame */}
      <div className="neon-panel rounded-2xl p-4 space-y-3">
        {/* Top Workstation Bar: Asset Tabs + Spot Quote + Timeframes + Clean Layer Popover */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800/80 pb-3">
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-1 bg-[#090D16] border border-slate-800 rounded-lg p-1">
              {[
                { id: 'XAUUSD' as AssetType, label: t('الذهب', 'Gold') },
                { id: 'USOIL' as AssetType, label: t('البترول', 'WTI') },
                { id: 'BTCUSD' as AssetType, label: 'BTC' },
                { id: 'ETHUSD' as AssetType, label: 'ETH' },
              ].map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectAsset(item.id)}
                  className={`px-2.5 py-1 text-xs font-bold rounded transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    asset === item.id
                      ? 'bg-amber-400 text-slate-950'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>

            <div className="flex items-baseline gap-2.5">
              <span dir="ltr" className="text-xl md:text-2xl font-mono font-bold tabular-nums text-white">
                {spotDisplay.toFixed(decimals)}
              </span>
              <span
                dir="ltr"
                className={`text-xs font-bold font-mono tabular-nums ${
                  changePctDisplay >= 0 ? 'text-emerald-400' : 'text-rose-400'
                }`}
              >
                {changePctDisplay >= 0 ? '+' : ''}
                {changePctDisplay.toFixed(2)}%
              </span>
              <span className="hidden md:inline text-[11px] text-slate-400 font-mono">
                ATR {latestCandle ? latestCandle.atr14.toFixed(decimals) : assetInfo.typicalAtr}
                {activeImpliedVol !== undefined
                  ? ` · ${asset === 'XAUUSD' ? 'GVZ' : asset === 'USOIL' ? 'OVX' : 'VIX'} ${activeImpliedVol}%`
                  : ''}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {imminentNewsAlert && (
              <div
                className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold inline-flex items-center gap-1.5 ${
                  imminentNewsAlert.projection.urgencyTier === 'BLACKOUT'
                    ? 'bg-rose-950/60 border-rose-500/60 text-rose-200'
                    : 'bg-amber-950/40 border-amber-500/40 text-amber-200'
                }`}
              >
                <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate max-w-[140px]">
                  {lang === 'en' ? imminentNewsAlert.event.titleEn : imminentNewsAlert.event.titleAr}
                </span>
                <span dir="ltr" className="font-mono tabular-nums text-white">
                  {imminentNewsAlert.countdownShort}
                </span>
              </div>
            )}

            {/* Timeframe Selector */}
            <div className="flex items-center bg-[#090D16] border border-slate-800 rounded-lg p-1 text-xs">
              {(['5m', '15m', '1H', '4H', '1D'] as TimeframeType[]).map((tf) => (
                <button
                  key={tf}
                  type="button"
                  onClick={() => setTimeframe(tf)}
                  dir="ltr"
                  className={`px-2.5 py-1 rounded font-mono font-semibold transition-colors cursor-pointer ${
                    timeframe === tf
                      ? 'bg-amber-400 text-slate-950'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {tf}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Clean Single-Row Indicator & Preset Control Strip */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs relative">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: 'PRO', label: t('الإعداد الاحترافي', 'Pro Setup') },
                { id: 'LIQUIDITY', label: t('السيولة والفيبوناتشي', 'Liquidity & Fib') },
                { id: 'CLEAN', label: t('سعري نقي', 'Clean Price') },
              ] as const
            ).map((mode) => (
              <button
                key={mode.id}
                type="button"
                onClick={() => applyPresetMode(mode.id)}
                className={`px-2.5 py-1 rounded-md font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  presetMode === mode.id
                    ? 'bg-slate-800 text-amber-300 border border-amber-500/40'
                    : 'bg-[#090D16] border border-slate-800 text-slate-400 hover:text-white'
                }`}
              >
                {mode.label}
              </button>
            ))}

            <div className="h-4 w-px bg-slate-800 mx-1" />

            {[
              { key: 'ema', active: showEma, set: setShowEma, label: 'EMA 20/50' },
              { key: 'lvl', active: showTradeLevels, set: setShowTradeLevels, label: t('أهداف الصفقة', 'Trade Levels') },
              { key: 'vp', active: showVolumeProfile, set: setShowVolumeProfile, label: 'VPVR' },
              { key: 'rsi', active: showRsi, set: setShowRsi, label: 'RSI' },
              { key: 'macd', active: showMacd, set: setShowMacd, label: 'MACD' },
            ].map((btn) => (
              <button
                key={btn.key}
                type="button"
                onClick={() => btn.set((v) => !v)}
                className={`px-2.5 py-1 rounded-md font-mono font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  btn.active
                    ? 'bg-cyan-500/15 border border-cyan-500/40 text-cyan-200'
                    : 'bg-[#090D16] border border-slate-800 text-slate-400 hover:text-white'
                }`}
              >
                {btn.label}
              </button>
            ))}
          </div>

          <div className="relative">
            <button
              type="button"
              onClick={() => setShowLayersMenu((v) => !v)}
              className={`px-2.5 py-1 rounded-md border font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                showLayersMenu
                  ? 'bg-slate-800 border-amber-500/50 text-amber-300'
                  : 'bg-[#090D16] border-slate-800 text-slate-300 hover:text-white'
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>{t('طبقات إضافية', 'Layers')}</span>
            </button>

            {showLayersMenu && (
              <div className="absolute end-0 top-full mt-1.5 z-30 w-60 rounded-xl bg-[#0F1623] border border-slate-700 p-3 shadow-2xl space-y-2 text-[11px]">
                {[
                  { checked: showFibonacci, set: setShowFibonacci, label: t('مستوى فيبوناتشي 0.618', 'Golden Fib 0.618') },
                  { checked: showZones, set: setShowZones, label: t('مناطق الدعم والمقاومة', 'Support / Resistance Zones') },
                  { checked: showStructureEvents, set: setShowStructureEvents, label: 'BOS / CHoCH' },
                  { checked: showProjectedPaths, set: setShowProjectedPaths, label: t('المسار المستقبلي المتوقع', 'Projected Price Path') },
                  { checked: showMirrorLines, set: setShowMirrorLines, label: t(`خطوطي (${activeMirrorLines.length})`, `Saved Lines (${activeMirrorLines.length})`) },
                  { checked: showL3Gemini, set: setShowL3Gemini, label: t('مذبذب التدفق L3', 'L3 Momentum Strip') },
                ].map((opt, idx) => (
                  <label key={idx} className="flex items-center justify-between cursor-pointer text-slate-200 hover:text-white">
                    <span>{opt.label}</span>
                    <input
                      type="checkbox"
                      checked={opt.checked}
                      onChange={(e) => opt.set(e.target.checked)}
                      className="rounded accent-amber-400"
                    />
                  </label>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Pre-Move Alpha Callout for Selected Asset */}
        {(() => {
          const assetPreMove = preMoveAlerts.find((a) => a.symbol === asset);
          if (!assetPreMove) return null;
          return (
            <div className="bg-[#090D16] border border-slate-800 rounded-xl px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="flex flex-wrap items-center gap-2 min-w-0">
                <span className="font-semibold text-amber-300 whitespace-nowrap">
                  {t('رادار ما قبل الحركة', 'Pre-Move Trigger')}
                </span>
                <span className="text-slate-600" aria-hidden="true">·</span>
                <span className="font-mono text-slate-300">{assetPreMove.timeframe}</span>
                <span className="text-slate-600" aria-hidden="true">·</span>
                <span className="text-white font-semibold">
                  {lang === 'en' ? assetPreMove.titleEn : assetPreMove.titleAr}
                </span>
                <span className="text-slate-600" aria-hidden="true">·</span>
                <span className="text-slate-300">
                  {lang === 'en' ? assetPreMove.conditionEn : assetPreMove.conditionAr}
                </span>
              </div>
              <div className="flex items-center gap-3 shrink-0 font-mono tabular-nums text-[11px]">
                <span className="text-slate-400">
                  {t('الزناد:', 'Trigger:')}{' '}
                  <strong dir="ltr" className="text-amber-300">
                    {assetPreMove.triggerPrice.toFixed(decimals)}
                  </strong>
                </span>
                <span className="text-slate-400">
                  {t('البعد:', 'Dist:')}{' '}
                  <strong dir="ltr" className="text-slate-200">
                    {assetPreMove.distanceAtr}×ATR
                  </strong>
                </span>
              </div>
            </div>
          );
        })()}

        {/* Proximity Alert Banner */}
        {nearbyAlertLine && (
          <div className="bg-[#090D16] border border-amber-500/45 rounded-xl p-3 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 text-xs">
            <span className="font-bold text-amber-300">
              {t(
                `تنبيه اقتراب السعر من [${nearbyAlertLine.label}] @ ${nearbyAlertLine.price}`,
                `Level Proximity Alert: [${nearbyAlertLine.labelEn || nearbyAlertLine.label}] @ ${nearbyAlertLine.price}`
              )}
            </span>
            <button
              type="button"
              onClick={() => onTradeAuditRequest(latestCandle || inspectedCandle)}
              className="px-3 py-1 rounded-lg font-bold bg-amber-400 text-slate-950 hover:bg-amber-300 cursor-pointer whitespace-nowrap"
            >
              {t('تدقيق الصفقة الآن', 'Audit Now')}
            </button>
          </div>
        )}

        {/* Simulator Strip (Live / Bar Replay / Monte-Carlo Scenario) */}
        <PriceSimulatorBar
          asset={asset}
          timeframe={timeframe}
          candles={displayCandles}
          zones={zones}
          simMode={simMode}
          onChangeSimMode={handleChangeSimMode}
          replayCursor={replayCursor}
          onChangeReplayCursor={(idx) => {
            setIsPlayingReplay(false);
            setReplayCursor(idx);
          }}
          isPlayingReplay={isPlayingReplay}
          onTogglePlayReplay={() => setIsPlayingReplay((p) => !p)}
          replaySpeed={replaySpeed}
          onChangeReplaySpeed={setReplaySpeed}
          scenarioType={scenarioType}
          onChangeScenarioType={setScenarioType}
          scenarioSteps={scenarioSteps}
          onChangeScenarioSteps={setScenarioSteps}
          onReseedScenario={() => setScenarioSeed((s) => s + 1)}
          simulationPack={simulationPack}
          verdict={automatedVerdict}
          paperTrade={simPaperTrade}
          paperTradeEval={paperTradeEval}
          onOpenPaperTrade={handleOpenPaperTrade}
          onClosePaperTrade={() => setSimPaperTrade(null)}
        />

        {/* TradingView Hardware-Accelerated Pro Canvas */}
        {activeCandles.length === 0 ? (
          <div className="py-24 text-center text-xs text-slate-400 font-medium border border-slate-800/80 rounded-xl bg-[#090D16]">
            {t(`جاري تحميل شموع ${asset} (${timeframe}) الفورية...`, `Loading live ${asset} (${timeframe}) OHLCV stream...`)}
          </div>
        ) : (
          <TradingViewProCanvas
            asset={asset}
            timeframe={timeframe}
            decimals={decimals}
            candles={activeCandles}
            realCandleCount={realCandleCount}
            simMode={simMode}
            simulationPack={simulationPack}
            simPaperTrade={simPaperTrade}
            verdict={automatedVerdict}
            zones={zones}
            structureMap={structureMap}
            mirrorLines={mirrorLines}
            volumeProfile={volumeProfile}
            momentumSeries={momentumSeries}
            showEma={showEma}
            showTradeLevels={showTradeLevels}
            showZones={showZones}
            showFibonacci={showFibonacci}
            showVolumeProfile={showVolumeProfile}
            showRsi={showRsi}
            showMacd={showMacd}
            showStructureEvents={showStructureEvents}
            showMirrorLines={showMirrorLines}
            showProjectedPaths={showProjectedPaths}
            onSelectCandle={(_c, idx) => setSelectedCandleIdx(idx)}
          />
        )}
      </div>

      {/* 3. Quantitative Geometric & Volatility Diagnostics Row */}
      {geometryStats && (
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3 text-xs">
          <div className="neon-panel rounded-xl p-3.5 space-y-1.5">
            <div className="flex items-center justify-between text-[11px] text-slate-400">
              <span>{t('الارتباط الخطي للاتجاه (R²)', 'Linear Regression R²')}</span>
              <span dir="ltr" className="font-mono font-bold text-cyan-300">
                {geometryStats.rSquaredPct}%
              </span>
            </div>
            <div className="flex items-center justify-between font-bold text-white">
              <span className="inline-flex items-center gap-1.5">
                {geometryStats.slopePerBar >= 0 ? (
                  <TrendingUp className="w-3.5 h-3.5 text-emerald-400" />
                ) : (
                  <TrendingDown className="w-3.5 h-3.5 text-rose-400" />
                )}
                <span>
                  {geometryStats.rSquaredPct >= 55
                    ? geometryStats.slopePerBar >= 0
                      ? t('مسار هندسي صاعد', 'Structured Uptrend')
                      : t('مسار هندسي هابط', 'Structured Downtrend')
                    : t('تذبذب عرضي / دوراني', 'Rotational / Chop')}
                </span>
              </span>
              <span dir="ltr" className="font-mono tabular-nums text-[11px] text-slate-300">
                {geometryStats.slopePerBar >= 0 ? `+${geometryStats.slopePerBar}` : geometryStats.slopePerBar}/bar
              </span>
            </div>
            <p className="text-[11px] text-slate-400">
              {t(
                `الميل الهندسي يعادل ${geometryStats.slopeNormAtr}% من ATR لكل شمعة.`,
                `Slope velocity equals ${geometryStats.slopeNormAtr}% of ATR per bar.`
              )}
            </p>
          </div>

          <div className="neon-panel rounded-xl p-3.5 space-y-1.5">
            <div className="flex items-center justify-between text-[11px] text-slate-400">
              <span>{t('موقع القناة (±2σ Channel)', 'Channel Z-Score (±2σ)')}</span>
              <span
                dir="ltr"
                className={`font-mono font-bold ${
                  Math.abs(geometryStats.zScore) >= 1.6 ? 'text-amber-300' : 'text-cyan-300'
                }`}
              >
                {geometryStats.zScore >= 0 ? `+${geometryStats.zScore}σ` : `${geometryStats.zScore}σ`}
              </span>
            </div>
            <div dir="ltr" className="font-mono tabular-nums font-bold text-white flex items-center justify-between">
              <span className="text-rose-300">+{geometryStats.upper2}</span>
              <span className="text-slate-600">/</span>
              <span className="text-emerald-300">{geometryStats.lower2}</span>
            </div>
            <p className="text-[11px] text-slate-400">
              {geometryStats.zScore >= 1.5
                ? t('الحد العلوي (+1.5σ/+2σ) — احذر مطاردة الشراء.', 'Upper envelope exhaustion — avoid chasing longs.')
                : geometryStats.zScore <= -1.5
                ? t('الحد السفلي (-1.5σ/-2σ) — احذر مطاردة البيع.', 'Lower envelope exhaustion — avoid chasing shorts.')
                : t('داخل النطاق المتوازن للقناة الهندسية.', 'Inside balanced channel equilibrium.')}
            </p>
          </div>

          <div className="neon-panel rounded-xl p-3.5 space-y-1.5">
            <div className="flex items-center justify-between text-[11px] text-slate-400">
              <span>{t('حالة التذبذب السعري', 'Volatility Regime')}</span>
              <span
                dir="ltr"
                className={`font-mono font-bold ${
                  geometryStats.isSevereVolSpike ? 'text-rose-400' : 'text-emerald-400'
                }`}
              >
                {geometryStats.barAtrRatio}× ATR
              </span>
            </div>
            <div className="flex items-center justify-between font-bold text-white">
              <span className="inline-flex items-center gap-1.5">
                {geometryStats.isSevereVolSpike ? (
                  <AlertTriangle className="w-3.5 h-3.5 text-rose-400" />
                ) : (
                  <Activity className="w-3.5 h-3.5 text-emerald-400" />
                )}
                <span>
                  {geometryStats.isSevereVolSpike
                    ? t('تذبذب سعري شديد', 'Severe Expansion')
                    : t('تذبذب طبيعي منضبط', 'Controlled Range')}
                </span>
              </span>
              <span dir="ltr" className="font-mono tabular-nums text-[11px] text-slate-300">
                10-bar: {geometryStats.expansion10Atr}×
              </span>
            </div>
            <p className="text-[11px] text-slate-400">
              {geometryStats.isSevereVolSpike
                ? t('وسّع وقف الخسارة إلى 1.5× ATR أو خفّض اللوت 50%.', 'Widen SL to 1.5× ATR or trim lot size 50%.')
                : t('نطاق الحركة متوافق مع التذبذب المعياري.', 'Bar expansion aligns cleanly with ATR.')}
            </p>
          </div>

          <div className="neon-panel rounded-xl p-3.5 space-y-1.5">
            <div className="flex items-center justify-between text-[11px] text-slate-400">
              <span>{t('خطوط الترند الكسرية', 'Fractal Trendlines')}</span>
              <span className="font-mono text-amber-300 font-bold">
                {geometryStats.resistanceRay?.brokenUp
                  ? 'BOS ↑'
                  : geometryStats.supportRay?.brokenDown
                  ? 'BOS ↓'
                  : t('احترام القناة', 'Intact')}
              </span>
            </div>
            <div dir="ltr" className="font-mono tabular-nums text-[11px] text-slate-200 flex items-center justify-between">
              <span>
                R: <b className="text-rose-300">{geometryStats.resistanceRay?.projectedAtEnd ?? '—'}</b>
              </span>
              <span>
                S: <b className="text-emerald-300">{geometryStats.supportRay?.projectedAtEnd ?? '—'}</b>
              </span>
            </div>
            <p className="text-[11px] text-slate-400">
              {geometryStats.resistanceRay?.brokenUp
                ? t('اختراق صاعد لخط المقاومة الهندسي.', 'Bullish breakout above falling resistance ray.')
                : geometryStats.supportRay?.brokenDown
                ? t('كسر هابط لخط الدعم الهندسي.', 'Bearish breakdown below rising support ray.')
                : t('خطوط الارتكاز الكسرية محترمة حالياً.', 'Fractal support & resistance rays remain intact.')}
            </p>
          </div>
        </div>
      )}

      {/* Optional L3 Gemini Institutional Flow Strip */}
      {showL3Gemini && (
        <div className="neon-panel rounded-xl p-4 space-y-2.5">
          <div className="flex items-center justify-between text-xs">
            <span className="font-bold text-amber-300">
              {t('مؤشر التسارع المؤسسي L3 Gemini Flow', 'L3 Gemini Institutional Momentum')}
            </span>
            <div dir="ltr" className="flex items-center gap-4 font-mono tabular-nums">
              <span className="text-yellow-300 font-bold">Fast: {inspectedCandle?.l3GeminiFast}</span>
              <span className="text-rose-400 font-bold">Slow: {inspectedCandle?.l3GeminiSlow}</span>
            </div>
          </div>
          <div className="h-20 bg-[#090D16] border border-slate-800 rounded-lg relative overflow-hidden px-3">
            <svg className="w-full h-full" preserveAspectRatio="none" viewBox="0 0 100 100">
              <polyline fill="none" stroke="#FACC15" strokeWidth="2.2" points={l3FastPoints} />
              <polyline fill="none" stroke="#FB7185" strokeWidth="2" points={l3SlowPoints} />
            </svg>
          </div>
        </div>
      )}

      {/* Active Candle Audit Strip */}
      {inspectedCandle && (
        <div className="neon-panel rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2.5 flex-wrap">
            <Layers className="w-4 h-4 text-amber-400 shrink-0" />
            <span className="font-bold text-white">
              {t(`الشمعة النشطة (${inspectedCandle.time}):`, `Active Candle (${inspectedCandle.time}):`)}
            </span>
            <span className="text-slate-400">
              {inspectedCandle.isInstitutionalVolume
                ? t('سيولة مؤسساتية قوية مدعومة بحجم فوق المتوسط', 'High institutional volume confirmation')
                : t('حجم تداول اعتيادي — تريث قبل الكسر', 'Normal liquidity bar — await impulse confirmation')}
            </span>
          </div>

          <button
            type="button"
            onClick={() => onTradeAuditRequest(inspectedCandle)}
            className="neon-cta-btn px-4 py-1.5 text-xs rounded-lg cursor-pointer whitespace-nowrap"
          >
            {t('تدقيق الصفقة كمياً', 'Quantitative Trade Audit')}
          </button>
        </div>
      )}

      {/* 4. Detailed Liquidity, Fibonacci, Order Blocks & Stop-Hunts Deck */}
      <LiquidityStructureDeck
        structureMap={structureMap}
        isLoading={candles.length === 0}
        onSelectTimeframe={(tf) => setTimeframe(tf)}
      />
    </div>
  );
};
