import React, { useState } from 'react';
import { motion } from 'motion/react';
import { AssetType, AutomatedVerdict, PositionCalculation } from '../types/market';
import { calculatePositionSize } from '../data/autoEngine';
import { useLanguage } from '../i18n/LanguageContext';

interface InstantDecisionEngineProps {
  asset: AssetType;
  verdict: AutomatedVerdict;
  accountBalance?: number;
  riskPercent?: number;
  onChangeAccountBalance?: (bal: number) => void;
  onChangeRiskPercent?: (risk: number) => void;
  onConsultAudit: () => void;
  onRecordTrade: (calc?: PositionCalculation) => void;
}

export const InstantDecisionEngine: React.FC<InstantDecisionEngineProps> = ({
  asset,
  verdict,
  accountBalance: propBalance,
  riskPercent: propRisk,
  onChangeAccountBalance,
  onChangeRiskPercent,
  onConsultAudit,
  onRecordTrade,
}) => {
  const { lang, t } = useLanguage();
  const [localBalance, setLocalBalance] = useState<number>(5000);
  const [localRisk, setLocalRisk] = useState<number>(1);
  const [expandedLayerId, setExpandedLayerId] = useState<number | null>(null);

  const accountBalance = propBalance ?? localBalance;
  const riskPercent = propRisk ?? localRisk;
  const setAccountBalance = (val: number) => {
    setLocalBalance(val);
    onChangeAccountBalance?.(val);
  };
  const setRiskPercent = (val: number) => {
    setLocalRisk(val);
    onChangeRiskPercent?.(val);
  };

  const positionCalc: PositionCalculation = calculatePositionSize(
    accountBalance,
    riskPercent,
    verdict.entryPrice,
    verdict.stopLoss,
    asset,
    verdict.riskRewardRatio
  );

  const isBuy = verdict.signal === 'BUY';
  const isSell = verdict.signal === 'SELL';
  const isNoTrade = verdict.signal === 'NO_TRADE';

  const selectedLayer = verdict.layersDetail.find((l) => l.id === expandedLayerId);

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
      className="neon-panel-amber rounded-2xl p-5 md:p-6 space-y-6 relative overflow-hidden"
    >
      {/* Top Header: Decision Bar */}
      <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 border-b border-slate-800/90 pb-5">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-bold font-mono px-2.5 py-1 rounded-md bg-slate-800/90 text-amber-300 border border-amber-500/30">
              {asset === 'XAUUSD'
                ? t('الذهب XAU/USD', 'Gold XAU/USD')
                : asset === 'USOIL'
                ? t('البترول USOIL', 'WTI Oil USOIL')
                : asset === 'BTCUSD'
                ? t('البيتكوين BTC/USD', 'Bitcoin BTC/USD')
                : t('الإيثيريوم ETH/USD', 'Ethereum ETH/USD')}
            </span>
            <span className="text-xs text-slate-400 font-medium">
              {t('فريم:', 'Timeframe:')} <b className="font-mono text-slate-200">{verdict.timeframe}</b>
            </span>
            <span className="text-xs text-slate-500">·</span>
            <span className="text-xs text-slate-300">
              {t('السعر الحالي:', 'Spot:')}{' '}
              <b dir="ltr" className="font-mono tabular-nums text-white">
                {verdict.entryPrice}
              </b>
            </span>
            {verdict.confidencePct !== undefined && (
              <>
                <span className="text-xs text-slate-500">·</span>
                <span dir="ltr" className="text-xs font-mono tabular-nums text-amber-300 font-semibold">
                  Conf: {verdict.confidencePct}%
                </span>
              </>
            )}
          </div>
          <h2 className="text-xl md:text-2xl font-black text-white tracking-tight">
            {lang === 'en'
              ? verdict.signalTitleEn || verdict.signalTitleAr
              : verdict.signalTitleAr}
          </h2>
        </div>

        {/* Action Trigger Buttons */}
        <div className="flex items-center gap-2.5 w-full md:w-auto">
          <button
            type="button"
            onClick={onConsultAudit}
            className="neon-cta-btn flex-1 md:flex-none px-4 py-2.5 rounded-xl text-xs md:text-sm cursor-pointer flex items-center justify-center gap-2 whitespace-nowrap"
          >
            <span>{t('تدقيق الصفقة كمياً', 'Quantitative Trade Audit')}</span>
          </button>
          {!isNoTrade && (
            <button
              type="button"
              onClick={() => onRecordTrade(positionCalc)}
              className="px-3.5 py-2.5 rounded-xl font-bold text-xs bg-slate-800 hover:bg-slate-700 text-cyan-200 border border-cyan-500/30 transition-colors cursor-pointer whitespace-nowrap"
              title={t('تسجيل الصفقة في دفتر التداول', 'Log setup in Trading Journal')}
            >
              {t('تسجيل في الدفتر', 'Log to Journal')}
            </button>
          )}
        </div>
      </div>

      {/* Main Signal Banner */}
      <div
        className={`p-4 rounded-xl border flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 ${
          isBuy
            ? 'bg-emerald-950/40 border-emerald-500/60 text-emerald-200'
            : isSell
            ? 'bg-rose-950/40 border-rose-500/60 text-rose-200'
            : 'bg-amber-950/40 border-amber-500/60 text-amber-200'
        }`}
      >
        <div className="space-y-1">
          <div className="font-bold text-sm text-white">
            {isNoTrade
              ? t(
                  'القرار الكمي الصارم: لا تدخل السوق الآن — انتظر اكتمال الشروط',
                  'Strict Quantitative Filter: Stand Aside — Wait for Full Alignment'
                )
              : isBuy
              ? t(
                  'جاهز للتنفيذ: صفقة شراء مؤسساتية مستوفية للشروط',
                  'Executable Setup: Institutional Long Confirmed'
                )
              : t(
                  'جاهز للتنفيذ: صفقة بيع مؤسساتية مستوفية للشروط',
                  'Executable Setup: Institutional Short Confirmed'
                )}
          </div>
          <p className="text-xs leading-relaxed opacity-90">
            {lang === 'en'
              ? verdict.reasonSummaryEn || verdict.reasonSummaryAr
              : verdict.reasonSummaryAr}
          </p>
        </div>

        <div className="shrink-0 flex items-center gap-2 bg-slate-950/80 px-3 py-1.5 rounded-lg border border-slate-800 text-xs font-mono font-bold">
          <span className="text-slate-400 font-sans">
            {t('التوافق:', 'Score:')}
          </span>
          <span
            dir="ltr"
            className={`tabular-nums ${verdict.score >= 6 ? 'text-emerald-400' : 'text-rose-400'}`}
          >
            {verdict.score} / 7
          </span>
        </div>
      </div>

      {/* Execution Targets & Risk Calculator */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Exact Execution Data (6 Cols) */}
        <div className="lg:col-span-6 bg-slate-950 border border-slate-800 rounded-xl p-4 space-y-3">
          <div className="flex items-center justify-between border-b border-slate-800/80 pb-2">
            <span className="text-xs font-bold text-white">
              {t(
                'مستويات التنفيذ المحسوبة ديناميكياً (ATR Volatility)',
                'Dynamic ATR-Calibrated Execution Levels'
              )}
            </span>
            <span dir="ltr" className="text-[11px] text-amber-300 font-mono tabular-nums font-bold">
              R:R 1:{verdict.riskRewardRatio}
            </span>
          </div>

          <div className="grid grid-cols-3 gap-2.5 text-center font-mono">
            <div className="bg-slate-900 p-2.5 rounded-lg border border-slate-800">
              <div className="text-[10px] text-slate-400 font-sans mb-1">
                {t('سعر الدخول', 'Entry Price')}
              </div>
              <div dir="ltr" className="text-sm font-bold text-white tabular-nums">
                {verdict.entryPrice}
              </div>
            </div>

            <div className="bg-rose-950/30 p-2.5 rounded-lg border border-rose-900/50">
              <div className="text-[10px] text-rose-300 font-sans mb-1">
                {t('وقف الخسارة (SL)', 'Stop Loss (SL)')}
              </div>
              <div dir="ltr" className="text-sm font-bold text-rose-400 tabular-nums">
                {verdict.stopLoss}
              </div>
            </div>

            <div className="bg-emerald-950/30 p-2.5 rounded-lg border border-emerald-900/50">
              <div className="text-[10px] text-emerald-300 font-sans mb-1">
                {t('جني الأرباح (TP)', 'Take Profit (TP)')}
              </div>
              <div dir="ltr" className="text-sm font-bold text-emerald-400 tabular-nums">
                {verdict.takeProfit}
              </div>
            </div>
          </div>

          <p className="text-[11px] text-slate-400 leading-normal">
            {t(
              'تم احتساب الوقف والهدف عبر التذبذب الحقيقي ATR ومناطق الدعم والمقاومة لتفادي ضرب الذيول العشوائية.',
              'Stop-loss and target levels incorporate real-time ATR(14) and structural S/R buffers to avoid liquidity sweeps.'
            )}
          </p>
        </div>

        {/* Position Sizer & Risk Management (6 Cols) */}
        <div className="lg:col-span-6 bg-slate-950 border border-slate-800 rounded-xl p-4 space-y-3">
          <div className="flex items-center justify-between border-b border-slate-800/80 pb-2">
            <span className="text-xs font-bold text-amber-300">
              {t('حاسبة حجم اللوت السريعة', 'Quick Lot Size Preview')}
            </span>
            <span className="text-[11px] text-slate-400">
              {t('انضباط رأس المال', 'Capital Protection')}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-3 text-xs">
            <div>
              <label className="text-[11px] text-slate-400 block mb-1">
                {t('رصيد المحفظة ($):', 'Account Equity ($):')}
              </label>
              <div className="flex gap-1.5 flex-wrap">
                {[1000, 5000, 10000, 25000].map((bal) => (
                  <button
                    key={bal}
                    type="button"
                    onClick={() => setAccountBalance(bal)}
                    dir="ltr"
                    className={`px-2 py-1 rounded text-xs font-mono tabular-nums cursor-pointer transition-colors ${
                      accountBalance === bal
                        ? 'bg-amber-400 text-slate-950 font-bold'
                        : 'bg-slate-900 border border-slate-800 text-slate-300 hover:text-white'
                    }`}
                  >
                    ${bal.toLocaleString('en-US')}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="text-[11px] text-slate-400 block mb-1">
                {t('نسبة المخاطرة:', 'Risk %:')}
              </label>
              <div className="flex gap-1.5">
                {[0.5, 1, 2].map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => setRiskPercent(r)}
                    dir="ltr"
                    className={`px-2.5 py-1 rounded text-xs font-mono tabular-nums font-bold cursor-pointer transition-colors ${
                      riskPercent === r
                        ? 'bg-amber-400 text-slate-950'
                        : 'bg-slate-900 border border-slate-800 text-slate-300 hover:text-white'
                    }`}
                  >
                    {r}%
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Calculator Output Strip */}
          <div className="bg-slate-900/90 border border-slate-800 p-2.5 rounded-lg flex flex-wrap items-center justify-between gap-2 text-xs font-mono">
            <div>
              <span className="text-slate-400 font-sans">
                {t('اللوت الموصى به: ', 'Recommended Size: ')}
              </span>
              <b dir="ltr" className="text-amber-400 text-sm font-bold tabular-nums">
                {positionCalc.recommendedLotSize} Lot
              </b>
            </div>
            <div dir="ltr" className="tabular-nums">
              <span className="text-rose-400 font-bold">-${positionCalc.riskAmountUsd}</span>
              <span className="text-slate-500"> / </span>
              <span className="text-emerald-400 font-bold">+${positionCalc.expectedProfitUsd}</span>
            </div>
          </div>
        </div>
      </div>

      {/* The 7 Layers Live Radar Cards */}
      <div className="space-y-3">
        <div className="flex items-center justify-between text-xs">
          <span className="font-bold text-white">
            {t(
              'رادار الفحص التلقائي للطبقات السبع (Seven Layers Auto-Scan)',
              '7-Layer Quantitative Confluence Auto-Scan'
            )}
          </span>
          <span className="text-slate-500">
            {t('انقر على أي طبقة لتفاصيل القراءة', 'Click any layer to inspect live diagnostics')}
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2">
          {verdict.layersDetail.map((layer) => {
            const title = lang === 'en' ? layer.nameEn || layer.name : layer.name;
            const valText =
              lang === 'en'
                ? layer.valueDisplayEn || layer.valueDisplay || (layer.passed ? 'Passed' : 'Failed')
                : layer.valueDisplay || (layer.passed ? 'مستوفى' : 'مفقود');
            return (
              <motion.button
                key={layer.id}
                type="button"
                whileHover={{ y: -2 }}
                whileTap={{ scale: 0.98 }}
                onClick={() => setExpandedLayerId(expandedLayerId === layer.id ? null : layer.id)}
                className={`p-2.5 rounded-xl border text-start transition-colors cursor-pointer flex flex-col justify-between h-20 ${
                  layer.passed
                    ? 'bg-emerald-950/25 border-emerald-500/45 hover:border-emerald-400 text-emerald-200 shadow-[0_0_12px_rgba(16,185,129,0.12)]'
                    : 'bg-rose-950/25 border-rose-500/45 hover:border-rose-400 text-rose-200'
                } ${expandedLayerId === layer.id ? 'ring-2 ring-amber-400' : ''}`}
              >
                <div className="flex items-center justify-between w-full">
                  <span dir="ltr" className="text-xs font-bold font-mono">
                    #{layer.id}
                  </span>
                  <span className="text-xs font-bold">
                    {layer.passed ? '✓' : '✕'}
                  </span>
                </div>
                <div>
                  <div className="text-[11px] font-bold text-white truncate">{title}</div>
                  <div className="text-[10px] opacity-80 truncate">{valText}</div>
                </div>
              </motion.button>
            );
          })}
        </div>

        {selectedLayer && (
          <div className="bg-slate-950 border border-slate-800 rounded-xl p-3.5 text-xs text-slate-300 space-y-1">
            <div className="flex items-center justify-between font-bold text-white">
              <span>{lang === 'en' ? selectedLayer.nameEn || selectedLayer.name : selectedLayer.name}</span>
              <span className={selectedLayer.passed ? 'text-emerald-400' : 'text-rose-400'}>
                {selectedLayer.passed
                  ? t('مستوفى بنجاح ✓', 'Confirmed ✓')
                  : t('غير مكتمل ✕', 'Not Met ✕')}
              </span>
            </div>
            <p className="text-slate-400 leading-relaxed">
              {lang === 'en' ? selectedLayer.reasonEn || selectedLayer.reason : selectedLayer.reason}
            </p>
          </div>
        )}
      </div>
    </motion.div>
  );
};
