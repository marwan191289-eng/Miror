import React, { useState, useEffect } from 'react';
import { Bell, BellRing, Volume2, VolumeX, Plus, Trash2, RotateCcw, Radio } from 'lucide-react';
import { AssetType, InstrumentTrendSummary, PriceAlertItem } from '../types/market';
import { ASSETS_DATA } from '../data/marketData';
import { primeAlertAudio } from '../utils/alertSound';
import { useLanguage } from '../i18n/LanguageContext';

interface PriceAlertsPanelProps {
  alerts: PriceAlertItem[];
  goldInstrument?: InstrumentTrendSummary;
  oilInstrument?: InstrumentTrendSummary;
  instruments?: InstrumentTrendSummary[];
  globalSoundEnabled: boolean;
  onToggleGlobalSound: () => void;
  onAddAlert: (alert: Omit<PriceAlertItem, 'id' | 'createdAtIso'>) => void;
  onDeleteAlert: (id: string) => void;
  onToggleAlertActive: (id: string) => void;
  onRearmAlert: (id: string, livePrice: number) => void;
  onTestAlert: (asset: AssetType, condition: 'ABOVE' | 'BELOW', price: number) => void;
}

function formatPrice(val: number): string {
  return val.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function getDefaultAlertStep(asset: AssetType): number {
  if (asset === 'BTCUSD') return 500;
  if (asset === 'ETHUSD') return 25;
  if (asset === 'XAUUSD') return 8;
  return 0.75;
}

function getQuickOffset(asset: AssetType): number {
  if (asset === 'BTCUSD') return 500;
  if (asset === 'ETHUSD') return 25;
  if (asset === 'XAUUSD') return 5;
  return 0.5;
}

export const PriceAlertsPanel: React.FC<PriceAlertsPanelProps> = ({
  alerts,
  goldInstrument,
  oilInstrument,
  instruments = [],
  globalSoundEnabled,
  onToggleGlobalSound,
  onAddAlert,
  onDeleteAlert,
  onToggleAlertActive,
  onRearmAlert,
  onTestAlert,
}) => {
  const { t } = useLanguage();

  const liveByAsset: Record<AssetType, number> = {
    XAUUSD: goldInstrument?.price ?? instruments.find((i) => i.symbol === 'XAUUSD')?.price ?? ASSETS_DATA.XAUUSD.currentPrice,
    USOIL: oilInstrument?.price ?? instruments.find((i) => i.symbol === 'USOIL')?.price ?? ASSETS_DATA.USOIL.currentPrice,
    BTCUSD: instruments.find((i) => i.symbol === 'BTCUSD')?.price ?? ASSETS_DATA.BTCUSD.currentPrice,
    ETHUSD: instruments.find((i) => i.symbol === 'ETHUSD')?.price ?? ASSETS_DATA.ETHUSD.currentPrice,
  };

  const instByAsset: Record<AssetType, InstrumentTrendSummary | undefined> = {
    XAUUSD: goldInstrument ?? instruments.find((i) => i.symbol === 'XAUUSD'),
    USOIL: oilInstrument ?? instruments.find((i) => i.symbol === 'USOIL'),
    BTCUSD: instruments.find((i) => i.symbol === 'BTCUSD'),
    ETHUSD: instruments.find((i) => i.symbol === 'ETHUSD'),
  };

  const [asset, setAsset] = useState<AssetType>('XAUUSD');
  const currentInst = instByAsset[asset];
  const currentLivePrice = liveByAsset[asset];

  const [targetInput, setTargetInput] = useState<string>(() =>
    (liveByAsset.XAUUSD + 8).toFixed(2)
  );
  const [condition, setCondition] = useState<'ABOVE' | 'BELOW'>('ABOVE');
  const [customConditionLocked, setCustomConditionLocked] = useState<boolean>(false);
  const [noteInput, setNoteInput] = useState<string>('');
  const [soundEnabled, setSoundEnabled] = useState<boolean>(true);

  useEffect(() => {
    const step = getDefaultAlertStep(asset);
    const defaultTarget = Number((currentLivePrice + step).toFixed(2));
    setTargetInput(defaultTarget.toFixed(2));
    setCondition('ABOVE');
    setCustomConditionLocked(false);
  }, [asset]);

  const handleTargetChange = (valStr: string) => {
    setTargetInput(valStr);
    const num = Number(valStr);
    if (!customConditionLocked && num > 0) {
      setCondition(num >= currentLivePrice ? 'ABOVE' : 'BELOW');
    }
  };

  const applyQuickTarget = (priceVal: number, labelNote?: string) => {
    primeAlertAudio();
    const rounded = Number(priceVal.toFixed(2));
    setTargetInput(rounded.toFixed(2));
    setCondition(rounded >= currentLivePrice ? 'ABOVE' : 'BELOW');
    setCustomConditionLocked(false);
    if (labelNote) {
      setNoteInput(labelNote);
    }
  };

  const handleCreateAlert = (e: React.FormEvent) => {
    e.preventDefault();
    primeAlertAudio();
    const parsedTarget = Number(targetInput);
    if (!parsedTarget || parsedTarget <= 0) return;

    const defaultNote =
      noteInput.trim() ||
      (condition === 'ABOVE'
        ? t('تنبيه اختراق وصعود فوق المستوى المستهدف', 'Upside target breakout alert')
        : t('تنبيه هبوط واختبار المستوى المستهدف', 'Downside target test alert'));

    onAddAlert({
      asset,
      condition,
      targetPrice: Number(parsedTarget.toFixed(2)),
      createdAtPrice: currentLivePrice,
      note: defaultNote,
      soundEnabled,
      visualEnabled: true,
      isActive: true,
    });

    setNoteInput('');
  };

  const activeMonitoringCount = alerts.filter((a) => a.isActive && !a.triggeredAtIso).length;
  const triggeredCount = alerts.filter((a) => !!a.triggeredAtIso).length;

  return (
    <section
      id="live-price-alerts"
      className="neon-panel rounded-xl overflow-hidden"
    >
      {/* Header */}
      <div className="px-4 md:px-5 py-3.5 border-b border-slate-800 flex flex-wrap items-center justify-between gap-3 bg-slate-950/50">
        <div className="flex items-center gap-2.5">
          <BellRing className="w-4 h-4 text-amber-400 shrink-0" />
          <div>
            <h2 className="text-sm md:text-base font-bold text-white">
              {t(
                'نظام التنبيهات السعرية الحية للذهب والبترول والعملات الرقمية',
                'Live Market Price Alerts (Gold, Oil, Bitcoin & Ethereum)'
              )}
            </h2>
            <p className="text-[11px] text-slate-400">
              {t(
                'مراقبة لحظية للسعر الحي كل 12 ثانية مع إشعار مرئي فوري وتنبيه صوتي عند ملامسة أو اختراق السعر المستهدف',
                'Continuous 12-second live stream monitoring with harmonic audio chime & visual banner upon target hit'
              )}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="text-slate-400">
            {t('قيد المراقبة:', 'Monitoring:')}{' '}
            <b dir="ltr" className="font-mono tabular-nums text-emerald-400">
              {activeMonitoringCount}
            </b>
            {' · '}
            {t('مكتملة:', 'Triggered:')}{' '}
            <b dir="ltr" className="font-mono tabular-nums text-amber-300">
              {triggeredCount}
            </b>
          </span>

          <button
            type="button"
            onClick={() => {
              primeAlertAudio();
              onToggleGlobalSound();
            }}
            className={`px-3 py-1.5 rounded-lg border font-medium transition-colors cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap ${
              globalSoundEnabled
                ? 'bg-slate-900 border-emerald-500/40 text-emerald-300 hover:bg-slate-800'
                : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-white'
            }`}
          >
            {globalSoundEnabled ? (
              <Volume2 className="w-3.5 h-3.5" />
            ) : (
              <VolumeX className="w-3.5 h-3.5" />
            )}
            <span>
              {globalSoundEnabled
                ? t('الصوت مفعل', 'Audio On')
                : t('الصوت مكتوم', 'Audio Muted')}
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              primeAlertAudio();
              onTestAlert(asset, condition, currentLivePrice);
            }}
            className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200 transition-colors cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <Radio className="w-3.5 h-3.5 text-amber-400" />
            <span>{t('تجربة التنبيه والرنّة', 'Test Chime & Banner')}</span>
          </button>
        </div>
      </div>

      {/* Body Grid */}
      <div className="p-4 md:p-5 grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Create Alert Form (5 cols) */}
        <form
          onSubmit={handleCreateAlert}
          className="lg:col-span-5 bg-slate-950 border border-slate-800 rounded-xl p-4 space-y-3.5"
        >
          <div className="flex items-center justify-between text-xs">
            <span className="font-bold text-white">
              {t('ضبط تنبيه سعري جديد', 'Set New Target Price Alert')}
            </span>
            <span dir="ltr" className="font-mono tabular-nums text-slate-400">
              Live:{' '}
              <b className="text-amber-300">${formatPrice(currentLivePrice)}</b>
            </span>
          </div>

          {/* 4-Asset Switcher */}
          <div className="grid grid-cols-2 gap-2">
            {[
              { id: 'XAUUSD' as AssetType, label: t('الذهب XAU', 'Gold XAU') },
              { id: 'USOIL' as AssetType, label: t('البترول WTI', 'WTI Oil') },
              { id: 'BTCUSD' as AssetType, label: t('بيتكوين BTC', 'Bitcoin BTC') },
              { id: 'ETHUSD' as AssetType, label: t('إيثيريوم ETH', 'Ethereum ETH') },
            ].map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setAsset(item.id)}
                className={`py-2 px-3 rounded-lg border text-xs font-bold transition-colors cursor-pointer flex items-center justify-between gap-2 ${
                  asset === item.id
                    ? 'bg-amber-400 text-slate-950 border-amber-400'
                    : 'bg-slate-900 border-slate-800 text-slate-300 hover:text-white'
                }`}
              >
                <span className="truncate">{item.label}</span>
                <span dir="ltr" className="font-mono tabular-nums shrink-0">
                  {formatPrice(liveByAsset[item.id])}
                </span>
              </button>
            ))}
          </div>

          {/* Target Price + Quick Presets */}
          <div className="space-y-1.5">
            <label className="block text-xs text-slate-300 font-medium">
              {t('السعر المستهدف ($)', 'Target Trigger Price ($)')}
            </label>
            <input
              type="number"
              step="any"
              required
              dir="ltr"
              value={targetInput}
              onChange={(e) => handleTargetChange(e.target.value)}
              className="w-full bg-slate-900 border border-slate-800 focus:border-amber-400 rounded-lg px-3 py-2 text-sm text-white font-mono tabular-nums outline-none"
            />
            <div className="flex flex-wrap gap-1 pt-0.5">
              <button
                type="button"
                onClick={() =>
                  applyQuickTarget(
                    currentLivePrice + getQuickOffset(asset),
                    t('اختراق صاعد قريب', 'Near upside breakout')
                  )
                }
                dir="ltr"
                className="px-2 py-1 rounded bg-slate-900 hover:bg-slate-800 border border-slate-800 text-[10px] font-mono text-emerald-300 cursor-pointer"
              >
                +${getQuickOffset(asset).toFixed(2)}
              </button>
              <button
                type="button"
                onClick={() =>
                  applyQuickTarget(
                    currentLivePrice - getQuickOffset(asset),
                    t('اختبار هبوط قريب', 'Near downside pullback')
                  )
                }
                dir="ltr"
                className="px-2 py-1 rounded bg-slate-900 hover:bg-slate-800 border border-slate-800 text-[10px] font-mono text-rose-300 cursor-pointer"
              >
                -${getQuickOffset(asset).toFixed(2)}
              </button>
              {currentInst && (
                <>
                  <button
                    type="button"
                    onClick={() =>
                      applyQuickTarget(
                        currentInst.r1,
                        t('وصول السعر لمقاومة R1 اليومية', 'Daily R1 Resistance Test')
                      )
                    }
                    dir="ltr"
                    className="px-2 py-1 rounded bg-slate-900 hover:bg-slate-800 border border-slate-800 text-[10px] font-mono text-slate-300 cursor-pointer"
                  >
                    R1 ({formatPrice(currentInst.r1)})
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      applyQuickTarget(
                        currentInst.pivot,
                        t('اختبار المحور اليومي Pivot', 'Daily Pivot Retest')
                      )
                    }
                    dir="ltr"
                    className="px-2 py-1 rounded bg-slate-900 hover:bg-slate-800 border border-slate-800 text-[10px] font-mono text-amber-300 cursor-pointer"
                  >
                    Pivot ({formatPrice(currentInst.pivot)})
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      applyQuickTarget(
                        currentInst.s1,
                        t('وصول السعر لدعم S1 اليومي', 'Daily S1 Support Test')
                      )
                    }
                    dir="ltr"
                    className="px-2 py-1 rounded bg-slate-900 hover:bg-slate-800 border border-slate-800 text-[10px] font-mono text-slate-300 cursor-pointer"
                  >
                    S1 ({formatPrice(currentInst.s1)})
                  </button>
                </>
              )}
            </div>
          </div>

          {/* Condition Selector */}
          <div className="space-y-1.5">
            <label className="block text-xs text-slate-300 font-medium">
              {t('شرط التفعيل مقارنة بالسعر الحي', 'Trigger Condition vs. Live Feed')}
            </label>
            <div className="grid grid-cols-2 gap-2 text-xs">
              <button
                type="button"
                onClick={() => {
                  setCondition('ABOVE');
                  setCustomConditionLocked(true);
                }}
                className={`py-2 px-2.5 rounded-lg border font-medium cursor-pointer transition-colors ${
                  condition === 'ABOVE'
                    ? 'bg-emerald-500/20 border-emerald-500/60 text-emerald-300 font-bold'
                    : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-white'
                }`}
              >
                {t('صعود / اختراق لأعلى (≥)', 'Cross / Reach Above (≥)')}
              </button>
              <button
                type="button"
                onClick={() => {
                  setCondition('BELOW');
                  setCustomConditionLocked(true);
                }}
                className={`py-2 px-2.5 rounded-lg border font-medium cursor-pointer transition-colors ${
                  condition === 'BELOW'
                    ? 'bg-rose-500/20 border-rose-500/60 text-rose-300 font-bold'
                    : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-white'
                }`}
              >
                {t('هبوط / كسر لأسفل (≤)', 'Cross / Reach Below (≤)')}
              </button>
            </div>
          </div>

          {/* Optional Note & Notification Mode */}
          <div className="space-y-2">
            <input
              type="text"
              value={noteInput}
              onChange={(e) => setNoteInput(e.target.value)}
              placeholder={t(
                'ملاحظة التنبيه (مثال: دخول بيع من منطقة FVG)...',
                'Alert note (e.g., Enter short on FVG rejection)...'
              )}
              className="w-full bg-slate-900 border border-slate-800 focus:border-slate-600 rounded-lg px-3 py-2 text-xs text-white placeholder:text-slate-500 outline-none"
            />

            <label className="flex items-center justify-between text-xs text-slate-300 bg-slate-900/70 border border-slate-800 rounded-lg px-3 py-2 cursor-pointer">
              <span>
                {t('تشغيل تنبيه صوتي + إشعار مرئي فوري', 'Play harmonic chime + visual alert banner')}
              </span>
              <input
                type="checkbox"
                checked={soundEnabled}
                onChange={(e) => {
                  primeAlertAudio();
                  setSoundEnabled(e.target.checked);
                }}
                className="accent-amber-400 w-4 h-4 cursor-pointer"
              />
            </label>
          </div>

          <button
            type="submit"
            className="neon-cta-btn w-full py-2.5 px-4 rounded-lg text-xs font-bold bg-amber-400 hover:bg-amber-300 text-slate-950 transition-all cursor-pointer inline-flex items-center justify-center gap-1.5"
          >
            <Plus className="w-4 h-4" />
            <span>{t('تفعيل التنبيه على السعر الحي', 'Arm Live Price Alert')}</span>
          </button>
        </form>

        {/* Active & Triggered Alerts List (7 cols) */}
        <div className="lg:col-span-7 space-y-2.5">
          {alerts.length === 0 ? (
            <div className="bg-slate-950 border border-slate-800 rounded-xl p-8 text-center space-y-2">
              <Bell className="w-6 h-6 text-slate-500 mx-auto" />
              <div className="text-sm font-bold text-slate-300">
                {t('لا توجد تنبيهات سعرية مضبوطة حالياً', 'No Live Price Alerts Configured')}
              </div>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                {t(
                  'حدد السعر المستهدف للذهب أو البترول أو البيتكوين أو الإيثيريوم من النموذج المجاور ليتم تنبيهك صوتياً وبصرياً فور وصول السعر الفعلي إليه.',
                  'Set a target price on Gold, WTI Oil, Bitcoin, or Ethereum to receive instant audio and visual alerts from the live market feed.'
                )}
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-800/80 bg-slate-950 border border-slate-800 rounded-xl overflow-hidden">
              {alerts.map((item) => {
                const livePrice = liveByAsset[item.asset] ?? item.createdAtPrice;
                const diff = Number((item.targetPrice - livePrice).toFixed(2));
                const absDiff = Math.abs(diff);
                const pctDiff = ((absDiff / Math.max(1, livePrice)) * 100).toFixed(2);
                const isTriggered = Boolean(item.triggeredAtIso);

                return (
                  <div
                    key={item.id}
                    className={`p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-colors ${
                      isTriggered
                        ? 'bg-amber-950/20'
                        : item.isActive
                        ? 'hover:bg-slate-900/50'
                        : 'opacity-55 bg-slate-950'
                    }`}
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="font-mono font-bold text-white">{item.asset}</span>
                        <span className="text-slate-600">·</span>
                        <span
                          className={`font-bold ${
                            item.condition === 'ABOVE' ? 'text-emerald-400' : 'text-rose-400'
                          }`}
                        >
                          {item.condition === 'ABOVE'
                            ? t('اختراق لأعلى ≥', 'Above ≥')
                            : t('هبوط لأسفل ≤', 'Below ≤')}
                        </span>
                        <span
                          dir="ltr"
                          className="font-mono tabular-nums font-bold text-sm text-amber-300"
                        >
                          ${formatPrice(item.targetPrice)}
                        </span>
                        <span className="text-slate-600">·</span>
                        {isTriggered ? (
                          <span className="text-[11px] font-bold text-amber-400">
                            {t('تم الوصول والتنبيه ✓', 'Triggered ✓')}
                          </span>
                        ) : item.isActive ? (
                          <span className="text-[11px] text-emerald-400 font-medium">
                            {t('يراقب السعر الحي', 'Monitoring Live')}
                          </span>
                        ) : (
                          <span className="text-[11px] text-slate-500">
                            {t('متوقف مؤقتاً', 'Paused')}
                          </span>
                        )}
                      </div>

                      <div className="text-xs text-slate-300">{item.note}</div>

                      <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-400">
                        <span>
                          {t('السعر الحي:', 'Live:')}{' '}
                          <b dir="ltr" className="font-mono tabular-nums text-slate-200">
                            ${formatPrice(livePrice)}
                          </b>
                        </span>
                        {!isTriggered && (
                          <span>
                            {t('المتبقي للهدف:', 'Distance:')}{' '}
                            <b dir="ltr" className="font-mono tabular-nums text-slate-200">
                              ${absDiff.toFixed(2)} ({pctDiff}%)
                            </b>
                          </span>
                        )}
                        {isTriggered && item.triggeredPrice && (
                          <span>
                            {t('سعر التفعيل:', 'Hit at:')}{' '}
                            <b dir="ltr" className="font-mono tabular-nums text-amber-300">
                              ${formatPrice(item.triggeredPrice)}
                            </b>
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {isTriggered ? (
                        <button
                          type="button"
                          onClick={() => {
                            primeAlertAudio();
                            onRearmAlert(item.id, livePrice);
                          }}
                          className="px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-slate-900 hover:bg-slate-800 border border-slate-700 text-amber-300 cursor-pointer inline-flex items-center gap-1"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          <span>{t('إعادة تفعيل', 'Rearm')}</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => onToggleAlertActive(item.id)}
                          className="px-2.5 py-1.5 rounded-lg text-xs font-medium bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-300 cursor-pointer"
                        >
                          {item.isActive ? t('إيقاف', 'Pause') : t('تشغيل', 'Resume')}
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => onDeleteAlert(item.id)}
                        className="p-1.5 rounded-lg bg-slate-900 hover:bg-rose-950 border border-slate-800 text-slate-400 hover:text-rose-300 cursor-pointer transition-colors"
                        title={t('حذف التنبيه', 'Delete alert')}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </section>
  );
};
