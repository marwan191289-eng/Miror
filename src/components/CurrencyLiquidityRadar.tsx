import React, { useState } from 'react';
import {
  ArrowDownRight,
  ArrowUpRight,
  Banknote,
  Coins,
  Flame,
  TrendingDown,
  TrendingUp,
  Waves,
} from 'lucide-react';
import {
  CurrencyLiquidityItem,
  LiquidityDirection,
  LiquidityFlowSnapshot,
  StablecoinFlowItem,
} from '../types/market';
import { useLanguage } from '../i18n/LanguageContext';

interface CurrencyLiquidityRadarProps {
  liquidityFlows?: LiquidityFlowSnapshot;
}

type LiquidityViewFilter = 'ALL' | 'FIAT' | 'STABLECOINS';

function formatSignedUsdM(valM: number): string {
  const abs = Math.abs(valM);
  const sign = valM > 0 ? '+' : valM < 0 ? '-' : '';
  if (abs >= 1000) {
    return `${sign}$${(abs / 1000).toFixed(2)}B`;
  }
  return `${sign}$${abs.toFixed(1)}M`;
}

function getDirectionLabel(dir: LiquidityDirection, t: (ar: string, en: string) => string): string {
  switch (dir) {
    case 'MASSIVE_INFLOW':
      return t('سيولة ضخمة داخلة', 'Massive Inflow');
    case 'INFLOW':
      return t('سيولة داخلة', 'Net Inflow');
    case 'MASSIVE_OUTFLOW':
      return t('خروج سيولة ضخم', 'Massive Outflow');
    case 'OUTFLOW':
      return t('سيولة خارجة', 'Net Outflow');
    default:
      return t('تدفق متوازن', 'Balanced Flow');
  }
}

function getDirectionTextCls(dir: LiquidityDirection): string {
  if (dir === 'MASSIVE_INFLOW') return 'text-emerald-300 font-black';
  if (dir === 'INFLOW') return 'text-emerald-400 font-bold';
  if (dir === 'MASSIVE_OUTFLOW') return 'text-rose-300 font-black';
  if (dir === 'OUTFLOW') return 'text-rose-400 font-bold';
  return 'text-slate-400 font-medium';
}

export const CurrencyLiquidityRadar: React.FC<CurrencyLiquidityRadarProps> = ({
  liquidityFlows,
}) => {
  const { lang, t } = useLanguage();
  const [viewFilter, setViewFilter] = useState<LiquidityViewFilter>('ALL');

  if (!liquidityFlows) return null;

  const {
    hasMassiveAlert,
    alertHeadlineAr,
    alertHeadlineEn,
    alertDetailAr,
    alertDetailEn,
    totalStablecoinCapUsdB,
    totalStablecoinFlow24hUsdM,
    totalStablecoinFlow7dUsdM,
    currencies,
    stablecoins,
    sources,
  } = liquidityFlows;

  const maxAbsStableFlow = Math.max(
    100,
    ...stablecoins.map((s) => Math.abs(s.flow24hUsdM))
  );

  const showFiat = viewFilter === 'ALL' || viewFilter === 'FIAT';
  const showStables = viewFilter === 'ALL' || viewFilter === 'STABLECOINS';

  const isRiskOffOrUsdSqueeze =
    liquidityFlows.overallRegime === 'RISK_OFF_STABLE_OUTFLOW' ||
    liquidityFlows.overallRegime === 'USD_DOMINANCE_SQUEEZE';

  const bannerCls = hasMassiveAlert
    ? isRiskOffOrUsdSqueeze
      ? 'bg-rose-950/30 border-rose-500/60'
      : 'bg-cyan-950/30 border-cyan-500/60'
    : 'bg-slate-950 border-slate-800/90';

  return (
    <section
      id="currency-stablecoin-liquidity"
      className="neon-panel rounded-2xl p-5 md:p-6 space-y-5"
    >
      {/* Header & View Switcher */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-slate-800 pb-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Waves className="w-5 h-5 text-cyan-400 shrink-0" />
            <h3 className="text-base md:text-lg font-bold text-white">
              {t(
                'رادار السيولة الضخمة للعملات الرئيسية والمستقرة (USD · EUR · USDT · USDC)',
                'Institutional Fiat & Stablecoin Liquidity Flow Radar'
              )}
            </h3>
          </div>
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-400">
            <span>
              {t('معروض العملات المستقرة:', 'Stablecoin Cap:')}{' '}
              <b dir="ltr" className="font-mono text-slate-200 tabular-nums">
                ${totalStablecoinCapUsdB.toFixed(1)}B
              </b>
            </span>
            <span aria-hidden="true">·</span>
            <span>
              {t('صافي ضخ 24س:', '24h Net Flow:')}{' '}
              <b
                dir="ltr"
                className={`font-mono tabular-nums ${
                  totalStablecoinFlow24hUsdM >= 0 ? 'text-emerald-400' : 'text-rose-400'
                }`}
              >
                {formatSignedUsdM(totalStablecoinFlow24hUsdM)}
              </b>
            </span>
            <span aria-hidden="true">·</span>
            <span>
              {t('صافي 7 أيام:', '7d Net Flow:')}{' '}
              <b
                dir="ltr"
                className={`font-mono tabular-nums ${
                  totalStablecoinFlow7dUsdM >= 0 ? 'text-emerald-300' : 'text-rose-300'
                }`}
              >
                {formatSignedUsdM(totalStablecoinFlow7dUsdM)}
              </b>
            </span>
          </div>
        </div>

        {/* Segmented Filter Control */}
        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-950 border border-slate-800 rounded-xl text-xs shrink-0">
          <button
            type="button"
            onClick={() => setViewFilter('ALL')}
            className={`px-3 py-1.5 rounded-lg font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              viewFilter === 'ALL'
                ? 'bg-amber-400 text-slate-950 font-bold'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            {t('الكل (نقدي + مستقر)', 'All Liquidity')}
          </button>
          <button
            type="button"
            onClick={() => setViewFilter('FIAT')}
            className={`px-3 py-1.5 rounded-lg font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              viewFilter === 'FIAT'
                ? 'bg-amber-400 text-slate-950 font-bold'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            {t('الدولار واليورو (FX)', 'Major Fiat FX')}
          </button>
          <button
            type="button"
            onClick={() => setViewFilter('STABLECOINS')}
            className={`px-3 py-1.5 rounded-lg font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              viewFilter === 'STABLECOINS'
                ? 'bg-amber-400 text-slate-950 font-bold'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            {t('العملات المستقرة (Stablecoins)', 'Stablecoins')}
          </button>
        </div>
      </div>

      {/* Massive Capital Surge Alert Callout */}
      <div className={`rounded-xl border p-4 flex items-start gap-3 ${bannerCls}`}>
        <div className="mt-0.5 shrink-0">
          {hasMassiveAlert ? (
            <Flame className={`w-5 h-5 ${isRiskOffOrUsdSqueeze ? 'text-rose-400' : 'text-amber-400'}`} />
          ) : (
            <Waves className="w-5 h-5 text-emerald-400" />
          )}
        </div>
        <div className="space-y-1">
          <div className="text-xs md:text-sm font-bold text-white">
            {lang === 'en' ? alertHeadlineEn : alertHeadlineAr}
          </div>
          <p className="text-xs text-slate-300 leading-relaxed">
            {lang === 'en' ? alertDetailEn : alertDetailAr}
          </p>
        </div>
      </div>

      {/* Section A: Major Fiat Currencies (USD, EUR, GBP, JPY) */}
      {showFiat && currencies.length > 0 && (
        <div className="space-y-3">
          <div className="flex items-center justify-between text-xs">
            <div className="flex items-center gap-2 font-bold text-slate-200">
              <Banknote className="w-4 h-4 text-amber-400" />
              <span>
                {t(
                  'تدفق السيولة المؤسساتية في العملات الرئيسية (USD · EUR · GBP · JPY)',
                  'Major Fiat Currencies Institutional Flow (CME & Index Volume)'
                )}
              </span>
            </div>
            <span className="text-[11px] text-slate-400 hidden sm:inline">
              {t('معيار الضخامة: RVOL ≥ 1.55× مع زخم سعري', 'Surge Trigger: RVOL ≥ 1.55× + Momentum')}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            {currencies.map((fx: CurrencyLiquidityItem) => {
              const isPos = fx.changePct >= 0;
              return (
                <div
                  key={fx.code}
                  className={`bg-slate-950 border rounded-xl p-4 space-y-2.5 flex flex-col justify-between ${
                    fx.isMassiveSurge
                      ? fx.direction === 'MASSIVE_INFLOW'
                        ? 'border-emerald-500/70'
                        : 'border-rose-500/70'
                      : 'border-slate-800/90'
                  }`}
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span dir="ltr" className="text-xs font-mono text-slate-400">
                        {fx.tickerLabel}
                      </span>
                      <span className={`text-[11px] ${getDirectionTextCls(fx.direction)}`}>
                        {getDirectionLabel(fx.direction, t)}
                      </span>
                    </div>

                    <div className="text-xs md:text-sm font-bold text-white">
                      {lang === 'en' ? fx.nameEn : fx.nameAr}
                    </div>

                    <div className="flex items-baseline justify-between gap-2 pt-0.5">
                      <span dir="ltr" className="text-lg font-black font-mono tabular-nums text-white">
                        {fx.price}
                      </span>
                      <span
                        dir="ltr"
                        className={`text-xs font-mono font-bold tabular-nums inline-flex items-center gap-0.5 ${
                          isPos ? 'text-emerald-400' : 'text-rose-400'
                        }`}
                      >
                        {isPos ? (
                          <ArrowUpRight className="w-3.5 h-3.5" />
                        ) : (
                          <ArrowDownRight className="w-3.5 h-3.5" />
                        )}
                        {isPos ? '+' : ''}
                        {fx.changePct}%
                      </span>
                    </div>

                    <div className="flex items-center justify-between text-[11px] font-mono tabular-nums text-slate-400 pt-1 border-t border-slate-800/80">
                      <span>
                        RVOL:{' '}
                        <b
                          className={
                            fx.rvol >= 1.55
                              ? 'text-amber-300'
                              : fx.rvol >= 1.25
                              ? 'text-cyan-300'
                              : 'text-slate-200'
                          }
                        >
                          {fx.rvol.toFixed(2)}×
                        </b>
                      </span>
                      {fx.volumeHeadlineUsdM > 0 && (
                        <span>
                          24h: <b className="text-slate-200">${fx.volumeHeadlineUsdM}M</b>
                        </span>
                      )}
                    </div>
                  </div>

                  <p className="text-[11px] text-slate-300 leading-snug border-t border-slate-800/60 pt-2">
                    {lang === 'en' ? fx.marketImpactEn : fx.marketImpactAr}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Section B: Stablecoins Capital Mint/Burn & Dry Powder */}
      {showStables && stablecoins.length > 0 && (
        <div className="space-y-3">
          <div className="flex items-center justify-between text-xs">
            <div className="flex items-center gap-2 font-bold text-slate-200">
              <Coins className="w-4 h-4 text-cyan-400" />
              <span>
                {t(
                  'حركة سيولة العملات المستقرة (USDT · USDC · EURC · USDe · DAI · PYUSD)',
                  'Stablecoin Treasury Net Inflows & Outflows (On-Chain Mint / Burn)'
                )}
              </span>
            </div>
            <span className="text-[11px] text-slate-400 hidden sm:inline">
              {t('الضخ الإيجابي = سيولة شرائية تدخل السوق', 'Positive Mint = Fresh Buying Power')}
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3.5">
            {stablecoins.map((st: StablecoinFlowItem) => {
              const isInflow = st.flow24hUsdM >= 0;
              const barPct = Math.min(
                100,
                Math.max(6, Math.round((Math.abs(st.flow24hUsdM) / maxAbsStableFlow) * 100))
              );

              return (
                <div
                  key={st.symbol}
                  className={`bg-slate-950 border rounded-xl p-4 space-y-2.5 ${
                    st.isMassiveSurge
                      ? isInflow
                        ? 'border-emerald-500/70 shadow-[0_0_16px_rgba(16,185,129,0.12)]'
                        : 'border-rose-500/70 shadow-[0_0_16px_rgba(244,63,94,0.12)]'
                      : 'border-slate-800/90'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="text-slate-400 font-mono">
                      {st.symbol} · {st.pegCurrency}
                    </span>
                    <span className={`text-[11px] ${getDirectionTextCls(st.direction)}`}>
                      {getDirectionLabel(st.direction, t)}
                    </span>
                  </div>

                  <div className="text-xs font-bold text-white truncate">
                    {lang === 'en' ? st.nameEn : st.nameAr}
                  </div>

                  <div className="flex items-baseline justify-between gap-2">
                    <span
                      dir="ltr"
                      className={`text-lg font-black font-mono tabular-nums inline-flex items-center gap-1 ${
                        isInflow ? 'text-emerald-400' : 'text-rose-400'
                      }`}
                    >
                      {isInflow ? (
                        <TrendingUp className="w-4 h-4" />
                      ) : (
                        <TrendingDown className="w-4 h-4" />
                      )}
                      {formatSignedUsdM(st.flow24hUsdM)}
                    </span>
                    <span dir="ltr" className="text-xs font-mono text-slate-300 tabular-nums">
                      {st.flow24hPct >= 0 ? '+' : ''}
                      {st.flow24hPct}% (24h)
                    </span>
                  </div>

                  {/* Proportional Liquidity Bar */}
                  <div className="h-1.5 w-full bg-slate-900 rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${
                        isInflow ? 'bg-emerald-400' : 'bg-rose-400'
                      }`}
                      style={{ width: `${barPct}%` }}
                    />
                  </div>

                  <div
                    dir="ltr"
                    className="flex items-center justify-between text-[11px] font-mono tabular-nums text-slate-400 pt-1"
                  >
                    <span>Cap: ${st.supplyUsdB.toFixed(2)}B</span>
                    <span
                      className={st.flow7dUsdM >= 0 ? 'text-emerald-300' : 'text-rose-300'}
                    >
                      7d: {formatSignedUsdM(st.flow7dUsdM)}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Source Footer */}
      <div className="text-[11px] text-slate-400 border-t border-slate-800/80 pt-3 flex flex-wrap items-center justify-between gap-2">
        <span>
          {t('مصادر تدفق السيولة:', 'Liquidity Flow Telemetry:')}{' '}
          <b className="text-slate-300">{sources}</b>
        </span>
        <span className="text-slate-500">
          {t('تحديث تلقائي كل 45 ثانية', 'Auto-refreshed every 45s')}
        </span>
      </div>
    </section>
  );
};
