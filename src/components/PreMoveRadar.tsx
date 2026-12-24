import React, { useState } from 'react';
import {
  BookmarkPlus,
  Check,
  ExternalLink,
  Radar,
} from 'lucide-react';
import {
  AssetType,
  MirrorDrawingLine,
  PreMoveAlphaItem,
  PreMoveSetupKind,
  TimeframeType,
} from '../types/market';
import { useLanguage } from '../i18n/LanguageContext';

interface PreMoveRadarProps {
  alerts: PreMoveAlphaItem[];
  onSaveMirrorLine?: (line: MirrorDrawingLine) => void;
  onOpenChart?: (asset: AssetType, timeframe?: TimeframeType) => void;
}

function formatPrice(val: number, decimals: number): string {
  return val.toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

export const PreMoveRadar: React.FC<PreMoveRadarProps> = ({
  alerts,
  onSaveMirrorLine,
  onOpenChart,
}) => {
  const { lang, t } = useLanguage();
  const [pinnedId, setPinnedId] = useState<string | null>(null);
  const [kindFilter, setKindFilter] = useState<PreMoveSetupKind | 'ALL'>('ALL');

  const getKindLabel = (kind: PreMoveSetupKind) => {
    switch (kind) {
      case 'SQUEEZE_COIL':
        return {
          text: t('انضغاط قبل الانفجار', 'Pre-Breakout Coil'),
          color: 'text-amber-300',
        };
      case 'LIQUIDITY_MAGNET':
        return {
          text: t('مغناطيس سيولة قادم', 'Liquidity Magnet'),
          color: 'text-sky-300',
        };
      case 'EXHAUSTION_DIVERGENCE':
        return {
          text: t('تحذير انعكاس مبكر', 'Early Reversal Alert'),
          color: 'text-rose-300',
        };
      case 'INTERMARKET_LEAD':
        return {
          text: t('إشارة قيادية بينية', 'Intermarket Lead'),
          color: 'text-emerald-300',
        };
    }
  };

  const handlePinTrigger = (item: PreMoveAlphaItem) => {
    if (!item.coreAsset || !onSaveMirrorLine) return;
    const isBull = item.expectedBias === 'BULLISH';
    onSaveMirrorLine({
      id: `mirror-premove-${item.symbol}-${Date.now()}`,
      asset: item.coreAsset,
      type: 'HORIZONTAL',
      price: item.triggerPrice,
      label: `مستوى استباقي ${item.timeframe} — ${item.titleAr}`,
      labelEn: `Pre-Move Trigger ${item.timeframe} — ${item.titleEn}`,
      color: item.expectedBias === 'NEUTRAL' ? '#f59e0b' : isBull ? '#10b981' : '#f43f5e',
      notes: item.conditionAr,
      notesEn: item.conditionEn,
      isActive: true,
    });
    setPinnedId(item.id);
    setTimeout(() => setPinnedId(null), 1800);
  };

  const visibleAlerts =
    kindFilter === 'ALL' ? alerts : alerts.filter((a) => a.kind === kindFilter);

  return (
    <section className="bg-[#0F1623] border border-slate-800/80 rounded-xl overflow-hidden">
      <div className="px-4 py-3 border-b border-slate-800/80 flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-0.5">
          <div className="flex items-center gap-2">
            <Radar className="w-4 h-4 text-amber-400 shrink-0" />
            <h2 className="text-sm font-bold text-white tracking-tight">
              {t(
                'رادار الفرص الاستباقية — تنبيهات ما قبل الحركة',
                'Pre-Move Alpha Radar — Before Price Expands'
              )}
            </h2>
          </div>
          <p className="text-[11px] text-slate-400">
            {t(
              'يرصد انضغاط السيولة واقتراب مصائد الستوبات والدايفرجنس وحركة الدولار/البيتكوين القيادية قبل اكتمال الموجة لتجنب الدخول المتأخر.',
              'Detects volatility coils, approaching stop pools, reversal divergence, and cross-asset lead impulses BEFORE the candle breaks out.'
            )}
          </p>
        </div>

        {/* Interactive filter controls */}
        <div className="flex flex-wrap items-center gap-1 p-1 bg-[#090D16] border border-slate-800/90 rounded-lg text-[11px]">
          {[
            { id: 'ALL' as const, label: t('الكل', 'All') },
            { id: 'SQUEEZE_COIL' as const, label: t('انضغاط', 'Coils') },
            { id: 'LIQUIDITY_MAGNET' as const, label: t('مصائد سيولة', 'Magnets') },
            { id: 'EXHAUSTION_DIVERGENCE' as const, label: t('انعكاس مبكر', 'Reversals') },
            { id: 'INTERMARKET_LEAD' as const, label: t('قيادة السوق', 'Lead-Lag') },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setKindFilter(tab.id)}
              className={`px-2.5 py-1 rounded-md font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                kindFilter === tab.id
                  ? 'bg-slate-800 text-amber-300 font-semibold'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {visibleAlerts.length === 0 ? (
        <div className="px-4 py-8 text-center text-xs text-slate-400">
          {t(
            'لا توجد إعدادات استباقية من هذا النوع في اللحظة الحالية — جرب عرض الكل.',
            'No pre-move triggers match this filter right now — switch to All to view active preparations.'
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 divide-y md:divide-y-0 md:gap-px bg-slate-800/60">
          {visibleAlerts.slice(0, 4).map((item) => {
            const kindMeta = getKindLabel(item.kind);
            const biasLabel =
              item.expectedBias === 'BULLISH'
                ? t('مرشح صعود ▲', 'Bullish Bias ▲')
                : item.expectedBias === 'BEARISH'
                ? t('مرشح هبوط ▼', 'Bearish Bias ▼')
                : t('اختراق ثنائي ⇅', '2-Way Break ⇅');
            const biasColor =
              item.expectedBias === 'BULLISH'
                ? 'text-emerald-400'
                : item.expectedBias === 'BEARISH'
                ? 'text-rose-400'
                : 'text-amber-300';

            return (
              <div
                key={item.id}
                className="bg-[#0F1623] p-4 flex flex-col justify-between gap-3 hover:bg-[#121B2B] transition-colors"
              >
                <div className="space-y-2">
                  {/* Quiet Unboxed Typographic Metadata Line */}
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <div className="flex items-center gap-1.5 min-w-0 truncate">
                      <span className="font-mono font-bold text-white">{item.symbol}</span>
                      <span className="text-slate-600" aria-hidden="true">·</span>
                      <span className="font-mono text-slate-300">{item.timeframe}</span>
                      <span className="text-slate-600" aria-hidden="true">·</span>
                      <span className={`font-semibold truncate ${kindMeta.color}`}>
                        {kindMeta.text}
                      </span>
                    </div>
                    <span
                      dir="ltr"
                      className="font-mono tabular-nums text-amber-300 font-semibold shrink-0"
                    >
                      {item.urgencyPct}%
                    </span>
                  </div>

                  {/* Direct Title & Expected Pre-Move Direction */}
                  <div className="space-y-0.5">
                    <div className="text-xs font-bold text-white leading-snug">
                      {lang === 'en' ? item.titleEn : item.titleAr}
                    </div>
                    <div className={`text-[11px] font-semibold ${biasColor}`}>
                      {biasLabel}
                    </div>
                  </div>

                  {/* Pre-Move Trigger & Target Levels */}
                  <div className="grid grid-cols-3 gap-2 pt-1.5 border-t border-slate-800/80 text-[11px]">
                    <div>
                      <div className="text-slate-500">{t('الزناد المتوقع', 'Trigger')}</div>
                      <div dir="ltr" className="font-mono tabular-nums font-bold text-amber-300">
                        {formatPrice(item.triggerPrice, item.decimals)}
                      </div>
                    </div>
                    <div>
                      <div className="text-slate-500">
                        {item.targetPrice !== undefined
                          ? t('الهدف', 'Target')
                          : t('الحالي', 'Spot')}
                      </div>
                      <div dir="ltr" className="font-mono tabular-nums font-semibold text-emerald-300">
                        {formatPrice(item.targetPrice ?? item.currentPrice, item.decimals)}
                      </div>
                    </div>
                    <div className="text-end">
                      <div className="text-slate-500">{t('المتبقي', 'Dist')}</div>
                      <div dir="ltr" className="font-mono tabular-nums font-semibold text-slate-200">
                        {item.distanceAtr}×ATR
                      </div>
                    </div>
                  </div>

                  <p className="text-[11px] text-slate-300 leading-relaxed">
                    {lang === 'en' ? item.conditionEn : item.conditionAr}
                  </p>
                </div>

                {/* Action Footer */}
                <div className="pt-2 border-t border-slate-800/70 flex items-center justify-between gap-2 text-[11px]">
                  <span className="text-slate-400 truncate">
                    {lang === 'en' ? item.edgeNoteEn : item.edgeNoteAr}
                  </span>
                  <div className="flex items-center gap-1 shrink-0">
                    {item.coreAsset && onSaveMirrorLine && (
                      <button
                        type="button"
                        onClick={() => handlePinTrigger(item)}
                        className="px-2 py-1 rounded bg-[#090D16] hover:bg-slate-800 border border-slate-800 text-slate-200 hover:text-amber-300 transition-colors cursor-pointer inline-flex items-center gap-1 whitespace-nowrap"
                        title={t('تثبيت مستوى الزناد على الشارت', 'Pin trigger level to chart')}
                      >
                        {pinnedId === item.id ? (
                          <Check className="w-3 h-3 text-emerald-400" />
                        ) : (
                          <BookmarkPlus className="w-3 h-3" />
                        )}
                        <span>{t('تثبيت', 'Pin')}</span>
                      </button>
                    )}
                    {item.coreAsset && onOpenChart && (
                      <button
                        type="button"
                        onClick={() => onOpenChart(item.coreAsset!, item.timeframe)}
                        className="px-2 py-1 rounded bg-[#090D16] hover:bg-slate-800 border border-slate-800 text-amber-300 transition-colors cursor-pointer inline-flex items-center gap-1 whitespace-nowrap"
                        title={t('مراقبة مباشرة على الشارت', 'Open live chart')}
                      >
                        <ExternalLink className="w-3 h-3" />
                        <span>{t('الشارت', 'Chart')}</span>
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
};
