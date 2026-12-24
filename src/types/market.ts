export type AppLanguage = 'ar' | 'en';
export type AssetType = 'XAUUSD' | 'USOIL' | 'BTCUSD' | 'ETHUSD';
export type MatrixTimeframeType = '15m' | '1H' | '4H' | '1D';
export type TimeframeType = '5m' | MatrixTimeframeType;
export type AppTabType = 'signals' | 'terminal' | 'risk-news' | 'journal';

export type SignalSymbol =
  | 'XAUUSD'
  | 'USOIL'
  | 'BTCUSD'
  | 'ETHUSD'
  | 'XAGUSD'
  | 'UKOIL'
  | 'DXY'
  | 'EURUSD';
export type TrendBias = 'BULLISH' | 'BEARISH' | 'NEUTRAL';
export type SignalActionType = 'BUY' | 'SELL' | 'PENDING_BUY' | 'PENDING_SELL' | 'WAIT';
export type SignalLiveStatus = 'ACTIVE' | 'APPROACHING' | 'TP1_HIT' | 'MONITORING';
export type RsiDivDirection = 'BULLISH' | 'BEARISH' | 'NONE';

export interface MtfRsiSnapshot {
  rsi5m?: number;
  rsi15m: number;
  rsi1H: number;
  rsi4H: number;
  div15m: RsiDivDirection;
  div1H: RsiDivDirection;
  div4H: RsiDivDirection;
  hasAnyDivergence: boolean;
  isAlignedClean: boolean;
  opposingDivCount: number;
}

export interface FactorScoreItem {
  key:
    | 'MACRO_REGIME'
    | 'INTRADAY_TREND'
    | 'MOMENTUM_DIV'
    | 'SMC_STRUCTURE'
    | 'VOLUME_SQUEEZE'
    | 'CROSS_ASSET';
  nameAr: string;
  nameEn: string;
  score: number; // -100 to +100
  weightPct: number;
  bias: TrendBias;
  reading: string;
  detailAr: string;
  detailEn: string;
}

export interface VolatilityConeHorizon {
  horizonLabel: '4H' | '24H';
  expectedMean: number;
  upper1Sigma: number;
  lower1Sigma: number;
  upper2Sigma: number;
  lower2Sigma: number;
  impliedMovePct: number;
  volSource: string;
}

export interface WalkForwardStats {
  lookbackBars: number;
  totalSetups: number;
  wins: number;
  losses: number;
  winRatePct: number;
  profitFactor: number;
  avgRMultiple: number;
}

export interface InstrumentForecast {
  bullishProbPct: number;
  bearishProbPct: number;
  rangeProbPct: number;
  netQuantScore: number; // -100 to +100
  bias: TrendBias;
  primaryScenarioAr: string;
  primaryScenarioEn: string;
  invalidationTriggerPrice: number;
  invalidationScenarioAr: string;
  invalidationScenarioEn: string;
  target1: number;
  target2: number;
  cones: VolatilityConeHorizon[];
  factors: FactorScoreItem[];
  walkForward: WalkForwardStats;
  macroDriverAr: string;
  macroDriverEn: string;
  rsiDivergence: 'BULLISH' | 'BEARISH' | 'NONE';
  candlePattern: string | null;
}

export interface TimeframeTrendCell {
  timeframe: TimeframeType;
  bias: TrendBias;
  strength: number; // 0 - 100
  emaRelation: string;
  emaRelationEn?: string;
  structureCode: 'BOS ↑' | 'BOS ↓' | 'CHoCH ↑' | 'CHoCH ↓' | 'FVG' | 'نطاق' | 'RANGE';
  momentumValue: number;
  adx14?: number;
  rvol?: number;
  inSqueeze?: boolean;
}

export interface InstrumentTrendSummary {
  symbol: SignalSymbol;
  coreAsset?: AssetType;
  nameAr: string;
  nameEn?: string;
  categoryAr: string;
  categoryEn?: string;
  decimals: number;
  price: number;
  bid: number;
  ask: number;
  spread?: number;
  prevClose: number;
  change: number;
  changePct: number;
  high24h: number;
  low24h: number;
  atr14: number;
  adx14?: number;
  rvol?: number;
  ema200?: number;
  macdHist?: number;
  rsi14?: number;
  vwap: number;
  pivot: number;
  r1: number;
  r2: number;
  s1: number;
  s2: number;
  sparkline: number[];
  candles1H: { open: number; high: number; low: number; close: number; ema20: number; ema50: number }[];
  trends: Record<MatrixTimeframeType, TimeframeTrendCell>;
  trend5m?: TimeframeTrendCell;
  alignedCount: number;
  overallBias: TrendBias;
  overallLabelAr: string;
  overallLabelEn?: string;
  regimeAr?: string;
  regimeEn?: string;
  sourceLabel: string;
  mtfRsi?: MtfRsiSnapshot;
  forecast?: InstrumentForecast;
}

export interface ExecutableSignal {
  id: string;
  symbol: SignalSymbol;
  coreAsset?: AssetType;
  nameAr: string;
  nameEn?: string;
  decimals: number;
  timeframe: TimeframeType;
  signalKind?: 'MOMENTUM' | 'PULLBACK_LIMIT' | 'BREAKOUT' | 'SWEEP_REVERSAL' | 'MACRO_SWING';
  action: SignalActionType;
  status: SignalLiveStatus;
  triggerTagAr: string;
  triggerTagEn?: string;
  currentPrice: number;
  entryPrice: number;
  stopLoss: number;
  tp1: number;
  tp2: number;
  riskReward: number;
  confluenceScore: number; // out of 7
  confidencePct?: number; // 0 - 98
  expectedHitProbPct?: number;
  adx14?: number;
  rvol?: number;
  rvolSourceLabel?: string;
  invalidationNoteAr?: string;
  invalidationNoteEn?: string;
  structuralReasonAr?: string;
  structuralReasonEn?: string;
  isExtended?: boolean;
  extensionAtr?: number;
  mtfRsi?: MtfRsiSnapshot;
  updatedMinutesAgo: number;
  sessionAr: string;
  sessionEn?: string;
}

export type PreMoveSetupKind =
  | 'SQUEEZE_COIL'
  | 'LIQUIDITY_MAGNET'
  | 'EXHAUSTION_DIVERGENCE'
  | 'INTERMARKET_LEAD';

export interface PreMoveAlphaItem {
  id: string;
  symbol: SignalSymbol;
  coreAsset?: AssetType;
  nameAr: string;
  nameEn: string;
  decimals: number;
  timeframe: TimeframeType;
  kind: PreMoveSetupKind;
  expectedBias: TrendBias;
  urgencyPct: number;
  currentPrice: number;
  triggerPrice: number;
  secondaryTriggerPrice?: number;
  invalidationPrice?: number;
  targetPrice?: number;
  distanceAtr: number;
  titleAr: string;
  titleEn: string;
  conditionAr: string;
  conditionEn: string;
  edgeNoteAr: string;
  edgeNoteEn: string;
}

export type MarketPulseSeverity = 'IMPULSE' | 'SIGNAL_FLIP' | 'BREAKOUT' | 'SWEEP';

export interface MarketPulseEvent {
  id: string;
  timestampIso: string;
  timeDisplay: string;
  symbol: SignalSymbol;
  coreAsset?: AssetType;
  timeframe: TimeframeType;
  severity: MarketPulseSeverity;
  bias: TrendBias;
  price: number;
  decimals: number;
  moveDelta: number;
  movePct: number;
  titleAr: string;
  titleEn: string;
  detailAr: string;
  detailEn: string;
}

export type CorrelationStrength =
  | 'STRONG_POS'
  | 'MODERATE_POS'
  | 'WEAK'
  | 'MODERATE_NEG'
  | 'STRONG_NEG';

export interface CrossAssetCorrelationPair {
  id: string;
  assetA: SignalSymbol;
  assetB: SignalSymbol;
  labelAr: string;
  labelEn: string;
  intradayCorr1H: number;
  intradaySamples: number;
  dailyCorr30D: number;
  dailySamples: number;
  betaAtoB: number;
  strength: CorrelationStrength;
  regimeShiftAr: string;
  regimeShiftEn: string;
  interpretationAr: string;
  interpretationEn: string;
}

export interface CrossAssetNormalizedPoint {
  timeLabel: string;
  btcPct: number;
  ethPct: number;
  goldPct: number;
  oilPct: number;
}

export interface CrossAssetCorrelationReport {
  updatedAtIso: string;
  window1HLabel: string;
  window1DLabel: string;
  summaryVerdictAr: string;
  summaryVerdictEn: string;
  dominantLinkAr: string;
  dominantLinkEn: string;
  pairs: CrossAssetCorrelationPair[];
  normalizedSeries24H: CrossAssetNormalizedPoint[];
}

export interface LiveMarketResponse {
  isLive: boolean;
  updatedAtIso: string;
  sourceSummary: string;
  sourceSummaryEn?: string;
  activeSessionAr?: string;
  activeSessionEn?: string;
  instruments: InstrumentTrendSummary[];
  signals: ExecutableSignal[];
  preMoveAlerts?: PreMoveAlphaItem[];
  pulseEvents?: MarketPulseEvent[];
  correlations?: CrossAssetCorrelationReport;
}

export interface PriceAlertItem {
  id: string;
  asset: AssetType;
  condition: 'ABOVE' | 'BELOW';
  targetPrice: number;
  createdAtPrice: number;
  note: string;
  soundEnabled: boolean;
  visualEnabled: boolean;
  isActive: boolean;
  createdAtIso: string;
  triggeredAtIso?: string;
  triggeredPrice?: number;
}

export interface TriggeredPriceAlertBanner {
  id: string;
  alertId: string;
  asset: AssetType;
  condition: 'ABOVE' | 'BELOW';
  targetPrice: number;
  triggeredPrice: number;
  note: string;
  soundPlayed: boolean;
  triggeredAtDisplay: string;
}

export interface Candle {
  time: string;
  timestamp: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
  hasRealVolume?: boolean;
  rvol?: number;
  adx14?: number;
  isInstitutionalVolume: boolean;
  ema9?: number;
  ema20: number;
  ema50: number;
  ema200?: number;
  macdLine?: number;
  macdSignal?: number;
  macdHist?: number;
  atr14: number;
  l3GeminiFast: number; // Yellow line
  l3GeminiSlow: number; // Red line
  rsi1978: number; // Legacy RSI for direct comparison
  inSqueeze: boolean;
  structureEvent?: 'BOS' | 'CHoCH' | 'NECKLINE_BREAK' | 'FVG_REJECTION' | null;
  eventDescription?: string;
  eventDescriptionEn?: string;
}

export interface SupportResistanceZone {
  id: string;
  type: 'SUPPORT' | 'RESISTANCE';
  priceHigh: number;
  priceLow: number;
  timeframe: TimeframeType;
  touchCount: number;
  isBrick: boolean; // Solid brick or cardboard
  strengthScore: number; // 0 - 100
  label: string;
  labelEn?: string;
  isBroken: boolean;
  flippedTo?: 'SUPPORT' | 'RESISTANCE';
  volumeSharePct?: number;
  distancePct?: number;
  reactionAr?: string;
  reactionEn?: string;
}

export interface SevenLayersState {
  trend: boolean;
  trendDetail: string;
  momentum: boolean;
  momentumDetail: string;
  volume: boolean;
  volumeDetail: string;
  volatility: boolean;
  volatilityDetail: string;
  squeeze: boolean;
  squeezeDetail: string;
  multiTimeframe: boolean;
  multiTimeframeDetail: string;
  smartMoney: boolean;
  smartMoneyDetail: string;
}

export interface LevelStrengthFactors {
  touchCount: number; // 1 to 5+
  volumeQuality: 'low' | 'normal' | 'institutional';
  timeframe: TimeframeType;
  recency: 'recent' | 'moderate' | 'old';
  reboundDynamics: 'sharp_v' | 'gradual' | 'weak';
  score: number;
  isBrick: boolean;
}

export interface PsychologicalAwareness {
  isCalmAndDisciplined: boolean;
  isPatientSetup: boolean;
  readinessScore: number; // 0 to 100
  statusAr: string;
  feedbackAr: string;
}

export interface MirrorDrawingLine {
  id: string;
  asset: AssetType;
  type: 'HORIZONTAL' | 'SLOPED' | 'VERTICAL_TIME' | 'LIQUIDITY_ZONE';
  price: number;
  priceEnd?: number;
  timeLabel?: string;
  label: string;
  labelEn?: string;
  color: string;
  notes?: string;
  notesEn?: string;
  isActive: boolean;
}

export type TradeOutcomeStatus = 'OPEN' | 'TP1_HIT' | 'TP1_BE' | 'TP2_HIT' | 'STOPPED' | 'BREAKEVEN';

export interface TradeSetup {
  id: string;
  date: string;
  asset: AssetType;
  direction: 'BUY' | 'SELL';
  timeframe: TimeframeType;
  entryPrice: number;
  stopLoss: number;
  takeProfit: number;
  tp1Price?: number;
  riskReward: number;
  score: number;
  approved: boolean;
  status?: TradeOutcomeStatus;
  exitPrice?: number;
  realizedR?: number;
  lotSize?: number;
  riskUsd?: number;
  closedAtIso?: string;
  strategyBadge?: string;
  layers: SevenLayersState;
  levelStrength?: LevelStrengthFactors;
  psychologicalTest?: PsychologicalAwareness;
  notes?: string;
  saraFeedback?: {
    verdictTitle: string;
    summary: string;
    mentorAdvice: string;
    brickAnalysis?: string;
    isAIGenerated?: boolean;
  };
}

export interface JournalActivityEntry {
  id: string;
  timestampIso: string;
  timeDisplay: string;
  kind: 'SIGNAL_FLIP' | 'IMPULSE' | 'BREAKOUT' | 'SWEEP' | 'ALERT_HIT';
  symbol: SignalSymbol;
  timeframe: TimeframeType;
  bias: TrendBias;
  price: number;
  decimals: number;
  titleAr: string;
  titleEn: string;
  detailAr: string;
  detailEn: string;
}

export interface AssetInfo {
  symbol: AssetType;
  nameAr: string;
  nameEn: string;
  currentPrice: number;
  change24h: number;
  unit: string;
  description: string;
  descriptionEn?: string;
  keyLevels: {
    resistance: number[];
    support: number[];
  };
  typicalAtr: number;
}

export interface AutomatedVerdict {
  signal: 'BUY' | 'SELL' | 'NO_TRADE';
  signalTitleAr: string;
  signalTitleEn?: string;
  confidence: 'HIGH' | 'MEDIUM' | 'BLOCKED';
  confidencePct?: number;
  score: number;
  totalLayers: number;
  reasonSummaryAr: string;
  reasonSummaryEn?: string;
  entryPrice: number;
  stopLoss: number;
  takeProfit: number;
  takeProfit2?: number;
  riskRewardRatio: number;
  timeframe: TimeframeType;
  nearestZone?: SupportResistanceZone;
  layersDetail: {
    id: number;
    name: string;
    nameEn?: string;
    passed: boolean;
    reason: string;
    reasonEn?: string;
    valueDisplay?: string;
    valueDisplayEn?: string;
  }[];
}

export interface PositionCalculation {
  accountBalance: number;
  riskPercentage: number;
  riskAmountUsd: number;
  expectedProfitUsd: number;
  recommendedLotSize: number;
  pipsAtRisk: number;
}

export interface LiveVolatilityGauge {
  symbol: 'GVZ' | 'OVX' | 'VIX' | 'US10Y';
  yahooTicker: string;
  titleAr: string;
  titleEn: string;
  value: number;
  prevClose: number;
  change: number;
  changePct: number;
  high24h: number;
  low24h: number;
  unit: string;
  regime: 'CALM' | 'NORMAL' | 'ELEVATED' | 'EXTREME';
  regimeAr: string;
  regimeEn: string;
  impliedDailyMoveUsd?: number;
  impliedDailyMovePct?: number;
  realizedAtr1H?: number;
  noteAr: string;
  noteEn: string;
}

export type NewsImpactCategory =
  | 'INFLATION'
  | 'CENTRAL_BANK'
  | 'LABOR'
  | 'GROWTH_PMI'
  | 'ENERGY_INVENTORY'
  | 'BOND_YIELD';

export interface NewsPriceImpactForecast {
  category: NewsImpactCategory;
  impactsCrypto: boolean;
  atrMultiplier: number;
  consensusTrend: 'HOTTER' | 'COOLER' | 'FLAT' | 'UNKNOWN';
  expectedBias: 'BULLISH' | 'BEARISH' | 'MIXED';
  aboveForecastAssetDir: 'BULLISH' | 'BEARISH' | 'MIXED';
  belowForecastAssetDir: 'BULLISH' | 'BEARISH' | 'MIXED';
  aboveForecastScenarioAr: string;
  aboveForecastScenarioEn: string;
  belowForecastScenarioAr: string;
  belowForecastScenarioEn: string;
  consensusBiasSummaryAr: string;
  consensusBiasSummaryEn: string;
  realizedImpactAr?: string;
  realizedImpactEn?: string;
}

export interface LiveEconomicEvent {
  id: string;
  asset: AssetType | 'BOTH';
  country: string;
  currency: string;
  timestampIso: string;
  timestampMs: number;
  status: 'UPCOMING' | 'IMMINENT' | 'LIVE_NOW' | 'RELEASED';
  titleAr: string;
  titleEn: string;
  sourceAr: string;
  sourceEn: string;
  impact: 'HIGH' | 'MEDIUM';
  previousFormatted: string;
  forecastFormatted: string;
  actualFormatted: string | null;
  numericPrevious?: number | null;
  numericForecast?: number | null;
  numericActual?: number | null;
  surpriseDirection?: 'BEAT' | 'MISS' | 'INLINE' | null;
  expectedVolatility: 'EXTREME' | 'HIGH' | 'MODERATE';
  institutionalRuleAr: string;
  institutionalRuleEn: string;
  impactForecast?: NewsPriceImpactForecast;
}

export type LiquidityDirection = 'MASSIVE_INFLOW' | 'INFLOW' | 'NEUTRAL' | 'OUTFLOW' | 'MASSIVE_OUTFLOW';

export interface CurrencyLiquidityItem {
  code: 'USD' | 'EUR' | 'GBP' | 'JPY';
  tickerLabel: string;
  nameAr: string;
  nameEn: string;
  price: number;
  changePct: number;
  rvol: number; // Relative volume vs 20-bar institutional baseline
  volumeHeadlineUsdM: number; // Estimated notional flow / turnover proxy
  direction: LiquidityDirection;
  isMassiveSurge: boolean;
  marketImpactAr: string;
  marketImpactEn: string;
}

export interface StablecoinFlowItem {
  symbol: string; // USDT, USDC, USDe, DAI, PYUSD, EURC, FDUSD
  pegCurrency: 'USD' | 'EUR';
  nameAr: string;
  nameEn: string;
  supplyUsdB: number;
  flow24hUsdM: number;
  flow7dUsdM: number;
  flow24hPct: number;
  direction: LiquidityDirection;
  isMassiveSurge: boolean;
}

export interface LiquidityFlowSnapshot {
  updatedAtIso: string;
  overallRegime:
    | 'RISK_ON_CRYPTO_INFLOW'
    | 'RISK_OFF_STABLE_OUTFLOW'
    | 'USD_DOMINANCE_SQUEEZE'
    | 'EUR_ROTATION_INFLOW'
    | 'BALANCED';
  hasMassiveAlert: boolean;
  alertHeadlineAr: string;
  alertHeadlineEn: string;
  alertDetailAr: string;
  alertDetailEn: string;
  totalStablecoinCapUsdB: number;
  totalStablecoinFlow24hUsdM: number;
  totalStablecoinFlow7dUsdM: number;
  currencies: CurrencyLiquidityItem[];
  stablecoins: StablecoinFlowItem[];
  sources: string;
}

export interface LiveMacroResponse {
  isLive: boolean;
  updatedAtIso: string;
  calendarSource: string;
  volatilitySource: string;
  tradingWindowStatus: 'CLEAR' | 'CAUTION' | 'BLACKOUT';
  tradingWindowAr: string;
  tradingWindowEn: string;
  volatilityGauges: LiveVolatilityGauge[];
  events: LiveEconomicEvent[];
  liquidityFlows?: LiquidityFlowSnapshot;
}

export interface FibonacciLevelItem {
  ratio: number;
  label: string;
  price: number;
  isGoldenPocket: boolean;
  isExtension: boolean;
  isCurrentNearest: boolean;
  distancePct: number;
  roleAr: string;
  roleEn: string;
}

export interface FibonacciAnalysis {
  direction: 'UPSWING' | 'DOWNSWING';
  anchorHigh: number;
  anchorLow: number;
  anchorHighIndex: number;
  anchorLowIndex: number;
  goldenPocketHigh: number;
  goldenPocketLow: number;
  currentZoneLabelAr: string;
  currentZoneLabelEn: string;
  levels: FibonacciLevelItem[];
  summaryAr: string;
  summaryEn: string;
}

export interface PriceClusterZone {
  id: string;
  side: 'BUY_CLUSTER' | 'SELL_CLUSTER' | 'POC_BALANCE';
  priceHigh: number;
  priceLow: number;
  midPrice: number;
  volumeSharePct: number;
  volumeFormatted: string;
  netDeltaPct: number;
  touches: number;
  strengthScore: number;
  distancePct: number;
  titleAr: string;
  titleEn: string;
  impactAr: string;
  impactEn: string;
}

export interface StructuralWallZone {
  id: string;
  type: 'SUPPORT' | 'RESISTANCE';
  wallStrength: 'BRICK_WALL' | 'STRONG_ZONE' | 'TESTED_SHELF';
  priceHigh: number;
  priceLow: number;
  midPrice: number;
  timeframe: TimeframeType;
  touchCount: number;
  strengthScore: number;
  volumeSharePct: number;
  distancePct: number;
  isBroken: boolean;
  titleAr: string;
  titleEn: string;
  reactionAr: string;
  reactionEn: string;
}

export interface StopHuntPool {
  id: string;
  side: 'BSL_ABOVE' | 'SSL_BELOW';
  patternType: 'EQUAL_HIGHS' | 'EQUAL_LOWS' | 'SWING_HIGH_POOL' | 'SWING_LOW_POOL' | 'FIB_STOP_CLUSTER';
  triggerPrice: number;
  sweepZoneHigh: number;
  sweepZoneLow: number;
  distancePct: number;
  poolSize: 'EXTREME' | 'HIGH' | 'MODERATE';
  sweepProbabilityPct: number;
  postSweepBias: 'BEARISH_REVERSAL' | 'BULLISH_REVERSAL';
  titleAr: string;
  titleEn: string;
  explanationAr: string;
  explanationEn: string;
}

export interface ProbablePricePath {
  id: string;
  kind: 'PRIMARY' | 'SWEEP_REVERSAL' | 'BREAKOUT_EXTENSION';
  bias: TrendBias;
  probabilityPct: number;
  targetPrice: number;
  invalidationPrice: number;
  waypoints: number[];
  titleAr: string;
  titleEn: string;
  narrativeAr: string;
  narrativeEn: string;
}

export interface ChartStructureMap {
  asset: AssetType;
  timeframe: TimeframeType;
  currentPrice: number;
  atr14: number;
  decimals: number;
  volumeUnitLabel: string;
  analyzedBarsCount: number;
  fibonacci: FibonacciAnalysis;
  clusters: PriceClusterZone[];
  walls: StructuralWallZone[];
  stopHuntPools: StopHuntPool[];
  pricePaths: ProbablePricePath[];
}

