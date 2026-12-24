import {
  AssetType,
  AutomatedVerdict,
  Candle,
  ExecutableSignal,
  InstrumentTrendSummary,
  LiveMacroResponse,
  PositionCalculation,
  SupportResistanceZone,
  TimeframeType,
} from '../types/market';
import { CONTRACT_SPECS, calculateDetailedPositionSize } from './signalsEngine';

export interface LiveDecisionContext {
  instrument?: InstrumentTrendSummary;
  macro?: LiveMacroResponse | null;
  matchedSignal?: ExecutableSignal | null;
}

function detectLocalRsiDivergence(candles: Candle[]): 'BULLISH' | 'BEARISH' | 'NONE' {
  if (candles.length < 18) return 'NONE';
  const start = Math.max(2, candles.length - 28);
  const highs: { price: number; rsi: number }[] = [];
  const lows: { price: number; rsi: number }[] = [];
  for (let i = start; i < candles.length - 1; i++) {
    if (
      candles[i].high >= candles[i - 1].high &&
      candles[i].high >= candles[i - 2].high &&
      candles[i].high > candles[i + 1].high
    ) {
      highs.push({ price: candles[i].high, rsi: candles[i].rsi1978 });
    }
    if (
      candles[i].low <= candles[i - 1].low &&
      candles[i].low <= candles[i - 2].low &&
      candles[i].low < candles[i + 1].low
    ) {
      lows.push({ price: candles[i].low, rsi: candles[i].rsi1978 });
    }
  }
  if (lows.length >= 2) {
    const a = lows[lows.length - 2];
    const b = lows[lows.length - 1];
    if (b.price < a.price && b.rsi > a.rsi + 2.5 && b.rsi < 48) return 'BULLISH';
  }
  if (highs.length >= 2) {
    const a = highs[highs.length - 2];
    const b = highs[highs.length - 1];
    if (b.price > a.price && b.rsi < a.rsi - 2.5 && b.rsi > 52) return 'BEARISH';
  }
  return 'NONE';
}

function detectCandleRejection(candles: Candle[], atrVal: number): string | null {
  if (candles.length < 3 || atrVal <= 0) return null;
  const c = candles[candles.length - 2];
  const prev = candles[candles.length - 3];
  const body = Math.abs(c.close - c.open);
  const prevBody = Math.abs(prev.close - prev.open);
  const upWick = c.high - Math.max(c.open, c.close);
  const lowWick = Math.min(c.open, c.close) - c.low;

  if (prev.close < prev.open && c.close > c.open && c.close >= prev.open && body > prevBody) {
    return 'Bullish Engulfing';
  }
  if (prev.close > prev.open && c.close < c.open && c.close <= prev.open && body > prevBody) {
    return 'Bearish Engulfing';
  }
  if (lowWick >= Math.max(body * 1.8, atrVal * 0.45) && upWick <= Math.max(body * 0.6, atrVal * 0.25)) {
    return 'Bullish Pin Bar';
  }
  if (upWick >= Math.max(body * 1.8, atrVal * 0.45) && lowWick <= Math.max(body * 0.6, atrVal * 0.25)) {
    return 'Bearish Pin Bar';
  }
  return null;
}

export function runAutomatedMarketEngine(
  asset: AssetType,
  candles: Candle[],
  timeframe: TimeframeType,
  zones: SupportResistanceZone[],
  liveContext?: LiveDecisionContext
): AutomatedVerdict {
  if (candles.length === 0) {
    return {
      signal: 'NO_TRADE',
      signalTitleAr: 'جاري قراءة بيانات السوق الفورية...',
      signalTitleEn: 'Synchronizing Live Market Stream...',
      confidence: 'BLOCKED',
      confidencePct: 0,
      score: 0,
      totalLayers: 7,
      reasonSummaryAr: 'يرجى الانتظار لحين اكتمال تحميل الشموع الفورية.',
      reasonSummaryEn: 'Waiting for real-time OHLCV bars to initialize.',
      entryPrice: 0,
      stopLoss: 0,
      takeProfit: 0,
      riskRewardRatio: 0,
      timeframe,
      layersDetail: [],
    };
  }

  const decimals = CONTRACT_SPECS[asset]?.decimals ?? 2;
  const latest = candles[candles.length - 1];
  const prev = candles.length > 1 ? candles[candles.length - 2] : latest;
  const prev2 = candles.length > 3 ? candles[candles.length - 4] : prev;
  const minAtrFloor =
    asset === 'BTCUSD' ? 45 : asset === 'ETHUSD' ? 3.5 : asset === 'XAUUSD' ? 1.5 : 0.12;
  const atrVal = Math.max(minAtrFloor, latest.atr14);
  const adxVal = latest.adx14 ?? liveContext?.instrument?.adx14 ?? 20;
  const impulseAtr = (latest.close - prev2.close) / atrVal;

  // Use server-warmed EMA9 when available so fast-reversal & trend layers match backend telemetry 1:1
  let fastEma9: number;
  if (latest.ema9 !== undefined && Number.isFinite(latest.ema9)) {
    fastEma9 = latest.ema9;
  } else {
    fastEma9 = candles[0].close;
    const k9 = 2 / (9 + 1);
    for (let i = 1; i < candles.length; i++) {
      fastEma9 = candles[i].close * k9 + fastEma9 * (1 - k9);
    }
  }
  const latestMacd = latest.macdHist ?? liveContext?.instrument?.macdHist ?? 0;
  const prevMacd = prev.macdHist ?? latestMacd;
  const prevBar2 = candles.length > 2 ? candles[candles.length - 3] : prev;
  const prev2Macd = prevBar2.macdHist ?? prevMacd;
  const macdRising = latestMacd > prevMacd;
  const macdRising2 = latestMacd > prevMacd && prevMacd > prev2Macd;
  const macdFalling = latestMacd < prevMacd;
  const macdFalling2 = latestMacd < prevMacd && prevMacd < prev2Macd;
  const rsiVal = latest.rsi1978 ?? 50;

  // 1. Layer 1: Trend (EMA9 Fast + EMA 20/50 Slope + Zero-Lag Reversal Detection + EMA 200 Context)
  const emaSlope20 = latest.ema20 - prev.ema20;
  const isAboveEma20 = latest.close >= latest.ema20;
  const isEmaBullish = latest.ema20 >= latest.ema50;
  const ema200Val = latest.ema200 ?? liveContext?.instrument?.ema200;

  const fastBullReversal =
    latest.close > fastEma9 &&
    ((impulseAtr >= 0.55 && (macdRising || rsiVal >= 45)) ||
      (macdRising2 && latest.close > prev.high && impulseAtr >= 0.38));
  const fastBearReversal =
    latest.close < fastEma9 &&
    ((impulseAtr <= -0.55 && (macdFalling || rsiVal <= 55)) ||
      (macdFalling2 && latest.close < prev.low && impulseAtr <= -0.38));

  const bullStalling =
    latest.close < fastEma9 && (macdFalling2 || impulseAtr <= -0.45 || (rsiVal >= 72 && macdFalling));
  const bearStalling =
    latest.close > fastEma9 && (macdRising2 || impulseAtr >= 0.45 || (rsiVal <= 28 && macdRising));

  const trendDirection =
    fastBearReversal && (isEmaBullish || isAboveEma20)
      ? 'BEARISH'
      : fastBullReversal && (!isEmaBullish || !isAboveEma20)
      ? 'BULLISH'
      : isAboveEma20 && isEmaBullish && !bullStalling
      ? 'BULLISH'
      : !isAboveEma20 && !isEmaBullish && !bearStalling
      ? 'BEARISH'
      : impulseAtr >= 0.65 && latest.close > fastEma9
      ? 'BULLISH'
      : impulseAtr <= -0.65 && latest.close < fastEma9
      ? 'BEARISH'
      : emaSlope20 > 0 && latest.close > latest.ema50 && !bullStalling
      ? 'BULLISH'
      : emaSlope20 < 0 && latest.close < latest.ema50 && !bearStalling
      ? 'BEARISH'
      : 'MIXED';

  const layer1Passed = trendDirection !== 'MIXED';
  const ema200NoteAr = ema200Val
    ? ` (${latest.close >= ema200Val ? 'فوق' : 'تحت'} EMA200 ${ema200Val.toFixed(decimals)})`
    : '';
  const ema200NoteEn = ema200Val
    ? ` (${latest.close >= ema200Val ? 'Above' : 'Below'} EMA200 ${ema200Val.toFixed(decimals)})`
    : '';

  const layer1ReasonAr = layer1Passed
    ? trendDirection === 'BULLISH'
      ? `السعر (${latest.close}) في مسار صاعد${fastBullReversal || impulseAtr >= 0.65 ? ' (اختراق/انعكاس زخم سريع فوق EMA9)' : ' أعلى EMA 20/50'}${ema200NoteAr}.`
      : `السعر (${latest.close}) في مسار هابط${fastBearReversal || impulseAtr <= -0.65 ? ' (كسر/انعكاس زخم سريع تحت EMA9)' : ' أسفل EMA 20/50'}${ema200NoteAr}.`
    : bullStalling || bearStalling
    ? `السعر في مرحلة انتقال زخم/ارتداد معاكسة للاتجاه القديم حول EMA9 (${fastEma9.toFixed(2)}).`
    : `تداخل سعري حول متوسطات EMA 20/50 — السوق في منطقة تذبذب بدون اتجاه حاسم.`;
  const layer1ReasonEn = layer1Passed
    ? trendDirection === 'BULLISH'
      ? `Price (${latest.close}) confirms bullish structure${fastBullReversal || impulseAtr >= 0.65 ? ' (fast >EMA9 reversal/impulse)' : ' above EMA 20/50'}${ema200NoteEn}.`
      : `Price (${latest.close}) confirms bearish structure${fastBearReversal || impulseAtr <= -0.65 ? ' (fast <EMA9 breakdown/reversal)' : ' below EMA 20/50'}${ema200NoteEn}.`
    : bullStalling || bearStalling
    ? `Momentum transition around EMA9 (${fastEma9.toFixed(2)}) diverging from lagging slow EMAs.`
    : `Choppy price action straddling EMA 20/50 — directional trend is unconfirmed.`;

  // 2. Layer 2: Momentum (Real RSI Exhaustion + 2-bar MACD Slope + L3 Money Flow + RSI Divergence)
  const rawDirection: 'BUY' | 'SELL' =
    trendDirection === 'BEARISH'
      ? 'SELL'
      : trendDirection === 'BULLISH'
      ? 'BUY'
      : fastBullReversal || macdRising2
      ? 'BUY'
      : fastBearReversal || macdFalling2
      ? 'SELL'
      : (liveContext?.instrument?.forecast?.netQuantScore ?? 0) < 0
      ? 'SELL'
      : 'BUY';

  const rsiDiv = detectLocalRsiDivergence(candles);
  const opposingDivergence =
    (rawDirection === 'BUY' && rsiDiv === 'BEARISH') ||
    (rawDirection === 'SELL' && rsiDiv === 'BULLISH');

  const isStrongRun = adxVal >= 22 && !opposingDivergence;
  const upperL3Cap = isStrongRun ? 88 : 80;
  const lowerL3Floor = isStrongRun ? 12 : 20;
  const isNotOverbought = latest.l3GeminiFast < upperL3Cap && latest.l3GeminiSlow < upperL3Cap;
  const isNotOversold = latest.l3GeminiFast > lowerL3Floor && latest.l3GeminiSlow > lowerL3Floor;

  // Guard against shorting extreme oversold RSI bounces or buying overbought fades
  const rsiExhausted =
    (rawDirection === 'SELL' &&
      ((rsiVal <= 23.0 && adxVal < 27) ||
        (rsiVal <= 25.5 && adxVal < 24) ||
        (rsiVal <= 28.5 && (macdRising || latest.close > fastEma9)))) ||
    (rawDirection === 'BUY' &&
      ((rsiVal >= 77.0 && adxVal < 27) ||
        (rsiVal >= 74.5 && adxVal < 24) ||
        (rsiVal >= 71.5 && (macdFalling || latest.close < fastEma9))));

  const momentumSafe = (rawDirection === 'BUY' ? isNotOverbought : isNotOversold) && !rsiExhausted;
  const macdAgrees =
    rawDirection === 'BUY'
      ? (!macdFalling2 && (latestMacd >= 0 || macdRising))
      : (!macdRising2 && (latestMacd <= 0 || macdFalling));
  const isGeminiCrossAligned =
    macdAgrees &&
    (rawDirection === 'BUY'
      ? latest.l3GeminiFast >= latest.l3GeminiSlow - 2.5 || macdRising
      : latest.l3GeminiFast <= latest.l3GeminiSlow + 2.5 || macdFalling);

  const layer2Passed = momentumSafe && isGeminiCrossAligned && !opposingDivergence;
  const layer2ReasonAr = opposingDivergence
    ? `تحذير دايفرجنس RSI معاكس (${rsiDiv === 'BEARISH' ? 'سلبي' : 'إيجابي'}) — خطر انعكاس وشيك.`
    : rsiExhausted
    ? rawDirection === 'BUY'
      ? `تشبع شرائي على RSI (${rsiVal.toFixed(1)}) مع تباطؤ الزخم — يُمنع ملاحقة القمة.`
      : `تشبع بيعي حاد على RSI (${rsiVal.toFixed(1)}) وبداية ارتداد MACD — يُمنع البيع في القاع.`
    : !momentumSafe
    ? rawDirection === 'BUY'
      ? `تحذير تشبع شرائي: مؤشر L3 Gemini فوق 80 (${latest.l3GeminiFast}) — يُمنع ملاحقة القمم.`
      : `تحذير تشبع بيعي حاد: مؤشر L3 Gemini عند (${latest.l3GeminiFast}) — خطر ارتداد وشيك.`
    : isGeminiCrossAligned
    ? `الزخم متوافق (RSI ${rsiVal.toFixed(1)} · MACD ${latestMacd.toFixed(2)} ${macdRising ? '▲' : '▼'} · L3 ${latest.l3GeminiFast}/${latest.l3GeminiSlow}).`
    : `اتجاه الزخم غير مكتمل بعد (MACD ${macdRising ? 'صاعد' : 'هابط'} · L3 ${latest.l3GeminiFast}/${latest.l3GeminiSlow}).`;

  const layer2ReasonEn = opposingDivergence
    ? `Opposing ${rsiDiv} RSI Divergence detected — heightened reversal risk.`
    : rsiExhausted
    ? rawDirection === 'BUY'
      ? `Overbought Exhaustion: RSI at ${rsiVal.toFixed(1)} with fading slope — buying tops prohibited.`
      : `Oversold Exhaustion: RSI stretched at ${rsiVal.toFixed(1)} & curling up — avoid shorting bottoms.`
    : !momentumSafe
    ? rawDirection === 'BUY'
      ? `Overbought Exhaustion: L3 Gemini above 80 (${latest.l3GeminiFast}) — buying tops is prohibited.`
      : `Oversold Exhaustion: L3 Gemini reached (${latest.l3GeminiFast}) — elevated snapback risk.`
    : isGeminiCrossAligned
    ? `Momentum aligned cleanly (RSI ${rsiVal.toFixed(1)} · MACD ${latestMacd.toFixed(2)} ${macdRising ? '▲' : '▼'} · L3 ${latest.l3GeminiFast}/${latest.l3GeminiSlow}).`
    : `Awaiting clean MACD slope + L3 Flow confirmation (MACD ${macdRising ? 'rising' : 'falling'}).`;

  // 3. Layer 3: Volume (Corrected Closed-Bar RVOL / Range Velocity — ignores 0-vol live ticks)
  const closedRealVols = candles
    .slice(Math.max(0, candles.length - 21), candles.length - 1)
    .map((c) => c.volume)
    .filter((v) => v > 0);
  const avgRealVol =
    closedRealVols.length > 0
      ? closedRealVols.reduce((a, b) => a + b, 0) / closedRealVols.length
      : 0;

  const liveRangeRatio = Number(
    Math.min(3.2, Math.max(0.35, (latest.high - latest.low) / atrVal)).toFixed(2)
  );
  const computedRvol =
    latest.rvol !== undefined && latest.rvol > 0.25
      ? latest.rvol
      : latest.volume > 0 && avgRealVol > 0
      ? Number((latest.volume / avgRealVol).toFixed(2))
      : prev.volume > 0 && avgRealVol > 0
      ? Number(((prev.volume / avgRealVol) * 0.7 + liveRangeRatio * 0.3).toFixed(2))
      : liveRangeRatio;

  const rvol = computedRvol;
  const hasStrongVolume = rvol >= 0.9 || latest.isInstitutionalVolume;
  const layer3Passed = hasStrongVolume;
  const volLabel = latest.volume > 0 ? latest.volume.toLocaleString() : prev.volume.toLocaleString();

  const layer3ReasonAr = layer3Passed
    ? `سيولة مؤسساتية نشطة (RVOL ${rvol.toFixed(2)}x${latest.volume > 0 ? ` · حجم ${volLabel}` : ''}) تدعم استمرارية الحركة.`
    : `سيولة ضعيفة دون المتوسط (RVOL ${rvol.toFixed(2)}x) — خطر انحصار السعر في نطاق ضيق.`;
  const layer3ReasonEn = layer3Passed
    ? `Institutional participation confirmed (RVOL ${rvol.toFixed(2)}x${latest.volume > 0 ? ` · Vol ${volLabel}` : ''}).`
    : `Sub-par volume velocity (RVOL ${rvol.toFixed(2)}x) — elevated risk of range chop.`;

  // 4. Layer 4: Volatility & Structural SL / Target Calculation (Min R:R >= 1.50)
  const isNewsBlackout = liveContext?.macro?.tradingWindowStatus === 'BLACKOUT';

  const matchingStructuralZone = zones.find((z) =>
    rawDirection === 'BUY'
      ? z.type === 'SUPPORT' && z.priceHigh <= latest.close + atrVal * 0.45 && latest.close - z.priceLow <= atrVal * 1.9
      : z.type === 'RESISTANCE' && z.priceLow >= latest.close - atrVal * 0.45 && z.priceHigh - latest.close <= atrVal * 1.9
  );

  const entryPrice = Number(latest.close.toFixed(decimals));
  const rawSl = matchingStructuralZone
    ? rawDirection === 'BUY'
      ? Math.min(entryPrice - atrVal * 0.9, matchingStructuralZone.priceLow - atrVal * 0.22)
      : Math.max(entryPrice + atrVal * 0.9, matchingStructuralZone.priceHigh + atrVal * 0.22)
    : rawDirection === 'BUY'
    ? entryPrice - atrVal * 1.08
    : entryPrice + atrVal * 1.08;

  const stopLoss = Number(rawSl.toFixed(decimals));
  const minRiskDistFloor =
    asset === 'BTCUSD' ? 15 : asset === 'ETHUSD' ? 1.2 : asset === 'XAUUSD' ? 0.5 : 0.05;
  const riskDist = Math.max(minRiskDistFloor, Math.abs(entryPrice - stopLoss));

  // Snap TP dynamically to structural target or opposing unbroken zone ahead
  const opposingTargets = zones
    .filter((z) =>
      rawDirection === 'BUY'
        ? z.type === 'RESISTANCE' && z.priceLow > entryPrice + riskDist * 1.35
        : z.type === 'SUPPORT' && z.priceHigh < entryPrice - riskDist * 1.35
    )
    .map((z) => (rawDirection === 'BUY' ? z.priceLow : z.priceHigh))
    .sort((a, b) => (rawDirection === 'BUY' ? a - b : b - a));

  const forecastTarget = liveContext?.instrument?.forecast?.target2;
  const candidateTp =
    opposingTargets[0] ??
    (forecastTarget &&
    ((rawDirection === 'BUY' && forecastTarget > entryPrice + riskDist * 1.45) ||
      (rawDirection === 'SELL' && forecastTarget < entryPrice - riskDist * 1.45))
      ? forecastTarget
      : rawDirection === 'BUY'
      ? entryPrice + riskDist * 2.15
      : entryPrice - riskDist * 2.15);

  const takeProfit = Number(candidateTp.toFixed(decimals));
  const rrRatio = Number((Math.abs(takeProfit - entryPrice) / riskDist).toFixed(2));
  const layer4Passed = atrVal > 0 && !isNewsBlackout && rrRatio >= 1.45;

  const layer4ReasonAr = isNewsBlackout
    ? `حظر سيولة لحظي: صدور خبر اقتصادي من الفئة الأولى خلال نافذة الحظر — التذبذب متطرف.`
    : rrRatio < 1.45
    ? `عائد المخاطرة (1:${rrRatio}) أقل من الحد الأدنى (1:1.45) لقرب العائق السعري.`
    : `تم تسعير الوقف (${stopLoss}) والهدف الهيكلي (${takeProfit}) ديناميكياً عبر ATR (${atrVal}) بعائد 1:${rrRatio}.`;
  const layer4ReasonEn = isNewsBlackout
    ? `News Blackout Guard Active: Tier-1 macro print within blackout window.`
    : rrRatio < 1.45
    ? `Risk/Reward (1:${rrRatio}) falls below minimum 1:1.45 institutional floor.`
    : `SL (${stopLoss}) & Structural TP (${takeProfit}) calibrated via ATR (${atrVal}) at 1:${rrRatio} R:R.`;

  // 5. Layer 5: TTM Squeeze / ADX Expansion
  const layer5Passed = latest.inSqueeze || prev.inSqueeze || adxVal >= 19 || Math.abs(impulseAtr) >= 0.85;
  const layer5ReasonAr =
    latest.inSqueeze || prev.inSqueeze
      ? `انضغاط TTM Squeeze مكتشف (البولنجر داخل كيلتنر) — تجميع سيولة يسبق التوسع السعري.`
      : layer5Passed
      ? `زخم اتجاهي متوسع نشط (ADX ${adxVal.toFixed(1)}).`
      : `تذبذب منخفض بدون اتجاه قوي (ADX ${adxVal.toFixed(1)}).`;
  const layer5ReasonEn =
    latest.inSqueeze || prev.inSqueeze
      ? `TTM Squeeze active (BB inside Keltner) — volatility compression preceding expansion.`
      : layer5Passed
      ? `Active directional expansion phase (ADX ${adxVal.toFixed(1)}).`
      : `Low-ADX consolidation without squeeze compression (ADX ${adxVal.toFixed(1)}).`;

  // 6. Layer 6: Multi-Timeframe Structural Alignment (with fast V-reversal breakout override)
  const htfSlope = candles.length >= 12 ? latest.ema50 - candles[candles.length - 12].ema50 : emaSlope20;
  const localHtfAgrees = rawDirection === 'BUY' ? htfSlope >= -atrVal * 0.08 : htfSlope <= atrVal * 0.08;
  const macro1H = liveContext?.instrument?.trends?.['1H']?.bias;
  const macro4H = liveContext?.instrument?.trends?.['4H']?.bias;
  const macro1D = liveContext?.instrument?.trends?.['1D']?.bias;
  const opposingBias = rawDirection === 'BUY' ? 'BEARISH' : 'BULLISH';
  const expectedBias = rawDirection === 'BUY' ? 'BULLISH' : 'BEARISH';
  const fastReversalBreakout =
    (timeframe === '5m' || timeframe === '15m' || timeframe === '1H') &&
    (Math.abs(impulseAtr) >= 0.72 ||
      (rawDirection === 'BUY' && fastBullReversal) ||
      (rawDirection === 'SELL' && fastBearReversal)) &&
    (rvol >= 1.0 || Boolean(latest.structureEvent) || macdRising2 || macdFalling2);

  const globalMtfAgrees =
    fastReversalBreakout ||
    timeframe === '5m' ||
    timeframe === '15m' ||
    (macro4H && macro1D
      ? (macro4H === expectedBias || macro1D === expectedBias || macro1H === expectedBias) &&
        macro4H !== opposingBias
      : localHtfAgrees);

  const layer6Passed = layer1Passed && (localHtfAgrees || fastReversalBreakout || timeframe === '5m') && globalMtfAgrees;
  const layer6ReasonAr = layer6Passed
    ? fastReversalBreakout
      ? `اختراق انعكاس سريع CHoCH على ${timeframe} مع زخم مؤسساتي متدفق (${rvol.toFixed(2)}×).`
      : `توافق فريم ${timeframe} مع الهيكل الأوسع${macro4H ? ` (4H: ${macro4H} · 1D: ${macro1D})` : ' (EMA 50)'}.`
    : `تباين بين الحركة اللحظية على ${timeframe} والهيكل الأكبر${macro4H ? ` (4H: ${macro4H} · 1D: ${macro1D})` : ''} — يفضل انتظار التوافق.`;
  const layer6ReasonEn = layer6Passed
    ? fastReversalBreakout
      ? `High-velocity ${timeframe} CHoCH breakout backed by live volume (${rvol.toFixed(2)}×).`
      : `${timeframe} flow aligns with higher-timeframe structure${macro4H ? ` (4H: ${macro4H} · 1D: ${macro1D})` : ' (EMA 50)'}.`
    : `Divergence between ${timeframe} impulse and higher-timeframe regime${macro4H ? ` (4H: ${macro4H})` : ''}.`;

  // 7. Layer 7: Smart Money Structure, Price Action Pattern & Opposing Brick Wall Check
  const nearestZone = zones.find(
    (z) =>
      Math.abs(z.priceLow - latest.close) < atrVal * 2.5 ||
      Math.abs(z.priceHigh - latest.close) < atrVal * 2.5
  );
  const rawWallBlocking = zones.some((z) =>
    rawDirection === 'BUY'
      ? z.type === 'RESISTANCE' && z.isBrick && !z.isBroken && z.priceLow > latest.close && z.priceLow - latest.close < atrVal * 0.55
      : z.type === 'SUPPORT' && z.isBrick && !z.isBroken && z.priceHigh < latest.close && latest.close - z.priceHigh < atrVal * 0.55
  );
  // Only treat opposing wall as a blocker when ADX and RVOL are both weak (allow active high-RVOL breakouts!)
  const opposingWallBlocking = rawWallBlocking && adxVal < 23 && rvol < 1.15;

  const candlePattern = detectCandleRejection(candles, atrVal);
  const alignedPattern =
    candlePattern &&
    ((rawDirection === 'BUY' && candlePattern.startsWith('Bullish')) ||
      (rawDirection === 'SELL' && candlePattern.startsWith('Bearish')));

  const hasStructureConfirmation =
    !opposingWallBlocking &&
    (Boolean(latest.structureEvent) ||
      Boolean(prev.structureEvent) ||
      Boolean(alignedPattern) ||
      Boolean(matchingStructuralZone?.isBrick) ||
      Boolean(nearestZone?.isBrick));

  const layer7Passed = hasStructureConfirmation;
  const layer7ReasonAr = opposingWallBlocking
    ? `تحذير هيكل: السعر يصطدم مباشرة بجدار معاكس صلب — لا تدخل في وجه الجدار قبل كسره!`
    : alignedPattern
    ? `تأكيد سلوك سعري (${candlePattern}) عند هيكل سيولة نشط.`
    : nearestZone
    ? `ارتكاز هيكلي حول ${nearestZone.label} مع تأكيد سلوك سعري مؤسساتي.`
    : `مسار سعري مفتوح متوافق مع هيكل BOS/CHoCH المؤسساتي.`;

  const layer7ReasonEn = opposingWallBlocking
    ? `Structural Warning: Price is pressing directly into an unbroken opposing institutional wall — wait for breakout.`
    : alignedPattern
    ? `Confirmed institutional price action (${candlePattern}) at active structure.`
    : nearestZone
    ? `Anchored near ${nearestZone.labelEn || nearestZone.label} with institutional order-flow confirmation.`
    : `Clean structural runway aligned with BOS/CHoCH order flow.`;

  const layersDetail = [
    {
      id: 1,
      name: '1. الاتجاه (EMA)',
      nameEn: '1. Trend (EMA)',
      passed: layer1Passed,
      reason: layer1ReasonAr,
      reasonEn: layer1ReasonEn,
      valueDisplay: trendDirection === 'BULLISH' ? 'صاعد ▲' : trendDirection === 'BEARISH' ? 'هابط ▼' : 'متذبذب —',
      valueDisplayEn: trendDirection === 'BULLISH' ? 'Bullish ▲' : trendDirection === 'BEARISH' ? 'Bearish ▼' : 'Mixed —',
    },
    {
      id: 2,
      name: '2. الزخم والدايفرجنس',
      nameEn: '2. Momentum & Div',
      passed: layer2Passed,
      reason: layer2ReasonAr,
      reasonEn: layer2ReasonEn,
      valueDisplay: `${latest.l3GeminiFast} / ${latest.l3GeminiSlow}`,
      valueDisplayEn: `${latest.l3GeminiFast} / ${latest.l3GeminiSlow}`,
    },
    {
      id: 3,
      name: '3. السيولة (RVOL)',
      nameEn: '3. Volume (RVOL)',
      passed: layer3Passed,
      reason: layer3ReasonAr,
      reasonEn: layer3ReasonEn,
      valueDisplay: layer3Passed ? `نشط ${rvol.toFixed(2)}x` : `ضعيف ${rvol.toFixed(2)}x`,
      valueDisplayEn: layer3Passed ? `Active ${rvol.toFixed(2)}x` : `Weak ${rvol.toFixed(2)}x`,
    },
    {
      id: 4,
      name: '4. التقلب والعائد',
      nameEn: '4. ATR & R:R',
      passed: layer4Passed,
      reason: layer4ReasonAr,
      reasonEn: layer4ReasonEn,
      valueDisplay: isNewsBlackout ? 'حظر خبر' : `1:${rrRatio} · ATR ${atrVal.toFixed(2)}`,
      valueDisplayEn: isNewsBlackout ? 'Blackout' : `1:${rrRatio} · ATR ${atrVal.toFixed(2)}`,
    },
    {
      id: 5,
      name: '5. الضغط (Squeeze/ADX)',
      nameEn: '5. Squeeze / ADX',
      passed: layer5Passed,
      reason: layer5ReasonAr,
      reasonEn: layer5ReasonEn,
      valueDisplay: latest.inSqueeze ? 'انضغاط نشط' : `ADX ${adxVal.toFixed(0)}`,
      valueDisplayEn: latest.inSqueeze ? 'In Squeeze' : `ADX ${adxVal.toFixed(0)}`,
    },
    {
      id: 6,
      name: '6. توافق الفريمات',
      nameEn: '6. Multi-Timeframe',
      passed: layer6Passed,
      reason: layer6ReasonAr,
      reasonEn: layer6ReasonEn,
      valueDisplay: layer6Passed ? `${timeframe} متوافق` : `${timeframe} متباين`,
      valueDisplayEn: layer6Passed ? `${timeframe} Aligned` : `${timeframe} Divergent`,
    },
    {
      id: 7,
      name: '7. الهيكل والشموع',
      nameEn: '7. SMC & Price Action',
      passed: layer7Passed,
      reason: layer7ReasonAr,
      reasonEn: layer7ReasonEn,
      valueDisplay: opposingWallBlocking
        ? 'جدار معاكس'
        : alignedPattern
        ? candlePattern!
        : nearestZone?.isBrick
        ? 'منطقة صلبة'
        : 'هيكل BOS',
      valueDisplayEn: opposingWallBlocking
        ? 'Opposing Wall'
        : alignedPattern
        ? candlePattern!
        : nearestZone?.isBrick
        ? 'Solid Zone'
        : 'BOS Flow',
    },
  ];

  const score = layersDetail.filter((l) => l.passed).length;
  const requiredScore = 6;
  const fcBias = liveContext?.instrument?.forecast?.bias;
  const fcScoreAbs = Math.abs(liveContext?.instrument?.forecast?.netQuantScore ?? 0);
  // Only apply macro forecast veto on 1H/4H/1D when conviction is strong AND chart isn't printing a fast reversal breakout
  const opposesForecast =
    (timeframe === '1H' || timeframe === '4H' || timeframe === '1D') &&
    !fastReversalBreakout &&
    fcScoreAbs >= 32 &&
    ((fcBias === 'BULLISH' && rawDirection === 'SELL') ||
      (fcBias === 'BEARISH' && rawDirection === 'BUY'));
  const isApproved =
    score >= requiredScore &&
    !isNewsBlackout &&
    !opposingWallBlocking &&
    rrRatio >= 1.45 &&
    !opposesForecast;

  const forecastBonus = liveContext?.instrument?.forecast
    ? Math.min(8, Math.round(Math.abs(liveContext.instrument.forecast.netQuantScore) / 10))
    : 0;
  const confidencePct = Math.min(
    96,
    Math.max(24, Math.round((score / 7) * 80 + forecastBonus + (rvol >= 1.15 ? 5 : 0)))
  );

  let signal: 'BUY' | 'SELL' | 'NO_TRADE' = 'NO_TRADE';
  let signalTitleAr = '';
  let signalTitleEn = '';
  let confidence: 'HIGH' | 'MEDIUM' | 'BLOCKED' = 'BLOCKED';
  let reasonSummaryAr = '';
  let reasonSummaryEn = '';

  if (isApproved) {
    signal = rawDirection;
    confidence = score === 7 ? 'HIGH' : 'MEDIUM';
    signalTitleAr =
      signal === 'BUY'
        ? `إشارة شراء مؤسساتية مؤكدة (BUY) · التوافق ${score}/7`
        : `إشارة بيع مؤسساتية مؤكدة (SELL) · التوافق ${score}/7`;
    signalTitleEn =
      signal === 'BUY'
        ? `Confirmed Institutional BUY Signal · ${score}/7 Confluence`
        : `Confirmed Institutional SELL Signal · ${score}/7 Confluence`;

    reasonSummaryAr = `اجتازت القراءة الحية فحص الطبقات السبع بنجاح (${score}/7 · ثقة ${confidencePct}%). الوقف الهيكلي (${stopLoss}) والهدف (${takeProfit}) مسعّران بعائد 1:${rrRatio}.`;
    reasonSummaryEn = `Current structure passed the 7-Layer quantitative audit (${score}/7 · ${confidencePct}% confidence). Structural SL (${stopLoss}) & TP (${takeProfit}) set 1:${rrRatio} R:R.`;
  } else {
    signal = 'NO_TRADE';
    confidence = 'BLOCKED';
    signalTitleAr = opposesForecast
      ? `حياد تحوطي — تعارض مع المحرك الكمي (${fcBias})`
      : `حياد صارم — لا صفقة الآن (التوافق ${score}/7 فقط)`;
    signalTitleEn = opposesForecast
      ? `Hedged Stand Aside — Contradicts Quant Forecast (${fcBias})`
      : `Stand Aside — No Trade Setup (${score}/7 Confluence Only)`;

    const failedAr = layersDetail
      .filter((l) => !l.passed)
      .map((l) => l.name)
      .join('، ');
    const failedEn = layersDetail
      .filter((l) => !l.passed)
      .map((l) => l.nameEn)
      .join(', ');

    reasonSummaryAr = opposesForecast
      ? `إعداد الفريم اللحظي يعارض التحيز الكمي الأوسع للنظام (${fcBias})؛ ننتظر استعادة التوافق لتفادي التداول عكس السيولة.`
      : `حماية رأس المال تمنع الدخول العشوائي قبل اكتمال 6 طبقات على الأقل. العناصر غير المستوفاة حالياً: [${failedAr}].`;
    reasonSummaryEn = opposesForecast
      ? `Local setup contradicts macro Quant Forecast (${fcBias}); standing aside until intraday and HTF streams re-synchronize.`
      : `Capital preservation blocks execution below 6/7 confluence. Unmet conditions: [${failedEn}].`;
  }

  // 8. Unified Server Signal Sync in LIVE mode (eliminates split-brain mismatches between SignalsHub and Chart/Decision Engine)
  const srv = liveContext?.matchedSignal;
  if (srv && srv.timeframe === timeframe && srv.symbol === asset) {
    const srvSignal: 'BUY' | 'SELL' | 'NO_TRADE' =
      srv.action === 'BUY' || srv.action === 'PENDING_BUY'
        ? 'BUY'
        : srv.action === 'SELL' || srv.action === 'PENDING_SELL'
        ? 'SELL'
        : 'NO_TRADE';
    const srvScore = Math.max(1, Math.min(7, srv.confluenceScore));
    const srvConf = srv.confidencePct ?? confidencePct;
    const srvConfidence: 'HIGH' | 'MEDIUM' | 'BLOCKED' =
      srvSignal === 'NO_TRADE' ? 'BLOCKED' : srvScore >= 6 ? 'HIGH' : 'MEDIUM';

    const srvTitleAr =
      srvSignal === 'BUY'
        ? `${srv.action === 'PENDING_BUY' ? 'أمر شراء معلق (Limit)' : 'إشارة شراء مؤسساتية (BUY)'} · التوافق ${srvScore}/7`
        : srvSignal === 'SELL'
        ? `${srv.action === 'PENDING_SELL' ? 'أمر بيع معلق (Limit)' : 'إشارة بيع مؤسساتية (SELL)'} · التوافق ${srvScore}/7`
        : `حياد صارم — ${srv.triggerTagAr}`;
    const srvTitleEn =
      srvSignal === 'BUY'
        ? `${srv.action === 'PENDING_BUY' ? 'Institutional Limit BUY' : 'Institutional BUY Signal'} · ${srvScore}/7 Confluence`
        : srvSignal === 'SELL'
        ? `${srv.action === 'PENDING_SELL' ? 'Institutional Limit SELL' : 'Institutional SELL Signal'} · ${srvScore}/7 Confluence`
        : `Stand Aside — ${srv.triggerTagEn || srv.triggerTagAr}`;

    return {
      signal: srvSignal,
      signalTitleAr: srvTitleAr,
      signalTitleEn: srvTitleEn,
      confidence: srvConfidence,
      confidencePct: srvConf,
      score: srvScore,
      totalLayers: 7,
      reasonSummaryAr: srv.structuralReasonAr || srv.triggerTagAr,
      reasonSummaryEn: srv.structuralReasonEn || srv.triggerTagEn || srv.triggerTagAr,
      entryPrice: srv.entryPrice,
      stopLoss: srv.stopLoss,
      takeProfit: srv.tp1,
      takeProfit2: srv.tp2,
      riskRewardRatio: srv.riskReward,
      timeframe,
      nearestZone,
      layersDetail,
    };
  }

  return {
    signal,
    signalTitleAr,
    signalTitleEn,
    confidence,
    confidencePct,
    score,
    totalLayers: 7,
    reasonSummaryAr,
    reasonSummaryEn,
    entryPrice,
    stopLoss,
    takeProfit,
    takeProfit2: Number(
      (rawDirection === 'BUY'
        ? entryPrice + riskDist * Math.max(rrRatio + 0.8, 2.75)
        : entryPrice - riskDist * Math.max(rrRatio + 0.8, 2.75)
      ).toFixed(decimals)
    ),
    riskRewardRatio: rrRatio,
    timeframe,
    nearestZone,
    layersDetail,
  };
}

export function calculatePositionSize(
  accountBalance: number,
  riskPercentage: number,
  entryPrice: number,
  stopLoss: number,
  asset: AssetType,
  riskRewardRatio = 2.0
): PositionCalculation {
  const safeBalance = Math.max(100, accountBalance || 1000);
  const safeRisk = Math.max(0.1, Math.min(20, riskPercentage || 1));
  const detail = calculateDetailedPositionSize({
    symbol: asset,
    accountBalance: safeBalance,
    riskPercent: safeRisk,
    stopDistancePrice: Math.abs(entryPrice - stopLoss),
    rewardRatio: riskRewardRatio,
  });

  return {
    accountBalance: safeBalance,
    riskPercentage: safeRisk,
    riskAmountUsd: detail.effectiveRiskUsd,
    expectedProfitUsd: detail.projectedRewardUsd,
    recommendedLotSize: detail.standardLots,
    pipsAtRisk: detail.pipsAtRisk,
  };
}
