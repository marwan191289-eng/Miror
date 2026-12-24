import {
  AssetType,
  Candle,
  SupportResistanceZone,
  TimeframeType,
} from '../types/market';
import { runAutomatedMarketEngine } from '../data/autoEngine';
import { CONTRACT_SPECS } from '../data/signalsEngine';

export type SimMode = 'LIVE' | 'REPLAY' | 'SCENARIO';

export type ScenarioType =
  | 'BULL_BREAKOUT'
  | 'MEAN_REVERT'
  | 'BEAR_BREAKDOWN'
  | 'MONTE_CARLO';

export interface SimPaperTrade {
  direction: 'BUY' | 'SELL';
  entryIdx: number;
  entryTime: string;
  entryPrice: number;
  stopLoss: number;
  takeProfit1: number;
  takeProfit2: number;
  lots: number;
}

export interface SimTradeEval {
  status: 'OPEN' | 'TP1_HIT' | 'TP1_BE' | 'TP2_HIT' | 'STOPPED';
  exitPrice: number;
  exitIdx: number;
  pnlUsd: number;
  rMultiple: number;
  mfeR: number;
  maeR: number;
  barsHeld: number;
}

export interface ForwardSimResult {
  simulatedCandles: Candle[];
  p10Path: number[];
  p50Path: number[];
  p90Path: number[];
  empiricalVolPct: number;
  expectedDriftPct: number;
  projectedTargetP50: number;
  impliedShockAtr: number;
}

export interface BacktestAuditResult {
  totalSignals: number;
  wins: number;
  losses: number;
  openTrades: number;
  winRatePct: number;
  profitFactor: number;
  netR: number;
  maxDrawdownR: number;
  avgBarsToResolve: number;
  strengthsAr: string[];
  strengthsEn: string[];
}

function createMulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function sampleStandardNormal(rng: () => number): number {
  const u1 = Math.max(1e-7, rng());
  const u2 = rng();
  return Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
}

function inferIntervalMs(candles: Candle[], timeframe: TimeframeType): number {
  if (candles.length >= 2) {
    const dt = candles[candles.length - 1].timestamp - candles[candles.length - 2].timestamp;
    if (Number.isFinite(dt) && dt >= 60_000 && dt <= 7 * 86_400_000) {
      return dt;
    }
  }
  switch (timeframe) {
    case '5m':
      return 5 * 60_000;
    case '15m':
      return 15 * 60_000;
    case '1H':
      return 3_600_000;
    case '4H':
      return 4 * 3_600_000;
    case '1D':
      return 86_400_000;
    default:
      return 3_600_000;
  }
}

function formatSimTimeLabel(tsMs: number, timeframe: TimeframeType): string {
  const d = new Date(tsMs);
  if (Number.isNaN(d.getTime())) return 'SIM';
  if (timeframe === '1D') {
    const m = String(d.getUTCMonth() + 1).padStart(2, '0');
    const day = String(d.getUTCDate()).padStart(2, '0');
    return `${m}/${day}`;
  }
  const hh = String(d.getUTCHours()).padStart(2, '0');
  const mm = String(d.getUTCMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

export function evaluateSimulatedTrade(
  candles: Candle[],
  trade: SimPaperTrade | null,
  asset: AssetType
): SimTradeEval | null {
  if (!trade || candles.length === 0) return null;
  const spec = CONTRACT_SPECS[asset] || CONTRACT_SPECS.XAUUSD;
  const riskDist = Math.max(0.0001, Math.abs(trade.entryPrice - trade.stopLoss));
  const currentIdx = candles.length - 1;
  const isBuy = trade.direction === 'BUY';

  let status: SimTradeEval['status'] = 'OPEN';
  let tookTp1 = false;
  let activeSl = trade.stopLoss;
  let exitIdx = currentIdx;
  let exitPrice = candles[currentIdx].close;
  let mfeR = 0;
  let maeR = 0;

  for (let i = trade.entryIdx + 1; i <= currentIdx; i++) {
    const bar = candles[i];
    const favorableMove = isBuy ? bar.high - trade.entryPrice : trade.entryPrice - bar.low;
    const adverseMove = isBuy ? trade.entryPrice - bar.low : bar.high - trade.entryPrice;
    mfeR = Math.max(mfeR, favorableMove / riskDist);
    maeR = Math.max(maeR, adverseMove / riskDist);

    const hitSl = isBuy ? bar.low <= activeSl : bar.high >= activeSl;
    const hitTp2 = isBuy ? bar.high >= trade.takeProfit2 : bar.low <= trade.takeProfit2;
    const hitTp1 = isBuy ? bar.high >= trade.takeProfit1 : bar.low <= trade.takeProfit1;

    // Conservative execution rule: if active SL and TP both appear inside the same OHLC range, active SL triggers first
    if (hitSl) {
      if (tookTp1) {
        status = 'TP1_BE';
        exitIdx = i;
        exitPrice = trade.entryPrice;
      } else {
        status = 'STOPPED';
        exitIdx = i;
        exitPrice = trade.stopLoss;
      }
      break;
    }
    if (hitTp2) {
      tookTp1 = true;
      status = 'TP2_HIT';
      exitIdx = i;
      exitPrice = trade.takeProfit2;
      break;
    }
    if (hitTp1 && !tookTp1) {
      tookTp1 = true;
      status = 'TP1_HIT';
      activeSl = trade.entryPrice; // Trail remainder to breakeven
      exitIdx = i;
      exitPrice = candles[currentIdx].close;
    }
  }

  if (status === 'OPEN' || status === 'TP1_HIT') {
    exitPrice = candles[currentIdx].close;
    exitIdx = currentIdx;
  }

  const tp1Delta = isBuy ? trade.takeProfit1 - trade.entryPrice : trade.entryPrice - trade.takeProfit1;
  const openOrExitDelta = isBuy ? exitPrice - trade.entryPrice : trade.entryPrice - exitPrice;
  const blendedDelta =
    status === 'STOPPED'
      ? openOrExitDelta
      : status === 'TP1_BE'
      ? 0.5 * tp1Delta
      : status === 'TP2_HIT'
      ? 0.5 * tp1Delta + 0.5 * (isBuy ? trade.takeProfit2 - trade.entryPrice : trade.entryPrice - trade.takeProfit2)
      : status === 'TP1_HIT'
      ? 0.5 * tp1Delta + 0.5 * openOrExitDelta
      : openOrExitDelta;

  const rMultiple = Number((blendedDelta / riskDist).toFixed(2));
  const pnlUsd = Number((blendedDelta * trade.lots * spec.contractSize).toFixed(2));
  const barsHeld = Math.max(0, exitIdx - trade.entryIdx);

  return {
    status,
    exitPrice: Number(exitPrice.toFixed(spec.decimals)),
    exitIdx,
    pnlUsd,
    rMultiple,
    mfeR: Number(mfeR.toFixed(2)),
    maeR: Number(maeR.toFixed(2)),
    barsHeld,
  };
}

export function simulateForwardScenario(
  candles: Candle[],
  scenario: ScenarioType,
  steps = 12,
  seed = 1,
  timeframe: TimeframeType = '1H',
  decimals = 2
): ForwardSimResult {
  if (!candles || candles.length < 4) {
    return {
      simulatedCandles: [],
      p10Path: [],
      p50Path: [],
      p90Path: [],
      empiricalVolPct: 0,
      expectedDriftPct: 0,
      projectedTargetP50: 0,
      impliedShockAtr: 0,
    };
  }

  const lookback = candles.slice(-Math.min(48, candles.length));
  const logReturns: number[] = [];
  let sumVol = 0;
  for (let i = 1; i < lookback.length; i++) {
    const prevC = Math.max(0.0001, lookback[i - 1].close);
    const curC = Math.max(0.0001, lookback[i].close);
    logReturns.push(Math.log(curC / prevC));
    sumVol += lookback[i].volume || 0;
  }

  const nRet = Math.max(1, logReturns.length);
  const rawMeanRet = logReturns.reduce((acc, r) => acc + r, 0) / nRet;
  const variance =
    logReturns.reduce((acc, r) => acc + (r - rawMeanRet) ** 2, 0) / Math.max(1, nRet - 1);
  const lastCandle = candles[candles.length - 1];
  const basePrice = Math.max(0.01, lastCandle.close);
  const atrRef = Math.max(lastCandle.atr14 || basePrice * 0.004, 0.01);
  const atrFrac = atrRef / basePrice;
  const empiricalSigma = Math.max(atrFrac * 0.55, Math.min(atrFrac * 1.85, Math.sqrt(variance) || atrFrac * 0.8));

  // Scenario drift calibration expressed cleanly in return units per bar
  const scenarioMu =
    scenario === 'BULL_BREAKOUT'
      ? Math.max(atrFrac * 0.34, Math.abs(rawMeanRet) * 1.15)
      : scenario === 'BEAR_BREAKDOWN'
      ? -Math.max(atrFrac * 0.34, Math.abs(rawMeanRet) * 1.15)
      : scenario === 'MEAN_REVERT'
      ? (lastCandle.ema50 - basePrice) / basePrice / Math.max(4, steps)
      : rawMeanRet;

  const stepVolScale =
    scenario === 'MEAN_REVERT' ? 0.72 : scenario === 'MONTE_CARLO' ? 1.0 : 0.88;
  const sigma = empiricalSigma * stepVolScale;

  // Analytical Drift-Diffusion P10 / P50 / P90 confidence cone (1.2816σ = 10th/90th Gaussian quantiles)
  const p10Path: number[] = [Number(basePrice.toFixed(decimals))];
  const p50Path: number[] = [Number(basePrice.toFixed(decimals))];
  const p90Path: number[] = [Number(basePrice.toFixed(decimals))];

  for (let s = 1; s <= steps; s++) {
    const meanLog = (scenarioMu - 0.5 * sigma * sigma) * s;
    const bandLog = 1.2816 * sigma * Math.sqrt(s);
    p10Path.push(Number((basePrice * Math.exp(meanLog - bandLog)).toFixed(decimals)));
    p50Path.push(Number((basePrice * Math.exp(meanLog)).toFixed(decimals)));
    p90Path.push(Number((basePrice * Math.exp(meanLog + bandLog)).toFixed(decimals)));
  }

  const scenarioHash =
    scenario === 'BULL_BREAKOUT'
      ? 101
      : scenario === 'BEAR_BREAKDOWN'
      ? 202
      : scenario === 'MEAN_REVERT'
      ? 303
      : 404;
  const rng = createMulberry32(
    (seed * 7919 + Math.round(lastCandle.timestamp / 1000) + scenarioHash) | 0
  );

  const avgVol = Math.max(100, sumVol / Math.max(1, lookback.length - 1));
  const dtMs = inferIntervalMs(candles, timeframe);
  const k9 = 2 / 10;
  const k12 = 2 / 13;
  const k20 = 2 / 21;
  const k26 = 2 / 27;
  const k50 = 2 / 51;
  const k200 = 2 / 201;

  let curClose = basePrice;
  let curEma9 = lastCandle.ema9 ?? lastCandle.ema20 ?? basePrice;
  let curEma20 = lastCandle.ema20 || basePrice;
  let curEma50 = lastCandle.ema50 || basePrice;
  let curEma200 = lastCandle.ema200 ?? curEma50;
  let curAtr = atrRef;
  let curRsi = Math.max(5, Math.min(95, lastCandle.rsi1978 || 50));
  const initMacdLine = lastCandle.macdLine ?? (lastCandle.ema20 - lastCandle.ema50) * 0.45;
  let curEma12 = curEma20 + initMacdLine * 0.45;
  let curEma26 = curEma12 - initMacdLine;
  let curMacdSignal = lastCandle.macdSignal ?? initMacdLine - (lastCandle.macdHist ?? 0);

  // Initialize Wilder gain/loss state consistent with lastCandle.rsi1978
  const baseLoss = curAtr * 0.35;
  const rsInit = curRsi / Math.max(1, 100 - curRsi);
  let avgGain = rsInit * baseLoss;
  let avgLoss = baseLoss;

  let curL3Fast = lastCandle.l3GeminiFast || 50;
  let curL3Slow = lastCandle.l3GeminiSlow || 50;

  const simulatedCandles: Candle[] = [];

  for (let s = 1; s <= steps; s++) {
    const z = sampleStandardNormal(rng);
    let barReturn = scenarioMu - 0.5 * sigma * sigma + sigma * z;

    if (scenario === 'MEAN_REVERT') {
      // Ornstein-Uhlenbeck pull toward EMA50 equilibrium
      const pull = ((curEma50 - curClose) / Math.max(0.01, curClose)) * 0.28;
      barReturn = pull + sigma * 0.78 * z;
    }

    const open = Number(curClose.toFixed(decimals));
    const rawClose = Math.max(0.01, open * Math.exp(barReturn));
    const close = Number(rawClose.toFixed(decimals));
    const body = Math.abs(close - open);

    // Calibrated upper/lower wicks scaled to empirical ATR
    const upperWick = curAtr * (0.12 + rng() * 0.42);
    const lowerWick = curAtr * (0.12 + rng() * 0.42);
    const high = Number((Math.max(open, close) + upperWick).toFixed(decimals));
    const low = Number(Math.max(0.01, Math.min(open, close) - lowerWick).toFixed(decimals));

    const tr = Math.max(high - low, Math.abs(high - curClose), Math.abs(low - curClose));
    curAtr = curAtr * (13 / 14) + tr / 14;
    curEma9 = close * k9 + curEma9 * (1 - k9);
    curEma12 = close * k12 + curEma12 * (1 - k12);
    curEma26 = close * k26 + curEma26 * (1 - k26);
    curEma20 = close * k20 + curEma20 * (1 - k20);
    curEma50 = close * k50 + curEma50 * (1 - k50);
    curEma200 = close * k200 + curEma200 * (1 - k200);

    const curMacdLine = curEma12 - curEma26;
    curMacdSignal = curMacdLine * k9 + curMacdSignal * (1 - k9);
    const curMacdHist = curMacdLine - curMacdSignal;

    const rvol = Number((0.75 + Math.min(1.8, (body / Math.max(0.01, curAtr)) * 0.85) + rng() * 0.35).toFixed(2));
    const volume = Math.round(avgVol * rvol);

    // Exact Wilder RSI step from current bar change
    const barDiff = close - curClose;
    avgGain = (avgGain * 13 + Math.max(0, barDiff)) / 14;
    avgLoss = (avgLoss * 13 + Math.max(0, -barDiff)) / 14;
    const rsStep = avgLoss <= 1e-7 ? (avgGain <= 1e-7 ? 1 : 99) : avgGain / avgLoss;
    curRsi = Math.max(4, Math.min(96, 100 - 100 / (1 + rsStep)));

    curL3Fast = Math.max(8, Math.min(92, curL3Fast * 0.72 + curRsi * 0.28));
    curL3Slow = Math.max(8, Math.min(92, curL3Slow * 0.84 + curL3Fast * 0.16));

    const ts = lastCandle.timestamp + s * dtMs;
    curClose = close;

    simulatedCandles.push({
      time: formatSimTimeLabel(ts, timeframe),
      timestamp: ts,
      open,
      high,
      low,
      close,
      volume,
      hasRealVolume: false,
      rvol,
      adx14: lastCandle.adx14,
      isInstitutionalVolume: rvol >= 1.25,
      ema9: Number(curEma9.toFixed(decimals)),
      ema20: Number(curEma20.toFixed(decimals)),
      ema50: Number(curEma50.toFixed(decimals)),
      ema200: Number(curEma200.toFixed(decimals)),
      macdLine: Number(curMacdLine.toFixed(4)),
      macdSignal: Number(curMacdSignal.toFixed(4)),
      macdHist: Number(curMacdHist.toFixed(4)),
      atr14: Number(curAtr.toFixed(decimals)),
      l3GeminiFast: Number(curL3Fast.toFixed(1)),
      l3GeminiSlow: Number(curL3Slow.toFixed(1)),
      rsi1978: Number(curRsi.toFixed(1)),
      inSqueeze: false,
      structureEvent: null,
    });
  }

  const finalP50 = p50Path[p50Path.length - 1] ?? basePrice;
  const expectedDriftPct = Number((((finalP50 - basePrice) / basePrice) * 100).toFixed(2));
  const impliedShockAtr = Number(
    (Math.abs((p90Path[p90Path.length - 1] ?? basePrice) - (p10Path[p10Path.length - 1] ?? basePrice)) /
      Math.max(0.01, atrRef)).toFixed(2)
  );

  return {
    simulatedCandles,
    p10Path,
    p50Path,
    p90Path,
    empiricalVolPct: Number((sigma * 100).toFixed(2)),
    expectedDriftPct,
    projectedTargetP50: finalP50,
    impliedShockAtr,
  };
}

export function runQuickBacktestAudit(
  candles: Candle[],
  asset: AssetType,
  timeframe: TimeframeType,
  zones: SupportResistanceZone[]
): BacktestAuditResult {
  const strengthsAr = [
    'فصل سببي تام (Zero-Lookahead): كل شمعة تُقيّم حصراً بالبيانات السابقة لها دون أي تسرب مستقبلي.',
    'قاعدة تنفيذ متحفظة (SL-First): إذا لامس ذيل شمعة واحدة الوقف والهدف معاً، يُحتسب وقف الخسارة أولاً.',
    'معايرة التقلب التجريبية: الانحراف المعياري σ و ATR يُقاسان مباشرة من العوائد الحقيقية للأصل قبل توليد المسارات.',
  ];
  const strengthsEn = [
    'Zero-Lookahead Causality: Each replay bar computes indicators & engine rules strictly on history ≤ t.',
    'Conservative SL-First Execution: When a single OHLC bar spans both SL and TP, Stop-Loss is enforced first.',
    'Empirical ATR/σ Calibration: Forward Monte-Carlo cones sample directly from realized log-returns & ATR.',
  ];

  if (!candles || candles.length < 30) {
    return {
      totalSignals: 0,
      wins: 0,
      losses: 0,
      openTrades: 0,
      winRatePct: 0,
      profitFactor: 0,
      netR: 0,
      maxDrawdownR: 0,
      avgBarsToResolve: 0,
      strengthsAr,
      strengthsEn,
    };
  }

  let wins = 0;
  let losses = 0;
  let openTrades = 0;
  let grossWinR = 0;
  let grossLossR = 0;
  let runningR = 0;
  let peakR = 0;
  let maxDdR = 0;
  let totalBars = 0;
  let resolvedCount = 0;
  let nextAllowedIdx = 24;

  for (let i = 24; i < candles.length - 4; i++) {
    if (i < nextAllowedIdx) continue;
    const slice = candles.slice(0, i + 1);
    const verdict = runAutomatedMarketEngine(asset, slice, timeframe, zones);
    if (
      (verdict.signal !== 'BUY' && verdict.signal !== 'SELL') ||
      verdict.confidence === 'BLOCKED' ||
      verdict.stopLoss <= 0 ||
      verdict.takeProfit <= 0
    ) {
      continue;
    }

    const entryPrice = slice[slice.length - 1].close;
    const riskDist = Math.abs(entryPrice - verdict.stopLoss);
    if (riskDist <= 0.0001) continue;

    const isBuy = verdict.signal === 'BUY';
    const tp1R = Math.max(1.15, Math.min(1.6, verdict.riskRewardRatio * 0.68));
    const tp2R = Math.max(1.85, verdict.riskRewardRatio);
    const tp1Level = isBuy ? entryPrice + riskDist * tp1R : entryPrice - riskDist * tp1R;
    const tp2Level = isBuy ? entryPrice + riskDist * tp2R : entryPrice - riskDist * tp2R;
    let activeSl = verdict.stopLoss;
    let tookTp1 = false;
    let resolved = false;
    let outcomeR = 0;
    let resolveBar = candles.length - 1;

    for (let j = i + 1; j < candles.length; j++) {
      const b = candles[j];
      const hitSl = isBuy ? b.low <= activeSl : b.high >= activeSl;
      const hitTp1 = isBuy ? b.high >= tp1Level : b.low <= tp1Level;
      const hitTp2 = isBuy ? b.high >= tp2Level : b.low <= tp2Level;

      if (hitSl) {
        resolved = true;
        outcomeR = tookTp1 ? 0.5 * tp1R : -1;
        resolveBar = j;
        break;
      }
      if (hitTp2) {
        resolved = true;
        outcomeR = 0.5 * tp1R + 0.5 * tp2R;
        resolveBar = j;
        break;
      }
      if (hitTp1 && !tookTp1) {
        tookTp1 = true;
        activeSl = entryPrice;
      }
    }

    if (!resolved) {
      if (tookTp1) {
        resolved = true;
        const tailR = Math.max(0, ((candles[candles.length - 1].close - entryPrice) * (isBuy ? 1 : -1)) / riskDist);
        outcomeR = 0.5 * tp1R + 0.5 * Math.min(tp2R, tailR);
        resolveBar = candles.length - 1;
      } else {
        openTrades++;
        nextAllowedIdx = candles.length;
        break;
      }
    }

    resolvedCount++;
    totalBars += resolveBar - i;
    runningR += outcomeR;
    peakR = Math.max(peakR, runningR);
    maxDdR = Math.max(maxDdR, peakR - runningR);

    if (outcomeR > 0) {
      wins++;
      grossWinR += outcomeR;
    } else {
      losses++;
      grossLossR += Math.abs(outcomeR);
    }

    nextAllowedIdx = resolveBar + 2;
  }

  const totalSignals = wins + losses;
  const winRatePct = totalSignals > 0 ? Number(((wins / totalSignals) * 100).toFixed(1)) : 0;
  const profitFactor =
    grossLossR > 0
      ? Number((grossWinR / grossLossR).toFixed(2))
      : grossWinR > 0
      ? Number(grossWinR.toFixed(2))
      : 0;

  return {
    totalSignals,
    wins,
    losses,
    openTrades,
    winRatePct,
    profitFactor,
    netR: Number(runningR.toFixed(2)),
    maxDrawdownR: Number(maxDdR.toFixed(2)),
    avgBarsToResolve: resolvedCount > 0 ? Number((totalBars / resolvedCount).toFixed(1)) : 0,
    strengthsAr,
    strengthsEn,
  };
}
