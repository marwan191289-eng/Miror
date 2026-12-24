import {
  AssetType,
  InstrumentTrendSummary,
  LiveEconomicEvent,
  LiveMacroResponse,
} from '../types/market';

export interface AssetNewsShockProjection {
  asset: AssetType;
  spotPrice: number;
  decimals: number;
  expectedMoveUsd: number;
  expectedMovePct: number;
  atrMultiple: number;
  bullTargetPrice: number;
  bearTargetPrice: number;
  recommendedSlDistance: number;
  preReleaseBias: 'BULLISH' | 'BEARISH' | 'MIXED';
  biasConfidencePct: number;
  urgencyTier: 'BLACKOUT' | 'IMMINENT_3H' | 'TODAY_24H' | 'SCHEDULED';
  aboveScenarioDir: 'BULLISH' | 'BEARISH' | 'MIXED';
  belowScenarioDir: 'BULLISH' | 'BEARISH' | 'MIXED';
  aboveDetailAr: string;
  aboveDetailEn: string;
  belowDetailAr: string;
  belowDetailEn: string;
  inlineDetailAr: string;
  inlineDetailEn: string;
  overallSummaryAr: string;
  overallSummaryEn: string;
  protectionAdviceAr: string;
  protectionAdviceEn: string;
}

const DEFAULT_BASE: Record<AssetType, { price: number; atr: number; decimals: number }> = {
  XAUUSD: { price: 3780, atr: 22, decimals: 2 },
  USOIL: { price: 82, atr: 1.45, decimals: 2 },
  BTCUSD: { price: 78500, atr: 950, decimals: 2 },
  ETHUSD: { price: 2450, atr: 42, decimals: 2 },
};

export function isEventRelevantToAsset(
  event: LiveEconomicEvent,
  asset: AssetType
): boolean {
  if (asset === 'XAUUSD') return event.asset === 'XAUUSD' || event.asset === 'BOTH';
  if (asset === 'USOIL') return event.asset === 'USOIL' || event.asset === 'BOTH';
  // Crypto (BTCUSD / ETHUSD) reacts strongly to Fed, CPI, PCE, NFP, Unemployment, GDP, ISM, Yields
  if (event.impactForecast?.impactsCrypto) return true;
  return /cpi|inflation|fomc|interest rate|fed |powell|non farm|non-farm|unemployment|jobless|pce|gdp|ism|ppi|treasury/.test(
    event.titleEn.toLowerCase()
  );
}

export function groupSimultaneousEvents(
  events: LiveEconomicEvent[],
  nowMs: number
): {
  clusterEvents: LiveEconomicEvent[];
  primaryEvent: LiveEconomicEvent | null;
  diffMs: number | null;
} {
  const upcoming = events.filter(
    (e) => e.impact === 'HIGH' && e.timestampMs > nowMs - 15 * 60_000 && e.actualFormatted === null
  );
  if (upcoming.length === 0) {
    return { clusterEvents: [], primaryEvent: null, diffMs: null };
  }
  const firstTs = upcoming[0].timestampMs;
  const clusterEvents = upcoming.filter((e) => Math.abs(e.timestampMs - firstTs) <= 10 * 60_000);
  const primaryEvent =
    clusterEvents.find((e) => e.expectedVolatility === 'EXTREME') || clusterEvents[0];
  return {
    clusterEvents,
    primaryEvent,
    diffMs: firstTs - nowMs,
  };
}

export function computeAssetNewsProjection(
  event: LiveEconomicEvent,
  targetAsset: AssetType,
  instrument?: InstrumentTrendSummary,
  macro?: LiveMacroResponse | null,
  nowMs = Date.now()
): AssetNewsShockProjection {
  const fallback = DEFAULT_BASE[targetAsset];
  const spotPrice = instrument?.price && instrument.price > 0 ? instrument.price : fallback.price;
  const atr = instrument?.atr14 && instrument.atr14 > 0 ? instrument.atr14 : fallback.atr;
  const decimals = instrument?.decimals ?? fallback.decimals;
  const f = (v: number) => Number(v.toFixed(decimals));

  const diffMs = event.timestampMs - nowMs;
  let urgencyTier: AssetNewsShockProjection['urgencyTier'] = 'SCHEDULED';
  if (diffMs <= 30 * 60_000 && diffMs >= -15 * 60_000 && event.actualFormatted === null) {
    urgencyTier = 'BLACKOUT';
  } else if (diffMs > 0 && diffMs <= 3 * 3600_000) {
    urgencyTier = 'IMMINENT_3H';
  } else if (diffMs > 0 && diffMs <= 24 * 3600_000) {
    urgencyTier = 'TODAY_24H';
  }

  const baseMult =
    event.impactForecast?.atrMultiplier ??
    (event.expectedVolatility === 'EXTREME' ? 2.4 : event.impact === 'HIGH' ? 1.75 : 1.05);

  const gvz = macro?.volatilityGauges.find((g) => g.symbol === 'GVZ');
  const ovx = macro?.volatilityGauges.find((g) => g.symbol === 'OVX');
  const vix = macro?.volatilityGauges.find((g) => g.symbol === 'VIX');
  const us10y = macro?.volatilityGauges.find((g) => g.symbol === 'US10Y');

  const activeGauge =
    targetAsset === 'XAUUSD' ? gvz : targetAsset === 'USOIL' ? ovx : vix;

  const volBoost =
    activeGauge?.regime === 'EXTREME'
      ? 1.25
      : activeGauge?.regime === 'ELEVATED'
      ? 1.12
      : 1.0;

  // Crypto reacts slightly wider in % terms to macro shocks (beta amplification)
  const assetBetaScale =
    targetAsset === 'BTCUSD' || targetAsset === 'ETHUSD'
      ? event.asset === 'USOIL'
        ? 0.55
        : 1.25
      : targetAsset === 'USOIL' && event.asset === 'XAUUSD'
      ? 0.72
      : 1.0;

  const atrMultiple = Number((baseMult * volBoost * assetBetaScale).toFixed(2));
  const rawAtrMove = atr * atrMultiple;
  const impliedFloor = activeGauge?.impliedDailyMoveUsd
    ? activeGauge.impliedDailyMoveUsd * (event.expectedVolatility === 'EXTREME' ? 0.82 : 0.52)
    : rawAtrMove;

  const expectedMoveUsd = f(Math.max(rawAtrMove, impliedFloor * assetBetaScale));
  const expectedMovePct = Number(((expectedMoveUsd / spotPrice) * 100).toFixed(2));
  const bullTargetPrice = f(spotPrice + expectedMoveUsd);
  const bearTargetPrice = f(Math.max(0.01, spotPrice - expectedMoveUsd));
  const recommendedSlDistance = f(Math.max(atr * 1.4, expectedMoveUsd * 0.68));

  const category = event.impactForecast?.category ?? 'INFLATION';
  const baseAboveDir = event.impactForecast?.aboveForecastAssetDir ?? 'BEARISH';
  const baseBelowDir = event.impactForecast?.belowForecastAssetDir ?? 'BULLISH';

  // Adjust directional mapping when viewing USOIL on pure macro/growth vs energy inventory
  let aboveScenarioDir: 'BULLISH' | 'BEARISH' | 'MIXED' = baseAboveDir;
  let belowScenarioDir: 'BULLISH' | 'BEARISH' | 'MIXED' = baseBelowDir;

  if (targetAsset === 'USOIL' && category === 'GROWTH_PMI') {
    // Stronger US GDP/ISM boosts physical energy demand slightly even if USD firms
    aboveScenarioDir = 'BULLISH';
    belowScenarioDir = 'BEARISH';
  } else if (
    (targetAsset === 'BTCUSD' || targetAsset === 'ETHUSD') &&
    category === 'ENERGY_INVENTORY'
  ) {
    aboveScenarioDir = 'MIXED';
    belowScenarioDir = 'MIXED';
  }

  let preReleaseBias: 'BULLISH' | 'BEARISH' | 'MIXED' =
    event.impactForecast?.expectedBias ?? 'MIXED';
  if (targetAsset === 'USOIL' && category === 'GROWTH_PMI') {
    if (event.impactForecast?.consensusTrend === 'HOTTER') preReleaseBias = 'BULLISH';
    else if (event.impactForecast?.consensusTrend === 'COOLER') preReleaseBias = 'BEARISH';
  } else if (
    (targetAsset === 'BTCUSD' || targetAsset === 'ETHUSD') &&
    category === 'ENERGY_INVENTORY'
  ) {
    preReleaseBias = 'MIXED';
  }

  // Blend pre-release consensus bias with live US10Y yield & instrument momentum for confidence score
  let confidence = 54;
  if (preReleaseBias !== 'MIXED') confidence += 10;
  if (instrument) {
    if (
      (preReleaseBias === 'BULLISH' && instrument.overallBias === 'BULLISH') ||
      (preReleaseBias === 'BEARISH' && instrument.overallBias === 'BEARISH')
    ) {
      confidence += 9;
    } else if (instrument.overallBias !== 'NEUTRAL' && preReleaseBias !== 'MIXED') {
      confidence -= 5;
    }
  }
  if (us10y && targetAsset !== 'USOIL') {
    if (preReleaseBias === 'BULLISH' && us10y.change < -0.01) confidence += 6;
    if (preReleaseBias === 'BEARISH' && us10y.change > 0.01) confidence += 6;
  }
  const biasConfidencePct = Math.max(48, Math.min(84, confidence));

  const assetNameAr =
    targetAsset === 'XAUUSD'
      ? 'الذهب XAU'
      : targetAsset === 'USOIL'
      ? 'خام البترول WTI'
      : targetAsset === 'BTCUSD'
      ? 'البيتكوين BTC'
      : 'الإيثيريوم ETH';

  const aboveDetailAr =
    aboveScenarioDir === 'BULLISH'
      ? `صعود متوقع لـ ${assetNameAr} نحو ${bullTargetPrice} (+${expectedMovePct}%)`
      : aboveScenarioDir === 'BEARISH'
      ? `ضغط هبوطي لـ ${assetNameAr} نحو ${bearTargetPrice} (-${expectedMovePct}%)`
      : `تأثير غير مباشر ومحدود على ${assetNameAr} (تذبذب نطاقي)`;

  const aboveDetailEn =
    aboveScenarioDir === 'BULLISH'
      ? `Bullish surge on ${targetAsset} toward ${bullTargetPrice} (+${expectedMovePct}%)`
      : aboveScenarioDir === 'BEARISH'
      ? `Bearish drop on ${targetAsset} toward ${bearTargetPrice} (-${expectedMovePct}%)`
      : `Indirect / secondary whipsaw impact on ${targetAsset}`;

  const belowDetailAr =
    belowScenarioDir === 'BULLISH'
      ? `انطلاقة صعودية لـ ${assetNameAr} نحو ${bullTargetPrice} (+${expectedMovePct}%)`
      : belowScenarioDir === 'BEARISH'
      ? `تراجع سعري لـ ${assetNameAr} نحو ${bearTargetPrice} (-${expectedMovePct}%)`
      : `تفاعل محايد نسبياً على ${assetNameAr} تبعاً لاتجاه الدولار`;

  const belowDetailEn =
    belowScenarioDir === 'BULLISH'
      ? `Bullish rally on ${targetAsset} toward ${bullTargetPrice} (+${expectedMovePct}%)`
      : belowScenarioDir === 'BEARISH'
      ? `Bearish slide on ${targetAsset} toward ${bearTargetPrice} (-${expectedMovePct}%)`
      : `Neutral reaction on ${targetAsset} dependent on USD liquidity`;

  const inlineDetailAr = `تذبذب ثنائي حول ${spotPrice.toFixed(decimals)} بمدى ±$${(expectedMoveUsd * 0.45).toFixed(decimals)} ثم اتباع الاتجاه الفني`;
  const inlineDetailEn = `Two-way sweep around ${spotPrice.toFixed(decimals)} (±$${(expectedMoveUsd * 0.45).toFixed(decimals)}) before trend resumption`;

  const overallSummaryAr =
    event.actualFormatted !== null && event.impactForecast?.realizedImpactAr
      ? event.impactForecast.realizedImpactAr
      : event.impactForecast?.consensusBiasSummaryAr || event.institutionalRuleAr;

  const overallSummaryEn =
    event.actualFormatted !== null && event.impactForecast?.realizedImpactEn
      ? event.impactForecast.realizedImpactEn
      : event.impactForecast?.consensusBiasSummaryEn || event.institutionalRuleEn;

  const protectionAdviceAr =
    urgencyTier === 'BLACKOUT'
      ? `تحذير حرج: أوقف الدخول الفوري على ${assetNameAr} ووسّع أي وقف قائم لمسافة ${recommendedSlDistance} دولار (${atrMultiple}× ATR المتوقع).`
      : urgencyTier === 'IMMINENT_3H'
      ? `تنبيه ما قبل الخبر: قلّص حجم العقد بنسبة 50% واحجز الأرباح الجزئية قبل الصدور؛ اتساع متوقع ±$${expectedMoveUsd}.`
      : `خطة حماية: التزم بوقف خسارة لا يقل عن $${recommendedSlDistance} لتجنب صيد الذيول وقت الخبر.`;

  const protectionAdviceEn =
    urgencyTier === 'BLACKOUT'
      ? `CRITICAL GUARD: Halt fresh orders on ${targetAsset}; protect open risk with ≥ $${recommendedSlDistance} buffer.`
      : urgencyTier === 'IMMINENT_3H'
      ? `PRE-RELEASE CAUTION: Cut lot size by 50% ahead of release; expected shock swing ±$${expectedMoveUsd}.`
      : `Risk Plan: Enforce ≥ $${recommendedSlDistance} stop distance to survive release wick sweeps.`;

  return {
    asset: targetAsset,
    spotPrice,
    decimals,
    expectedMoveUsd,
    expectedMovePct,
    atrMultiple,
    bullTargetPrice,
    bearTargetPrice,
    recommendedSlDistance,
    preReleaseBias,
    biasConfidencePct,
    urgencyTier,
    aboveScenarioDir,
    belowScenarioDir,
    aboveDetailAr,
    aboveDetailEn,
    belowDetailAr,
    belowDetailEn,
    inlineDetailAr,
    inlineDetailEn,
    overallSummaryAr,
    overallSummaryEn,
    protectionAdviceAr,
    protectionAdviceEn,
  };
}
