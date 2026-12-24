import React, { useState } from 'react';
import { Check, Copy, LineChart, Mail, Sparkles } from 'lucide-react';
import { useLanguage } from '../i18n/LanguageContext';

interface DeveloperSignatureCardProps {
  variant?: 'header' | 'navbar' | 'full';
  onOpenChart?: () => void;
  onOpenSignals?: () => void;
}

const DEVELOPER_EMAIL = 'marwan191289@gmail.com';

export const DeveloperSignatureCard: React.FC<DeveloperSignatureCardProps> = ({
  variant = 'full',
  onOpenChart,
  onOpenSignals,
}) => {
  const { t } = useLanguage();
  const [copiedEmail, setCopiedEmail] = useState(false);

  const handleCopyEmail = () => {
    navigator.clipboard?.writeText(DEVELOPER_EMAIL).catch(() => {});
    setCopiedEmail(true);
    setTimeout(() => setCopiedEmail(false), 2000);
  };

  if (variant === 'navbar') {
    return (
      <button
        type="button"
        onClick={handleCopyEmail}
        className="neon-signature-pill px-2.5 py-1 rounded-lg inline-flex items-center gap-2 text-[11px] whitespace-nowrap shrink-0 cursor-pointer"
        title={t(
          'توقيع المطور مروان نجم — انقر لنسخ البريد الإلكتروني',
          'Developer Signature: Marwan Negm — Click to copy email'
        )}
      >
        <span className="neon-monogram-emblem w-5 h-5 rounded-md flex items-center justify-center shrink-0">
          <span className="font-mono text-[10px] font-black text-cyan-300 tracking-tight">MN</span>
        </span>
        <span className="font-bold text-slate-100">
          {t('مروان نجم', 'Marwan Negm')}
        </span>
        <span className="hidden xl:inline text-cyan-300/85 font-mono text-[10px]">
          {copiedEmail ? t('تم النسخ ✓', 'Copied ✓') : 'Quant Dev'}
        </span>
      </button>
    );
  }

  if (variant === 'header') {
    return (
      <div
        aria-label={t('توقيع المطور مروان نجم', 'Developer Signature — Marwan Negm')}
        className="relative border-b border-cyan-500/20 bg-gradient-to-r from-[#080D18] via-[#0D1729] to-[#080D18] px-4 md:px-6 lg:px-8 py-1.5"
      >
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-2 text-[11px]">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="neon-monogram-emblem w-6 h-6 rounded-md flex items-center justify-center shrink-0">
              <span className="font-mono text-[10px] font-black bg-gradient-to-br from-cyan-300 to-amber-300 bg-clip-text text-transparent">
                MN
              </span>
            </span>
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 min-w-0">
              <span className="inline-flex items-center gap-1 font-bold text-slate-100 whitespace-nowrap">
                <Sparkles className="w-3 h-3 text-cyan-300 shrink-0" />
                <span>{t('تطوير وهندسة: مروان نجم', 'Engineered by Marwan Negm')}</span>
              </span>
              <span className="hidden sm:inline text-slate-700" aria-hidden="true">
                ·
              </span>
              <span className="hidden md:inline text-cyan-200/75 truncate">
                {t(
                  'معمارية التداول الكمي والسيولة المؤسساتية',
                  'Quantitative Trading & Liquidity Architecture'
                )}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 ms-auto shrink-0">
            <a
              href={`mailto:${DEVELOPER_EMAIL}`}
              dir="ltr"
              className="neon-signature-pill px-2.5 py-0.5 rounded-md text-slate-200 hover:text-cyan-200 font-mono text-[11px] inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <Mail className="w-3 h-3 text-cyan-300 shrink-0" />
              <span>{DEVELOPER_EMAIL}</span>
            </a>

            <button
              type="button"
              onClick={handleCopyEmail}
              className="px-2 py-0.5 rounded-md bg-[#0F1623] hover:bg-slate-800 border border-slate-700/80 hover:border-cyan-400/45 text-slate-300 hover:text-cyan-200 font-medium transition-colors cursor-pointer inline-flex items-center gap-1 whitespace-nowrap"
              aria-label={t('نسخ بريد المطور', 'Copy developer email')}
            >
              {copiedEmail ? (
                <Check className="w-3 h-3 text-emerald-400" />
              ) : (
                <Copy className="w-3 h-3 text-cyan-300/80" />
              )}
              <span>{copiedEmail ? t('تم النسخ', 'Copied') : t('نسخ', 'Copy')}</span>
            </button>
          </div>
        </div>
        <div className="neon-accent-line absolute inset-x-0 bottom-0 h-px pointer-events-none" />
      </div>
    );
  }

  return (
    <section
      aria-label={t('بطاقة توقيع المطور مروان نجم', 'Developer Signature Card — Marwan Negm')}
      className="neon-signature-card rounded-2xl overflow-hidden p-4 md:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 text-xs"
    >
      <div className="neon-accent-line absolute inset-x-0 top-0 h-px pointer-events-none" />

      <div className="flex items-start sm:items-center gap-3.5 min-w-0">
        <div className="neon-monogram-emblem w-11 h-11 rounded-xl flex items-center justify-center shrink-0">
          <span className="font-mono text-sm font-black bg-gradient-to-br from-cyan-300 via-slate-100 to-amber-300 bg-clip-text text-transparent">
            MN
          </span>
        </div>

        <div className="space-y-1 min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm font-black text-white tracking-tight">
              {t('مروان نجم · Marwan Negm', 'Marwan Negm · Quant Systems Architect')}
            </span>
            <span className="neon-signature-pill px-2 py-0.5 rounded-md font-mono text-[10px] font-semibold text-cyan-300 inline-flex items-center gap-1 whitespace-nowrap">
              <Sparkles className="w-2.5 h-2.5 text-cyan-300" />
              <span>{t('توقيع المطور المعتمد', 'Verified Architect')}</span>
            </span>
          </div>

          <p className="text-slate-300/85 leading-relaxed">
            {t(
              'تصميم وهندسة منظومة مرآة السوق الكمي: رادار السيولة المؤسساتية، دايفرجنس RSI متعدد الفريمات، والشارت الهندسي الفوري.',
              'Architected & engineered Market Mirror Quant: institutional liquidity radar, multi-timeframe RSI divergence guard, and real-time geometric terminal.'
            )}
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 shrink-0">
        <a
          href={`mailto:${DEVELOPER_EMAIL}`}
          dir="ltr"
          className="neon-signature-pill px-3 py-1.5 rounded-lg text-slate-200 hover:text-cyan-200 font-mono inline-flex items-center gap-1.5 whitespace-nowrap"
        >
          <Mail className="w-3.5 h-3.5 text-cyan-300 shrink-0" />
          <span>{DEVELOPER_EMAIL}</span>
        </a>

        <button
          type="button"
          onClick={handleCopyEmail}
          className="px-3 py-1.5 rounded-lg bg-[#0F1623] hover:bg-slate-800 border border-slate-700/80 hover:border-cyan-400/45 text-slate-200 hover:text-cyan-200 font-medium transition-colors cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap"
        >
          {copiedEmail ? (
            <Check className="w-3.5 h-3.5 text-emerald-400" />
          ) : (
            <Copy className="w-3.5 h-3.5 text-cyan-300" />
          )}
          <span>{copiedEmail ? t('تم النسخ', 'Copied') : t('نسخ البريد', 'Copy Email')}</span>
        </button>

        {onOpenChart && (
          <button
            type="button"
            onClick={onOpenChart}
            className="px-3 py-1.5 rounded-lg bg-[#0F1623] hover:bg-slate-800 border border-amber-400/40 text-amber-300 hover:text-amber-200 font-semibold transition-colors cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <LineChart className="w-3.5 h-3.5" />
            <span>{t('الشارت الهندسي', 'Chart Terminal')}</span>
          </button>
        )}

        {onOpenSignals && (
          <button
            type="button"
            onClick={onOpenSignals}
            className="px-3 py-1.5 rounded-lg bg-[#0F1623] hover:bg-slate-800 border border-cyan-500/35 text-cyan-200 hover:text-white font-semibold transition-colors cursor-pointer whitespace-nowrap"
          >
            {t('مكتب الإشارات', 'Signals Desk')}
          </button>
        )}
      </div>
    </section>
  );
};
