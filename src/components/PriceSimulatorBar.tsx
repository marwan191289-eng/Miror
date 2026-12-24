import React, { useMemo, useState } from 'react';
import {
  Activity,
  ChevronLeft,
  ChevronRight,
  Pause,
  Play,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import { AssetType, AutomatedVerdict, Candle, SupportResistanceZone, TimeframeType } from '../types/market';
import {
  BacktestAuditResult,
  ForwardSimResult,
  runQuickBacktestAudit,
  ScenarioType,
  SimMode,
  SimPaperTrade,
  SimTradeEval,
} from '../utils/priceSimulator';
import { useLanguage } from '../i18n/LanguageContext';

interface PriceSimulatorBarProps {
  asset: AssetType;
  timeframe: TimeframeType;
  candles: Candle[];
  zones: SupportResistanceZone[];
  simMode: SimMode;
  onChangeSimMode: (mode: SimMode) => void;
  replayCursor: number;
  onChangeReplayCursor: (idx: number) => void;
  isPlayingReplay: boolean;
  onTogglePlayReplay: () => void;
  replaySpeed: 1 | 2 | 4;
  onChangeReplaySpeed: (speed: 1 | 2 | 4) => void;
  scenarioType: ScenarioType;
  onChangeScenarioType: (sc: ScenarioType) => void;
  scenarioSteps: 8 | 12 | 18;
  onChangeScenarioSteps: (steps: 8 | 12 | 18) => void;
  onReseedScenario: () => void;
  simulationPack: ForwardSimResult | null;
  verdict: AutomatedVerdict;
  paperTrade: SimPaperTrade | null;
  paperTradeEval: SimTradeEval | null;
  onOpenPaperTrade: (dir: 'BUY' | 'SELL', useEngineLevels: boolean) => void;
  onClosePaperTrade: () => void;
}

export const PriceSimulatorBar: React.FC<PriceSimulatorBarProps> = ({
  asset,
  timeframe,
  candles,
  zones,
  simMode,
  onChangeSimMode,
  replayCursor,
  onChangeReplayCursor,
  isPlayingReplay,
  onTogglePlayReplay,
  replaySpeed,
  onChangeReplaySpeed,
  scenarioType,
  onChangeScenarioType,
  scenarioSteps,
  onChangeScenarioSteps,
  onReseedScenario,
  simulationPack,
  verdict,
  paperTrade,
  paperTradeEval,
  onOpenPaperTrade,
  onClosePaperTrade,
}) => {
  const { lang, t } = useLanguage();
  const [showAudit, setShowAudit] = useState(false);

  const minCursor = Math.min(20, Math.max(0, candles.length - 1));
  const maxCursor = Math.max(minCursor, candles.length - 1);

  const backtestAudit: BacktestAuditResult | null = useMemo(() => {
    if (!showAudit || candles.length < 30) return null;
    return runQuickBacktestAudit(candles, asset, timeframe, zones);
  }, [showAudit, candles, asset, timeframe, zones]);

  const currentReplayBar = candles[Math.min(replayCursor, Math.max(0, candles.length - 1))];

  return (
    <div className="bg-slate-900/80 border border-slate-800/90 rounded-xl p-3 space-y-2.5 text-xs">
      {/* Header Row: Mode Switcher + Audit Toggle */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-slate-300 font-bold inline-flex items-center gap-1.5 me-1">
            <Activity className="w-3.5 h-3.5 text-cyan-400" />
            {t('محاكي السعر والاستراتيجية:', 'Price Simulator:')}
          </span>

          <button
            type="button"
            onClick={() => onChangeSimMode('LIVE')}
            className={`px-2.5 py-1 rounded-md font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              simMode === 'LIVE'
                ? 'bg-emerald-500 text-slate-950'
                : 'bg-slate-950 border border-slate-800 text-slate-300 hover:text-white'
            }`}
          >
            {t('البث الحي (Live)', 'Live Stream')}
          </button>

          <button
            type="button"
            onClick={() => onChangeSimMode('REPLAY')}
            className={`px-2.5 py-1 rounded-md font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              simMode === 'REPLAY'
                ? 'bg-amber-400 text-slate-950'
                : 'bg-slate-950 border border-slate-800 text-slate-300 hover:text-white'
            }`}
          >
            {t('إعادة التشغيل التاريخية (Replay)', 'Bar Replay & Paper Trade')}
          </button>

          <button
            type="button"
            onClick={() => onChangeSimMode('SCENARIO')}
            className={`px-2.5 py-1 rounded-md font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              simMode === 'SCENARIO'
                ? 'bg-cyan-400 text-slate-950'
                : 'bg-slate-950 border border-slate-800 text-slate-300 hover:text-white'
            }`}
          >
            {t('المحاكاة الاستشرافية (Scenario)', 'Forward Monte-Carlo')}
          </button>
        </div>

        <button
          type="button"
          onClick={() => setShowAudit((v) => !v)}
          className={`px-2.5 py-1 rounded-md text-[11px] font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
            showAudit
              ? 'bg-violet-500/25 border border-violet-400/50 text-violet-200'
              : 'bg-slate-950 border border-slate-800 text-slate-300 hover:text-white'
          }`}
        >
          <ShieldCheck className="w-3.5 h-3.5 text-violet-300" />
          <span>{t('فحص المنطق ومواطن القوة', 'Logic Audit & Strengths')}</span>
        </button>
      </div>

      {/* Mode 1: Historical Bar-by-Bar Replay + Zero-Lookahead Paper Trading */}
      {simMode === 'REPLAY' && (
        <div className="pt-2 border-t border-slate-800/80 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={onTogglePlayReplay}
                className="px-2.5 py-1 rounded-md bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
              >
                {isPlayingReplay ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                <span>{isPlayingReplay ? t('إيقاف', 'Pause') : t('تشغيل', 'Play')}</span>
              </button>

              <button
                type="button"
                onClick={() => onChangeReplayCursor(Math.max(minCursor, replayCursor - 1))}
                disabled={replayCursor <= minCursor}
                className="px-2 py-1 rounded-md bg-slate-950 border border-slate-800 text-slate-200 hover:text-white disabled:opacity-40 cursor-pointer whitespace-nowrap shrink-0 inline-flex items-center gap-0.5"
                title={t('رجوع شمعة', 'Step Back')}
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                <span>-1</span>
              </button>

              <button
                type="button"
                onClick={() => onChangeReplayCursor(Math.min(maxCursor, replayCursor + 1))}
                disabled={replayCursor >= maxCursor}
                className="px-2 py-1 rounded-md bg-slate-950 border border-slate-800 text-slate-200 hover:text-white disabled:opacity-40 cursor-pointer whitespace-nowrap shrink-0 inline-flex items-center gap-0.5"
                title={t('تقديم شمعة', 'Step Forward')}
              >
                <span>+1</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>

              <button
                type="button"
                onClick={() => onChangeReplayCursor(minCursor)}
                className="px-2 py-1 rounded-md bg-slate-950 border border-slate-800 text-slate-300 hover:text-white cursor-pointer whitespace-nowrap shrink-0 inline-flex items-center gap-1"
              >
                <RotateCcw className="w-3 h-3" />
                <span>{t('البداية', 'Reset')}</span>
              </button>

              <div className="flex items-center gap-1 ms-1">
                {([1, 2, 4] as const).map((sp) => (
                  <button
                    key={sp}
                    type="button"
                    onClick={() => onChangeReplaySpeed(sp)}
                    className={`px-2 py-0.5 rounded text-[11px] font-mono font-bold cursor-pointer ${
                      replaySpeed === sp
                        ? 'bg-cyan-400 text-slate-950'
                        : 'bg-slate-950 border border-slate-800 text-slate-400 hover:text-white'
                    }`}
                  >
                    {sp}×
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center gap-3 font-mono tabular-nums text-[11px]" dir="ltr">
              <span className="text-amber-300 font-bold">
                Bar {replayCursor + 1} / {candles.length}
              </span>
              {currentReplayBar && (
                <span className="text-slate-300">
                  {currentReplayBar.time} · {currentReplayBar.close.toFixed(2)}
                </span>
              )}
            </div>
          </div>

          <input
            type="range"
            min={minCursor}
            max={maxCursor}
            value={Math.min(maxCursor, Math.max(minCursor, replayCursor))}
            onChange={(e) => onChangeReplayCursor(Number(e.target.value))}
            className="w-full accent-amber-400 cursor-pointer h-1.5"
          />

          {/* Interactive Paper Trade Tester during Replay */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <div className="flex flex-wrap items-center gap-1.5">
              {(verdict.signal === 'BUY' || verdict.signal === 'SELL') && (
                <button
                  type="button"
                  onClick={() => onOpenPaperTrade(verdict.signal === 'BUY' ? 'BUY' : 'SELL', true)}
                  className="px-2.5 py-1 rounded-md bg-cyan-500/20 border border-cyan-400/50 text-cyan-200 hover:bg-cyan-500/30 font-semibold cursor-pointer whitespace-nowrap shrink-0"
                >
                  {t(
                    `تطبيق إشارة المحرك (${verdict.signal === 'BUY' ? 'شراء' : 'بيع'})`,
                    `Execute Engine ${verdict.signal}`
                  )}
                </button>
              )}

              <button
                type="button"
                onClick={() => onOpenPaperTrade('BUY', false)}
                className="px-2.5 py-1 rounded-md bg-emerald-500/20 border border-emerald-500/50 text-emerald-300 hover:bg-emerald-500/30 font-semibold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
              >
                <TrendingUp className="w-3.5 h-3.5" />
                <span>{t('شراء افتراضي', 'Sim Buy')}</span>
              </button>

              <button
                type="button"
                onClick={() => onOpenPaperTrade('SELL', false)}
                className="px-2.5 py-1 rounded-md bg-rose-500/20 border border-rose-500/50 text-rose-300 hover:bg-rose-500/30 font-semibold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
              >
                <TrendingDown className="w-3.5 h-3.5" />
                <span>{t('بيع افتراضي', 'Sim Sell')}</span>
              </button>

              {paperTrade && (
                <button
                  type="button"
                  onClick={onClosePaperTrade}
                  className="px-2 py-1 rounded-md bg-slate-950 border border-slate-700 text-slate-300 hover:text-white cursor-pointer whitespace-nowrap shrink-0"
                >
                  {t('إغلاق الصفقة', 'Clear')}
                </button>
              )}
            </div>

            {paperTrade && paperTradeEval && (
              <div
                dir="ltr"
                className="flex flex-wrap items-center gap-3 font-mono tabular-nums text-[11px] bg-slate-950/90 border border-slate-800 rounded-lg px-2.5 py-1"
              >
                <span className={paperTrade.direction === 'BUY' ? 'text-emerald-300 font-bold' : 'text-rose-300 font-bold'}>
                  {paperTrade.direction} ({paperTrade.lots}L) @ {paperTrade.entryPrice.toFixed(2)}
                </span>
                <span className="text-slate-400">
                  SL: {paperTrade.stopLoss.toFixed(2)} · TP1: {paperTrade.takeProfit1.toFixed(2)}
                </span>
                <span
                  className={`font-bold ${
                    paperTradeEval.pnlUsd >= 0 ? 'text-emerald-400' : 'text-rose-400'
                  }`}
                >
                  {paperTradeEval.pnlUsd >= 0 ? '+' : ''}
                  {paperTradeEval.pnlUsd.toFixed(2)}$ ({paperTradeEval.rMultiple >= 0 ? '+' : ''}
                  {paperTradeEval.rMultiple}R)
                </span>
                <span className="text-slate-300">
                  MFE: +{paperTradeEval.mfeR}R / MAE: -{paperTradeEval.maeR}R
                </span>
                <span
                  className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                    paperTradeEval.status === 'STOPPED'
                      ? 'bg-rose-500/20 text-rose-300'
                      : paperTradeEval.status === 'TP1_HIT' ||
                        paperTradeEval.status === 'TP1_BE' ||
                        paperTradeEval.status === 'TP2_HIT'
                      ? 'bg-emerald-500/20 text-emerald-300'
                      : 'bg-amber-500/20 text-amber-300'
                  }`}
                >
                  {paperTradeEval.status}
                </span>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Mode 2: Calibrated Forward Scenario & Monte-Carlo Fan */}
      {simMode === 'SCENARIO' && (
        <div className="pt-2 border-t border-slate-800/80 flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: 'BULL_BREAKOUT', ar: 'اختراق صاعد (+Drift)', en: 'Bullish Breakout' },
                { id: 'MEAN_REVERT', ar: 'ارتداد نحو المتوسط', en: 'Mean Reversion' },
                { id: 'BEAR_BREAKDOWN', ar: 'كسر هابط (-Drift)', en: 'Bearish Breakdown' },
                { id: 'MONTE_CARLO', ar: 'مسار عشوائي معاير', en: 'Calibrated Random Walk' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => onChangeScenarioType(opt.id)}
                className={`px-2.5 py-1 rounded-md text-[11px] font-semibold cursor-pointer whitespace-nowrap shrink-0 ${
                  scenarioType === opt.id
                    ? 'bg-cyan-400 text-slate-950'
                    : 'bg-slate-950 border border-slate-800 text-slate-300 hover:text-white'
                }`}
              >
                {lang === 'ar' ? opt.ar : opt.en}
              </button>
            ))}

            <div className="flex items-center gap-1 ms-1">
              {([8, 12, 18] as const).map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => onChangeScenarioSteps(n)}
                  className={`px-2 py-0.5 rounded text-[11px] font-mono font-bold cursor-pointer ${
                    scenarioSteps === n
                      ? 'bg-amber-400 text-slate-950'
                      : 'bg-slate-950 border border-slate-800 text-slate-400 hover:text-white'
                  }`}
                >
                  +{n}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={onReseedScenario}
              className="px-2.5 py-1 rounded-md bg-slate-950 border border-cyan-500/40 text-cyan-300 hover:text-white inline-flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Sparkles className="w-3 h-3" />
              <span>{t('مسار جديد', 'New Path')}</span>
            </button>
          </div>

          {simulationPack && simulationPack.p50Path.length > 0 && (
            <div dir="ltr" className="flex flex-wrap items-center gap-3 font-mono tabular-nums text-[11px]">
              <span className="text-slate-400">
                Bar σ: <b className="text-slate-200">{simulationPack.empiricalVolPct}%</b>
              </span>
              <span className="text-rose-300">
                P10: <b>{simulationPack.p10Path[simulationPack.p10Path.length - 1].toFixed(2)}</b>
              </span>
              <span className="text-cyan-300">
                P50: <b>{simulationPack.projectedTargetP50.toFixed(2)}</b> ({simulationPack.expectedDriftPct >= 0 ? '+' : ''}
                {simulationPack.expectedDriftPct}%)
              </span>
              <span className="text-emerald-300">
                P90: <b>{simulationPack.p90Path[simulationPack.p90Path.length - 1].toFixed(2)}</b>
              </span>
            </div>
          )}
        </div>
      )}

      {/* Empirical Backtest & Methodology Strengths Verification */}
      {showAudit && backtestAudit && (
        <div className="pt-2.5 border-t border-slate-800/80 space-y-2">
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-[11px]" dir="ltr">
            <div className="bg-slate-950/90 rounded-lg px-2.5 py-1.5">
              <div className="text-slate-400 text-[10px]">{t('إشارات تم اختبارها', 'Causal Signals')}</div>
              <div className="font-mono tabular-nums font-bold text-white">
                {backtestAudit.totalSignals}{' '}
                <span className="text-[10px] text-slate-400 font-normal">
                  ({backtestAudit.wins}W / {backtestAudit.losses}L)
                </span>
              </div>
            </div>
            <div className="bg-slate-950/90 rounded-lg px-2.5 py-1.5">
              <div className="text-slate-400 text-[10px]">{t('نسبة النجاح المحققة', 'Win Rate (SL-First)')}</div>
              <div className={`font-mono tabular-nums font-bold ${backtestAudit.winRatePct >= 50 ? 'text-emerald-300' : 'text-amber-300'}`}>
                {backtestAudit.winRatePct}%
              </div>
            </div>
            <div className="bg-slate-950/90 rounded-lg px-2.5 py-1.5">
              <div className="text-slate-400 text-[10px]">{t('معامل الربح', 'Profit Factor')}</div>
              <div className={`font-mono tabular-nums font-bold ${backtestAudit.profitFactor >= 1.2 ? 'text-emerald-300' : 'text-slate-200'}`}>
                {backtestAudit.profitFactor}
              </div>
            </div>
            <div className="bg-slate-950/90 rounded-lg px-2.5 py-1.5">
              <div className="text-slate-400 text-[10px]">{t('صافي العائد (R)', 'Net Return (R)')}</div>
              <div className={`font-mono tabular-nums font-bold ${backtestAudit.netR >= 0 ? 'text-emerald-300' : 'text-rose-300'}`}>
                {backtestAudit.netR >= 0 ? '+' : ''}
                {backtestAudit.netR}R
              </div>
            </div>
            <div className="bg-slate-950/90 rounded-lg px-2.5 py-1.5">
              <div className="text-slate-400 text-[10px]">{t('أقصى تراجع', 'Max Drawdown')}</div>
              <div className="font-mono tabular-nums font-bold text-rose-300">
                -{backtestAudit.maxDrawdownR}R
              </div>
            </div>
          </div>

          <ul className="space-y-1 text-[11px] text-slate-300">
            {(lang === 'ar' ? backtestAudit.strengthsAr : backtestAudit.strengthsEn).map((line, i) => (
              <li key={i} className="flex items-start gap-1.5">
                <span className="text-violet-400 font-bold">•</span>
                <span>{line}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
};
