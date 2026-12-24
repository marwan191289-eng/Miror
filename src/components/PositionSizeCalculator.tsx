import React, { useState, useMemo, useEffect, useRef } from 'react';
import { Calculator, Copy, Check, RefreshCw, AlertTriangle } from 'lucide-react';
import {
  ExecutableSignal,
  InstrumentTrendSummary,
  SignalSymbol,
} from '../types/market';
import { CONTRACT_SPECS, calculateDetailedPositionSize } from '../data/signalsEngine';
import { useLanguage } from '../i18n/LanguageContext';

interface PositionSizeCalculatorProps {
  instruments: InstrumentTrendSummary[];
  selectedSignal: ExecutableSignal | null;
  accountBalance: number;
  riskPercent: number;
  onChangeAccountBalance: (balance: number) => void;
  onChangeRiskPercent: (riskPct: number) => void;
}

type StopInputMode = 'DISTANCE' | 'PRICES';

function formatNum(val: number, decimals: number): string {
  return val.toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

export const PositionSizeCalculator: React.FC<PositionSizeCalculatorProps> = ({
  instruments,
  selectedSignal,
  accountBalance,
  riskPercent,
  onChangeAccountBalance,
  onChangeRiskPercent,
}) => {
  const { lang, t } = useLanguage();

  const [symbol, setSymbol] = useState<SignalSymbol>(() => selectedSignal?.symbol || 'XAUUSD');
  const [stopMode, setStopMode] = useState<StopInputMode>('DISTANCE');
  const [stopDistanceInput, setStopDistanceInput] = useState<string>(() => {
    if (selectedSignal) {
      const dist = Math.abs(selectedSignal.entryPrice - selectedSignal.stopLoss);
      return dist.toFixed(selectedSignal.decimals);
    }
    return '15.00';
  });
  const [entryPriceInput, setEntryPriceInput] = useState<string>(() =>
    selectedSignal ? selectedSignal.entryPrice.toFixed(selectedSignal.decimals) : '3625.00'
  );
  const [stopLossPriceInput, setStopLossPriceInput] = useState<string>(() =>
    selectedSignal ? selectedSignal.stopLoss.toFixed(selectedSignal.decimals) : '3610.00'
  );
  const [rewardRatio, setRewardRatio] = useState<number>(() => selectedSignal?.riskReward || 2.0);
  const [copiedTicket, setCopiedTicket] = useState<boolean>(false);
  const hydratedLiveRef = useRef<boolean>(Boolean(selectedSignal));

  const activeInst = useMemo(() => {
    return instruments.find((i) => i.symbol === symbol) || instruments[0] || null;
  }, [instruments, symbol]);

  const spec = CONTRACT_SPECS[symbol] || CONTRACT_SPECS.XAUUSD;

  useEffect(() => {
    if (hydratedLiveRef.current || !activeInst || activeInst.symbol !== symbol) return;
    hydratedLiveRef.current = true;
    const atrDist = Number((activeInst.atr14 || activeInst.price * 0.004).toFixed(spec.decimals));
    setStopDistanceInput(atrDist.toFixed(spec.decimals));
    setEntryPriceInput(activeInst.price.toFixed(spec.decimals));
    setStopLossPriceInput((activeInst.price - atrDist).toFixed(spec.decimals));
  }, [activeInst, symbol, spec.decimals]);

  const effectiveStopDistance = useMemo(() => {
    if (stopMode === 'PRICES') {
      const entry = Number(entryPriceInput) || 0;
      const sl = Number(stopLossPriceInput) || 0;
      const diff = Math.abs(entry - sl);
      return diff > 0 ? diff : Math.pow(10, -spec.decimals) * 10;
    }
    const parsed = Number(stopDistanceInput);
    return parsed > 0 ? parsed : Math.pow(10, -spec.decimals) * 10;
  }, [stopMode, entryPriceInput, stopLossPriceInput, stopDistanceInput, spec.decimals]);

  const calc = useMemo(() => {
    return calculateDetailedPositionSize({
      symbol,
      accountBalance,
      riskPercent,
      stopDistancePrice: effectiveStopDistance,
      rewardRatio,
    });
  }, [symbol, accountBalance, riskPercent, effectiveStopDistance, rewardRatio]);

  const handleSelectSymbol = (nextSym: SignalSymbol) => {
    setSymbol(nextSym);
    const inst = instruments.find((i) => i.symbol === nextSym);
    const nextSpec = CONTRACT_SPECS[nextSym] || CONTRACT_SPECS.XAUUSD;
    if (inst) {
      const atrDist = Number((inst.atr14 || inst.price * 0.004).toFixed(nextSpec.decimals));
      setStopDistanceInput(atrDist.toFixed(nextSpec.decimals));
      setEntryPriceInput(inst.price.toFixed(nextSpec.decimals));
      setStopLossPriceInput((inst.price - atrDist).toFixed(nextSpec.decimals));
    }
  };

  const handleSyncFromSelectedSignal = () => {
    if (!selectedSignal) return;
    setSymbol(selectedSignal.symbol);
    const dist = Math.abs(selectedSignal.entryPrice - selectedSignal.stopLoss);
    setStopDistanceInput(dist.toFixed(selectedSignal.decimals));
    setEntryPriceInput(selectedSignal.entryPrice.toFixed(selectedSignal.decimals));
    setStopLossPriceInput(selectedSignal.stopLoss.toFixed(selectedSignal.decimals));
    setRewardRatio(selectedSignal.riskReward || 2.0);
  };

  const handleFillAtrMultiple = (mult: number) => {
    if (!activeInst) return;
    const baseAtr = activeInst.atr14 || activeInst.price * 0.004;
    const dist = Number((baseAtr * mult).toFixed(spec.decimals));
    setStopDistanceInput(dist.toFixed(spec.decimals));
    if (stopMode === 'PRICES') {
      const entry = Number(entryPriceInput) || activeInst.price;
      const isShort = Number(stopLossPriceInput) > entry;
      setStopLossPriceInput(
        (isShort ? entry + dist : entry - dist).toFixed(spec.decimals)
      );
    }
  };

  const handleCopyPositionSummary = () => {
    const unitLabel = lang === 'en' ? spec.unitEn : spec.unitAr;
    const summary =
      `${symbol} Position Sizing | Balance: $${accountBalance.toLocaleString('en-US')} | ` +
      `Risk: ${riskPercent}% ($${calc.effectiveRiskUsd}) | SL Distance: ${effectiveStopDistance.toFixed(
        spec.decimals
      )} (${calc.pipsAtRisk} pips) | Recommended Size: ${calc.standardLots} Standard Lot (${
        calc.contractUnits
      } ${unitLabel}) | Projected Reward (1:${rewardRatio}): +$${calc.projectedRewardUsd}`;
    navigator.clipboard?.writeText(summary).catch(() => {});
    setCopiedTicket(true);
    setTimeout(() => setCopiedTicket(false), 1800);
  };

  return (
    <section
      id="position-size-calculator"
      className="neon-panel rounded-xl overflow-hidden"
    >
      {/* Header Bar */}
      <div className="px-4 md:px-5 py-3.5 border-b border-slate-800 flex flex-wrap items-center justify-between gap-3 bg-slate-950/50">
        <div className="flex items-center gap-2.5">
          <Calculator className="w-4 h-4 text-amber-400 shrink-0" />
          <div>
            <h2 className="text-sm md:text-base font-bold text-white">
              {t(
                'حاسبة إدارة المخاطر وحجم العقد المؤسساتية (Position Size Calculator)',
                'Institutional Position Size & Risk Calculator'
              )}
            </h2>
            <p className="text-[11px] text-slate-400">
              {t(
                'احسب حجم اللوت القياسي والميني والمايكرو بدقة وفق رصيد المحفظة، نسبة المخاطرة، ومسافة وقف الخسارة',
                'Compute exact Standard, Mini & Micro lots from portfolio equity, risk % cap, and structural stop-loss distance'
              )}
            </p>
          </div>
        </div>

        {selectedSignal && (
          <button
            type="button"
            onClick={handleSyncFromSelectedSignal}
            className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-900 hover:bg-slate-800 border border-slate-700 text-amber-300 transition-colors cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>
              {t(
                `مزامنة مع إشارة ${selectedSignal.symbol} (${selectedSignal.timeframe})`,
                `Sync Active Signal: ${selectedSignal.symbol} (${selectedSignal.timeframe})`
              )}
            </span>
          </button>
        )}
      </div>

      {/* Main Grid */}
      <div className="p-4 md:p-5 grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Inputs Column (7 cols) */}
        <div className="lg:col-span-7 space-y-4">
          {/* 1. Instrument Selector */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <label className="font-semibold text-slate-300">
                {t('١. الأداة المالية ومواصفات العقد', '1. Instrument & Contract Specification')}
              </label>
              {activeInst && (
                <span dir="ltr" className="font-mono tabular-nums text-[11px] text-slate-400">
                  Live: <b className="text-white">{formatNum(activeInst.price, spec.decimals)}</b> · ATR(14):{' '}
                  <b className="text-amber-300">{formatNum(activeInst.atr14, spec.decimals)}</b>
                </span>
              )}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-1.5">
              {(['XAUUSD', 'USOIL', 'BTCUSD', 'ETHUSD', 'XAGUSD', 'UKOIL', 'DXY', 'EURUSD'] as SignalSymbol[]).map(
                (sym) => {
                  const inst = instruments.find((i) => i.symbol === sym);
                  const isActive = symbol === sym;
                  return (
                    <button
                      key={sym}
                      type="button"
                      onClick={() => handleSelectSymbol(sym)}
                      className={`px-2.5 py-2 rounded-lg border text-center transition-colors cursor-pointer ${
                        isActive
                          ? 'bg-amber-400 text-slate-950 border-amber-400 font-bold'
                          : 'bg-slate-950 border-slate-800 text-slate-300 hover:border-slate-700 hover:text-white'
                      }`}
                    >
                      <div dir="ltr" className="text-xs font-mono font-bold">
                        {sym}
                      </div>
                      {inst && (
                        <div
                          dir="ltr"
                          className={`text-[10px] font-mono tabular-nums ${
                            isActive ? 'text-slate-900' : 'text-slate-400'
                          }`}
                        >
                          {formatNum(inst.price, inst.decimals)}
                        </div>
                      )}
                    </button>
                  );
                }
              )}
            </div>

            <div className="text-[11px] text-slate-400 bg-slate-950/70 border border-slate-800/80 rounded-lg px-3 py-1.5">
              {lang === 'en' ? spec.lotDescEn : spec.lotDescAr}
            </div>
          </div>

          {/* 2. Portfolio Balance & Risk % */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-slate-300">
                {t('٢. رصيد المحفظة بالدولار ($)', '2. Portfolio Equity ($ USD)')}
              </label>
              <input
                type="number"
                min={50}
                step={100}
                dir="ltr"
                value={accountBalance}
                onChange={(e) => onChangeAccountBalance(Math.max(0, Number(e.target.value)))}
                className="w-full bg-slate-950 border border-slate-800 focus:border-amber-400 rounded-lg px-3 py-2 text-sm text-white font-mono tabular-nums outline-none"
              />
              <div className="flex flex-wrap gap-1">
                {[1000, 2500, 5000, 10000, 25000, 50000].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => onChangeAccountBalance(preset)}
                    dir="ltr"
                    className={`px-2 py-1 rounded text-[11px] font-mono tabular-nums cursor-pointer transition-colors ${
                      accountBalance === preset
                        ? 'bg-slate-800 text-amber-300 border border-amber-400/50 font-bold'
                        : 'bg-slate-950 border border-slate-800 text-slate-400 hover:text-white'
                    }`}
                  >
                    ${preset >= 1000 ? `${preset / 1000}k` : preset}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <label className="font-semibold text-slate-300">
                  {t('٣. نسبة المخاطرة المحددة (%)', '3. Risk Per Trade (%)')}
                </label>
                <span dir="ltr" className="font-mono tabular-nums text-rose-400 font-semibold">
                  -${calc.targetRiskUsd.toFixed(2)}
                </span>
              </div>
              <input
                type="number"
                min={0.1}
                max={20}
                step={0.25}
                dir="ltr"
                value={riskPercent}
                onChange={(e) => onChangeRiskPercent(Math.max(0.05, Number(e.target.value)))}
                className="w-full bg-slate-950 border border-slate-800 focus:border-amber-400 rounded-lg px-3 py-2 text-sm text-white font-mono tabular-nums outline-none"
              />
              <div className="grid grid-cols-5 gap-1">
                {[0.5, 1, 1.5, 2, 3].map((pct) => (
                  <button
                    key={pct}
                    type="button"
                    onClick={() => onChangeRiskPercent(pct)}
                    dir="ltr"
                    className={`py-1 rounded text-[11px] font-mono tabular-nums cursor-pointer transition-colors ${
                      riskPercent === pct
                        ? 'bg-amber-400 text-slate-950 font-bold'
                        : 'bg-slate-950 border border-slate-800 text-slate-400 hover:text-white'
                    }`}
                  >
                    {pct}%
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* 3. Stop-Loss Distance Mode & Inputs */}
          <div className="space-y-2.5 bg-slate-950/70 border border-slate-800 rounded-xl p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-300">
                {t('٤. تحديد مسافة وقف الخسارة (Stop-Loss)', '4. Stop-Loss Specification')}
              </span>

              <div className="flex items-center gap-1 p-0.5 bg-slate-900 border border-slate-800 rounded-lg text-[11px]">
                <button
                  type="button"
                  onClick={() => setStopMode('DISTANCE')}
                  className={`px-2.5 py-1 rounded font-medium cursor-pointer transition-colors ${
                    stopMode === 'DISTANCE'
                      ? 'bg-slate-800 text-white'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {t('مسافة الوقف المباشرة', 'Direct SL Distance')}
                </button>
                <button
                  type="button"
                  onClick={() => setStopMode('PRICES')}
                  className={`px-2.5 py-1 rounded font-medium cursor-pointer transition-colors ${
                    stopMode === 'PRICES'
                      ? 'bg-slate-800 text-white'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {t('سعر الدخول والوقف', 'Entry & SL Prices')}
                </button>
              </div>
            </div>

            {stopMode === 'DISTANCE' ? (
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
                <div className="sm:col-span-6">
                  <label className="block text-[11px] text-slate-400 mb-1">
                    {t(
                      `مسافة وقف الخسارة بالسعر (${symbol === 'EURUSD' ? 'فرق السعر' : '$'})`,
                      `Stop-Loss Price Distance (${symbol === 'EURUSD' ? 'Price Delta' : '$'})`
                    )}
                  </label>
                  <input
                    type="number"
                    min={0.0001}
                    step="any"
                    dir="ltr"
                    value={stopDistanceInput}
                    onChange={(e) => setStopDistanceInput(e.target.value)}
                    className="w-full bg-slate-900 border border-slate-800 focus:border-amber-400 rounded-lg px-3 py-2 text-sm text-rose-300 font-mono tabular-nums outline-none"
                  />
                </div>
                <div className="sm:col-span-6 space-y-1">
                  <span className="block text-[11px] text-slate-400">
                    {t('تعبئة سريعة من التذبذب الفعلي ATR:', 'Quick-fill from Live ATR(14):')}
                  </span>
                  <div className="grid grid-cols-3 gap-1.5">
                    {[
                      { label: '0.75× ATR', mult: 0.75 },
                      { label: '1.0× ATR', mult: 1.0 },
                      { label: '1.5× ATR', mult: 1.5 },
                    ].map((btn) => (
                      <button
                        key={btn.label}
                        type="button"
                        onClick={() => handleFillAtrMultiple(btn.mult)}
                        dir="ltr"
                        className="py-2 px-2 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-800 text-[11px] font-mono text-slate-300 hover:text-amber-300 cursor-pointer transition-colors"
                      >
                        {btn.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">
                    {t('سعر الدخول (Entry)', 'Entry Price')}
                  </label>
                  <input
                    type="number"
                    step="any"
                    dir="ltr"
                    value={entryPriceInput}
                    onChange={(e) => setEntryPriceInput(e.target.value)}
                    className="w-full bg-slate-900 border border-slate-800 focus:border-amber-400 rounded-lg px-3 py-2 text-sm text-white font-mono tabular-nums outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">
                    {t('سعر وقف الخسارة (SL)', 'Stop-Loss Price')}
                  </label>
                  <input
                    type="number"
                    step="any"
                    dir="ltr"
                    value={stopLossPriceInput}
                    onChange={(e) => setStopLossPriceInput(e.target.value)}
                    className="w-full bg-slate-900 border border-slate-800 focus:border-rose-400 rounded-lg px-3 py-2 text-sm text-rose-300 font-mono tabular-nums outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">
                    {t('المسافة المستنتجة', 'Computed SL Distance')}
                  </label>
                  <div
                    dir="ltr"
                    className="w-full bg-slate-900/60 border border-slate-800 rounded-lg px-3 py-2 text-sm text-amber-300 font-mono tabular-nums font-bold"
                  >
                    {effectiveStopDistance.toFixed(spec.decimals)} ({calc.pipsAtRisk} pips)
                  </div>
                </div>
              </div>
            )}

            {/* Target R:R selector */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-800/80 text-xs">
              <span className="text-slate-400">
                {t('نسبة العائد للمخاطرة المستهدفة (R:R):', 'Target Risk-to-Reward Ratio (R:R):')}
              </span>
              <div className="flex items-center gap-1">
                {[1.5, 2.0, 2.5, 3.0].map((rr) => (
                  <button
                    key={rr}
                    type="button"
                    onClick={() => setRewardRatio(rr)}
                    dir="ltr"
                    className={`px-2.5 py-1 rounded font-mono text-[11px] cursor-pointer transition-colors ${
                      rewardRatio === rr
                        ? 'bg-emerald-500/20 border border-emerald-500/50 text-emerald-300 font-bold'
                        : 'bg-slate-900 border border-slate-800 text-slate-400 hover:text-white'
                    }`}
                  >
                    1:{rr}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Outputs Column (5 cols) */}
        <div className="lg:col-span-5 bg-slate-950 border border-slate-800 rounded-xl p-4 space-y-4">
          {/* Primary Recommended Lot Hero */}
          <div className="flex items-start justify-between gap-3 border-b border-slate-800 pb-3.5">
            <div>
              <div className="text-xs text-slate-400">
                {t('حجم العقد القياسي الموصى به (Standard Lot)', 'Recommended Position Size (Standard)')}
              </div>
              <div
                dir="ltr"
                className="text-3xl font-black font-mono tabular-nums text-amber-400 tracking-tight mt-0.5"
              >
                {calc.standardLots.toFixed(2)} <span className="text-sm font-semibold text-slate-300">Lot</span>
              </div>
              <div dir="ltr" className="text-[11px] font-mono tabular-nums text-slate-400 mt-0.5">
                {t('الحجم الدقيق قبل التقريب:', 'Exact raw size:')} {calc.exactLots} Lot
              </div>
            </div>

            <div className="text-end">
              <div className="text-[11px] text-slate-400">
                {t('إجمالي الوحدات', 'Contract Units')}
              </div>
              <div dir="ltr" className="text-sm font-bold font-mono tabular-nums text-white mt-0.5">
                {calc.contractUnits.toLocaleString('en-US')}{' '}
                <span className="text-xs text-slate-400">
                  {lang === 'en' ? spec.unitEn : spec.unitAr}
                </span>
              </div>
              <div dir="ltr" className="text-[11px] font-mono tabular-nums text-slate-400 mt-0.5">
                ${calc.valuePerUnitMoveUsd} / pip
              </div>
            </div>
          </div>

          {/* Lot Breakdown Strip: Mini & Micro */}
          <div className="grid grid-cols-3 gap-2 text-center">
            <div className="bg-slate-900/80 border border-slate-800 rounded-lg p-2.5">
              <div className="text-[10px] text-slate-400">
                {t('لوت ميني (0.10)', 'Mini Lots')}
              </div>
              <div dir="ltr" className="text-xs font-bold font-mono tabular-nums text-white mt-0.5">
                {calc.miniLots}
              </div>
            </div>
            <div className="bg-slate-900/80 border border-slate-800 rounded-lg p-2.5">
              <div className="text-[10px] text-slate-400">
                {t('لوت مايكرو (0.01)', 'Micro Lots')}
              </div>
              <div dir="ltr" className="text-xs font-bold font-mono tabular-nums text-white mt-0.5">
                {calc.microLots}
              </div>
            </div>
            <div className="bg-slate-900/80 border border-slate-800 rounded-lg p-2.5">
              <div className="text-[10px] text-slate-400">
                {t('نقاط الوقف', 'Pips / Ticks')}
              </div>
              <div
                dir="ltr"
                className="text-xs font-bold font-mono tabular-nums text-slate-200 mt-0.5"
              >
                {calc.pipsAtRisk}
              </div>
            </div>
          </div>

          {/* Risk vs Reward Financial Summary */}
          <div className="grid grid-cols-2 gap-2.5">
            <div className="bg-rose-950/25 border border-rose-800/50 rounded-lg p-3">
              <div className="text-[11px] text-rose-300">
                {t('المخاطرة الفعلية عند ضرب الوقف', 'Effective Capital at Risk')}
              </div>
              <div
                dir="ltr"
                className="text-base font-bold font-mono tabular-nums text-rose-400 mt-0.5"
              >
                -${calc.effectiveRiskUsd.toFixed(2)}{' '}
                <span className="text-xs font-normal text-rose-300/80">
                  ({calc.effectiveRiskPct}%)
                </span>
              </div>
            </div>

            <div className="bg-emerald-950/25 border border-emerald-800/50 rounded-lg p-3">
              <div className="text-[11px] text-emerald-300">
                {t(`الربح المتوقع (1:${rewardRatio})`, `Projected Profit (1:${rewardRatio})`)}
              </div>
              <div
                dir="ltr"
                className="text-base font-bold font-mono tabular-nums text-emerald-400 mt-0.5"
              >
                +${calc.projectedRewardUsd.toFixed(2)}
              </div>
            </div>
          </div>

          {/* Warnings for Min 0.01 Lot Floor or Excessive Risk */}
          {(calc.minLotFloorWarning || riskPercent > 2) && (
            <div className="bg-amber-950/35 border border-amber-500/40 rounded-lg p-2.5 flex items-start gap-2 text-[11px] text-amber-200 leading-relaxed">
              <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
              <div>
                {calc.minLotFloorWarning
                  ? t(
                      `تنبيه: الحد الأدنى للعقد لدى الوسطاء هو 0.01 لوت، ما يجعل المخاطرة الفعلية ($${calc.effectiveRiskUsd}) أعلى من النسبة المستهدفة ($${calc.targetRiskUsd}). قلل مسافة الوقف أو استخدم عقد مايكرو.`,
                      `Notice: Broker minimum size of 0.01 Standard Lot places $${calc.effectiveRiskUsd} at risk (${calc.effectiveRiskPct}%), exceeding your $${calc.targetRiskUsd} target cap.`
                    )
                  : t(
                      `تنبيه انضباط مؤسساتي: المخاطرة (${riskPercent}%) تتجاوز السقف الاحترافي الموصى به (1% - 2% لكل صفقة).`,
                      `Institutional Risk Warning: ${riskPercent}% risk per trade exceeds standard desk discipline (1%–2% max).`
                    )}
              </div>
            </div>
          )}

          {/* Copy Sizing Ticket */}
          <button
            type="button"
            onClick={handleCopyPositionSummary}
            className="neon-cta-btn w-full py-2.5 px-4 rounded-lg text-xs font-bold bg-amber-400 hover:bg-amber-300 text-slate-950 transition-all cursor-pointer inline-flex items-center justify-center gap-2"
          >
            {copiedTicket ? (
              <>
                <Check className="w-4 h-4" />
                <span>
                  {t('تم نسخ بطاقة حجم العقد والمخاطرة', 'Position Sizing Ticket Copied')}
                </span>
              </>
            ) : (
              <>
                <Copy className="w-4 h-4" />
                <span>
                  {t('نسخ بطاقة حجم العقد والمخاطرة', 'Copy Position Size Summary')}
                </span>
              </>
            )}
          </button>
        </div>
      </div>
    </section>
  );
};
