import React, { useState } from 'react';
import {
  AssetType,
  LevelStrengthFactors,
  SevenLayersState,
  TimeframeType,
  TradeSetup,
} from '../types/market';
import { ASSETS_DATA } from '../data/marketData';
import { useLanguage } from '../i18n/LanguageContext';

interface SaraAuditModalProps {
  isOpen: boolean;
  onClose: () => void;
  asset: AssetType;
  livePrice?: number;
  liveAtr?: number;
  accountBalance?: number;
  riskPercent?: number;
  onChangeAccountBalance?: (bal: number) => void;
  onChangeRiskPercent?: (risk: number) => void;
  initialLayers?: SevenLayersState;
  levelStrength?: LevelStrengthFactors;
  initialTradePreset?: {
    direction: 'BUY' | 'SELL';
    timeframe: TimeframeType;
    entryPrice: number;
    stopLoss: number;
    takeProfit: number;
    notes: string;
  };
  onTradeSaved: (trade: TradeSetup) => void;
}

export const SaraAuditModal: React.FC<SaraAuditModalProps> = ({
  isOpen,
  onClose,
  asset,
  livePrice,
  liveAtr,
  accountBalance: propBalance,
  riskPercent: propRisk,
  onChangeAccountBalance,
  onChangeRiskPercent,
  initialLayers,
  levelStrength,
  initialTradePreset,
  onTradeSaved,
}) => {
  const { lang, t } = useLanguage();
  const assetInfo = ASSETS_DATA[asset];
  const activeSpot = livePrice ?? assetInfo.currentPrice;
  const activeAtr = liveAtr ?? assetInfo.typicalAtr;
  const [direction, setDirection] = useState<'BUY' | 'SELL'>('BUY');
  const [timeframe, setTimeframe] = useState<TimeframeType>('1H');
  const [entryPrice, setEntryPrice] = useState<number>(activeSpot);
  const [stopLoss, setStopLoss] = useState<number>(() => Number((activeSpot - activeAtr).toFixed(2)));
  const [takeProfit, setTakeProfit] = useState<number>(() => Number((activeSpot + activeAtr * 2).toFixed(2)));
  const [notes, setNotes] = useState<string>('');
  const [localBalance, setLocalBalance] = useState<number>(5000);
  const [localRisk, setLocalRisk] = useState<number>(1.0);
  const accountBalance = propBalance ?? localBalance;
  const riskPercentage = propRisk ?? localRisk;
  const setAccountBalance = (val: number) => {
    setLocalBalance(val);
    onChangeAccountBalance?.(val);
  };
  const setRiskPercentage = (val: number) => {
    setLocalRisk(val);
    onChangeRiskPercent?.(val);
  };
  const [isCalmAndDisciplined, setIsCalmAndDisciplined] = useState<boolean>(true);
  const [isPatientSetup, setIsPatientSetup] = useState<boolean>(true);
  const [loading, setLoading] = useState<boolean>(false);
  const [auditResult, setAuditResult] = useState<any>(null);
  const [auditError, setAuditError] = useState<string | null>(null);

  React.useEffect(() => {
    if (initialTradePreset) {
      setDirection(initialTradePreset.direction);
      setTimeframe(initialTradePreset.timeframe);
      setEntryPrice(initialTradePreset.entryPrice);
      setStopLoss(initialTradePreset.stopLoss);
      setTakeProfit(initialTradePreset.takeProfit);
      setNotes(initialTradePreset.notes);
      setAuditResult(null);
      setAuditError(null);
    } else if (isOpen) {
      const liveP = livePrice ?? ASSETS_DATA[asset].currentPrice;
      const atr = liveAtr ?? ASSETS_DATA[asset].typicalAtr;
      setEntryPrice(Number(liveP.toFixed(2)));
      setStopLoss(Number((liveP - atr).toFixed(2)));
      setTakeProfit(Number((liveP + atr * 2).toFixed(2)));
      setAuditResult(null);
      setAuditError(null);
    }
  }, [initialTradePreset, isOpen, asset, livePrice, liveAtr]);

  if (!isOpen) return null;

  const currentLayers: SevenLayersState = initialLayers || {
    trend: true,
    trendDetail: 'EMA aligned',
    momentum: true,
    momentumDetail: 'L3 Gemini < 80',
    volume: true,
    volumeDetail: 'Institutional volume',
    volatility: true,
    volatilityDetail: 'ATR-calibrated stop loss',
    squeeze: false,
    squeezeDetail: 'No squeeze',
    multiTimeframe: true,
    multiTimeframeDetail: '15m/1H/4H aligned',
    smartMoney: true,
    smartMoneyDetail: 'Institutional order block',
  };

  const riskAmountUsd = Number(((accountBalance * riskPercentage) / 100).toFixed(2));
  const priceDistance = Math.abs(entryPrice - stopLoss) || 1;
  const contractSize =
    asset === 'BTCUSD' ? 1 : asset === 'ETHUSD' ? 10 : asset === 'XAUUSD' ? 100 : 1000;
  const rawLot = riskAmountUsd / (priceDistance * contractSize);
  const recommendedLotSize = Number(Math.max(0.01, Math.min(50.0, rawLot)).toFixed(2));
  const riskReward = Number((Math.abs(takeProfit - entryPrice) / priceDistance).toFixed(2));
  const expectedProfitUsd = Number((riskAmountUsd * riskReward).toFixed(2));

  const isProhibitedRisk = riskPercentage > 2.0;
  const isModerateRisk = riskPercentage > 1.0 && riskPercentage <= 2.0;

  const emotionalScore = (isCalmAndDisciplined ? 50 : 0) + (isPatientSetup ? 50 : 0);
  const hasOptimalPsychology = emotionalScore === 100;

  const handleRunAudit = async () => {
    setLoading(true);
    setAuditResult(null);
    setAuditError(null);

    try {
      const response = await fetch('/api/sara-audit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          lang,
          asset,
          direction,
          timeframe,
          price: entryPrice,
          stopLoss,
          takeProfit,
          layers: currentLayers,
          levelStrength,
          riskManagement: {
            accountBalance,
            riskPercentage,
            riskAmountUsd,
            recommendedLotSize,
            isProhibitedRisk,
          },
          psychologicalTest: {
            isCalmAndDisciplined,
            isPatientSetup,
            readinessScore: emotionalScore,
          },
          notes,
        }),
      });

      const data = await response.json();
      if (!response.ok || data?.error) {
        setAuditError(
          data?.error ||
            t('تعذر إتمام التدقيق عبر الخادم. حاول مرة أخرى.', 'Failed to complete audit request. Please try again.')
        );
        return;
      }
      setAuditResult(data);
    } catch (err) {
      setAuditError(
        err instanceof Error
          ? err.message
          : t('تعذر الاتصال بخادم التدقيق.', 'Unable to reach the audit server.')
      );
    } finally {
      setLoading(false);
    }
  };

  const handleSaveToJournal = () => {
    const completedScore = [
      currentLayers.trend,
      currentLayers.momentum,
      currentLayers.volume,
      currentLayers.volatility,
      currentLayers.squeeze,
      currentLayers.multiTimeframe,
      currentLayers.smartMoney,
    ].filter(Boolean).length;

    const localeCode = lang === 'en' ? 'en-US' : 'ar-EG';
    const newTrade: TradeSetup = {
      id: `trade-${Date.now()}`,
      date: new Date().toLocaleDateString(localeCode, {
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      }),
      asset,
      direction,
      timeframe,
      entryPrice,
      stopLoss,
      takeProfit,
      tp1Price: Number(
        (
          entryPrice +
          (direction === 'BUY' ? 1 : -1) * Math.abs(takeProfit - entryPrice) * 0.6
        ).toFixed(2)
      ),
      riskReward: Number(
        (Math.abs(takeProfit - entryPrice) / Math.max(0.01, Math.abs(entryPrice - stopLoss))).toFixed(2)
      ),
      score: completedScore,
      approved: completedScore >= 6 && !isProhibitedRisk && hasOptimalPsychology,
      status: 'OPEN',
      lotSize: recommendedLotSize,
      riskUsd: riskAmountUsd,
      layers: currentLayers,
      levelStrength,
      psychologicalTest: {
        isCalmAndDisciplined,
        isPatientSetup,
        readinessScore: emotionalScore,
        statusAr:
          emotionalScore === 100
            ? t('سيولة نفسية ممتازة', 'Optimal Psychological Readiness')
            : t('تحذير انضباط نفسي', 'Emotional Bias Warning'),
        feedbackAr:
          emotionalScore === 100
            ? t('انضباط كامل وصبر على اكتمال الشروط.', 'Calm execution mindset verified.')
            : t('تجنب التداول الانتقامي أو بدافع الملل.', 'Avoid FOMO and revenge trading.'),
      },
      notes: notes || t('تدقيق صفقة بالمحرك الكمي', 'Quantitative Trade Audit'),
      saraFeedback: auditResult
        ? {
            verdictTitle: auditResult.verdictTitle,
            summary: auditResult.summary,
            mentorAdvice: auditResult.mentorAdvice || auditResult.recommendation,
            brickAnalysis: auditResult.brickAnalysis,
            isAIGenerated: auditResult.isAIGenerated,
          }
        : undefined,
    };

    onTradeSaved(newTrade);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-md overflow-y-auto">
      <div className="bg-slate-900 border border-slate-800 rounded-2xl max-w-2xl w-full p-6 text-slate-100 shadow-2xl space-y-5 my-8">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-800 pb-4">
          <div>
            <h3 className="text-lg font-bold text-white">
              {t(
                'المدقق الكمي للصفقات وإدارة المخاطر المؤسساتية',
                'Quantitative Trade & Risk Discipline Auditor'
              )}
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              {t(
                'تدقيق فوري للالتزام بنظام الـ 7 طبقات، نسبة المخاطرة، والجاهزية النفسية',
                'Automated verification of 7-Layer confluence, position risk cap (≤ 2%), and mindset readiness'
              )}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-white p-2 text-sm rounded-lg hover:bg-slate-800 transition-colors cursor-pointer"
          >
            ✕
          </button>
        </div>

        {/* Trade Details Form */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
          <div>
            <label className="text-slate-400 block mb-1">
              {t('الأصل المالي:', 'Instrument:')}
            </label>
            <div className="font-bold text-white bg-slate-950 p-2.5 rounded-lg border border-slate-800">
              {asset === 'XAUUSD'
                ? t('الذهب (XAU/USD)', 'Spot Gold (XAU/USD)')
                : asset === 'USOIL'
                ? t('البترول (USOIL)', 'WTI Crude Oil (USOIL)')
                : asset === 'BTCUSD'
                ? t('البيتكوين (BTC/USD)', 'Bitcoin Spot (BTC/USD)')
                : t('الإيثيريوم (ETH/USD)', 'Ethereum Spot (ETH/USD)')}
            </div>
          </div>

          <div>
            <label className="text-slate-400 block mb-1">
              {t('اتجاه الصفقة:', 'Order Side:')}
            </label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setDirection('BUY')}
                className={`py-2 rounded-lg font-bold border transition-colors cursor-pointer ${
                  direction === 'BUY'
                    ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500'
                    : 'bg-slate-950 border-slate-800 text-slate-400'
                }`}
              >
                {t('شراء (Long)', 'BUY (Long)')}
              </button>
              <button
                type="button"
                onClick={() => setDirection('SELL')}
                className={`py-2 rounded-lg font-bold border transition-colors cursor-pointer ${
                  direction === 'SELL'
                    ? 'bg-rose-500/20 text-rose-300 border-rose-500'
                    : 'bg-slate-950 border-slate-800 text-slate-400'
                }`}
              >
                {t('بيع (Short)', 'SELL (Short)')}
              </button>
            </div>
          </div>

          <div>
            <label className="text-slate-400 block mb-1">
              {t('الإطار الزمني للدخول:', 'Execution Timeframe:')}
            </label>
            <select
              value={timeframe}
              onChange={(e) => setTimeframe(e.target.value as TimeframeType)}
              className="w-full bg-slate-950 border border-slate-800 rounded-lg p-2.5 text-white font-mono"
            >
              <option value="15m">15m</option>
              <option value="1H">1H</option>
              <option value="4H">4H</option>
              <option value="1D">1D</option>
            </select>
          </div>

          <div>
            <label className="text-slate-400 block mb-1">
              {t('سعر الدخول المقترح:', 'Entry Price:')}
            </label>
            <input
              type="number"
              step="0.01"
              dir="ltr"
              value={entryPrice}
              onChange={(e) => setEntryPrice(Number(e.target.value))}
              className="w-full bg-slate-950 border border-slate-800 rounded-lg p-2.5 text-white font-mono tabular-nums"
            />
          </div>

          <div>
            <label className="text-slate-400 block mb-1">
              {t('وقف الخسارة (SL):', 'Stop Loss (SL):')}
            </label>
            <input
              type="number"
              step="0.01"
              dir="ltr"
              value={stopLoss}
              onChange={(e) => setStopLoss(Number(e.target.value))}
              className="w-full bg-slate-950 border border-slate-800 rounded-lg p-2.5 text-rose-300 font-mono tabular-nums"
            />
          </div>

          <div>
            <label className="text-slate-400 block mb-1">
              {t('الهدف المقترح (TP):', 'Take Profit (TP):')}
            </label>
            <input
              type="number"
              step="0.01"
              dir="ltr"
              value={takeProfit}
              onChange={(e) => setTakeProfit(Number(e.target.value))}
              className="w-full bg-slate-950 border border-slate-800 rounded-lg p-2.5 text-emerald-300 font-mono tabular-nums"
            />
          </div>
        </div>

        {/* Capital Management & Risk Discipline */}
        <div className="bg-slate-950 border border-slate-800 rounded-2xl p-4 md:p-5 space-y-4">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 border-b border-slate-800/80 pb-3">
            <h4 className="text-xs md:text-sm font-bold text-white">
              {t(
                'إدارة رأس المال ونسبة المخاطرة المسموح بها',
                'Capital Allocation & Risk Cap Verification'
              )}
            </h4>
            <span
              className={`text-[11px] font-bold px-2.5 py-0.5 rounded-md border ${
                isProhibitedRisk
                  ? 'bg-rose-500/20 text-rose-300 border-rose-500/50'
                  : isModerateRisk
                  ? 'bg-amber-500/20 text-amber-300 border-amber-500/50'
                  : 'bg-emerald-500/20 text-emerald-300 border-emerald-500/50'
              }`}
            >
              {isProhibitedRisk
                ? t('مخاطرة مرفوضة (> 2%)', 'Prohibited Risk (> 2%)')
                : isModerateRisk
                ? t('الحد الأقصى (1.1% - 2%)', 'Upper Cap (1.1%–2%)')
                : t('مخاطرة منضبطة (≤ 1%)', 'Optimal Risk (≤ 1%)')}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            <div>
              <div className="flex justify-between items-center mb-1.5">
                <label className="text-slate-400">
                  {t('رصيد المحفظة ($):', 'Account Equity ($):')}
                </label>
                <span dir="ltr" className="text-white font-mono font-bold tabular-nums">
                  ${accountBalance.toLocaleString('en-US')}
                </span>
              </div>
              <div className="flex gap-1.5 flex-wrap">
                {[1000, 2500, 5000, 10000, 25000].map((bal) => (
                  <button
                    key={bal}
                    type="button"
                    onClick={() => setAccountBalance(bal)}
                    dir="ltr"
                    className={`px-2 py-1 rounded-lg text-xs font-mono tabular-nums transition-colors cursor-pointer ${
                      accountBalance === bal
                        ? 'bg-amber-400 text-slate-950 font-bold'
                        : 'bg-slate-900 border border-slate-800 text-slate-400 hover:text-white'
                    }`}
                  >
                    ${bal >= 1000 ? `${bal / 1000}k` : bal}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="flex justify-between items-center mb-1.5">
                <label className="text-slate-400">
                  {t('نسبة المخاطرة:', 'Risk Per Trade:')}
                </label>
                <span
                  dir="ltr"
                  className={`font-mono font-black text-sm tabular-nums ${
                    isProhibitedRisk
                      ? 'text-rose-400'
                      : isModerateRisk
                      ? 'text-amber-400'
                      : 'text-emerald-400'
                  }`}
                >
                  {riskPercentage}%
                </span>
              </div>
              <div className="flex gap-1.5 flex-wrap">
                {[0.5, 1.0, 1.5, 2.0, 3.0, 5.0].map((pct) => (
                  <button
                    key={pct}
                    type="button"
                    onClick={() => setRiskPercentage(pct)}
                    dir="ltr"
                    className={`px-2 py-1 rounded-lg text-xs font-mono tabular-nums font-bold transition-colors cursor-pointer ${
                      riskPercentage === pct
                        ? pct > 2.0
                          ? 'bg-rose-500 text-white'
                          : 'bg-amber-400 text-slate-950'
                        : 'bg-slate-900 border border-slate-800 text-slate-400 hover:text-white'
                    }`}
                  >
                    {pct}%
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center text-xs font-mono pt-1">
            <div className="bg-slate-900/80 p-2.5 rounded-xl border border-slate-800">
              <span className="text-[10px] text-slate-400 font-sans block mb-1">
                {t('المخاطرة ($)', 'Capital at Risk')}
              </span>
              <span dir="ltr" className="text-rose-400 font-bold text-sm tabular-nums">
                -${riskAmountUsd.toFixed(2)}
              </span>
            </div>

            <div className="bg-slate-900/80 p-2.5 rounded-xl border border-slate-800">
              <span className="text-[10px] text-slate-400 font-sans block mb-1">
                {t('اللوت المنضبط', 'Position Size')}
              </span>
              <span dir="ltr" className="text-amber-400 font-bold text-sm tabular-nums">
                {recommendedLotSize} Lot
              </span>
            </div>

            <div className="bg-slate-900/80 p-2.5 rounded-xl border border-slate-800">
              <span className="text-[10px] text-slate-400 font-sans block mb-1">
                {t('الربح المستهدف', 'Target Profit')}
              </span>
              <span dir="ltr" className="text-emerald-400 font-bold text-sm tabular-nums">
                +${expectedProfitUsd.toFixed(2)}
              </span>
            </div>

            <div className="bg-slate-900/80 p-2.5 rounded-xl border border-slate-800">
              <span className="text-[10px] text-slate-400 font-sans block mb-1">
                {t('العائد للمخاطرة', 'R:R Ratio')}
              </span>
              <span
                dir="ltr"
                className={`font-bold text-sm tabular-nums ${
                  riskReward >= 1.5 ? 'text-emerald-400' : 'text-amber-400'
                }`}
              >
                1:{riskReward}
              </span>
            </div>
          </div>
        </div>

        {/* Psychological Readiness Test */}
        <div className="bg-slate-950 border border-slate-800 rounded-2xl p-4 md:p-5 space-y-3.5 text-xs">
          <div className="flex items-center justify-between border-b border-slate-800 pb-2.5">
            <h4 className="font-bold text-white">
              {t(
                'اختبار الجاهزية والانضباط النفسي قبل التنفيذ',
                'Pre-Trade Psychological Readiness Check'
              )}
            </h4>
            <span dir="ltr" className="font-mono font-bold text-amber-300 tabular-nums">
              {emotionalScore}%
            </span>
          </div>

          <div className="space-y-1.5">
            <label className="font-semibold text-slate-300 block">
              {t(
                `1. هل تتقبل ضرب وقف الخسارة (${stopLoss}) بهدوء تام دون تداول انتقامي؟`,
                `1. Do you fully accept the Stop-Loss at ${stopLoss} with zero urge for revenge trading?`
              )}
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setIsCalmAndDisciplined(true)}
                className={`p-2.5 rounded-xl border text-start cursor-pointer ${
                  isCalmAndDisciplined
                    ? 'bg-emerald-500/15 border-emerald-500 text-emerald-300 font-bold'
                    : 'bg-slate-900 border-slate-800 text-slate-400'
                }`}
              >
                {t('نعم، هادئ ومنضبط تماماً ✓', 'Yes, calm and fully disciplined ✓')}
              </button>
              <button
                type="button"
                onClick={() => setIsCalmAndDisciplined(false)}
                className={`p-2.5 rounded-xl border text-start cursor-pointer ${
                  !isCalmAndDisciplined
                    ? 'bg-rose-500/15 border-rose-500 text-rose-300 font-bold'
                    : 'bg-slate-900 border-slate-800 text-slate-400'
                }`}
              >
                {t('لا، أشعر بتوتر أو رغبة في التعويض', 'No, feeling stressed or chasing losses')}
              </button>
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="font-semibold text-slate-300 block">
              {t(
                '2. هل دخلت بناءً على اكتمال الشروط أم بدافع الملل / الخوف من فوات الحركة (FOMO)؟',
                '2. Is this trade driven by verified system rules rather than boredom or FOMO?'
              )}
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setIsPatientSetup(true)}
                className={`p-2.5 rounded-xl border text-start cursor-pointer ${
                  isPatientSetup
                    ? 'bg-emerald-500/15 border-emerald-500 text-emerald-300 font-bold'
                    : 'bg-slate-900 border-slate-800 text-slate-400'
                }`}
              >
                {t('انتظرت اكتمال الشروط بصبر ✓', 'Patiently waited for full confluence ✓')}
              </button>
              <button
                type="button"
                onClick={() => setIsPatientSetup(false)}
                className={`p-2.5 rounded-xl border text-start cursor-pointer ${
                  !isPatientSetup
                    ? 'bg-rose-500/15 border-rose-500 text-rose-300 font-bold'
                    : 'bg-slate-900 border-slate-800 text-slate-400'
                }`}
              >
                {t('بدافع الملل أو استعجال الدخول (FOMO)', 'Driven by FOMO or screen impatience')}
              </button>
            </div>
          </div>
        </div>

        {auditError && (
          <div className="p-3.5 rounded-xl bg-rose-950/70 border border-rose-500/60 text-rose-200 text-xs leading-relaxed">
            {auditError}
          </div>
        )}

        {/* Submit Audit Button */}
        {!auditResult && (
          <button
            type="button"
            onClick={handleRunAudit}
            disabled={loading}
            className={`w-full py-3 rounded-xl font-bold text-slate-950 bg-amber-400 hover:bg-amber-300 transition-colors cursor-pointer flex items-center justify-center gap-2 ${
              loading ? 'opacity-70 cursor-wait' : ''
            }`}
          >
            <span>
              {loading
                ? t('جاري فحص التقرير عبر المحرك الكمي...', 'Running Quantitative & Risk Audit...')
                : t('تشغيل التدقيق الكمي وحساب المخاطر', 'Run Quantitative Trade Audit')}
            </span>
          </button>
        )}

        {/* Quantitative Audit Result Display */}
        {auditResult && (
          <div className="space-y-4 pt-2 border-t border-slate-800">
            <div
              className={`p-4 rounded-xl border space-y-2 ${
                auditResult.approved
                  ? 'bg-emerald-950/60 border-emerald-500 text-emerald-100'
                  : 'bg-rose-950/60 border-rose-500 text-rose-100'
              }`}
            >
              <div className="font-bold text-base">{auditResult.verdictTitle}</div>
              <p className="text-xs opacity-90 leading-relaxed">{auditResult.summary}</p>
              {auditResult.mentorAdvice && (
                <div className="text-xs font-semibold text-amber-300 mt-2 bg-slate-950/60 p-2.5 rounded-lg border border-slate-800">
                  {t('توجيه إدارة المخاطر:', 'Desk Risk Guidance:')} {auditResult.mentorAdvice}
                </div>
              )}
            </div>

            <div className="flex gap-3">
              <button
                type="button"
                onClick={handleSaveToJournal}
                className="flex-1 py-2.5 text-xs font-bold rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 transition-colors cursor-pointer"
              >
                {t('حفظ التقرير في دفتر التداول', 'Save Audit to Trading Journal')}
              </button>
              <button
                type="button"
                onClick={() => setAuditResult(null)}
                className="px-4 py-2.5 text-xs font-medium rounded-xl bg-slate-800 text-slate-300 hover:text-white transition-colors cursor-pointer"
              >
                {t('تعديل الصفقة', 'Edit Setup')}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
