import React from 'react';
import { AppTabType, AssetType } from '../types/market';
import { useLanguage } from '../i18n/LanguageContext';
import { DeveloperSignatureCard } from './DeveloperSignatureCard';

interface NavbarProps {
  activeTab: AppTabType;
  setActiveTab: (tab: AppTabType) => void;
  selectedAsset: AssetType;
  tradesCount: number;
  macroStatus?: 'CLEAR' | 'CAUTION' | 'BLACKOUT';
  onOpenAudit: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({
  activeTab,
  setActiveTab,
  selectedAsset,
  tradesCount,
  macroStatus,
  onOpenAudit,
}) => {
  const { t } = useLanguage();

  const navItems: { id: AppTabType; label: string; shortLabel: string }[] = [
    {
      id: 'signals',
      label: t('الأسعار والإشارات', 'Market & Signals'),
      shortLabel: t('الإشارات', 'Signals'),
    },
    {
      id: 'terminal',
      label: t('الشارت الهندسي', 'Geometric Chart'),
      shortLabel: t('الشارت', 'Chart'),
    },
    {
      id: 'risk-news',
      label: t('التذبذب والأخبار', 'Volatility & News'),
      shortLabel: t('التذبذب والأخبار', 'Risk & News'),
    },
    {
      id: 'journal',
      label: `${t('المخاطر والسجل', 'Risk & Journal')} (${tradesCount})`,
      shortLabel: `${t('السجل', 'Journal')} (${tradesCount})`,
    },
  ];

  const assetLabel =
    selectedAsset === 'XAUUSD'
      ? t('الذهب', 'Gold')
      : selectedAsset === 'USOIL'
      ? t('البترول', 'WTI')
      : selectedAsset === 'BTCUSD'
      ? t('بيتكوين', 'BTC')
      : t('إيثيريوم', 'ETH');

  return (
    <header className="sticky top-0 z-40 bg-[#090D16]/95 backdrop-blur-md border-b border-slate-800/80 text-slate-100">
      {/* Top Neon Developer Signature Header Ribbon */}
      <DeveloperSignatureCard variant="header" />

      <div className="px-4 md:px-6 lg:px-8 py-2.5">
        <div className="max-w-7xl mx-auto flex items-center justify-between gap-3">
          {/* Zone 1: Brand Wordmark + Sticky Navbar Developer Badge */}
          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => setActiveTab('signals')}
              className="text-base md:text-lg font-black tracking-tight text-white whitespace-nowrap shrink-0 cursor-pointer hover:text-amber-300 transition-colors inline-flex items-center gap-2"
            >
              <span className="w-2 h-2 rounded-full bg-amber-400 shadow-[0_0_8px_rgba(245,158,11,0.75)]" aria-hidden="true" />
              <span>{t('مرآة السوق الكمي', 'Market Mirror Quant')}</span>
            </button>

            <div className="hidden md:block">
              <DeveloperSignatureCard variant="navbar" />
            </div>
          </div>

          {/* Zone 2: Clean 4-Tab Workspace Navigation (Desktop lg+) */}
          <nav
            aria-label={t('التنقل الرئيسي', 'Primary workspace navigation')}
            className="hidden lg:flex items-center gap-1 text-xs font-medium text-slate-400"
          >
            {navItems.map((item) => {
              const isActive = activeTab === item.id;
              const hasNewsAlert =
                item.id === 'risk-news' &&
                (macroStatus === 'BLACKOUT' || macroStatus === 'CAUTION');
              return (
                <button
                  key={item.id}
                  type="button"
                  aria-current={isActive ? 'page' : undefined}
                  onClick={() => setActiveTab(item.id)}
                  className={`px-3 py-1.5 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer inline-flex items-center gap-1.5 ${
                    isActive
                      ? 'bg-[#0F1623] text-amber-300 font-bold border border-amber-500/35'
                      : 'text-slate-300 hover:text-white hover:bg-[#0F1623]/80 border border-transparent'
                  }`}
                >
                  {hasNewsAlert && (
                    <span
                      className={`w-1.5 h-1.5 rounded-full ${
                        macroStatus === 'BLACKOUT' ? 'bg-rose-400' : 'bg-amber-400'
                      }`}
                      aria-hidden="true"
                    />
                  )}
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Primary Quantitative Audit CTA */}
          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={onOpenAudit}
              className="neon-cta-btn px-3.5 py-1.5 text-xs md:text-sm font-bold bg-amber-400 hover:bg-amber-300 text-slate-950 rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
            >
              {t(`تدقيق صفقة (${assetLabel})`, `Audit Setup (${assetLabel})`)}
            </button>
          </div>
        </div>

        {/* Responsive Scrollable Tab Strip for < lg viewports */}
        <nav
          aria-label={t('شريط الأدوات', 'Workspace tabs')}
          className="lg:hidden mt-2 pt-2 border-t border-slate-800/80 flex items-center gap-1.5 overflow-x-auto text-xs pb-0.5"
        >
          {navItems.map((item) => {
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-current={isActive ? 'page' : undefined}
                onClick={() => setActiveTab(item.id)}
                className={`px-3 py-1 rounded-md whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  isActive
                    ? 'bg-amber-400 text-slate-950 font-bold'
                    : 'text-slate-400 hover:text-white bg-slate-900/60'
                }`}
              >
                {item.shortLabel}
              </button>
            );
          })}
        </nav>
      </div>
    </header>
  );
};
