import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  RefreshCw,
  Clock,
  Activity,
  ShieldAlert,
  CheckCircle2,
  AlertTriangle,
  TrendingUp,
  TrendingDown,
  Zap,
  Shield,
  ArrowUpRight,
  ArrowDownRight,
  Minus,
} from 'lucide-react';
import {
  AssetType,
  InstrumentTrendSummary,
  LiveEconomicEvent,
  LiveMacroResponse,
} from '../types/market';
import { fetchLiveMacroSnapshot } from '../data/newsData';
import {
  computeAssetNewsProjection,
  groupSimultaneousEvents,
  isEventRelevantToAsset,
} from '../utils/newsImpactPredictor';
import { useLanguage } from '../i18n/LanguageContext';

interface EconomicNewsPanelProps {
  currentAsset: AssetType;
  onSelectAsset?: (asset: AssetType) => void;
  liveMacro?: LiveMacroResponse | null;
  instruments?: InstrumentTrendSummary[];
  onRefreshMacro?: () => void;
  isRefreshingMacro?: boolean;
}

function pad2(n: number): string {
  return String(Math.max(0, Math.floor(n))).padStart(2, '0');
}

function formatLiveCountdown(diffMs: number, lang: 'ar' | 'en'): string {
  if (diffMs <= 0) {
    const agoMin = Math.floor(Math.abs(diffMs) / 60000);
    if (agoMin < 1) return lang === 'en' ? 'RELEASING NOW' : 'يصدر الآن';
    if (agoMin < 60) {
      return lang === 'en' ? `Released ${agoMin}m ago` : `صدر منذ ${agoMin} دقيقة`;
    }
    const agoH = Math.floor(agoMin / 60);
    const remM = agoMin % 60;
    return lang === 'en'
      ? `Released ${agoH}h ${remM}m ago`
      : `صدر منذ ${agoH}س ${remM}د`;
  }

  const totalSec = Math.floor(diffMs / 1000);
  const days = Math.floor(totalSec / 86400);
  const hours = Math.floor((totalSec % 86400) / 3600);
  const minutes = Math.floor((totalSec % 3600) / 60);
  const seconds = totalSec % 60;

  if (days > 0) {
    return `${days}d ${pad2(hours)}:${pad2(minutes)}:${pad2(seconds)}`;
  }
  return `${pad2(hours)}:${pad2(minutes)}:${pad2(seconds)}`;
}

function formatEventDateLabel(tsMs: number, lang: 'ar' | 'en', useMakkahUtc: boolean): {
  dayLabel: string;
  timeLabel: string;
} {
  const dt = new Date(tsMs);
  const locale = lang === 'en' ? 'en-US' : 'ar-EG';
  const tz = useMakkahUtc ? (lang === 'en' ? 'UTC' : 'Asia/Riyadh') : undefined;

  const dayStr = dt.toLocaleDateString(locale, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    ...(tz ? { timeZone: tz } : {}),
  });

  const timeStr = dt.toLocaleTimeString('en-GB', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    ...(tz ? { timeZone: tz } : {}),
  });

  const tzSuffix = useMakkahUtc
    ? lang === 'en'
      ? 'UTC'
      : 'مكة'
    : lang === 'en'
    ? 'Local'
    : 'محلي';

  return {
    dayLabel: dayStr,
    timeLabel: `${timeStr} ${tzSuffix}`,
  };
}

function formatPriceWithDecimals(price: number, decimals: number): string {
  return price.toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

/** Isolated 1-second live countdown badge so parent volatility & calendar cards never re-render every second. */
const LiveCountdownText: React.FC<{
  timestampMs: number;
  actualFormatted: string | null;
  lang: 'ar' | 'en';
  className?: string;
}> = React.memo(({ timestampMs, actualFormatted, lang, className }) => {
  const [now, setNow] = useState<number>(() => Date.now());

  useEffect(() => {
    const tick = setInterval(() => {
      if (!document.hidden) {
        setNow(Date.now());
      }
    }, 1000);
    return () => clearInterval(tick);
  }, []);

  if (actualFormatted !== null) {
    return (
      <span dir="ltr" className={className}>
        {formatLiveCountdown(Math.min(0, timestampMs - now), lang)}
      </span>
    );
  }
  return (
    <span dir="ltr" className={className}>
      {formatLiveCountdown(timestampMs - now, lang)}
    </span>
  );
});

export const EconomicNewsPanel: React.FC<EconomicNewsPanelProps> = ({
  currentAsset,
  onSelectAsset,
  liveMacro: externalMacro,
  instruments = [],
  onRefreshMacro,
  isRefreshingMacro,
}) => {
  const { lang, t } = useLanguage();

  const [internalMacro, setInternalMacro] = useState<LiveMacroResponse | null>(null);
  const [internalLoading, setInternalLoading] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [assetFilter, setAssetFilter] = useState<'ALL' | 'CURRENT' | 'XAUUSD' | 'USOIL' | 'CRYPTO'>('ALL');
  const [statusFilter, setStatusFilter] = useState<'UPCOMING' | 'RELEASED' | 'ALL'>('UPCOMING');
  const [highImpactOnly, setHighImpactOnly] = useState<boolean>(false);
  const [useMakkahUtc, setUseMakkahUtc] = useState<boolean>(false);
  const [predictorAsset, setPredictorAsset] = useState<AssetType>(currentAsset);

  useEffect(() => {
    setPredictorAsset(currentAsset);
  }, [currentAsset]);

  // Coarse 30-second reference timestamp for Upcoming/Released bucket categorization
  const [bucketNowMs, setBucketNowMs] = useState<number>(() => Date.now());

  useEffect(() => {
    const timer = setInterval(() => {
      if (!document.hidden) {
        setBucketNowMs(Date.now());
      }
    }, 30_000);
    return () => clearInterval(timer);
  }, []);

  const loadInternalMacro = useCallback(async (force = false) => {
    try {
      setInternalLoading(true);
      const snap = await fetchLiveMacroSnapshot(force);
      setInternalMacro(snap);
      setErrorMsg(null);
    } catch (e) {
      setErrorMsg((e as Error).message || 'Live macro feed unavailable');
    } finally {
      setInternalLoading(false);
    }
  }, []);

  // Poll every 30s if externalMacro is not supplied (pauses when tab hidden)
  useEffect(() => {
    if (externalMacro !== undefined) return;
    loadInternalMacro(false);
    const poll = setInterval(() => {
      if (!document.hidden) {
        loadInternalMacro(false);
      }
    }, 30_000);
    return () => clearInterval(poll);
  }, [externalMacro, loadInternalMacro]);

  const macro = externalMacro !== undefined ? externalMacro : internalMacro;
  const isLoading = isRefreshingMacro ?? internalLoading;

  const handleManualRefresh = () => {
    if (onRefreshMacro) {
      onRefreshMacro();
    } else {
      loadInternalMacro(true);
    }
  };

  const allEvents = macro?.events ?? [];

  const assetFilteredEvents = useMemo(() => {
    return allEvents.filter((event) => {
      if (highImpactOnly && event.impact !== 'HIGH') return false;
      if (assetFilter === 'ALL') return true;
      if (assetFilter === 'CURRENT') return isEventRelevantToAsset(event, currentAsset);
      if (assetFilter === 'XAUUSD') return isEventRelevantToAsset(event, 'XAUUSD');
      if (assetFilter === 'USOIL') return isEventRelevantToAsset(event, 'USOIL');
      if (assetFilter === 'CRYPTO') return isEventRelevantToAsset(event, 'BTCUSD');
      return true;
    });
  }, [allEvents, assetFilter, currentAsset, highImpactOnly]);

  const highImpactCount = useMemo(
    () => allEvents.filter((e) => e.impact === 'HIGH').length,
    [allEvents]
  );

  const upcomingCount = assetFilteredEvents.filter(
    (e) => e.timestampMs > bucketNowMs && e.actualFormatted === null
  ).length;
  const releasedCount = assetFilteredEvents.filter(
    (e) => e.timestampMs <= bucketNowMs || e.actualFormatted !== null
  ).length;

  const displayedEvents: LiveEconomicEvent[] = useMemo(() => {
    return assetFilteredEvents
      .filter((e) => {
        const isReleased = e.timestampMs <= bucketNowMs || e.actualFormatted !== null;
        if (statusFilter === 'UPCOMING') return !isReleased;
        if (statusFilter === 'RELEASED') return isReleased;
        return true;
      })
      .sort((a, b) =>
        statusFilter === 'RELEASED' ? b.timestampMs - a.timestampMs : a.timestampMs - b.timestampMs
      )
      .slice(0, highImpactOnly ? 24 : 18);
  }, [assetFilteredEvents, statusFilter, bucketNowMs, highImpactOnly]);

  // Next imminent high-impact cluster & quantitative asset price projection
  const nextCluster = useMemo(
    () => groupSimultaneousEvents(allEvents, bucketNowMs),
    [allEvents, bucketNowMs]
  );

  const nextPrimaryEvent =
    nextCluster.primaryEvent ||
    allEvents.find((e) => e.timestampMs > bucketNowMs && e.actualFormatted === null) ||
    null;

  const predictorInstrument = useMemo(
    () => instruments.find((i) => i.symbol === predictorAsset),
    [instruments, predictorAsset]
  );

  const radarProjection = useMemo(() => {
    if (!nextPrimaryEvent) return null;
    return computeAssetNewsProjection(
      nextPrimaryEvent,
      predictorAsset,
      predictorInstrument,
      macro,
      bucketNowMs
    );
  }, [nextPrimaryEvent, predictorAsset, predictorInstrument, macro, bucketNowMs]);

  const cardTargetAsset: AssetType =
    assetFilter === 'XAUUSD'
      ? 'XAUUSD'
      : assetFilter === 'USOIL'
      ? 'USOIL'
      : assetFilter === 'CRYPTO'
      ? currentAsset === 'ETHUSD'
        ? 'ETHUSD'
        : 'BTCUSD'
      : predictorAsset;

  const cardTargetInstrument = useMemo(
    () => instruments.find((i) => i.symbol === cardTargetAsset),
    [instruments, cardTargetAsset]
  );

  const updatedTimeStr = macro?.updatedAtIso
    ? new Date(macro.updatedAtIso).toLocaleTimeString('en-GB', { hour12: false })
    : '--:--:--';

  return (
    <section
      id="live-macro-volatility"
      className="neon-panel rounded-2xl p-5 md:p-6 space-y-5"
    >
      {/* Top Header, Live Sync Clock & Timezone/Refresh Controls */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-slate-800 pb-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <Activity className="w-4 h-4 text-amber-400 shrink-0" />
            <h3 className="text-base md:text-lg font-bold text-white">
              {t(
                'مواعيد الأخبار المؤثرة، رادار التحذير وتوقعات السعر',
                'High-Impact News Schedule, Shock Warnings & Price Forecast'
              )}
            </h3>
            <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
              {t('بث حي مباشر', 'LIVE STREAM')}
            </span>
          </div>
          <p className="text-xs text-slate-400">
            {t(
              'مواعيد الصدور الدقيقة بتوقيت مكة والمحلي، تنبيهات ما قبل الخبر، وحساب الاتجاه والمدى السعري المتوقع ($ / %) لكل خبر على الذهب والبترول والبيتكوين والإيثيريوم.',
              'Exact release schedules, pre-release risk blackouts, and ATR + CBOE volatility calibrated directional & dollar shock forecasts per release.'
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs shrink-0">
          {/* Timezone Switcher */}
          <div className="flex items-center p-0.5 bg-slate-950 border border-slate-800 rounded-lg">
            <button
              type="button"
              onClick={() => setUseMakkahUtc(false)}
              className={`px-2.5 py-1 rounded-md font-semibold transition-colors cursor-pointer ${
                !useMakkahUtc ? 'bg-slate-800 text-amber-300' : 'text-slate-400 hover:text-white'
              }`}
            >
              {t('توقيتك المحلي', 'Local Time')}
            </button>
            <button
              type="button"
              onClick={() => setUseMakkahUtc(true)}
              className={`px-2.5 py-1 rounded-md font-semibold transition-colors cursor-pointer ${
                useMakkahUtc ? 'bg-slate-800 text-amber-300' : 'text-slate-400 hover:text-white'
              }`}
            >
              {t('توقيت مكة (UTC+3)', 'UTC Desk')}
            </button>
          </div>

          <span
            dir="ltr"
            className="px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-slate-300 font-mono tabular-nums inline-flex items-center gap-1.5"
          >
            <Clock className="w-3.5 h-3.5 text-emerald-400" />
            <span>{updatedTimeStr}</span>
          </span>

          <button
            type="button"
            onClick={handleManualRefresh}
            disabled={isLoading}
            className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 font-semibold transition-colors cursor-pointer inline-flex items-center gap-1.5 disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin text-amber-400' : ''}`} />
            <span>{t('تحديث فوري', 'Sync Now')}</span>
          </button>
        </div>
      </div>

      {errorMsg && !macro && (
        <div className="bg-rose-950/40 border border-rose-500/40 rounded-xl p-3 text-xs text-rose-200">
          {errorMsg}
        </div>
      )}

      {/* PART 1: REAL-TIME CBOE INSTITUTIONAL VOLATILITY & YIELD GAUGES */}
      {macro && macro.volatilityGauges.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          {macro.volatilityGauges.map((g) => {
            const isUp = g.change >= 0;
            const regimeBadgeCls =
              g.regime === 'EXTREME'
                ? 'bg-rose-500/15 text-rose-300 border-rose-500/35'
                : g.regime === 'ELEVATED'
                ? 'bg-amber-500/15 text-amber-300 border-amber-500/35'
                : 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35';

            return (
              <div
                key={g.symbol}
                className="bg-slate-950 border border-slate-800 rounded-xl p-4 space-y-2.5 flex flex-col justify-between"
              >
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span dir="ltr" className="text-xs font-mono font-bold text-amber-300">
                      {g.yahooTicker}
                    </span>
                    <span className={`text-[10px] font-bold px-2 py-0.5 rounded border ${regimeBadgeCls}`}>
                      {lang === 'en' ? g.regimeEn : g.regimeAr}
                    </span>
                  </div>

                  <div className="text-xs font-semibold text-slate-200 leading-snug">
                    {lang === 'en' ? g.titleEn : g.titleAr}
                  </div>

                  <div className="flex items-baseline justify-between pt-1">
                    <div dir="ltr" className="text-xl font-black font-mono tabular-nums text-white">
                      {g.value}
                      <span className="text-xs font-normal text-slate-400 ms-0.5">
                        {g.unit === 'pts' ? '' : g.unit}
                      </span>
                    </div>
                    <div
                      dir="ltr"
                      className={`text-xs font-mono font-bold tabular-nums ${
                        isUp ? 'text-rose-400' : 'text-emerald-400'
                      }`}
                    >
                      {isUp ? '+' : ''}
                      {g.change} ({isUp ? '+' : ''}
                      {g.changePct}%)
                    </div>
                  </div>
                </div>

                <div className="pt-2 border-t border-slate-800/80 space-y-1.5">
                  <div
                    dir="ltr"
                    className="flex items-center justify-between text-[11px] font-mono tabular-nums text-slate-400"
                  >
                    <span>L: {g.low24h}</span>
                    <span>Prev: {g.prevClose}</span>
                    <span>H: {g.high24h}</span>
                  </div>
                  <p className="text-[11px] text-slate-300 leading-snug">
                    {lang === 'en' ? g.noteEn : g.noteAr}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* PART 2: HIGH-IMPACT SHOCK RADAR & QUANTITATIVE PRICE-IMPACT PREDICTOR */}
      {macro && (
        <div
          className={`rounded-2xl p-4 md:p-5 border space-y-4 ${
            macro.tradingWindowStatus === 'BLACKOUT'
              ? 'bg-rose-950/30 border-rose-500/60'
              : macro.tradingWindowStatus === 'CAUTION'
              ? 'bg-amber-950/20 border-amber-500/50'
              : 'bg-slate-950 border-emerald-500/35'
          }`}
        >
          {/* Top Warning Status + Simultaneous Cluster Countdown */}
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-slate-800/80 pb-4">
            <div className="flex items-start gap-3">
              <div className="mt-0.5 shrink-0">
                {macro.tradingWindowStatus === 'BLACKOUT' ? (
                  <ShieldAlert className="w-6 h-6 text-rose-400 animate-pulse" />
                ) : macro.tradingWindowStatus === 'CAUTION' ? (
                  <AlertTriangle className="w-6 h-6 text-amber-400" />
                ) : (
                  <CheckCircle2 className="w-6 h-6 text-emerald-400" />
                )}
              </div>
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs md:text-sm font-bold text-white">
                    {lang === 'en' ? macro.tradingWindowEn : macro.tradingWindowAr}
                  </span>
                  {nextCluster.clusterEvents.length > 1 && (
                    <span className="text-[11px] font-bold px-2 py-0.5 rounded bg-rose-500/15 text-rose-300 border border-rose-500/40 inline-flex items-center gap-1">
                      <Zap className="w-3 h-3" />
                      {t(
                        `عنقود متزامن (${nextCluster.clusterEvents.length} أخبار عالية التأثير معاً)`,
                        `Simultaneous Cluster (${nextCluster.clusterEvents.length} High-Impact Releases)`
                      )}
                    </span>
                  )}
                </div>

                {nextPrimaryEvent && (
                  <div className="text-xs text-slate-300">
                    {t('المحرك الأقرب عالي التأثير:', 'Next High-Impact Catalyst:')}{' '}
                    <b className="text-amber-300">
                      {lang === 'en' ? nextPrimaryEvent.titleEn : nextPrimaryEvent.titleAr}
                    </b>{' '}
                    <span className="text-slate-400">
                      ({lang === 'en' ? nextPrimaryEvent.sourceEn : nextPrimaryEvent.sourceAr})
                    </span>
                    <span className="text-slate-500 mx-1.5">·</span>
                    <span dir="ltr" className="font-mono text-slate-300">
                      {t('السابق:', 'Prev:')} {nextPrimaryEvent.previousFormatted} |{' '}
                      {t('المتوقع:', 'Est:')} {nextPrimaryEvent.forecastFormatted}
                    </span>
                  </div>
                )}
              </div>
            </div>

            {nextPrimaryEvent && (
              <div className="shrink-0 bg-slate-900 border border-slate-700/80 px-4 py-2.5 rounded-xl flex items-center justify-between sm:justify-center gap-4">
                <div>
                  <div className="text-[10px] text-slate-400">
                    {t('العد التنازلي اللحظي للصدمة القادمة', 'Countdown to High-Impact Shock')}
                  </div>
                  <LiveCountdownText
                    timestampMs={nextPrimaryEvent.timestampMs}
                    actualFormatted={nextPrimaryEvent.actualFormatted}
                    lang={lang}
                    className="text-base md:text-lg font-black font-mono tabular-nums text-amber-400 tracking-wider block"
                  />
                </div>
                <div className="border-s border-slate-800 ps-3 text-end font-mono text-xs" dir="ltr">
                  <div className="text-slate-300 font-semibold">
                    {formatEventDateLabel(nextPrimaryEvent.timestampMs, lang, useMakkahUtc).dayLabel}
                  </div>
                  <div className="text-emerald-400 font-bold tabular-nums">
                    {formatEventDateLabel(nextPrimaryEvent.timestampMs, lang, useMakkahUtc).timeLabel}
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Interactive Price-Impact & Directional Prediction Workbench */}
          {nextPrimaryEvent && radarProjection && (
            <div className="space-y-3">
              {/* Asset Selector Strip for Live Shock Simulation */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-bold text-cyan-300">
                  <Zap className="w-4 h-4 text-amber-400 shrink-0" />
                  <span>
                    {t(
                      'محاكي وتوقعات تأثير الخبر على السعر والاتجاه المتوقع:',
                      'Live News Shock & Directional Price Predictor:'
                    )}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-900 border border-slate-800 rounded-lg text-xs">
                  {(
                    [
                      { id: 'XAUUSD', label: t('الذهب XAU', 'Gold XAU') },
                      { id: 'USOIL', label: t('البترول WTI', 'WTI Oil') },
                      { id: 'BTCUSD', label: t('بيتكوين BTC', 'Bitcoin BTC') },
                      { id: 'ETHUSD', label: t('إيثيريوم ETH', 'Ethereum ETH') },
                    ] as { id: AssetType; label: string }[]
                  ).map((a) => (
                    <button
                      key={a.id}
                      type="button"
                      onClick={() => {
                        setPredictorAsset(a.id);
                        if (onSelectAsset) onSelectAsset(a.id);
                      }}
                      className={`px-2.5 py-1 rounded font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                        predictorAsset === a.id
                          ? 'bg-amber-400 text-slate-950'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      {a.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* 3 Quantitative Prediction Metrics Cards */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {/* 1. Expected Volatility Magnitude & Safe SL */}
                <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-3.5 space-y-1.5">
                  <div className="text-[11px] text-slate-400">
                    {t('المدى السعري المتوقع لحظة الخبر', 'Expected Shock Range at Release')}
                  </div>
                  <div className="flex items-baseline gap-2">
                    <span dir="ltr" className="text-xl font-black font-mono tabular-nums text-cyan-300">
                      ±${formatPriceWithDecimals(radarProjection.expectedMoveUsd, radarProjection.decimals)}
                    </span>
                    <span dir="ltr" className="text-xs font-mono font-bold text-slate-300 tabular-nums">
                      (±{radarProjection.expectedMovePct}% · {radarProjection.atrMultiple}× ATR)
                    </span>
                  </div>
                  <div className="text-[11px] text-amber-300 flex items-center gap-1.5 pt-0.5">
                    <Shield className="w-3.5 h-3.5 shrink-0" />
                    <span>
                      {t('أقل مسافة أمان لوقف الخسارة:', 'Min Safe SL Distance:')}{' '}
                      <b dir="ltr" className="font-mono tabular-nums">
                        ±${formatPriceWithDecimals(radarProjection.recommendedSlDistance, radarProjection.decimals)}
                      </b>
                    </span>
                  </div>
                </div>

                {/* 2. Exact Bullish & Bearish Target Price Levels */}
                <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-3.5 space-y-2">
                  <div className="flex items-center justify-between text-[11px] text-slate-400">
                    <span>{t('الأهداف السعرية المحتملة', 'Projected Price Targets')}</span>
                    <span dir="ltr" className="font-mono text-slate-300 tabular-nums">
                      Spot: ${formatPriceWithDecimals(radarProjection.spotPrice, radarProjection.decimals)}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <div className="bg-emerald-950/35 border border-emerald-500/30 rounded-lg p-2">
                      <span className="text-[10px] text-emerald-300 flex items-center gap-1">
                        <ArrowUpRight className="w-3 h-3" />
                        {t('هدف الانفجار الصاعد', 'Bullish Target')}
                      </span>
                      <span dir="ltr" className="font-mono font-black text-emerald-300 tabular-nums text-sm">
                        ${formatPriceWithDecimals(radarProjection.bullTargetPrice, radarProjection.decimals)}
                      </span>
                    </div>
                    <div className="bg-rose-950/35 border border-rose-500/30 rounded-lg p-2">
                      <span className="text-[10px] text-rose-300 flex items-center gap-1">
                        <ArrowDownRight className="w-3 h-3" />
                        {t('هدف الهبوط المتوقع', 'Bearish Target')}
                      </span>
                      <span dir="ltr" className="font-mono font-black text-rose-300 tabular-nums text-sm">
                        ${formatPriceWithDecimals(radarProjection.bearTargetPrice, radarProjection.decimals)}
                      </span>
                    </div>
                  </div>
                </div>

                {/* 3. Pre-Release Consensus Directional Lean */}
                <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-3.5 space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] text-slate-400">
                      {t('الاتجاه المرجح وفق التقديرات', 'Consensus Directional Lean')}
                    </span>
                    <span dir="ltr" className="text-[11px] font-mono font-bold text-slate-300 tabular-nums">
                      {radarProjection.biasConfidencePct}% {t('ثقة', 'Conf')}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span
                      className={`text-xs font-black px-2.5 py-0.5 rounded-md border inline-flex items-center gap-1 ${
                        radarProjection.preReleaseBias === 'BULLISH'
                          ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40'
                          : radarProjection.preReleaseBias === 'BEARISH'
                          ? 'bg-rose-500/15 text-rose-300 border-rose-500/40'
                          : 'bg-amber-500/15 text-amber-300 border-amber-500/40'
                      }`}
                    >
                      {radarProjection.preReleaseBias === 'BULLISH' ? (
                        <>
                          <TrendingUp className="w-3.5 h-3.5" />
                          {t('ميل صعودي متوقع', 'Bullish Lean')}
                        </>
                      ) : radarProjection.preReleaseBias === 'BEARISH' ? (
                        <>
                          <TrendingDown className="w-3.5 h-3.5" />
                          {t('ميل هبوطي متوقع', 'Bearish Lean')}
                        </>
                      ) : (
                        <>
                          <Minus className="w-3.5 h-3.5" />
                          {t('تذبذب ثنائي محايد', 'Two-Way Neutral')}
                        </>
                      )}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-300 leading-snug">
                    {lang === 'en' ? radarProjection.overallSummaryEn : radarProjection.overallSummaryAr}
                  </p>
                </div>
              </div>

              {/* 3-Scenario Directional Matrix (Above Forecast / Below Forecast / Inline) */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5 text-xs">
                {/* Scenario 1: Actual > Forecast */}
                <div className="bg-slate-900/75 border border-slate-800 rounded-xl p-3 flex items-start gap-2.5">
                  <div
                    className={`p-1.5 rounded-lg shrink-0 ${
                      radarProjection.aboveScenarioDir === 'BULLISH'
                        ? 'bg-emerald-500/15 text-emerald-400'
                        : radarProjection.aboveScenarioDir === 'BEARISH'
                        ? 'bg-rose-500/15 text-rose-400'
                        : 'bg-slate-800 text-slate-300'
                    }`}
                  >
                    {radarProjection.aboveScenarioDir === 'BULLISH' ? (
                      <TrendingUp className="w-4 h-4" />
                    ) : radarProjection.aboveScenarioDir === 'BEARISH' ? (
                      <TrendingDown className="w-4 h-4" />
                    ) : (
                      <Minus className="w-4 h-4" />
                    )}
                  </div>
                  <div className="space-y-0.5">
                    <div className="font-bold text-slate-200">
                      {t('إذا جاء الفعلي أعلى من', 'If Actual >')}{' '}
                      <span dir="ltr" className="font-mono text-amber-300">
                        {nextPrimaryEvent.forecastFormatted}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-300 leading-snug">
                      {lang === 'en' ? radarProjection.aboveDetailEn : radarProjection.aboveDetailAr}
                    </p>
                  </div>
                </div>

                {/* Scenario 2: Actual < Forecast */}
                <div className="bg-slate-900/75 border border-slate-800 rounded-xl p-3 flex items-start gap-2.5">
                  <div
                    className={`p-1.5 rounded-lg shrink-0 ${
                      radarProjection.belowScenarioDir === 'BULLISH'
                        ? 'bg-emerald-500/15 text-emerald-400'
                        : radarProjection.belowScenarioDir === 'BEARISH'
                        ? 'bg-rose-500/15 text-rose-400'
                        : 'bg-slate-800 text-slate-300'
                    }`}
                  >
                    {radarProjection.belowScenarioDir === 'BULLISH' ? (
                      <TrendingUp className="w-4 h-4" />
                    ) : radarProjection.belowScenarioDir === 'BEARISH' ? (
                      <TrendingDown className="w-4 h-4" />
                    ) : (
                      <Minus className="w-4 h-4" />
                    )}
                  </div>
                  <div className="space-y-0.5">
                    <div className="font-bold text-slate-200">
                      {t('إذا جاء الفعلي أقل من', 'If Actual <')}{' '}
                      <span dir="ltr" className="font-mono text-amber-300">
                        {nextPrimaryEvent.forecastFormatted}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-300 leading-snug">
                      {lang === 'en' ? radarProjection.belowDetailEn : radarProjection.belowDetailAr}
                    </p>
                  </div>
                </div>

                {/* Scenario 3: Inline */}
                <div className="bg-slate-900/75 border border-slate-800 rounded-xl p-3 flex items-start gap-2.5">
                  <div className="p-1.5 rounded-lg shrink-0 bg-cyan-500/15 text-cyan-300">
                    <Activity className="w-4 h-4" />
                  </div>
                  <div className="space-y-0.5">
                    <div className="font-bold text-slate-200">
                      {t('إذا جاء مطابقاً للتوقع', 'If Inline with Forecast')}
                    </div>
                    <p className="text-[11px] text-slate-300 leading-snug">
                      {lang === 'en' ? radarProjection.inlineDetailEn : radarProjection.inlineDetailAr}
                    </p>
                  </div>
                </div>
              </div>

              {/* Risk Protection Directive */}
              <div className="bg-slate-900/80 border border-slate-800 rounded-lg px-3.5 py-2 text-xs text-amber-200 flex items-center gap-2">
                <ShieldAlert className="w-4 h-4 text-amber-400 shrink-0" />
                <span>
                  {lang === 'en' ? radarProjection.protectionAdviceEn : radarProjection.protectionAdviceAr}
                </span>
              </div>
            </div>
          )}
        </div>
      )}

      {/* PART 3: FILTER TOOLBAR (STATUS + HIGH-IMPACT TOGGLE + ASSET) */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
        {/* Status Switcher + High-Impact Only Pill */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-950 border border-slate-800 rounded-xl text-xs">
            <button
              type="button"
              onClick={() => setStatusFilter('UPCOMING')}
              className={`px-3 py-1.5 rounded-lg font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                statusFilter === 'UPCOMING'
                  ? 'bg-amber-400 text-slate-950 font-bold'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              {t('الأخبار القادمة', 'Upcoming')} ({upcomingCount})
            </button>
            <button
              type="button"
              onClick={() => setStatusFilter('RELEASED')}
              className={`px-3 py-1.5 rounded-lg font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                statusFilter === 'RELEASED'
                  ? 'bg-emerald-400 text-slate-950 font-bold'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              {t('صدرت بالنتائج الفعلية', 'Released (Actuals)')} ({releasedCount})
            </button>
            <button
              type="button"
              onClick={() => setStatusFilter('ALL')}
              className={`px-3 py-1.5 rounded-lg font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                statusFilter === 'ALL'
                  ? 'bg-slate-800 text-white font-bold'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              {t('الكل', 'All')} ({assetFilteredEvents.length})
            </button>
          </div>

          <button
            type="button"
            onClick={() => setHighImpactOnly((v) => !v)}
            className={`px-3 py-2 rounded-xl text-xs font-bold border transition-colors cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
              highImpactOnly
                ? 'bg-rose-500/20 border-rose-500 text-rose-200'
                : 'bg-slate-950 border-slate-800 text-slate-300 hover:border-rose-500/40 hover:text-rose-200'
            }`}
          >
            <ShieldAlert className="w-3.5 h-3.5 text-rose-400" />
            <span>{t('الأخبار القوية فقط', 'High-Impact Only')}</span>
            <span dir="ltr" className="font-mono tabular-nums text-[11px]">
              ({highImpactCount})
            </span>
          </button>
        </div>

        {/* Asset Filter */}
        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-950 border border-slate-800 rounded-xl text-xs">
          <button
            type="button"
            onClick={() => setAssetFilter('ALL')}
            className={`px-3 py-1.5 rounded-lg font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              assetFilter === 'ALL'
                ? 'bg-amber-400 text-slate-950 font-bold'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            {t('جميع الأحداث', 'All Catalysts')}
          </button>
          <button
            type="button"
            onClick={() => setAssetFilter('CURRENT')}
            className={`px-3 py-1.5 rounded-lg font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              assetFilter === 'CURRENT'
                ? 'bg-amber-400 text-slate-950 font-bold'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            {currentAsset === 'XAUUSD'
              ? t('أصل الشارت (الذهب)', 'Active (Gold)')
              : currentAsset === 'USOIL'
              ? t('أصل الشارت (البترول)', 'Active (WTI)')
              : currentAsset === 'BTCUSD'
              ? t('أصل الشارت (بيتكوين)', 'Active (BTC)')
              : t('أصل الشارت (إيثيريوم)', 'Active (ETH)')}
          </button>
          <button
            type="button"
            onClick={() => setAssetFilter('XAUUSD')}
            className={`px-2.5 py-1.5 rounded-lg font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              assetFilter === 'XAUUSD'
                ? 'bg-amber-400 text-slate-950 font-bold'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            {t('الذهب XAU', 'Gold XAU')}
          </button>
          <button
            type="button"
            onClick={() => setAssetFilter('USOIL')}
            className={`px-2.5 py-1.5 rounded-lg font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              assetFilter === 'USOIL'
                ? 'bg-amber-400 text-slate-950 font-bold'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            {t('البترول WTI', 'WTI Oil')}
          </button>
          <button
            type="button"
            onClick={() => setAssetFilter('CRYPTO')}
            className={`px-2.5 py-1.5 rounded-lg font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              assetFilter === 'CRYPTO'
                ? 'bg-amber-400 text-slate-950 font-bold'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            {t('الكريبتو BTC/ETH', 'BTC / ETH')}
          </button>
        </div>
      </div>

      {/* PART 4: LIVE ECONOMIC EVENTS CARDS GRID */}
      {displayedEvents.length === 0 ? (
        <div className="bg-slate-950 border border-slate-800 rounded-xl p-8 text-center text-xs text-slate-400">
          {isLoading
            ? t('جاري جلب الأجندة الاقتصادية اللحظية...', 'Fetching live global economic calendar...')
            : t(
                'لا توجد أحداث مطابقة لهذا الفلتر في النافذة الزمنية الحالية — جرب عرض "جميع الأحداث" أو إلغاء فلتر القوة.',
                'No matching events in this filter slice — switch to "All Catalysts" or disable "High-Impact Only".'
              )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
          {displayedEvents.map((event) => {
            const isGold = event.asset === 'XAUUSD';
            const isOil = event.asset === 'USOIL';
            const diffMs = event.timestampMs - bucketNowMs;
            const isReleased = diffMs <= 0 || event.actualFormatted !== null;
            const isImminent = !isReleased && diffMs <= 3 * 3600 * 1000;
            const { dayLabel, timeLabel } = formatEventDateLabel(
              event.timestampMs,
              lang,
              useMakkahUtc
            );

            const proj = computeAssetNewsProjection(
              event,
              cardTargetAsset,
              cardTargetInstrument,
              macro,
              bucketNowMs
            );

            return (
              <div
                key={event.id}
                className={`bg-slate-950 border rounded-xl p-4 space-y-3 transition-all flex flex-col justify-between ${
                  proj.urgencyTier === 'BLACKOUT'
                    ? 'border-rose-500/80 shadow-[0_0_20px_rgba(244,63,94,0.12)]'
                    : isImminent
                    ? 'border-amber-400/70'
                    : isReleased && event.actualFormatted !== null
                    ? 'border-emerald-500/40'
                    : 'border-slate-800/80 hover:border-slate-700'
                }`}
              >
                <div className="space-y-3">
                  {/* Card Top: Asset Badge, Currency & Impact */}
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={`text-[11px] font-bold px-2 py-0.5 rounded ${
                          isGold
                            ? 'bg-amber-500/15 text-amber-300 border border-amber-500/30'
                            : isOil
                            ? 'bg-sky-500/15 text-sky-300 border border-sky-500/30'
                            : 'bg-indigo-500/15 text-indigo-300 border border-indigo-500/30'
                        }`}
                      >
                        {isGold
                          ? t('الذهب XAU', 'Gold XAU')
                          : isOil
                          ? t('البترول WTI', 'WTI Oil')
                          : t('الذهب والبترول', 'Gold & Oil')}
                      </span>
                      <span
                        dir="ltr"
                        className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded bg-slate-900 text-slate-300 border border-slate-800"
                      >
                        {event.currency}
                      </span>
                      {event.impactForecast?.impactsCrypto && (
                        <span
                          dir="ltr"
                          className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded bg-cyan-500/10 text-cyan-300 border border-cyan-500/25"
                        >
                          BTC/ETH
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {event.expectedVolatility === 'EXTREME' && (
                        <span className="text-[10px] font-black px-1.5 py-0.5 rounded bg-rose-500/20 text-rose-300 border border-rose-500/40">
                          {t('صدمة قصوى', 'EXTREME')}
                        </span>
                      )}
                      <span
                        className={`text-[11px] ${
                          event.impact === 'HIGH'
                            ? 'text-rose-400 font-bold'
                            : 'text-amber-300 font-medium'
                        }`}
                      >
                        {event.impact === 'HIGH'
                          ? t('تأثير عالي', 'High Impact')
                          : t('تأثير متوسط', 'Medium Impact')}
                      </span>
                    </div>
                  </div>

                  {/* Title & Official Source */}
                  <div>
                    <h4 className="text-xs md:text-sm font-bold text-white leading-snug">
                      {lang === 'en' ? event.titleEn : event.titleAr}
                    </h4>
                    <div className="text-[11px] text-slate-400 mt-0.5">
                      {lang === 'en' ? event.sourceEn : event.sourceAr}
                    </div>
                  </div>

                  {/* Real Date, Exact Time & Live Ticking Countdown */}
                  <div className="bg-slate-900/90 p-2.5 rounded-lg border border-slate-800/80 flex items-center justify-between gap-2 text-xs">
                    <div>
                      <span className="text-[10px] text-slate-500 block">
                        {dayLabel}
                      </span>
                      <span dir="ltr" className="font-mono font-bold text-slate-200 tabular-nums">
                        {timeLabel}
                      </span>
                    </div>

                    <div className="text-end">
                      <span className="text-[10px] text-slate-500 block">
                        {isReleased
                          ? t('حالة الخبر', 'Release Status')
                          : t('العد التنازلي الحي', 'Live Countdown')}
                      </span>
                      <LiveCountdownText
                        timestampMs={event.timestampMs}
                        actualFormatted={event.actualFormatted}
                        lang={lang}
                        className={`font-mono font-bold tabular-nums ${
                          isReleased
                            ? 'text-emerald-400'
                            : isImminent
                            ? 'text-rose-400'
                            : 'text-amber-300'
                        }`}
                      />
                    </div>
                  </div>

                  {/* Official Previous / Forecast / Live Actual Strip */}
                  <div className="grid grid-cols-3 gap-1.5 text-center text-xs font-mono">
                    <div className="bg-slate-900/60 p-1.5 rounded border border-slate-800">
                      <span className="text-[10px] text-slate-500 font-sans block">
                        {t('السابق', 'Previous')}
                      </span>
                      <span dir="ltr" className="text-slate-300 tabular-nums">
                        {event.previousFormatted}
                      </span>
                    </div>

                    <div className="bg-slate-900/60 p-1.5 rounded border border-slate-800">
                      <span className="text-[10px] text-slate-500 font-sans block">
                        {t('المتوقع', 'Consensus')}
                      </span>
                      <span dir="ltr" className="text-amber-300 font-bold tabular-nums">
                        {event.forecastFormatted}
                      </span>
                    </div>

                    <div
                      className={`p-1.5 rounded border ${
                        event.actualFormatted !== null
                          ? event.surpriseDirection === 'BEAT'
                            ? 'bg-emerald-950/40 border-emerald-500/40'
                            : event.surpriseDirection === 'MISS'
                            ? 'bg-rose-950/40 border-rose-500/40'
                            : 'bg-sky-950/40 border-sky-500/40'
                          : 'bg-slate-900/40 border-slate-800/60'
                      }`}
                    >
                      <span className="text-[10px] text-slate-400 font-sans block">
                        {t('الفعلي', 'Actual')}
                      </span>
                      <span
                        dir="ltr"
                        className={`font-bold tabular-nums ${
                          event.actualFormatted !== null
                            ? event.surpriseDirection === 'BEAT'
                              ? 'text-emerald-400'
                              : event.surpriseDirection === 'MISS'
                              ? 'text-rose-400'
                              : 'text-sky-300'
                            : 'text-slate-500'
                        }`}
                      >
                        {event.actualFormatted ?? t('لم يصدر', 'Pending')}
                      </span>
                    </div>
                  </div>

                  {/* Quantitative Price-Impact & Directional Scenario Box */}
                  <div className="bg-slate-900/75 border border-slate-800/90 rounded-lg p-2.5 space-y-2">
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <span className="text-slate-400">
                        {t('توقع الأثر', 'Impact Est')}{' '}
                        <b dir="ltr" className="font-mono text-slate-200">
                          ({cardTargetAsset})
                        </b>
                        :
                      </span>
                      <div className="flex items-center gap-1.5">
                        <span dir="ltr" className="font-mono font-black text-cyan-300 tabular-nums">
                          ±${formatPriceWithDecimals(proj.expectedMoveUsd, proj.decimals)}
                        </span>
                        <span
                          className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${
                            proj.preReleaseBias === 'BULLISH'
                              ? 'bg-emerald-500/15 text-emerald-300'
                              : proj.preReleaseBias === 'BEARISH'
                              ? 'bg-rose-500/15 text-rose-300'
                              : 'bg-slate-800 text-slate-300'
                          }`}
                        >
                          {proj.preReleaseBias === 'BULLISH'
                            ? t('صعود متوقع', 'Bull Lean')
                            : proj.preReleaseBias === 'BEARISH'
                            ? t('هبوط متوقع', 'Bear Lean')
                            : t('تذبذب مزدوج', 'Two-Way')}
                        </span>
                      </div>
                    </div>

                    {event.actualFormatted !== null ? (
                      <div className="text-[11px] leading-snug text-emerald-300 bg-emerald-950/30 border border-emerald-500/30 rounded px-2 py-1.5">
                        {lang === 'en' ? proj.overallSummaryEn : proj.overallSummaryAr}
                      </div>
                    ) : (
                      <div className="space-y-1 text-[11px]">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-slate-400">
                            {t('أعلى من المتوقع:', 'Above Est:')}
                          </span>
                          <span
                            className={`font-semibold inline-flex items-center gap-1 ${
                              proj.aboveScenarioDir === 'BULLISH'
                                ? 'text-emerald-400'
                                : proj.aboveScenarioDir === 'BEARISH'
                                ? 'text-rose-400'
                                : 'text-slate-300'
                            }`}
                          >
                            {proj.aboveScenarioDir === 'BULLISH' ? (
                              <>
                                <ArrowUpRight className="w-3 h-3" />
                                {t('صعود نحو', 'Up →')}
                                <span dir="ltr" className="font-mono tabular-nums">
                                  ${formatPriceWithDecimals(proj.bullTargetPrice, proj.decimals)}
                                </span>
                              </>
                            ) : proj.aboveScenarioDir === 'BEARISH' ? (
                              <>
                                <ArrowDownRight className="w-3 h-3" />
                                {t('هبوط نحو', 'Down →')}
                                <span dir="ltr" className="font-mono tabular-nums">
                                  ${formatPriceWithDecimals(proj.bearTargetPrice, proj.decimals)}
                                </span>
                              </>
                            ) : (
                              t('تذبذب نطاقي', 'Range Whipsaw')
                            )}
                          </span>
                        </div>

                        <div className="flex items-center justify-between gap-2">
                          <span className="text-slate-400">
                            {t('أقل من المتوقع:', 'Below Est:')}
                          </span>
                          <span
                            className={`font-semibold inline-flex items-center gap-1 ${
                              proj.belowScenarioDir === 'BULLISH'
                                ? 'text-emerald-400'
                                : proj.belowScenarioDir === 'BEARISH'
                                ? 'text-rose-400'
                                : 'text-slate-300'
                            }`}
                          >
                            {proj.belowScenarioDir === 'BULLISH' ? (
                              <>
                                <ArrowUpRight className="w-3 h-3" />
                                {t('صعود نحو', 'Up →')}
                                <span dir="ltr" className="font-mono tabular-nums">
                                  ${formatPriceWithDecimals(proj.bullTargetPrice, proj.decimals)}
                                </span>
                              </>
                            ) : proj.belowScenarioDir === 'BEARISH' ? (
                              <>
                                <ArrowDownRight className="w-3 h-3" />
                                {t('هبوط نحو', 'Down →')}
                                <span dir="ltr" className="font-mono tabular-nums">
                                  ${formatPriceWithDecimals(proj.bearTargetPrice, proj.decimals)}
                                </span>
                              </>
                            ) : (
                              t('تفاعل محايد', 'Neutral Swing')
                            )}
                          </span>
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                {/* Institutional Desk Guidance */}
                <p className="text-[11px] text-slate-400 leading-normal border-t border-slate-800/80 pt-2">
                  {lang === 'en' ? event.institutionalRuleEn : event.institutionalRuleAr}
                </p>
              </div>
            );
          })}
        </div>
      )}

      {/* Source Provenance Footer */}
      {macro && (
        <div className="bg-slate-950 border border-slate-800/80 rounded-xl px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-[11px] text-slate-400">
          <span>
            {t('مصدر الأجندة:', 'Calendar Feed:')}{' '}
            <b className="text-slate-300">{macro.calendarSource}</b>
          </span>
          <span>
            {t('مصدر التذبذب المؤسساتي:', 'Volatility Feed:')}{' '}
            <b className="text-slate-300">{macro.volatilitySource}</b>
          </span>
        </div>
      )}
    </section>
  );
};
