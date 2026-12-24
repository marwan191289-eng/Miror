import React from 'react';
import {
  TrendingUp,
  TrendingDown,
  Minus,
  ShieldAlert,
  BarChart3,
  CheckCircle2,
  Compass,
} from 'lucide-react';
import { InstrumentTrendSummary, SignalSymbol } from '../types/market';
import { useLanguage } from '../i18n/LanguageContext';

interface ForecastPanelProps {
  instrument: InstrumentTrendSummary;
  allInstruments?: InstrumentTrendSummary[];
  onSelectInstrumentSymbol?: (sym: SignalSymbol) => void;
}

function formatPx(val: number, decimals: number): string {
  return val.toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

export const ForecastPanel: React.FC<ForecastPanelProps> = ({
  instrument,
  allInstruments,
  onSelectInstrumentSymbol,
}) => {
  const { lang, t } = useLanguage();
  const fc = instrument.forecast;

  if (!fc) return null;

  const isBull = fc.bias === 'BULLISH';
  const isBear = fc.bias === 'BEARISH';

  return (
    <section
      id="quant-forecast-panel"
      className="neon-panel rounded-xl overflow-hidden"
    >
      {/* Panel Header */}
      <div className="px-4 py-3.5 border-b border-slate-800 flex flex-wrap items-center justify-between gap-3 bg-slate-950/60">
        <div className="flex items-center gap-2.5">
          <Compass className="w-4 h-4 text-amber-300 shrink-0" />
          <div>
            <h2 className="text-sm font-bold text-white flex items-center gap-2 flex-wrap">
              <span>
                {t(
                  'محرك التنبؤات الاحتمالية والتحقق الإحصائي',
                  'Quantitative Probabilistic Forecast & Walk-Forward Audit'
                )}
              </span>
              <span dir="ltr" className="font-mono text-amber-300">
                {instrument.symbol}
              </span>
            </h2>
            <p className="text-[11px] text-slate-400">
              {t(
                'توزيع احتمالي من 6 عوامل كمية · مخاريط تذبذب (4H / 24H) · اختبار تاريخي حي على شموع 1H الفعلية',
                '6-Factor Quantitative Attribution · 4H/24H Volatility Cones · Causal 1H Walk-Forward Verification'
              )}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs">
          {allInstruments && allInstruments.length > 1 && onSelectInstrumentSymbol && (
            <div className="flex items-center gap-1 p-1 bg-slate-900 border border-slate-800 rounded-lg overflow-x-auto">
              {allInstruments.map((inst) => (
                <button
                  key={inst.symbol}
                  type="button"
                  onClick={() => onSelectInstrumentSymbol(inst.symbol)}
                  dir="ltr"
                  className={`px-2 py-1 rounded font-mono text-[11px] font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    inst.symbol === instrument.symbol
                      ? 'bg-amber-400 text-slate-950'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {inst.symbol}
                </button>
              ))}
            </div>
          )}
          <div className="text-end">
            <div className="text-[10px] text-slate-400">
              {t('النتيجة الكمية الصافية', 'Net Quant Score')}
            </div>
            <div
              dir="ltr"
              className={`font-mono tabular-nums font-bold text-sm ${
                fc.netQuantScore >= 16
                  ? 'text-emerald-400'
                  : fc.netQuantScore <= -16
                  ? 'text-rose-400'
                  : 'text-amber-300'
              }`}
            >
              {fc.netQuantScore > 0 ? `+${fc.netQuantScore}` : fc.netQuantScore} / 100
            </div>
          </div>

          <div
            className={`px-3 py-1.5 rounded-lg border text-xs font-bold inline-flex items-center gap-1.5 ${
              isBull
                ? 'bg-emerald-950/50 border-emerald-500/40 text-emerald-300'
                : isBear
                ? 'bg-rose-950/50 border-rose-500/40 text-rose-300'
                : 'bg-slate-800/80 border-slate-700 text-amber-300'
            }`}
          >
            {isBull ? (
              <TrendingUp className="w-3.5 h-3.5" />
            ) : isBear ? (
              <TrendingDown className="w-3.5 h-3.5" />
            ) : (
              <Minus className="w-3.5 h-3.5" />
            )}
            <span>
              {isBull
                ? t('ترجيح صاعد', 'Bullish Bias')
                : isBear
                ? t('ترجيح هابط', 'Bearish Bias')
                : t('توازن / نطاق', 'Range Regime')}
            </span>
          </div>
        </div>
      </div>

      <div className="p-4 md:p-5 space-y-5">
        {/* Top Row: Probability Distribution + Volatility Cones + Walk-Forward Accuracy */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Probability Distribution & Scenarios (7 cols) */}
          <div className="lg:col-span-7 bg-slate-950/80 border border-slate-800/90 rounded-xl p-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-bold text-white">
                {t(
                  'توزيع الاحتمالات السعرية القادمة',
                  'Calibrated Directional Probability Distribution'
                )}
              </span>
              <span dir="ltr" className="font-mono tabular-nums text-[11px] text-slate-400">
                EMA200: {instrument.ema200 !== undefined ? formatPx(instrument.ema200, instrument.decimals) : '—'}
                {instrument.rsi14 !== undefined ? ` · RSI ${instrument.rsi14}` : ''}
                {fc.rsiDivergence !== 'NONE' ? ` · ${fc.rsiDivergence} DIV` : ''}
                {fc.candlePattern ? ` · ${fc.candlePattern}` : ''}
              </span>
            </div>

            {/* 3-Segment Probability Bar */}
            <div className="space-y-2">
              <div dir="ltr" className="h-3.5 rounded-md overflow-hidden flex bg-slate-900 border border-slate-800">
                <div
                  style={{ width: `${fc.bullishProbPct}%` }}
                  className="bg-emerald-500 transition-all"
                  title={`Bullish ${fc.bullishProbPct}%`}
                />
                <div
                  style={{ width: `${fc.rangeProbPct}%` }}
                  className="bg-amber-400/75 transition-all"
                  title={`Range ${fc.rangeProbPct}%`}
                />
                <div
                  style={{ width: `${fc.bearishProbPct}%` }}
                  className="bg-rose-500 transition-all"
                  title={`Bearish ${fc.bearishProbPct}%`}
                />
              </div>

              <div className="grid grid-cols-3 gap-2 text-xs font-mono tabular-nums">
                <div className="flex items-center justify-between bg-slate-900/80 border border-slate-800/80 rounded-lg px-2.5 py-1.5">
                  <span className="font-sans text-[11px] text-emerald-300">
                    {t('احتمال الصعود', 'Bullish')}
                  </span>
                  <b dir="ltr" className="text-emerald-400">
                    {fc.bullishProbPct}%
                  </b>
                </div>
                <div className="flex items-center justify-between bg-slate-900/80 border border-slate-800/80 rounded-lg px-2.5 py-1.5">
                  <span className="font-sans text-[11px] text-amber-300">
                    {t('نطاق عرضي', 'Range')}
                  </span>
                  <b dir="ltr" className="text-amber-300">
                    {fc.rangeProbPct}%
                  </b>
                </div>
                <div className="flex items-center justify-between bg-slate-900/80 border border-slate-800/80 rounded-lg px-2.5 py-1.5">
                  <span className="font-sans text-[11px] text-rose-300">
                    {t('احتمال الهبوط', 'Bearish')}
                  </span>
                  <b dir="ltr" className="text-rose-400">
                    {fc.bearishProbPct}%
                  </b>
                </div>
              </div>
            </div>

            {/* Primary Scenario vs Structural Invalidation */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="bg-slate-900/70 border border-emerald-500/25 rounded-lg p-3 space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-emerald-300 inline-flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>{t('السيناريو الأساسي', 'Primary Scenario')}</span>
                  </span>
                  <span dir="ltr" className="font-mono tabular-nums text-[11px] text-emerald-400 font-bold">
                    {formatPx(fc.target1, instrument.decimals)} → {formatPx(fc.target2, instrument.decimals)}
                  </span>
                </div>
                <p className="text-[11px] text-slate-300 leading-relaxed">
                  {lang === 'en' ? fc.primaryScenarioEn : fc.primaryScenarioAr}
                </p>
              </div>

              <div className="bg-slate-900/70 border border-rose-500/25 rounded-lg p-3 space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-rose-300 inline-flex items-center gap-1.5">
                    <ShieldAlert className="w-3.5 h-3.5" />
                    <span>{t('شرط الإلغاء الهيكلي', 'Invalidation Trigger')}</span>
                  </span>
                  <span dir="ltr" className="font-mono tabular-nums text-[11px] text-rose-400 font-bold">
                    {formatPx(fc.invalidationTriggerPrice, instrument.decimals)}
                  </span>
                </div>
                <p className="text-[11px] text-slate-300 leading-relaxed">
                  {lang === 'en' ? fc.invalidationScenarioEn : fc.invalidationScenarioAr}
                </p>
              </div>
            </div>

            {/* Live Macro Wind Line */}
            <div className="text-[11px] text-slate-300 bg-slate-900/60 border border-slate-800 rounded-lg px-3 py-2 flex flex-wrap items-center justify-between gap-2">
              <span className="text-slate-400 font-semibold">
                {t('السياق الماكرو اللحظي:', 'Live Cross-Asset Driver:')}
              </span>
              <span dir="ltr" className="font-mono text-amber-200">
                {lang === 'en' ? fc.macroDriverEn : fc.macroDriverAr}
              </span>
            </div>
          </div>

          {/* Right Column: Statistical Volatility Cones + Walk-Forward Audit (5 cols) */}
          <div className="lg:col-span-5 space-y-4">
            {/* 4H / 24H Volatility Cones */}
            <div className="bg-slate-950/80 border border-slate-800/90 rounded-xl p-4 space-y-3">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-white">
                  {t(
                    'مخاريط التذبذب السعري المتوقع (1σ · 2σ)',
                    'Statistical Price Forecast Cones (1σ · 2σ)'
                  )}
                </span>
                <span dir="ltr" className="text-[10px] font-mono text-slate-400">
                  {fc.cones[0]?.volSource}
                </span>
              </div>

              <div className="space-y-2.5">
                {fc.cones.map((cone) => (
                  <div
                    key={cone.horizonLabel}
                    className="bg-slate-900/80 border border-slate-800/80 rounded-lg p-3 text-xs space-y-2"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-amber-300 font-mono">
                        {cone.horizonLabel}{' '}
                        {t('النطاق السعري', 'Horizon Band')}
                      </span>
                      <span dir="ltr" className="font-mono tabular-nums text-[11px] text-slate-300">
                        {t('متوسط:', 'Mean:')}{' '}
                        <b className="text-white">
                          {formatPx(cone.expectedMean, instrument.decimals)}
                        </b>{' '}
                        (±{cone.impliedMovePct}%)
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-2 text-[11px] font-mono tabular-nums">
                      <div className="bg-slate-950/70 rounded px-2.5 py-1.5 border border-slate-800/70">
                        <div className="text-[10px] text-slate-400 font-sans">
                          {t('نطاق 68% (1σ)', '68% Confidence (1σ)')}
                        </div>
                        <div dir="ltr" className="text-emerald-300 font-semibold">
                          {formatPx(cone.lower1Sigma, instrument.decimals)} –{' '}
                          {formatPx(cone.upper1Sigma, instrument.decimals)}
                        </div>
                      </div>
                      <div className="bg-slate-950/70 rounded px-2.5 py-1.5 border border-slate-800/70">
                        <div className="text-[10px] text-slate-400 font-sans">
                          {t('حد أقصى 95% (2σ)', '95% Extreme (2σ)')}
                        </div>
                        <div dir="ltr" className="text-sky-300 font-semibold">
                          {formatPx(cone.lower2Sigma, instrument.decimals)} –{' '}
                          {formatPx(cone.upper2Sigma, instrument.decimals)}
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Authentic Historical Walk-Forward Verification */}
            <div className="bg-slate-950/80 border border-slate-800/90 rounded-xl p-4 space-y-2.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-white inline-flex items-center gap-1.5">
                  <BarChart3 className="w-3.5 h-3.5 text-sky-400" />
                  <span>
                    {t(
                      'التدقيق التاريخي الحي (Walk-Forward 1H)',
                      'Real Historical Walk-Forward Audit (1H)'
                    )}
                  </span>
                </span>
                <span dir="ltr" className="text-[10px] font-mono tabular-nums text-slate-400">
                  {fc.walkForward.lookbackBars} {t('شمعة', 'bars')}
                </span>
              </div>

              <div className="grid grid-cols-4 gap-2 text-center">
                <div className="bg-slate-900/80 border border-slate-800 rounded-lg p-2">
                  <div className="text-[10px] text-slate-400">
                    {t('الصفقات', 'Setups')}
                  </div>
                  <div dir="ltr" className="font-mono tabular-nums text-sm font-bold text-white">
                    {fc.walkForward.totalSetups}
                  </div>
                </div>
                <div className="bg-slate-900/80 border border-slate-800 rounded-lg p-2">
                  <div className="text-[10px] text-slate-400">
                    {t('نسبة النجاح', 'Win Rate')}
                  </div>
                  <div
                    dir="ltr"
                    className={`font-mono tabular-nums text-sm font-bold ${
                      fc.walkForward.winRatePct >= 50
                        ? 'text-emerald-400'
                        : fc.walkForward.totalSetups === 0
                        ? 'text-slate-400'
                        : 'text-amber-300'
                    }`}
                  >
                    {fc.walkForward.totalSetups > 0 ? `${fc.walkForward.winRatePct}%` : '—'}
                  </div>
                </div>
                <div className="bg-slate-900/80 border border-slate-800 rounded-lg p-2">
                  <div className="text-[10px] text-slate-400">
                    {t('معامل الربح', 'Profit Factor')}
                  </div>
                  <div dir="ltr" className="font-mono tabular-nums text-sm font-bold text-sky-300">
                    {fc.walkForward.totalSetups > 0 ? fc.walkForward.profitFactor : '—'}
                  </div>
                </div>
                <div className="bg-slate-900/80 border border-slate-800 rounded-lg p-2">
                  <div className="text-[10px] text-slate-400">
                    {t('متوسط R', 'Avg R')}
                  </div>
                  <div
                    dir="ltr"
                    className={`font-mono tabular-nums text-sm font-bold ${
                      fc.walkForward.avgRMultiple > 0 ? 'text-emerald-400' : 'text-rose-400'
                    }`}
                  >
                    {fc.walkForward.totalSetups > 0
                      ? `${fc.walkForward.avgRMultiple > 0 ? '+' : ''}${fc.walkForward.avgRMultiple}R`
                      : '—'}
                  </div>
                </div>
              </div>

              <p className="text-[10px] text-slate-400">
                {t(
                  `اختبار سببي مباشر على آخر ${fc.walkForward.lookbackBars} شمعة ساعة حقيقية: ${fc.walkForward.wins} رابحة مقابل ${fc.walkForward.losses} خاسرة (TP1 = 1.35R + BE / TP2 = 2.25R مقابل SL = 1.0R).`,
                  `Causal verification across last ${fc.walkForward.lookbackBars} live 1H bars: ${fc.walkForward.wins} wins vs ${fc.walkForward.losses} losses (TP1 1.35R + BE / TP2 2.25R vs SL 1.0R).`
                )}
              </p>
            </div>
          </div>
        </div>

        {/* Bottom Row: Auditable 6-Factor Quantitative Breakdown */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between text-xs">
            <span className="font-bold text-white">
              {t(
                'تفصيل أوزان العوامل الستة في المحرك الكمي',
                'Auditable 6-Factor Quantitative Weighting'
              )}
            </span>
            <span className="text-[11px] text-slate-400">
              {t('مجموع الأوزان = 100%', 'Weights sum to 100%')}
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {fc.factors.map((f) => {
              const barPct = Math.min(100, Math.abs(f.score));
              const isPos = f.score >= 12;
              const isNeg = f.score <= -12;
              return (
                <div
                  key={f.key}
                  className="bg-slate-950/75 border border-slate-800/90 rounded-xl p-3.5 space-y-2"
                >
                  <div className="flex items-start justify-between gap-2 text-xs">
                    <div>
                      <div className="font-bold text-white">
                        {lang === 'en' ? f.nameEn : f.nameAr}
                      </div>
                      <div dir="ltr" className="text-[10px] font-mono text-slate-400">
                        {f.reading}
                      </div>
                    </div>
                    <div className="text-end shrink-0">
                      <div
                        dir="ltr"
                        className={`font-mono tabular-nums font-bold ${
                          isPos
                            ? 'text-emerald-400'
                            : isNeg
                            ? 'text-rose-400'
                            : 'text-amber-300'
                        }`}
                      >
                        {f.score > 0 ? `+${f.score}` : f.score}
                      </div>
                      <div dir="ltr" className="text-[10px] font-mono text-slate-500">
                        w: {f.weightPct}%
                      </div>
                    </div>
                  </div>

                  <div dir="ltr" className="h-1.5 bg-slate-900 rounded-sm overflow-hidden">
                    <div
                      style={{ width: `${barPct}%` }}
                      className={`h-full rounded-sm ${
                        isPos ? 'bg-emerald-500' : isNeg ? 'bg-rose-500' : 'bg-amber-400'
                      }`}
                    />
                  </div>

                  <p className="text-[11px] text-slate-400 leading-relaxed">
                    {lang === 'en' ? f.detailEn : f.detailAr}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
};
