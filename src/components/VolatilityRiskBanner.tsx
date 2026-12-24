import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowUpRight,
  BellRing,
  ShieldAlert,
  TrendingDown,
  TrendingUp,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { AssetType, LiveMacroResponse, LiveMarketResponse } from '../types/market';
import { useLanguage } from '../i18n/LanguageContext';
import {
  computeAssetNewsProjection,
  groupSimultaneousEvents,
  isEventRelevantToAsset,
} from '../utils/newsImpactPredictor';
import { playPriceAlertChime, primeAlertAudio } from '../utils/alertSound';

interface VolatilityRiskBannerProps {
  selectedAsset: AssetType;
  liveMarket: LiveMarketResponse | null;
  liveMacro: LiveMacroResponse | null;
  onOpenRiskNews: () => void;
}

function pad2(n: number): string {
  return String(Math.max(0, Math.floor(n))).padStart(2, '0');
}

function formatCountdownShort(diffMs: number, lang: 'ar' | 'en'): string {
  if (diffMs <= 0) {
    const absMin = Math.floor(Math.abs(diffMs) / 60_000);
    if (absMin <= 2) return lang === 'en' ? 'LIVE RELEASE' : 'يصدر الآن';
    return lang === 'en' ? `-${absMin}m` : `منذ ${absMin}د`;
  }
  const totalSec = Math.floor(diffMs / 1000);
  const days = Math.floor(totalSec / 86400);
  const hours = Math.floor((totalSec % 86400) / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  if (days > 0) return `${days}d ${pad2(hours)}:${pad2(mins)}:${pad2(secs)}`;
  return `${pad2(hours)}:${pad2(mins)}:${pad2(secs)}`;
}

export const VolatilityRiskBanner: React.FC<VolatilityRiskBannerProps> = ({
  selectedAsset,
  liveMarket,
  liveMacro,
  onOpenRiskNews,
}) => {
  const { lang, t } = useLanguage();
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [newsAlarmSound, setNewsAlarmSound] = useState<boolean>(() => {
    try {
      return localStorage.getItem('market_mirror_news_alarm_v1') !== '0';
    } catch {
      return true;
    }
  });
  const firedAlarmIdsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    try {
      localStorage.setItem('market_mirror_news_alarm_v1', newsAlarmSound ? '1' : '0');
    } catch {
      // ignore storage errors
    }
  }, [newsAlarmSound]);

  useEffect(() => {
    const timer = setInterval(() => {
      if (!document.hidden) setNowMs(Date.now());
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  const riskSummary = useMemo(() => {
    const gvz = liveMacro?.volatilityGauges.find((g) => g.symbol === 'GVZ');
    const ovx = liveMacro?.volatilityGauges.find((g) => g.symbol === 'OVX');
    const vix = liveMacro?.volatilityGauges.find((g) => g.symbol === 'VIX');

    const activeGauge =
      selectedAsset === 'XAUUSD' ? gvz : selectedAsset === 'USOIL' ? ovx : vix;
    const activeInst = liveMarket?.instruments.find((i) => i.symbol === selectedAsset);

    const realizedExpansionRatio =
      activeInst && activeInst.atr14 > 0
        ? Number(((activeInst.high24h - activeInst.low24h) / activeInst.atr14).toFixed(2))
        : 1;

    const absDayPct = activeInst ? Math.abs(activeInst.changePct) : 0;
    const isSevereRealizedMove =
      (selectedAsset === 'XAUUSD' && (absDayPct >= 1.35 || realizedExpansionRatio >= 2.8)) ||
      (selectedAsset === 'USOIL' && (absDayPct >= 2.2 || realizedExpansionRatio >= 2.8)) ||
      (selectedAsset === 'BTCUSD' && (absDayPct >= 4.0 || realizedExpansionRatio >= 2.8)) ||
      (selectedAsset === 'ETHUSD' && (absDayPct >= 4.8 || realizedExpansionRatio >= 2.8));

    const isImpliedExtreme =
      activeGauge?.regime === 'EXTREME' || vix?.regime === 'EXTREME';
    const isImpliedElevated =
      activeGauge?.regime === 'ELEVATED' || vix?.regime === 'ELEVATED';

    const events = liveMacro?.events ?? [];
    const relevantHighEvents = events.filter(
      (ev) => ev.impact === 'HIGH' && isEventRelevantToAsset(ev, selectedAsset)
    );

    const { clusterEvents, primaryEvent, diffMs } = groupSimultaneousEvents(
      relevantHighEvents.length > 0
        ? relevantHighEvents
        : events.filter((ev) => ev.impact === 'HIGH'),
      nowMs
    );

    const isNewsBlackout =
      liveMacro?.tradingWindowStatus === 'BLACKOUT' ||
      (diffMs !== null && diffMs <= 30 * 60_000 && diffMs >= -15 * 60_000);
    const isNewsImminent =
      !isNewsBlackout &&
      ((diffMs !== null && diffMs > 0 && diffMs <= 3 * 3600_000) ||
        liveMacro?.tradingWindowStatus === 'CAUTION');

    let level: 'CRITICAL' | 'WARNING' | 'NORMAL' = 'NORMAL';
    if (isNewsBlackout || (isImpliedExtreme && isSevereRealizedMove)) {
      level = 'CRITICAL';
    } else if (isNewsImminent || isImpliedExtreme || isImpliedElevated || isSevereRealizedMove) {
      level = 'WARNING';
    }

    const impliedDailyMoveUsd = activeGauge?.impliedDailyMoveUsd
      ? activeGauge.impliedDailyMoveUsd
      : activeInst
      ? Number((activeInst.atr14 * 1.45).toFixed(2))
      : null;

    const projection = primaryEvent
      ? computeAssetNewsProjection(primaryEvent, selectedAsset, activeInst, liveMacro, nowMs)
      : null;

    const liquidityFlows = liveMacro?.liquidityFlows;

    return {
      level,
      gvz,
      ovx,
      vix,
      activeGauge,
      activeInst,
      realizedExpansionRatio,
      isSevereRealizedMove,
      isNewsBlackout,
      isNewsImminent,
      clusterEvents,
      primaryEvent,
      diffMs,
      impliedDailyMoveUsd,
      projection,
      liquidityFlows,
    };
  }, [liveMacro, liveMarket, selectedAsset, nowMs]);

  // Audible chime trigger once a High-Impact release enters the critical 15m blackout window
  useEffect(() => {
    if (!newsAlarmSound || !riskSummary.primaryEvent || riskSummary.diffMs === null) return;
    if (
      riskSummary.diffMs <= 15 * 60_000 &&
      riskSummary.diffMs >= -2 * 60_000 &&
      !firedAlarmIdsRef.current.has(riskSummary.primaryEvent.id)
    ) {
      firedAlarmIdsRef.current.add(riskSummary.primaryEvent.id);
      playPriceAlertChime('BELOW');
    }
  }, [newsAlarmSound, riskSummary.primaryEvent, riskSummary.diffMs]);

  if (!liveMacro && !liveMarket) return null;

  const {
    level,
    gvz,
    ovx,
    vix,
    activeGauge,
    activeInst,
    realizedExpansionRatio,
    isSevereRealizedMove,
    isNewsBlackout,
    isNewsImminent,
    clusterEvents,
    primaryEvent,
    diffMs,
    impliedDailyMoveUsd,
    projection,
    liquidityFlows,
  } = riskSummary;

  const containerCls =
    level === 'CRITICAL'
      ? 'bg-rose-950/35 border-rose-500/65 text-rose-100'
      : level === 'WARNING'
      ? 'bg-amber-950/25 border-amber-500/50 text-amber-100'
      : 'bg-slate-900/75 border-slate-800 text-slate-200';

  const headlineText = isNewsBlackout
    ? t(
        'تحذير حظر أخبار خطيرة: السوق في نافذة صدور خبر عالي التأثير — تجنّب الأوامر الفورية لحماية رأس المال',
        'CRITICAL NEWS BLACKOUT: High-Impact Macro Release Window — Suspend New Market Orders'
      )
    : level === 'CRITICAL'
    ? t(
        'إنذار تذبذب سعري شديد: اتساع حاد في النطاق اليومي وتقلب مؤسساتي مرتفع — خفّض حجم العقد 50%',
        'SEVERE VOLATILITY ALERT: Extreme Intraday Expansion + Elevated Implied Volatility — Cut Size 50%'
      )
    : isNewsImminent
    ? t(
        'تنبيه اقتراب خبر اقتصادي خطير: تذبذب متوقع في السيولة — التزم بوقف خسارة موسّع وفق ATR',
        'HIGH-IMPACT NEWS APPROACHING: Liquidity Widening Expected — Use ATR-Buffered Stops'
      )
    : isSevereRealizedMove || activeGauge?.regime === 'ELEVATED' || activeGauge?.regime === 'EXTREME'
    ? t(
        'تذبذب سعري مرتفع حالياً: حركة يومية متسارعة — راقب مناطق السيولة وتجنب الوقف الضيق',
        'ELEVATED VOLATILITY REGIME: Expanded Intraday Range — Avoid Tight Stop Placement'
      )
    : t(
        'حالة التذبذب والأخبار مستقرة: سيولة طبيعية — التزم بالتحليل الهندسي وإدارة المخاطرة',
        'NORMAL VOLATILITY & NEWS WINDOW: Balanced Liquidity — Standard Quantitative Risk Rules Apply'
      );

  const assetLabel =
    selectedAsset === 'XAUUSD'
      ? t('الذهب XAU', 'Gold XAU')
      : selectedAsset === 'USOIL'
      ? t('البترول WTI', 'WTI Oil')
      : selectedAsset === 'BTCUSD'
      ? t('البيتكوين BTC', 'Bitcoin BTC')
      : t('الإيثيريوم ETH', 'Ethereum ETH');

  return (
    <div className="max-w-7xl w-full mx-auto px-4 md:px-6 lg:px-8 pt-4">
      <div
        role="status"
        className={`rounded-xl border px-4 py-3 flex flex-col lg:flex-row lg:items-center justify-between gap-3 transition-colors ${containerCls}`}
      >
        {/* Left: Risk Verdict, Expected News Move & Guidance */}
        <div className="flex items-start gap-3 min-w-0">
          <div className="mt-0.5 shrink-0">
            {level === 'CRITICAL' ? (
              <ShieldAlert className="w-5 h-5 text-rose-400" />
            ) : level === 'WARNING' ? (
              <AlertTriangle className="w-5 h-5 text-amber-400" />
            ) : (
              <Activity className="w-5 h-5 text-emerald-400" />
            )}
          </div>

          <div className="space-y-1 min-w-0">
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs md:text-sm font-bold">
              <span
                className={
                  level === 'CRITICAL'
                    ? 'text-rose-300'
                    : level === 'WARNING'
                    ? 'text-amber-300'
                    : 'text-emerald-300'
                }
              >
                {headlineText}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-300">
              <span>
                {t(`تذبذب ${assetLabel}:`, `${assetLabel} Vol:`)}{' '}
                <b dir="ltr" className="font-mono tabular-nums text-white">
                  {activeGauge ? `${activeGauge.symbol} ${activeGauge.value}%` : '—'}
                </b>
              </span>
              {impliedDailyMoveUsd !== null && (
                <>
                  <span className="text-slate-600" aria-hidden="true">·</span>
                  <span>
                    {t('التأرجح اليومي (1σ):', 'Implied 1σ:')}{' '}
                    <b dir="ltr" className="font-mono tabular-nums text-amber-300">
                      ±${impliedDailyMoveUsd}
                    </b>
                  </span>
                </>
              )}
              {projection && (
                <>
                  <span className="text-slate-600" aria-hidden="true">·</span>
                  <span className="inline-flex items-center gap-1">
                    {projection.preReleaseBias === 'BULLISH' ? (
                      <TrendingUp className="w-3.5 h-3.5 text-emerald-400" />
                    ) : projection.preReleaseBias === 'BEARISH' ? (
                      <TrendingDown className="w-3.5 h-3.5 text-rose-400" />
                    ) : null}
                    <span>
                      {t('تأثير الخبر المتوقع:', 'Expected Shock:')}{' '}
                      <b dir="ltr" className="font-mono tabular-nums text-cyan-300">
                        ±${projection.expectedMoveUsd} ({projection.expectedMovePct}%)
                      </b>{' '}
                      <span
                        className={
                          projection.preReleaseBias === 'BULLISH'
                            ? 'text-emerald-300 font-bold'
                            : projection.preReleaseBias === 'BEARISH'
                            ? 'text-rose-300 font-bold'
                            : 'text-amber-300 font-semibold'
                        }
                      >
                        ·{' '}
                        {projection.preReleaseBias === 'BULLISH'
                          ? t('ميل صعودي للإجماع', 'Bullish Lean')
                          : projection.preReleaseBias === 'BEARISH'
                          ? t('ميل هبوطي للإجماع', 'Bearish Lean')
                          : t('تذبذب ثنائي الاتجاه', 'Two-Way Shock')}
                      </span>
                    </span>
                  </span>
                </>
              )}
              {activeInst && (
                <>
                  <span className="text-slate-600 hidden md:inline" aria-hidden="true">·</span>
                  <span className="hidden md:inline">
                    {t('المدى / ATR:', 'Range/ATR:')}{' '}
                    <b
                      dir="ltr"
                      className={`font-mono tabular-nums ${
                        realizedExpansionRatio >= 2.6 ? 'text-rose-300' : 'text-cyan-300'
                      }`}
                    >
                      {realizedExpansionRatio}×
                    </b>
                  </span>
                </>
              )}
              {gvz && ovx && vix && (
                <>
                  <span className="text-slate-600 hidden xl:inline" aria-hidden="true">·</span>
                  <span dir="ltr" className="hidden xl:inline font-mono tabular-nums text-slate-400">
                    GVZ {gvz.value} · OVX {ovx.value} · VIX {vix.value}
                  </span>
                </>
              )}
            </div>

            {liquidityFlows?.hasMassiveAlert && (
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] pt-0.5 text-cyan-200 font-semibold">
                <span>
                  {lang === 'en' ? liquidityFlows.alertHeadlineEn : liquidityFlows.alertHeadlineAr}
                </span>
                <span className="text-slate-500" aria-hidden="true">·</span>
                <span className="text-slate-300 font-normal">
                  {lang === 'en' ? liquidityFlows.alertDetailEn : liquidityFlows.alertDetailAr}
                </span>
              </div>
            )}
          </div>
        </div>

        {/* Right: Next Dangerous Release Cluster Countdown, Audible Alarm Toggle & Deep Dive Button */}
        <div className="flex flex-wrap items-center justify-between lg:justify-end gap-2.5 shrink-0">
          {primaryEvent && diffMs !== null && (
            <div className="bg-slate-950/85 border border-slate-800/90 rounded-lg px-3 py-1.5 flex items-center gap-2.5 text-xs">
              <BellRing
                className={`w-3.5 h-3.5 shrink-0 ${
                  isNewsBlackout
                    ? 'text-rose-400'
                    : isNewsImminent
                    ? 'text-amber-400'
                    : 'text-cyan-400'
                }`}
              />
              <div className="min-w-0 max-w-[220px]">
                <div className="text-[10px] text-slate-400 truncate">
                  {lang === 'en' ? primaryEvent.titleEn : primaryEvent.titleAr}
                  {clusterEvents.length > 1 ? ` (+${clusterEvents.length - 1})` : ''}
                </div>
                <div dir="ltr" className="font-mono tabular-nums font-bold text-amber-300">
                  {formatCountdownShort(diffMs, lang)}
                </div>
              </div>
            </div>
          )}

          <button
            type="button"
            onClick={() => {
              primeAlertAudio();
              setNewsAlarmSound((v) => !v);
            }}
            title={t('تنبيه صوتي تلقائي قبل صدور الأخبار القوية بـ 15 دقيقة', 'Auto chime alert 15m before high-impact news')}
            className={`px-2.5 py-2 rounded-lg border text-xs font-semibold transition-colors cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
              newsAlarmSound
                ? 'bg-amber-500/15 border-amber-500/40 text-amber-300'
                : 'bg-slate-950/90 border-slate-800 text-slate-400 hover:text-white'
            }`}
          >
            {newsAlarmSound ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
            <span className="hidden sm:inline">
              {newsAlarmSound ? t('جرس الأخبار مفعّل', 'News Alarm On') : t('صامت', 'Muted')}
            </span>
          </button>

          <button
            type="button"
            onClick={onOpenRiskNews}
            className="px-3 py-2 rounded-lg bg-slate-950/90 hover:bg-slate-800 border border-slate-700 text-xs font-bold text-slate-200 hover:text-amber-300 transition-colors cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <span>{t('الأجندة وتوقعات الأخبار', 'News & Impact Forecast')}</span>
            <ArrowUpRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
};
