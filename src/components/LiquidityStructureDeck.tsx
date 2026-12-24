import React, { useState } from 'react';
import {
  Layers,
  Target,
  ShieldAlert,
  TrendingUp,
  TrendingDown,
  Crosshair,
  BarChart3,
  ArrowRightLeft,
} from 'lucide-react';
import { ChartStructureMap, TimeframeType } from '../types/market';
import { useLanguage } from '../i18n/LanguageContext';

interface LiquidityStructureDeckProps {
  structureMap: ChartStructureMap | null;
  isLoading?: boolean;
  onSelectTimeframe?: (tf: TimeframeType) => void;
}

type DeckViewTab = 'ALL' | 'FIBONACCI' | 'CLUSTERS_WALLS' | 'STOP_HUNTS_PATHS';

function formatPrice(val: number, decimals: number): string {
  return val.toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

export const LiquidityStructureDeck: React.FC<LiquidityStructureDeckProps> = ({
  structureMap,
  isLoading = false,
  onSelectTimeframe,
}) => {
  const { lang, t } = useLanguage();
  const [activeView, setActiveView] = useState<DeckViewTab>('ALL');

  if (!structureMap) {
    return (
      <div className="bg-slate-900/70 border border-slate-800 rounded-xl p-6 text-xs text-slate-400">
        {isLoading
          ? t(
              'جاري احتساب مستويات الفيبوناتشي والتكتلات السعرية ومناطق صيد الاستوبات من البيانات الحية...',
              'Computing live Fibonacci geometry, Volume-at-Price clusters, Brick Walls, and Stop-Hunt pools...'
            )
          : t(
              'اختر أصلاً من السوق الحقيقي لعرض خريطة السيولة والفيبوناتشي وصيد الاستوبات.',
              'Switch to the live market feed to inspect real-time Fibonacci, clusters, and stop-hunt pools.'
            )}
      </div>
    );
  }

  const dec = structureMap.decimals;
  const fib = structureMap.fibonacci;
  const spot = structureMap.currentPrice;

  const showFib = activeView === 'ALL' || activeView === 'FIBONACCI';
  const showClustersWalls = activeView === 'ALL' || activeView === 'CLUSTERS_WALLS';
  const showHuntsPaths = activeView === 'ALL' || activeView === 'STOP_HUNTS_PATHS';

  return (
    <section
      aria-label={t(
        'تفصيل مناطق الفيبوناتشي والتكتلات وصيد الاستوبات',
        'Fibonacci, Liquidity Clusters, Brick Walls & Stop-Hunt Breakdown'
      )}
      className="neon-panel rounded-xl p-4 sm:p-5 space-y-5"
    >
      {/* Header & Section Tabs */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-4 border-b border-slate-800">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <Layers className="w-4 h-4 text-amber-400 shrink-0" />
            <h3 className="text-base font-bold text-white tracking-tight">
              {t(
                'خريطة السيولة التفصيلية: الفيبوناتشي · الجدران · التكتلات · صيد الاستوبات والمسارات',
                'Institutional Structure Deck: Fibonacci · Brick Walls · Clusters · Stop-Hunts & Paths'
              )}
            </h3>
          </div>
          <p className="text-xs text-slate-400">
            {t(
              `تحليل كمي لحظي على آخر ${structureMap.analyzedBarsCount} شمعة (${structureMap.timeframe}) — وحدة القياس: `,
              `Live quantitative breakdown across the last ${structureMap.analyzedBarsCount} OHLCV bars (${structureMap.timeframe}) — Flow unit: `
            )}
            <span dir="ltr" className="font-mono text-slate-300">
              {structureMap.volumeUnitLabel}
            </span>
            <span className="mx-1.5 text-slate-600">|</span>
            {t('السعر الحالي:', 'Spot:')}{' '}
            <span dir="ltr" className="font-mono tabular-nums text-amber-300 font-semibold">
              {formatPrice(spot, dec)}
            </span>
            <span className="mx-1.5 text-slate-600">|</span>
            <span dir="ltr" className="font-mono tabular-nums text-slate-300">
              ATR(14): {formatPrice(structureMap.atr14, dec)}
            </span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 bg-slate-950 border border-slate-800 rounded-lg p-1 text-xs">
          {[
            { id: 'ALL' as DeckViewTab, label: t('عرض شامل', 'Full Breakdown') },
            { id: 'FIBONACCI' as DeckViewTab, label: t('الفيبوناتشي', 'Fibonacci') },
            {
              id: 'CLUSTERS_WALLS' as DeckViewTab,
              label: t('التكتلات والجدران', 'Clusters & Walls'),
            },
            {
              id: 'STOP_HUNTS_PATHS' as DeckViewTab,
              label: t('صيد الاستوبات والمسارات', 'Stop-Hunts & Paths'),
            },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveView(tab.id)}
              className={`px-3 py-1.5 rounded-md font-medium transition-colors cursor-pointer whitespace-nowrap ${
                activeView === tab.id
                  ? 'bg-slate-800 text-amber-300 font-semibold'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Quick Key Performance Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-slate-950/75 border border-slate-800 rounded-lg p-3 space-y-1">
          <div className="text-[11px] text-slate-400 font-medium">
            {t('موجة الفيبوناتشي الفاعلة', 'Active Fibonacci Swing')}
          </div>
          <div className="text-sm font-bold text-white flex items-center gap-1.5">
            {fib.direction === 'UPSWING' ? (
              <TrendingUp className="w-4 h-4 text-emerald-400 shrink-0" />
            ) : (
              <TrendingDown className="w-4 h-4 text-rose-400 shrink-0" />
            )}
            <span>
              {fib.direction === 'UPSWING'
                ? t('موجة صاعدة', 'Upswing')
                : t('موجة هابطة', 'Downswing')}
            </span>
          </div>
          <div dir="ltr" className="text-[11px] font-mono tabular-nums text-amber-300">
            GP: {formatPrice(fib.goldenPocketLow, dec)} – {formatPrice(fib.goldenPocketHigh, dec)}
          </div>
        </div>

        <div className="bg-slate-950/75 border border-slate-800 rounded-lg p-3 space-y-1">
          <div className="text-[11px] text-slate-400 font-medium">
            {t('نقطة تمركز السيولة (POC)', 'Point of Control (POC)')}
          </div>
          {(() => {
            const poc = structureMap.clusters.find((c) => c.side === 'POC_BALANCE') ?? structureMap.clusters[0];
            if (!poc) return <div className="text-xs text-slate-500">—</div>;
            return (
              <>
                <div dir="ltr" className="text-sm font-bold font-mono tabular-nums text-sky-300">
                  {formatPrice(poc.midPrice, dec)}
                </div>
                <div dir="ltr" className="text-[11px] font-mono tabular-nums text-slate-400">
                  {poc.volumeSharePct}% vol · {poc.volumeFormatted}
                </div>
              </>
            );
          })()}
        </div>

        <div className="bg-slate-950/75 border border-slate-800 rounded-lg p-3 space-y-1">
          <div className="text-[11px] text-slate-400 font-medium">
            {t('أقرب تكتل صيد استوبات', 'Closest Stop-Hunt Pool')}
          </div>
          {(() => {
            const closestHunt = [...structureMap.stopHuntPools].sort(
              (a, b) => Math.abs(a.distancePct) - Math.abs(b.distancePct)
            )[0];
            if (!closestHunt) return <div className="text-xs text-slate-500">—</div>;
            return (
              <>
                <div
                  dir="ltr"
                  className={`text-sm font-bold font-mono tabular-nums ${
                    closestHunt.side === 'BSL_ABOVE' ? 'text-rose-300' : 'text-emerald-300'
                  }`}
                >
                  {closestHunt.side === 'BSL_ABOVE' ? 'BSL ↑' : 'SSL ↓'}{' '}
                  {formatPrice(closestHunt.triggerPrice, dec)}
                </div>
                <div dir="ltr" className="text-[11px] font-mono tabular-nums text-slate-400">
                  Sweep Prob: {closestHunt.sweepProbabilityPct}% ({closestHunt.distancePct > 0 ? `+${closestHunt.distancePct}` : closestHunt.distancePct}%)
                </div>
              </>
            );
          })()}
        </div>

        <div className="bg-slate-950/75 border border-slate-800 rounded-lg p-3 space-y-1">
          <div className="text-[11px] text-slate-400 font-medium">
            {t('الاتجاه المرجح الأعلى', 'Dominant Forward Path')}
          </div>
          {(() => {
            const topPath = structureMap.pricePaths[0];
            if (!topPath) return <div className="text-xs text-slate-500">—</div>;
            return (
              <>
                <div
                  className={`text-sm font-bold ${
                    topPath.bias === 'BULLISH'
                      ? 'text-emerald-400'
                      : topPath.bias === 'BEARISH'
                      ? 'text-rose-400'
                      : 'text-slate-300'
                  }`}
                >
                  {topPath.bias === 'BULLISH'
                    ? t('مسار صاعد', 'Bullish Trajectory')
                    : t('مسار هابط', 'Bearish Trajectory')}{' '}
                  <span dir="ltr" className="font-mono tabular-nums">
                    ({topPath.probabilityPct}%)
                  </span>
                </div>
                <div dir="ltr" className="text-[11px] font-mono tabular-nums text-slate-400">
                  Target: {formatPrice(topPath.targetPrice, dec)}
                </div>
              </>
            );
          })()}
        </div>
      </div>

      {/* SECTION 1: Auto-Fibonacci Ladder & Golden Pocket */}
      {showFib && (
        <div className="bg-slate-950/60 border border-slate-800 rounded-xl p-4 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-slate-800/80">
            <div>
              <h4 className="text-sm font-bold text-amber-300 flex items-center gap-2">
                <Target className="w-4 h-4" />
                <span>
                  {t(
                    '١. خريطة الفيبوناتشي التلقائية ومنطقة الجيب الذهبي (Golden Pocket 61.8%–65%)',
                    '1. Auto-Fibonacci Retracement, Extensions & 61.8%–65% Golden Pocket'
                  )}
                </span>
              </h4>
              <p className="text-xs text-slate-300 mt-1">
                {lang === 'en' ? fib.summaryEn : fib.summaryAr}
              </p>
            </div>
            <div className="text-xs font-medium text-sky-300 bg-slate-900 border border-slate-800 rounded-lg px-3 py-1.5 shrink-0">
              {lang === 'en' ? fib.currentZoneLabelEn : fib.currentZoneLabelAr}
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs text-start border-collapse">
              <thead>
                <tr className="border-b border-slate-800 text-slate-400 text-[11px]">
                  <th className="py-2 px-2 text-start font-semibold">{t('النسبة', 'Ratio')}</th>
                  <th className="py-2 px-2 text-start font-semibold">{t('السعر الدقيق', 'Price Level')}</th>
                  <th className="py-2 px-2 text-start font-semibold">{t('البعد عن السعر', 'Distance')}</th>
                  <th className="py-2 px-2 text-start font-semibold">{t('الدور الهيكلي والتفاعل المتوقع', 'Institutional Role')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {fib.levels.map((lvl) => (
                  <tr
                    key={lvl.label}
                    className={
                      lvl.isGoldenPocket
                        ? 'bg-amber-500/10'
                        : lvl.isCurrentNearest
                        ? 'bg-sky-500/10'
                        : 'hover:bg-slate-900/50'
                    }
                  >
                    <td dir="ltr" className="py-2 px-2 font-mono tabular-nums font-bold whitespace-nowrap">
                      <span
                        className={
                          lvl.isGoldenPocket
                            ? 'text-amber-300'
                            : lvl.isExtension
                            ? 'text-violet-300'
                            : lvl.isCurrentNearest
                            ? 'text-sky-300'
                            : 'text-slate-200'
                        }
                      >
                        {lvl.label}
                      </span>
                      {lvl.isGoldenPocket && (
                        <span className="ms-1.5 text-[10px] text-amber-400 font-sans">
                          {t('جيب ذهبي', 'GP')}
                        </span>
                      )}
                      {lvl.isCurrentNearest && (
                        <span className="ms-1.5 text-[10px] text-sky-400 font-sans">
                          {t('أقرب مستوى', 'Nearest')}
                        </span>
                      )}
                    </td>
                    <td dir="ltr" className="py-2 px-2 font-mono tabular-nums text-white font-semibold whitespace-nowrap">
                      {formatPrice(lvl.price, dec)}
                    </td>
                    <td
                      dir="ltr"
                      className={`py-2 px-2 font-mono tabular-nums whitespace-nowrap ${
                        lvl.distancePct >= 0 ? 'text-emerald-400' : 'text-rose-400'
                      }`}
                    >
                      {lvl.distancePct >= 0 ? `+${lvl.distancePct}%` : `${lvl.distancePct}%`}
                    </td>
                    <td className="py-2 px-2 text-slate-300">
                      {lang === 'en' ? lvl.roleEn : lvl.roleAr}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* SECTION 2 & 3: Buy/Sell Price Clusters & Strong Brick Walls */}
      {showClustersWalls && (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
          {/* Buying & Selling Price Clusters */}
          <div className="bg-slate-950/60 border border-slate-800 rounded-xl p-4 space-y-3">
            <div className="pb-2 border-b border-slate-800/80">
              <h4 className="text-sm font-bold text-white flex items-center gap-2">
                <BarChart3 className="w-4 h-4 text-sky-400" />
                <span>
                  {t(
                    '٢. التكتلات السعرية الشرائية والبيعية وحجم السيولة (Volume Clusters)',
                    '2. Institutional Buying & Selling Price Clusters (Volume Profile)'
                  )}
                </span>
              </h4>
              <p className="text-[11px] text-slate-400 mt-1">
                {t(
                  'توزيع حقيقي لأحجام التداول (Volume-at-Price) وصافي دلتا الشراء مقابل البيع لكل تكتل.',
                  'Real traded Volume-at-Price distribution showing cluster share % and Buy vs Sell net delta.'
                )}
              </p>
            </div>

            <div className="space-y-2.5">
              {structureMap.clusters.map((cl) => {
                const isBuy = cl.side === 'BUY_CLUSTER';
                const isSell = cl.side === 'SELL_CLUSTER';
                const accentText = isBuy
                  ? 'text-emerald-400'
                  : isSell
                  ? 'text-rose-400'
                  : 'text-sky-300';
                const barColor = isBuy
                  ? 'bg-emerald-500'
                  : isSell
                  ? 'bg-rose-500'
                  : 'bg-sky-400';

                return (
                  <div
                    key={cl.id}
                    className="bg-slate-900/90 border border-slate-800 rounded-lg p-3 space-y-2"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className={`text-xs font-bold ${accentText}`}>
                        {lang === 'en' ? cl.titleEn : cl.titleAr}
                      </span>
                      <div dir="ltr" className="flex items-center gap-3 text-[11px] font-mono tabular-nums">
                        <span className="text-slate-200 font-semibold">
                          {cl.volumeSharePct}% ({cl.volumeFormatted})
                        </span>
                        <span
                          className={
                            cl.netDeltaPct >= 0 ? 'text-emerald-400 font-semibold' : 'text-rose-400 font-semibold'
                          }
                        >
                          Delta {cl.netDeltaPct >= 0 ? `+${cl.netDeltaPct}%` : `${cl.netDeltaPct}%`}
                        </span>
                      </div>
                    </div>

                    {/* Volume Share Progress Bar */}
                    <div className="w-full h-1.5 bg-slate-800 rounded-sm overflow-hidden">
                      <div
                        className={`h-full ${barColor}`}
                        style={{ width: `${Math.min(100, Math.max(8, cl.volumeSharePct * 4.5))}%` }}
                      />
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
                      <span>
                        {t('الارتكازات:', 'Touches:')}{' '}
                        <b dir="ltr" className="font-mono tabular-nums text-slate-200">
                          {cl.touches}
                        </b>
                        <span className="mx-1.5 text-slate-700">|</span>
                        {t('القوة:', 'Strength:')}{' '}
                        <b dir="ltr" className="font-mono tabular-nums text-amber-300">
                          {cl.strengthScore}/100
                        </b>
                      </span>
                      <span dir="ltr" className="font-mono tabular-nums text-slate-400">
                        {cl.distancePct >= 0 ? `+${cl.distancePct}%` : `${cl.distancePct}%`} from spot
                      </span>
                    </div>

                    <p className="text-xs text-slate-300 leading-relaxed">
                      {lang === 'en' ? cl.impactEn : cl.impactAr}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Strong Support / Resistance & Brick Walls */}
          <div className="bg-slate-950/60 border border-slate-800 rounded-xl p-4 space-y-3">
            <div className="pb-2 border-b border-slate-800/80">
              <h4 className="text-sm font-bold text-white flex items-center gap-2">
                <ShieldAlert className="w-4 h-4 text-amber-400" />
                <span>
                  {t(
                    '٣. مناطق الدعوم والمقاومات القوية والجدران السعرية (Brick Walls)',
                    '3. Strong Support/Resistance & Institutional Brick Walls'
                  )}
                </span>
              </h4>
              <p className="text-[11px] text-slate-400 mt-1">
                {t(
                  'تقييم كل جدار بناءً على الفريم (1D/4H)، عدد الارتكازات الفعلية، ونسبة الحجم داخل الجدار.',
                  'Evaluated by structural timeframe, historical touch count, and volume concentration inside the wall.'
                )}
              </p>
            </div>

            <div className="space-y-2.5">
              {structureMap.walls.map((w) => {
                const isRes = w.type === 'RESISTANCE';
                const gradeLabel =
                  w.wallStrength === 'BRICK_WALL'
                    ? t('جدار طوب صلب', 'SOLID BRICK WALL')
                    : w.wallStrength === 'STRONG_ZONE'
                    ? t('منطقة قوية', 'STRONG ZONE')
                    : t('رف ثانوي مختبر', 'TESTED SHELF');

                return (
                  <div
                    key={w.id}
                    className="bg-slate-900/90 border border-slate-800 rounded-lg p-3 space-y-1.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span
                        className={`text-xs font-bold ${
                          isRes ? 'text-rose-400' : 'text-emerald-400'
                        }`}
                      >
                        {lang === 'en' ? w.titleEn : w.titleAr}
                      </span>
                      <div className="flex items-center gap-2 text-[11px]">
                        <span className="font-semibold text-amber-300">{gradeLabel}</span>
                        <span className="text-slate-600">·</span>
                        <span dir="ltr" className="font-mono tabular-nums text-slate-200 font-bold">
                          {w.strengthScore}/100
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-mono tabular-nums text-slate-400">
                      <span dir="ltr">
                        Zone: <b className="text-white">{formatPrice(w.priceLow, dec)}–{formatPrice(w.priceHigh, dec)}</b>
                      </span>
                      <span dir="ltr">TF: {w.timeframe}</span>
                      <span dir="ltr">Touches: {w.touchCount}</span>
                      <span dir="ltr">Vol Share: {w.volumeSharePct}%</span>
                      <span
                        dir="ltr"
                        className={w.distancePct >= 0 ? 'text-emerald-400' : 'text-rose-400'}
                      >
                        {w.distancePct >= 0 ? `+${w.distancePct}%` : `${w.distancePct}%`}
                      </span>
                      {w.isBroken && (
                        <span className="font-sans text-amber-300 font-semibold">
                          {t('(مخترقة)', '(Broken / Flip)')}
                        </span>
                      )}
                    </div>

                    <p className="text-xs text-slate-300 leading-relaxed">
                      {lang === 'en' ? w.reactionEn : w.reactionAr}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* SECTION 4 & 5: Stop-Hunt Pools & Probable Price Paths */}
      {showHuntsPaths && (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
          {/* Stop-Hunt Pools */}
          <div className="bg-slate-950/60 border border-slate-800 rounded-xl p-4 space-y-3">
            <div className="pb-2 border-b border-slate-800/80">
              <h4 className="text-sm font-bold text-white flex items-center gap-2">
                <Crosshair className="w-4 h-4 text-rose-400" />
                <span>
                  {t(
                    '٤. أماكن صيد الاستوبات ومجمعات السيولة (Stop-Hunt Pools: BSL & SSL)',
                    '4. Stop-Hunt Zones & Resting Liquidity Pools (BSL Above / SSL Below)'
                  )}
                </span>
              </h4>
              <p className="text-[11px] text-slate-400 mt-1">
                {t(
                  'مناطق القمم المتساوية (EQH) والقيعان المتساوية (EQL) حيث تتكدس أوامر وقف خسارة المتداولين وتستهدفها السيولة الذكية.',
                  'Equal Highs (EQH), Equal Lows (EQL), and major swing extremes where retail stop-losses concentrate.'
                )}
              </p>
            </div>

            <div className="space-y-2.5">
              {structureMap.stopHuntPools.map((pool) => {
                const isBsl = pool.side === 'BSL_ABOVE';
                return (
                  <div
                    key={pool.id}
                    className="bg-slate-900/90 border border-slate-800 rounded-lg p-3 space-y-1.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span
                        className={`text-xs font-bold ${
                          isBsl ? 'text-rose-300' : 'text-emerald-300'
                        }`}
                      >
                        {isBsl ? 'BSL ↑' : 'SSL ↓'} — {lang === 'en' ? pool.titleEn : pool.titleAr}
                      </span>
                      <div dir="ltr" className="flex items-center gap-2 text-[11px] font-mono tabular-nums">
                        <span className="text-amber-300 font-bold">
                          Sweep {pool.sweepProbabilityPct}%
                        </span>
                        <span className="text-slate-500">·</span>
                        <span className="text-slate-300">{pool.poolSize}</span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] font-mono tabular-nums text-slate-400">
                      <span dir="ltr">
                        Trigger: <b className="text-white">{formatPrice(pool.triggerPrice, dec)}</b>
                      </span>
                      <span dir="ltr">
                        Sweep Pocket:{' '}
                        <b className="text-amber-200">
                          {formatPrice(pool.sweepZoneLow, dec)} – {formatPrice(pool.sweepZoneHigh, dec)}
                        </b>
                      </span>
                      <span dir="ltr">
                        {pool.distancePct >= 0 ? `+${pool.distancePct}%` : `${pool.distancePct}%`}
                      </span>
                    </div>

                    <p className="text-xs text-slate-300 leading-relaxed">
                      {lang === 'en' ? pool.explanationEn : pool.explanationAr}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Probable Price Paths */}
          <div className="bg-slate-950/60 border border-slate-800 rounded-xl p-4 space-y-3">
            <div className="pb-2 border-b border-slate-800/80">
              <h4 className="text-sm font-bold text-white flex items-center gap-2">
                <ArrowRightLeft className="w-4 h-4 text-emerald-400" />
                <span>
                  {t(
                    '٥. الاتجاهات والمسارات السعرية المحتملة (موزونة بنسبة التحقق)',
                    '5. Probable Forward Price Trajectories (Probability-Weighted)'
                  )}
                </span>
              </h4>
              <p className="text-[11px] text-slate-400 mt-1">
                {t(
                  'السيناريوهات الثلاثة الأعلى احتمالاً بمناطق الارتكاز والهدف وإلغاء السيناريو.',
                  'Top 3 quantitative forward paths mapped with structural waypoints, target, and invalidation level.'
                )}
              </p>
            </div>

            <div className="space-y-2.5">
              {structureMap.pricePaths.map((path) => {
                const isBull = path.bias === 'BULLISH';
                const kindLabel =
                  path.kind === 'PRIMARY'
                    ? t('المسار الأساسي', 'PRIMARY')
                    : path.kind === 'SWEEP_REVERSAL'
                    ? t('صيد ستوبات ثم انعكاس', 'STOP-HUNT REVERSAL')
                    : t('اختراق وامتداد', 'BREAKOUT EXTENSION');

                return (
                  <div
                    key={path.id}
                    className="bg-slate-900/90 border border-slate-800 rounded-lg p-3 space-y-2"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span
                        className={`text-xs font-bold ${
                          isBull ? 'text-emerald-400' : 'text-rose-400'
                        }`}
                      >
                        {lang === 'en' ? path.titleEn : path.titleAr}
                      </span>
                      <div className="flex items-center gap-2 text-[11px]">
                        <span className="text-slate-400">{kindLabel}</span>
                        <span dir="ltr" className="font-mono tabular-nums font-bold text-amber-300">
                          {path.probabilityPct}%
                        </span>
                      </div>
                    </div>

                    {/* Waypoints Chain */}
                    <div
                      dir="ltr"
                      className="flex flex-wrap items-center gap-1.5 text-[11px] font-mono tabular-nums bg-slate-950 border border-slate-800/80 rounded-md px-2.5 py-1.5"
                    >
                      {path.waypoints.map((wp, idx) => (
                        <React.Fragment key={idx}>
                          <span
                            className={
                              idx === 0
                                ? 'text-slate-400'
                                : idx === path.waypoints.length - 1
                                ? isBull
                                  ? 'text-emerald-400 font-bold'
                                  : 'text-rose-400 font-bold'
                                : 'text-slate-200'
                            }
                          >
                            {formatPrice(wp, dec)}
                          </span>
                          {idx < path.waypoints.length - 1 && (
                            <span className="text-slate-600">→</span>
                          )}
                        </React.Fragment>
                      ))}
                      <span className="ms-auto text-slate-400">
                        SL/Invalid: <b className="text-rose-300">{formatPrice(path.invalidationPrice, dec)}</b>
                      </span>
                    </div>

                    <p className="text-xs text-slate-300 leading-relaxed">
                      {lang === 'en' ? path.narrativeEn : path.narrativeAr}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {onSelectTimeframe && (
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-800/70 text-[11px] text-slate-400">
          <span>
            {t(
              'تلميح: بدّل الفريم الزمني لتحديث حسابات الفيبوناتشي والتكتلات ومناطق صيد الاستوبات لحظياً على هذا الفريم.',
              'Tip: Switch timeframes to recompute Fibonacci anchors, Volume clusters, and Stop-Hunt pools for that horizon.'
            )}
          </span>
          <div className="flex items-center gap-1">
            {(['5m', '15m', '1H', '4H', '1D'] as TimeframeType[]).map((tf) => (
              <button
                key={tf}
                type="button"
                onClick={() => onSelectTimeframe(tf)}
                className={`px-2 py-1 rounded font-mono text-[11px] cursor-pointer transition-colors ${
                  structureMap.timeframe === tf
                    ? 'bg-amber-400 text-slate-950 font-bold'
                    : 'bg-slate-950 text-slate-400 hover:text-white border border-slate-800'
                }`}
              >
                {tf}
              </button>
            ))}
          </div>
        </div>
      )}
    </section>
  );
};
