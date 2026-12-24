import React, { useMemo, useState } from 'react';
import { Activity, ArrowLeftRight, TrendingUp, TrendingDown } from 'lucide-react';
import type {
  AssetType,
  CorrelationStrength,
  CrossAssetCorrelationReport,
  InstrumentTrendSummary,
} from '../types/market';
import { useLanguage } from '../i18n/LanguageContext';

interface CryptoCorrelationPanelProps {
  correlations?: CrossAssetCorrelationReport;
  instruments: InstrumentTrendSummary[];
  selectedAsset: AssetType;
  onSelectAsset: (asset: AssetType) => void;
}

export const CryptoCorrelationPanel: React.FC<CryptoCorrelationPanelProps> = ({
  correlations,
  instruments,
  selectedAsset,
  onSelectAsset,
}) => {
  const { lang, t } = useLanguage();
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const [visibleSeries, setVisibleSeries] = useState<{
    btc: boolean;
    eth: boolean;
    gold: boolean;
    oil: boolean;
  }>({
    btc: true,
    eth: true,
    gold: true,
    oil: true,
  });

  const cryptoSummaryMap = useMemo(() => {
    const map = new Map<AssetType, InstrumentTrendSummary>();
    for (const inst of instruments) {
      if (inst.coreAsset) map.set(inst.coreAsset, inst);
    }
    return map;
  }, [instruments]);

  const series = correlations?.normalizedSeries24H ?? [];

  const chartGeometry = useMemo(() => {
    if (series.length < 2) return null;
    const vals: number[] = [0];
    for (const pt of series) {
      if (visibleSeries.btc) vals.push(pt.btcPct);
      if (visibleSeries.eth) vals.push(pt.ethPct);
      if (visibleSeries.gold) vals.push(pt.goldPct);
      if (visibleSeries.oil) vals.push(pt.oilPct);
    }
    const rawMin = Math.min(...vals);
    const rawMax = Math.max(...vals);
    const pad = Math.max(0.35, (rawMax - rawMin) * 0.14);
    const minY = rawMin - pad;
    const maxY = rawMax + pad;
    const spanY = Math.max(0.5, maxY - minY);

    const W = 560;
    const H = 220;
    const padL = 14;
    const padR = 50;
    const padT = 16;
    const padB = 26;
    const plotW = W - padL - padR;
    const plotH = H - padT - padB;

    const toX = (idx: number) => padL + (idx / Math.max(1, series.length - 1)) * plotW;
    const toY = (v: number) => padT + ((maxY - v) / spanY) * plotH;

    const buildPath = (picker: (p: (typeof series)[number]) => number) =>
      series.map((p, i) => `${toX(i).toFixed(1)},${toY(picker(p)).toFixed(1)}`).join(' ');

    return {
      W,
      H,
      padL,
      padR,
      padT,
      padB,
      plotW,
      plotH,
      minY,
      maxY,
      toX,
      toY,
      zeroY: toY(0),
      btcPts: buildPath((p) => p.btcPct),
      ethPts: buildPath((p) => p.ethPct),
      goldPts: buildPath((p) => p.goldPct),
      oilPts: buildPath((p) => p.oilPct),
    };
  }, [series, visibleSeries]);

  if (!correlations || correlations.pairs.length === 0) {
    return null;
  }

  const strengthMeta = (strength: CorrelationStrength, r: number) => {
    if (strength === 'STRONG_POS') {
      return {
        label: t('ترابط طردي قوي', 'Strong Positive'),
        badgeCls: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40',
        barCls: 'bg-emerald-400',
        textCls: 'text-emerald-400',
      };
    }
    if (strength === 'MODERATE_POS') {
      return {
        label: t('ترابط طردي متوسط', 'Moderate Positive'),
        badgeCls: 'bg-cyan-500/15 text-cyan-300 border-cyan-500/40',
        barCls: 'bg-cyan-400',
        textCls: 'text-cyan-300',
      };
    }
    if (strength === 'STRONG_NEG') {
      return {
        label: t('ترابط عكسي قوي', 'Strong Inverse'),
        badgeCls: 'bg-rose-500/15 text-rose-300 border-rose-500/40',
        barCls: 'bg-rose-400',
        textCls: 'text-rose-400',
      };
    }
    if (strength === 'MODERATE_NEG') {
      return {
        label: t('ترابط عكسي متوسط', 'Moderate Inverse'),
        badgeCls: 'bg-orange-500/15 text-orange-300 border-orange-500/40',
        barCls: 'bg-orange-400',
        textCls: 'text-orange-300',
      };
    }
    return {
      label: Math.abs(r) < 0.15 ? t('انفكاك شبه كامل', 'Decoupled') : t('ارتباط ضعيف', 'Weak Link'),
      badgeCls: 'bg-slate-800 text-slate-300 border-slate-700',
      barCls: 'bg-slate-500',
      textCls: 'text-slate-300',
    };
  };

  const activePointIdx =
    hoverIdx !== null && hoverIdx >= 0 && hoverIdx < series.length ? hoverIdx : series.length - 1;
  const activePoint = series[activePointIdx];

  const quickAssets: { id: AssetType; label: string; accent: string }[] = [
    { id: 'BTCUSD', label: 'BTCUSD', accent: 'text-orange-300' },
    { id: 'ETHUSD', label: 'ETHUSD', accent: 'text-violet-300' },
    { id: 'XAUUSD', label: 'XAUUSD', accent: 'text-amber-300' },
    { id: 'USOIL', label: 'USOIL', accent: 'text-cyan-300' },
  ];

  return (
    <section className="neon-panel rounded-xl overflow-hidden">
      {/* Header & Executive Verdict */}
      <div className="px-4 py-3.5 border-b border-slate-800/90 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <ArrowLeftRight className="w-4 h-4 text-cyan-400 shrink-0" />
            <h2 className="text-sm font-bold text-white">
              {t(
                'مختبر الارتباط الإحصائي: العملات الرقمية (BTC/ETH) مقابل الذهب والبترول',
                'Cross-Asset Correlation Desk: Crypto (BTC/ETH) vs Gold & WTI Oil'
              )}
            </h2>
            <span
              dir="ltr"
              className="text-[10px] font-mono px-2 py-0.5 rounded bg-slate-900 border border-slate-700 text-slate-300"
            >
              Pearson r · {correlations.window1HLabel} / {correlations.window1DLabel}
            </span>
          </div>
          <p className="text-xs text-slate-300 leading-relaxed">
            {lang === 'en' ? correlations.summaryVerdictEn : correlations.summaryVerdictAr}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
          {quickAssets.map((item) => {
            const inst = cryptoSummaryMap.get(item.id);
            const active = selectedAsset === item.id;
            const chg = inst?.changePct ?? 0;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectAsset(item.id)}
                className={`px-2.5 py-1.5 rounded-lg border text-xs transition-colors cursor-pointer whitespace-nowrap shrink-0 flex items-center gap-2 ${
                  active
                    ? 'bg-slate-800 border-amber-400/70 text-white'
                    : 'bg-slate-950/90 border-slate-800 text-slate-300 hover:border-slate-600'
                }`}
              >
                <span className={`font-mono font-bold ${item.accent}`}>{item.label}</span>
                {inst && (
                  <span
                    dir="ltr"
                    className={`font-mono tabular-nums text-[11px] font-semibold ${
                      chg >= 0 ? 'text-emerald-400' : 'text-rose-400'
                    }`}
                  >
                    {chg >= 0 ? '+' : ''}
                    {chg.toFixed(2)}%
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Main Content Split */}
      <div className="grid grid-cols-1 xl:grid-cols-12 divide-y xl:divide-y-0 xl:divide-x rtl:xl:divide-x-reverse divide-slate-800/80">
        {/* Left: Normalized Relative Return Trajectory SVG */}
        <div className="xl:col-span-6 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2">
              <Activity className="w-3.5 h-3.5 text-amber-400 shrink-0" />
              <span className="font-semibold text-white">
                {t('مقارنة العائد النسبي المتراكم (%) — آخر 36 ساعة', 'Normalized % Return Overlay (36H)')}
              </span>
            </div>

            {/* Series Toggles */}
            <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
              {[
                { key: 'btc' as const, label: 'BTC', stroke: 'bg-orange-400', cls: 'text-orange-300' },
                { key: 'eth' as const, label: 'ETH', stroke: 'bg-violet-400', cls: 'text-violet-300' },
                { key: 'gold' as const, label: t('الذهب', 'Gold'), stroke: 'bg-amber-400', cls: 'text-amber-300' },
                { key: 'oil' as const, label: t('البترول', 'WTI'), stroke: 'bg-cyan-400', cls: 'text-cyan-300' },
              ].map((s) => {
                const isOn = visibleSeries[s.key];
                return (
                  <button
                    key={s.key}
                    type="button"
                    onClick={() =>
                      setVisibleSeries((prev) => ({ ...prev, [s.key]: !prev[s.key] }))
                    }
                    className={`px-2 py-0.5 rounded border font-mono transition-opacity cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
                      isOn
                        ? 'bg-slate-900 border-slate-700 opacity-100'
                        : 'bg-slate-950 border-slate-800/70 opacity-45'
                    } ${s.cls}`}
                  >
                    <span className={`w-2 h-2 rounded-full ${s.stroke}`} />
                    <span>{s.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {activePoint && (
            <div
              dir="ltr"
              className="flex flex-wrap items-center justify-between gap-2 bg-slate-950/90 border border-slate-800/90 rounded-lg px-3 py-1.5 text-[11px] font-mono tabular-nums"
            >
              <span className="text-slate-400">{activePoint.timeLabel} UTC</span>
              <div className="flex flex-wrap items-center gap-3">
                <span className="text-orange-300">
                  BTC {activePoint.btcPct >= 0 ? '+' : ''}
                  {activePoint.btcPct.toFixed(2)}%
                </span>
                <span className="text-violet-300">
                  ETH {activePoint.ethPct >= 0 ? '+' : ''}
                  {activePoint.ethPct.toFixed(2)}%
                </span>
                <span className="text-amber-300">
                  XAU {activePoint.goldPct >= 0 ? '+' : ''}
                  {activePoint.goldPct.toFixed(2)}%
                </span>
                <span className="text-cyan-300">
                  WTI {activePoint.oilPct >= 0 ? '+' : ''}
                  {activePoint.oilPct.toFixed(2)}%
                </span>
              </div>
            </div>
          )}

          {chartGeometry ? (
            <svg
              viewBox={`0 0 ${chartGeometry.W} ${chartGeometry.H}`}
              className="w-full h-52 bg-slate-950/75 border border-slate-800/80 rounded-lg select-none cursor-crosshair"
              onMouseMove={(e) => {
                const rect = e.currentTarget.getBoundingClientRect();
                const xSvg = ((e.clientX - rect.left) / rect.width) * chartGeometry.W;
                const rel = (xSvg - chartGeometry.padL) / Math.max(1, chartGeometry.plotW);
                const idx = Math.round(rel * (series.length - 1));
                setHoverIdx(Math.max(0, Math.min(series.length - 1, idx)));
              }}
              onMouseLeave={() => setHoverIdx(null)}
            >
              {/* Grid lines */}
              {[0, 0.25, 0.5, 0.75, 1].map((f, i) => {
                const val = chartGeometry.maxY - f * (chartGeometry.maxY - chartGeometry.minY);
                const y = chartGeometry.toY(val);
                return (
                  <g key={i}>
                    <line
                      x1={chartGeometry.padL}
                      y1={y}
                      x2={chartGeometry.W - chartGeometry.padR}
                      y2={y}
                      stroke="rgba(148, 163, 184, 0.12)"
                      strokeDasharray="3 3"
                    />
                    <text
                      x={chartGeometry.W - chartGeometry.padR + 6}
                      y={y + 3}
                      fill="#94a3b8"
                      fontSize="9"
                      fontFamily="monospace"
                    >
                      {val >= 0 ? '+' : ''}
                      {val.toFixed(1)}%
                    </text>
                  </g>
                );
              })}

              {/* 0% Baseline */}
              <line
                x1={chartGeometry.padL}
                y1={chartGeometry.zeroY}
                x2={chartGeometry.W - chartGeometry.padR}
                y2={chartGeometry.zeroY}
                stroke="rgba(148, 163, 184, 0.38)"
                strokeWidth="1"
              />

              {/* Multi-Asset Curves */}
              {visibleSeries.gold && (
                <polyline
                  fill="none"
                  stroke="#fbbf24"
                  strokeWidth="1.9"
                  points={chartGeometry.goldPts}
                />
              )}
              {visibleSeries.oil && (
                <polyline
                  fill="none"
                  stroke="#22d3ee"
                  strokeWidth="1.8"
                  strokeDasharray="4 2"
                  points={chartGeometry.oilPts}
                />
              )}
              {visibleSeries.eth && (
                <polyline
                  fill="none"
                  stroke="#a78bfa"
                  strokeWidth="1.8"
                  points={chartGeometry.ethPts}
                />
              )}
              {visibleSeries.btc && (
                <polyline
                  fill="none"
                  stroke="#fb923c"
                  strokeWidth="2.2"
                  points={chartGeometry.btcPts}
                />
              )}

              {/* Crosshair */}
              {hoverIdx !== null && activePoint && (
                <g pointerEvents="none">
                  <line
                    x1={chartGeometry.toX(hoverIdx)}
                    y1={chartGeometry.padT}
                    x2={chartGeometry.toX(hoverIdx)}
                    y2={chartGeometry.H - chartGeometry.padB}
                    stroke="rgba(226, 232, 240, 0.4)"
                    strokeDasharray="3 3"
                  />
                  {visibleSeries.btc && (
                    <circle
                      cx={chartGeometry.toX(hoverIdx)}
                      cy={chartGeometry.toY(activePoint.btcPct)}
                      r="3.2"
                      fill="#fb923c"
                    />
                  )}
                  {visibleSeries.eth && (
                    <circle
                      cx={chartGeometry.toX(hoverIdx)}
                      cy={chartGeometry.toY(activePoint.ethPct)}
                      r="3"
                      fill="#a78bfa"
                    />
                  )}
                  {visibleSeries.gold && (
                    <circle
                      cx={chartGeometry.toX(hoverIdx)}
                      cy={chartGeometry.toY(activePoint.goldPct)}
                      r="3"
                      fill="#fbbf24"
                    />
                  )}
                  {visibleSeries.oil && (
                    <circle
                      cx={chartGeometry.toX(hoverIdx)}
                      cy={chartGeometry.toY(activePoint.oilPct)}
                      r="3"
                      fill="#22d3ee"
                    />
                  )}
                </g>
              )}

              {/* X Labels */}
              {[0, Math.floor(series.length / 2), series.length - 1].map((idx) => (
                <text
                  key={idx}
                  x={chartGeometry.toX(idx)}
                  y={chartGeometry.H - 8}
                  fill="#64748b"
                  fontSize="9"
                  fontFamily="monospace"
                  textAnchor={idx === 0 ? 'start' : idx === series.length - 1 ? 'end' : 'middle'}
                >
                  {series[idx]?.timeLabel.split(' ')[1] || ''}
                </text>
              ))}
            </svg>
          ) : null}

          <div className="text-[11px] text-slate-400 flex items-center justify-between gap-2">
            <span>{lang === 'en' ? correlations.dominantLinkEn : correlations.dominantLinkAr}</span>
          </div>
        </div>

        {/* Right: Pairwise Pearson Correlation Breakdown */}
        <div className="xl:col-span-6 p-4 space-y-2.5">
          <div className="flex items-center justify-between text-xs mb-1">
            <span className="font-semibold text-white">
              {t('معاملات الارتباط الإحصائية (30D يومي مقابل 1H لحظي)', 'Statistical Pearson Correlation (30D Macro vs 1H Intraday)')}
            </span>
            <span className="text-[11px] text-slate-400">
              {t('-1.0 عكسي كامل · +1.0 طردي كامل', '-1.0 Inverse · +1.0 Lockstep')}
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {correlations.pairs.map((pair) => {
              const meta = strengthMeta(pair.strength, pair.dailyCorr30D);
              const absPct = Math.min(100, Math.abs(pair.dailyCorr30D) * 100);
              const isPos = pair.dailyCorr30D >= 0;

              return (
                <div
                  key={pair.id}
                  className="bg-slate-950/85 border border-slate-800/90 rounded-lg p-3 space-y-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="text-xs font-bold text-white">
                        {lang === 'en' ? pair.labelEn : pair.labelAr}
                      </div>
                      <div className="text-[10px] text-slate-400 mt-0.5">
                        {lang === 'en' ? pair.regimeShiftEn : pair.regimeShiftAr}
                      </div>
                    </div>

                    <span
                      className={`px-2 py-0.5 rounded border text-[10px] font-semibold whitespace-nowrap shrink-0 ${meta.badgeCls}`}
                    >
                      {meta.label}
                    </span>
                  </div>

                  {/* Numeric Metrics Row */}
                  <div
                    dir="ltr"
                    className="flex items-center justify-between gap-2 text-[11px] font-mono tabular-nums"
                  >
                    <span className={`font-bold flex items-center gap-1 ${meta.textCls}`}>
                      {isPos ? (
                        <TrendingUp className="w-3 h-3 shrink-0" />
                      ) : (
                        <TrendingDown className="w-3 h-3 shrink-0" />
                      )}
                      30D r: {pair.dailyCorr30D >= 0 ? '+' : ''}
                      {pair.dailyCorr30D.toFixed(2)}
                    </span>
                    <span className="text-slate-300">
                      1H r: {pair.intradayCorr1H >= 0 ? '+' : ''}
                      {pair.intradayCorr1H.toFixed(2)}
                    </span>
                    <span className="text-slate-400">
                      β: {pair.betaAtoB >= 0 ? '+' : ''}
                      {pair.betaAtoB.toFixed(2)}×
                    </span>
                  </div>

                  {/* Bipolar Correlation Meter (-1 to +1 centered at 50%) */}
                  <div className="h-1.5 bg-slate-900 rounded-full relative overflow-hidden">
                    <div className="absolute left-1/2 top-0 bottom-0 w-px bg-slate-600 z-10" />
                    <div
                      className={`absolute top-0 bottom-0 rounded-full ${meta.barCls}`}
                      style={{
                        width: `${(absPct / 2).toFixed(1)}%`,
                        left: isPos ? '50%' : `${(50 - absPct / 2).toFixed(1)}%`,
                      }}
                    />
                  </div>

                  <p className="text-[11px] text-slate-400 leading-relaxed">
                    {lang === 'en' ? pair.interpretationEn : pair.interpretationAr}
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
