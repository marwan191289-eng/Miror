import React, { useMemo, useState } from 'react';
import {
  Activity,
  Download,
  Filter,
  Search,
  Trash2,
} from 'lucide-react';
import {
  AssetType,
  InstrumentTrendSummary,
  JournalActivityEntry,
  TradeOutcomeStatus,
  TradeSetup,
} from '../types/market';
import { useLanguage } from '../i18n/LanguageContext';

interface TradingJournalProps {
  trades: TradeSetup[];
  instruments?: InstrumentTrendSummary[];
  activityLogs?: JournalActivityEntry[];
  accountBalance?: number;
  riskPercent?: number;
  onUpdateTradeStatus?: (
    tradeId: string,
    status: TradeOutcomeStatus,
    exitPrice?: number
  ) => void;
  onDeleteTrade?: (tradeId: string) => void;
  onOpenAudit: () => void;
  onClearJournal: () => void;
  onClearActivityLogs?: () => void;
}

type JournalSubTab = 'TRADES' | 'LOGS';
type LogKindFilter = 'ALL' | 'IMPULSE' | 'SIGNAL_FLIP' | 'BREAKOUT' | 'SWEEP' | 'ALERT_HIT';

function getOutcomeBadgeClasses(status: TradeOutcomeStatus): string {
  switch (status) {
    case 'TP2_HIT':
      return 'bg-emerald-500/20 border-emerald-500/60 text-emerald-300';
    case 'TP1_HIT':
      return 'bg-cyan-500/20 border-cyan-500/60 text-cyan-300';
    case 'TP1_BE':
      return 'bg-teal-500/20 border-teal-500/60 text-teal-300';
    case 'STOPPED':
      return 'bg-rose-500/20 border-rose-500/60 text-rose-300';
    case 'BREAKEVEN':
      return 'bg-slate-800 border-slate-600 text-slate-300';
    default:
      return 'bg-amber-500/15 border-amber-500/50 text-amber-300';
  }
}

export const TradingJournal: React.FC<TradingJournalProps> = ({
  trades,
  instruments = [],
  activityLogs = [],
  accountBalance = 5000,
  riskPercent = 1,
  onUpdateTradeStatus,
  onDeleteTrade,
  onOpenAudit,
  onClearJournal,
  onClearActivityLogs,
}) => {
  const { lang, t } = useLanguage();
  const [subTab, setSubTab] = useState<JournalSubTab>('TRADES');
  const [confirmClear, setConfirmClear] = useState<boolean>(false);
  const [assetFilter, setAssetFilter] = useState<'ALL' | AssetType>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | TradeOutcomeStatus>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [logKindFilter, setLogKindFilter] = useState<LogKindFilter>('ALL');
  const [logSymbolFilter, setLogSymbolFilter] = useState<string>('ALL');

  const livePriceBySymbol = useMemo(() => {
    const map = new Map<string, { price: number; decimals: number }>();
    for (const inst of instruments) {
      map.set(inst.symbol, { price: inst.price, decimals: inst.decimals });
    }
    return map;
  }, [instruments]);

  const enrichedTrades = useMemo(() => {
    const defaultRiskUsd = Number(((accountBalance * riskPercent) / 100).toFixed(2));
    return trades.map((tr) => {
      const status: TradeOutcomeStatus = tr.status ?? 'OPEN';
      const liveInfo = livePriceBySymbol.get(tr.asset);
      const riskDist = Math.max(0.0001, Math.abs(tr.entryPrice - tr.stopLoss));
      const tradeRiskUsd = tr.riskUsd ?? defaultRiskUsd;
      const isBuy = tr.direction === 'BUY';

      let effectiveR = tr.realizedR;
      if (status === 'OPEN' && liveInfo) {
        const diff = isBuy ? liveInfo.price - tr.entryPrice : tr.entryPrice - liveInfo.price;
        effectiveR = Number((diff / riskDist).toFixed(2));
      } else if (effectiveR === undefined) {
        const tp1R = tr.tp1Price
          ? Math.abs(tr.tp1Price - tr.entryPrice) / riskDist
          : Math.max(1.2, Math.min(1.65, tr.riskReward * 0.65));
        if (status === 'TP2_HIT') {
          effectiveR = Number((0.5 * tp1R + 0.5 * tr.riskReward).toFixed(2));
        } else if (status === 'TP1_BE') {
          effectiveR = Number((0.5 * tp1R).toFixed(2));
        } else if (status === 'TP1_HIT') {
          effectiveR = Number(tp1R.toFixed(2));
        } else if (status === 'STOPPED') effectiveR = -1;
        else effectiveR = 0;
      }

      const pnlUsd =
        effectiveR !== undefined ? Number((effectiveR * tradeRiskUsd).toFixed(2)) : undefined;

      return {
        ...tr,
        effectiveStatus: status,
        livePrice: liveInfo?.price,
        effectiveR,
        pnlUsd,
      };
    });
  }, [trades, livePriceBySymbol, accountBalance, riskPercent]);

  const portfolioStats = useMemo(() => {
    const approvedCount = enrichedTrades.filter((tr) => tr.approved).length;
    const openTrades = enrichedTrades.filter((tr) => tr.effectiveStatus === 'OPEN');
    const closedTrades = enrichedTrades.filter((tr) => tr.effectiveStatus !== 'OPEN');
    const wins = closedTrades.filter(
      (tr) =>
        tr.effectiveStatus === 'TP1_HIT' ||
        tr.effectiveStatus === 'TP1_BE' ||
        tr.effectiveStatus === 'TP2_HIT'
    ).length;
    const losses = closedTrades.filter((tr) => tr.effectiveStatus === 'STOPPED').length;
    const winRatePct =
      wins + losses > 0 ? Number(((wins / (wins + losses)) * 100).toFixed(1)) : 0;

    let grossWinR = 0;
    let grossLossR = 0;
    let netRealizedR = 0;
    for (const tr of closedTrades) {
      const r = tr.effectiveR ?? 0;
      netRealizedR += r;
      if (r > 0) grossWinR += r;
      else if (r < 0) grossLossR += Math.abs(r);
    }

    const profitFactor =
      grossLossR > 0
        ? Number((grossWinR / grossLossR).toFixed(2))
        : grossWinR > 0
        ? Number(grossWinR.toFixed(2))
        : 0;
    const avgExpectancyR =
      closedTrades.length > 0 ? Number((netRealizedR / closedTrades.length).toFixed(2)) : 0;

    const floatingR = Number(
      openTrades.reduce((acc, tr) => acc + (tr.effectiveR ?? 0), 0).toFixed(2)
    );
    const floatingUsd = Number(
      openTrades.reduce((acc, tr) => acc + (tr.pnlUsd ?? 0), 0).toFixed(2)
    );
    const disciplinedPercent =
      enrichedTrades.length > 0
        ? Math.round((approvedCount / enrichedTrades.length) * 100)
        : 100;

    return {
      approvedCount,
      openCount: openTrades.length,
      closedCount: closedTrades.length,
      wins,
      losses,
      winRatePct,
      profitFactor,
      avgExpectancyR,
      netRealizedR: Number(netRealizedR.toFixed(2)),
      floatingR,
      floatingUsd,
      disciplinedPercent,
    };
  }, [enrichedTrades]);

  const filteredTrades = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return enrichedTrades.filter((tr) => {
      if (assetFilter !== 'ALL' && tr.asset !== assetFilter) return false;
      if (statusFilter !== 'ALL' && tr.effectiveStatus !== statusFilter) return false;
      if (q) {
        const hay = `${tr.asset} ${tr.direction} ${tr.timeframe} ${tr.strategyBadge || ''} ${
          tr.notes || ''
        } ${tr.date}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [enrichedTrades, assetFilter, statusFilter, searchQuery]);

  const filteredLogs = useMemo(() => {
    return activityLogs.filter((entry) => {
      if (logKindFilter !== 'ALL' && entry.kind !== logKindFilter) return false;
      if (logSymbolFilter !== 'ALL' && entry.symbol !== logSymbolFilter) return false;
      return true;
    });
  }, [activityLogs, logKindFilter, logSymbolFilter]);

  const handleExportCsv = () => {
    const escapeCell = (v: unknown) => {
      const s = String(v ?? '').replace(/"/g, '""');
      return `"${s}"`;
    };

    let rows: string[] = [];
    let filename = '';
    if (subTab === 'TRADES') {
      filename = `market-mirror-trades-${new Date().toISOString().slice(0, 10)}.csv`;
      rows.push(
        [
          'Date',
          'Asset',
          'Direction',
          'Timeframe',
          'Entry',
          'StopLoss',
          'TP1',
          'TP2',
          'RR',
          'Score',
          'Approved',
          'Status',
          'LotSize',
          'RiskUSD',
          'EffectiveR',
          'PnL_USD',
          'Notes',
        ]
          .map(escapeCell)
          .join(',')
      );
      for (const tr of filteredTrades) {
        rows.push(
          [
            tr.date,
            tr.asset,
            tr.direction,
            tr.timeframe,
            tr.entryPrice,
            tr.stopLoss,
            tr.tp1Price ?? '',
            tr.takeProfit,
            tr.riskReward,
            tr.score,
            tr.approved ? 'YES' : 'NO',
            tr.effectiveStatus,
            tr.lotSize ?? '',
            tr.riskUsd ?? '',
            tr.effectiveR ?? '',
            tr.pnlUsd ?? '',
            tr.notes ?? '',
          ]
            .map(escapeCell)
            .join(',')
        );
      }
    } else {
      filename = `market-mirror-logs-${new Date().toISOString().slice(0, 10)}.csv`;
      rows.push(
        ['Timestamp', 'Kind', 'Symbol', 'Timeframe', 'Bias', 'Price', 'Title', 'Detail']
          .map(escapeCell)
          .join(',')
      );
      for (const lg of filteredLogs) {
        rows.push(
          [
            lg.timestampIso,
            lg.kind,
            lg.symbol,
            lg.timeframe,
            lg.bias,
            lg.price,
            lang === 'en' ? lg.titleEn : lg.titleAr,
            lang === 'en' ? lg.detailEn : lg.detailAr,
          ]
            .map(escapeCell)
            .join(',')
        );
      }
    }

    const csvContent = `\uFEFF${rows.join('\n')}`;
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const renderKindBadge = (kind: JournalActivityEntry['kind']) => {
    switch (kind) {
      case 'SIGNAL_FLIP':
        return {
          cls: 'bg-cyan-500/20 border-cyan-500/40 text-cyan-300',
          label: t('تغيّر إشارة', 'Signal Flip'),
        };
      case 'IMPULSE':
        return {
          cls: 'bg-rose-500/20 border-rose-500/40 text-rose-300',
          label: t('نبضة زخم', 'ATR Impulse'),
        };
      case 'BREAKOUT':
        return {
          cls: 'bg-emerald-500/20 border-emerald-500/40 text-emerald-300',
          label: t('اختراق BOS', 'Breakout BOS'),
        };
      case 'SWEEP':
        return {
          cls: 'bg-amber-500/20 border-amber-500/40 text-amber-300',
          label: t('كنس سيولة', 'Sweep'),
        };
      case 'ALERT_HIT':
        return {
          cls: 'bg-violet-500/20 border-violet-500/40 text-violet-300',
          label: t('تنبيه سعري', 'Alert Hit'),
        };
    }
  };

  return (
    <div className="space-y-6">
      {/* Header & Sub-tab Switcher */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-5">
        <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
          <div>
            <h2 className="text-xl md:text-2xl font-bold text-white mb-1.5">
              {t(
                'سجل الصفقات وتدقيق المخاطر وسجل النبضات اللحظي',
                'Institutional Execution Journal, Mark-to-Market & Signal Logs'
              )}
            </h2>
            <p className="text-sm text-slate-300 max-w-3xl leading-relaxed">
              {t(
                'متابعة حية لأداء صفقاتك المفتوحة والمغلقة بقياس R الحقيقي مع سجل آلي مؤرخ لتقلبات السوق وتغير الإشارات وتنبيهات الأسعار.',
                'Track open mark-to-market R-multiples, realized Profit Factor, and an automated chronological telemetry log of signal flips and price alerts.'
              )}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleExportCsv}
              className="px-3 py-2 text-xs font-semibold text-slate-200 bg-slate-800 hover:bg-slate-700 border border-slate-700 rounded-lg transition-colors cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5 text-cyan-300" />
              <span>{t('تصدير CSV', 'Export CSV')}</span>
            </button>

            <button
              type="button"
              onClick={onOpenAudit}
              className="px-4 py-2 text-xs font-bold text-slate-950 bg-amber-400 hover:bg-amber-300 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
            >
              {t('تدقيق وتسجيل صفقة جديدة', 'Audit & Log New Setup')}
            </button>

            {subTab === 'TRADES' && trades.length > 0 && !confirmClear && (
              <button
                type="button"
                onClick={() => setConfirmClear(true)}
                className="px-3 py-2 text-xs text-slate-400 hover:text-rose-400 rounded-lg bg-slate-800 transition-colors cursor-pointer whitespace-nowrap"
              >
                {t('تفريغ الصفقات', 'Clear Trades')}
              </button>
            )}

            {subTab === 'LOGS' && activityLogs.length > 0 && onClearActivityLogs && (
              <button
                type="button"
                onClick={onClearActivityLogs}
                className="px-3 py-2 text-xs text-slate-400 hover:text-rose-400 rounded-lg bg-slate-800 transition-colors cursor-pointer whitespace-nowrap"
              >
                {t('تفريغ السجل الزمني', 'Clear Logs')}
              </button>
            )}

            {confirmClear && (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    onClearJournal();
                    setConfirmClear(false);
                  }}
                  className="px-3 py-2 text-xs font-bold text-white bg-rose-600 hover:bg-rose-500 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                >
                  {t('تأكيد المسح', 'Confirm Clear')}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmClear(false)}
                  className="px-2.5 py-2 text-xs text-slate-300 bg-slate-800 rounded-lg cursor-pointer whitespace-nowrap"
                >
                  {t('إلغاء', 'Cancel')}
                </button>
              </div>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-800/80 text-xs">
          <button
            type="button"
            onClick={() => setSubTab('TRADES')}
            className={`px-3.5 py-2 rounded-lg font-bold transition-colors cursor-pointer inline-flex items-center gap-2 ${
              subTab === 'TRADES'
                ? 'bg-amber-400 text-slate-950'
                : 'bg-slate-950 border border-slate-800 text-slate-300 hover:text-white'
            }`}
          >
            <span>{t('سجل الصفقات وتدقيق المخاطر', 'Trades & Risk Performance')}</span>
            <span dir="ltr" className="font-mono text-[11px] opacity-85">
              ({trades.length})
            </span>
          </button>

          <button
            type="button"
            onClick={() => setSubTab('LOGS')}
            className={`px-3.5 py-2 rounded-lg font-bold transition-colors cursor-pointer inline-flex items-center gap-2 ${
              subTab === 'LOGS'
                ? 'bg-cyan-400 text-slate-950'
                : 'bg-slate-950 border border-slate-800 text-slate-300 hover:text-white'
            }`}
          >
            <Activity className="w-3.5 h-3.5" />
            <span>{t('سجل الإشارات والنبضات والتنبيهات', 'Signal Flips & Alert Telemetry Logs')}</span>
            <span dir="ltr" className="font-mono text-[11px] opacity-85">
              ({activityLogs.length})
            </span>
          </button>
        </div>
      </div>

      {/* 5-Card Real Performance KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3.5">
        <div className="bg-slate-950 border border-slate-800 rounded-xl p-4">
          <div className="text-xs text-slate-400">
            {t('إجمالي الصفقات', 'Total Setups')}
          </div>
          <div dir="ltr" className="text-2xl font-bold font-mono text-white mt-1 tabular-nums">
            {trades.length}
          </div>
          <div className="text-[11px] text-slate-400 mt-1">
            {portfolioStats.openCount} {t('مفتوحة', 'open')} · {portfolioStats.closedCount}{' '}
            {t('مغلقة', 'closed')}
          </div>
        </div>

        <div className="bg-slate-950 border border-slate-800 rounded-xl p-4">
          <div className="text-xs text-slate-400">
            {t('نسبة النجاح المحققة', 'Realized Win Rate')}
          </div>
          <div
            dir="ltr"
            className={`text-2xl font-bold font-mono mt-1 tabular-nums ${
              portfolioStats.winRatePct >= 50
                ? 'text-emerald-400'
                : portfolioStats.wins + portfolioStats.losses > 0
                ? 'text-rose-400'
                : 'text-slate-300'
            }`}
          >
            {portfolioStats.wins + portfolioStats.losses > 0
              ? `${portfolioStats.winRatePct}%`
              : '—'}
          </div>
          <div className="text-[11px] text-slate-400 mt-1">
            {portfolioStats.wins}W / {portfolioStats.losses}L
          </div>
        </div>

        <div className="bg-slate-950 border border-slate-800 rounded-xl p-4">
          <div className="text-xs text-slate-400">
            {t('صافي R المحقق · PF', 'Net Realized R · PF')}
          </div>
          <div
            dir="ltr"
            className={`text-2xl font-bold font-mono mt-1 tabular-nums ${
              portfolioStats.netRealizedR > 0
                ? 'text-emerald-400'
                : portfolioStats.netRealizedR < 0
                ? 'text-rose-400'
                : 'text-slate-200'
            }`}
          >
            {portfolioStats.closedCount > 0
              ? `${portfolioStats.netRealizedR > 0 ? '+' : ''}${portfolioStats.netRealizedR}R`
              : '0.00R'}
          </div>
          <div dir="ltr" className="text-[11px] text-sky-400 mt-1 font-mono">
            PF: {portfolioStats.profitFactor > 0 ? portfolioStats.profitFactor : '—'} · Avg:{' '}
            {portfolioStats.closedCount > 0
              ? `${portfolioStats.avgExpectancyR >= 0 ? '+' : ''}${portfolioStats.avgExpectancyR}R`
              : '—'}
          </div>
        </div>

        <div className="bg-slate-950 border border-slate-800 rounded-xl p-4">
          <div className="text-xs text-slate-400">
            {t('العائد العائم الحي (Open)', 'Open Floating P&L')}
          </div>
          <div
            dir="ltr"
            className={`text-2xl font-bold font-mono mt-1 tabular-nums ${
              portfolioStats.floatingUsd > 0
                ? 'text-emerald-400'
                : portfolioStats.floatingUsd < 0
                ? 'text-rose-400'
                : 'text-amber-300'
            }`}
          >
            {portfolioStats.openCount > 0
              ? `${portfolioStats.floatingUsd >= 0 ? '+' : ''}$${portfolioStats.floatingUsd}`
              : '$0.00'}
          </div>
          <div dir="ltr" className="text-[11px] text-slate-400 mt-1 font-mono">
            {portfolioStats.floatingR >= 0 ? `+${portfolioStats.floatingR}R` : `${portfolioStats.floatingR}R`}
          </div>
        </div>

        <div className="bg-slate-950 border border-slate-800 rounded-xl p-4">
          <div className="text-xs text-slate-400">
            {t('الانضباط بالنظام', 'System Discipline')}
          </div>
          <div dir="ltr" className="text-2xl font-bold font-mono text-amber-400 mt-1 tabular-nums">
            {portfolioStats.disciplinedPercent}%
          </div>
          <div className="text-[11px] text-amber-500/80 mt-1">
            {portfolioStats.approvedCount}/{trades.length} {t('معتمدة', 'verified')}
          </div>
        </div>
      </div>

      {/* Sub-tab 1: Trades Table */}
      {subTab === 'TRADES' && (
        <div className="bg-slate-950 border border-slate-800 rounded-2xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-800 flex flex-wrap items-center justify-between gap-3">
            <h3 className="text-base font-bold text-white">
              {t('سجل تقارير الصفقات والنتائج الحية', 'Trade Execution & Live Outcome History')}
            </h3>

            <div className="flex flex-wrap items-center gap-2 text-xs">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-500 absolute top-1/2 -translate-y-1/2 start-2.5" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={t('بحث...', 'Search...')}
                  className="bg-slate-900 border border-slate-800 rounded-lg ps-8 pe-3 py-1.5 text-xs text-white placeholder:text-slate-500 w-36 sm:w-44"
                />
              </div>

              <select
                value={assetFilter}
                onChange={(e) => setAssetFilter(e.target.value as 'ALL' | AssetType)}
                className="bg-slate-900 border border-slate-800 rounded-lg px-2.5 py-1.5 text-xs text-slate-200 cursor-pointer"
              >
                <option value="ALL">{t('كل الأصول', 'All Assets')}</option>
                <option value="XAUUSD">XAUUSD</option>
                <option value="USOIL">USOIL</option>
                <option value="BTCUSD">BTCUSD</option>
                <option value="ETHUSD">ETHUSD</option>
              </select>

              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as 'ALL' | TradeOutcomeStatus)}
                className="bg-slate-900 border border-slate-800 rounded-lg px-2.5 py-1.5 text-xs text-slate-200 cursor-pointer"
              >
                <option value="ALL">{t('كل الحالات', 'All Outcomes')}</option>
                <option value="OPEN">{t('مفتوحة (OPEN)', 'OPEN')}</option>
                <option value="TP1_HIT">{t('هدف 1 (TP1)', 'TP1 HIT')}</option>
                <option value="TP1_BE">{t('نصف TP1 + تعادل (BE)', 'TP1 + BE TRAIL')}</option>
                <option value="TP2_HIT">{t('هدف 2 (TP2)', 'TP2 HIT')}</option>
                <option value="STOPPED">{t('ستوب (SL)', 'STOPPED')}</option>
                <option value="BREAKEVEN">{t('تعادل (BE)', 'BREAKEVEN')}</option>
              </select>
            </div>
          </div>

          {filteredTrades.length === 0 ? (
            <div className="p-12 text-center space-y-3">
              <div className="text-slate-300 font-bold">
                {trades.length === 0
                  ? t('لا توجد صفقات مسجلة بعد', 'No Trade Audits Logged Yet')
                  : t('لا توجد نتائج مطابقة للفلتر', 'No Trades Match Current Filters')}
              </div>
              <p className="text-xs text-slate-500 max-w-md mx-auto leading-relaxed">
                {t(
                  'سجل الصفقات من لوحة الإشارات أو الشارت الهندسي أو المدقق الكمي ليتم تتبع عائدها العائم والمحقق لحظياً.',
                  'Log setups from the Signals Hub, Live Geometric Chart, or Risk Auditor to monitor live floating R and realized Profit Factor.'
                )}
              </p>
              {trades.length === 0 && (
                <button
                  type="button"
                  onClick={onOpenAudit}
                  className="mt-2 px-4 py-2 text-xs font-bold text-slate-950 bg-amber-400 hover:bg-amber-300 rounded-lg cursor-pointer transition-colors"
                >
                  {t('تسجيل أول صفقة الآن', 'Log First Trade Setup')}
                </button>
              )}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-start text-xs">
                <thead className="bg-slate-900/80 text-slate-400 border-b border-slate-800 font-medium">
                  <tr>
                    <th className="py-3 px-3.5 text-start">{t('التاريخ', 'Date')}</th>
                    <th className="py-3 px-3.5 text-start">{t('الأصل والمنهجية', 'Asset & Setup')}</th>
                    <th className="py-3 px-3.5 text-start">{t('الاتجاه / الفريم', 'Side / TF')}</th>
                    <th className="py-3 px-3.5 text-start">{t('الدخول / SL / TP', 'Entry / SL / TP')}</th>
                    <th className="py-3 px-3.5 text-start">{t('الحجم / التوافق', 'Lot / Score')}</th>
                    <th className="py-3 px-3.5 text-start">{t('العائد R / $', 'Live R / $')}</th>
                    <th className="py-3 px-3.5 text-start">{t('الحالة التنفيذية', 'Outcome Status')}</th>
                    <th className="py-3 px-3.5 text-start">{t('ملاحظات', 'Notes')}</th>
                    <th className="py-3 px-3 text-end">{t('إجراء', 'Act')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60 font-mono tabular-nums">
                  {filteredTrades.map((trade) => {
                    const rVal = trade.effectiveR ?? 0;
                    const usdVal = trade.pnlUsd ?? 0;
                    return (
                      <tr key={trade.id} className="hover:bg-slate-900/40 transition-colors">
                        <td className="py-3 px-3.5 font-sans text-slate-400 whitespace-nowrap">
                          {trade.date}
                        </td>
                        <td className="py-3 px-3.5 font-sans whitespace-nowrap">
                          <div className="font-bold text-white flex items-center gap-1.5">
                            <span>{trade.asset}</span>
                            {trade.approved ? (
                              <span className="text-[10px] text-emerald-400">✓</span>
                            ) : (
                              <span className="text-[10px] text-rose-400">✕</span>
                            )}
                          </div>
                          {trade.strategyBadge && (
                            <div className="text-[11px] text-amber-300 truncate max-w-[175px]">
                              {trade.strategyBadge}
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-3.5 font-sans whitespace-nowrap">
                          <span
                            className={
                              trade.direction === 'BUY'
                                ? 'text-emerald-400 font-bold'
                                : 'text-rose-400 font-bold'
                            }
                          >
                            {trade.direction}
                          </span>
                          <span className="text-slate-500 mx-1">·</span>
                          <span className="font-mono text-slate-300">{trade.timeframe}</span>
                        </td>
                        <td dir="ltr" className="py-3 px-3.5 whitespace-nowrap text-slate-200 text-start">
                          <span>{trade.entryPrice}</span> /{' '}
                          <span className="text-rose-400">{trade.stopLoss}</span> /{' '}
                          <span className="text-emerald-400">{trade.takeProfit}</span>
                        </td>
                        <td dir="ltr" className="py-3 px-3.5 whitespace-nowrap text-start">
                          <span className="text-amber-300 font-bold">
                            {trade.lotSize ? `${trade.lotSize}L` : '—'}
                          </span>
                          <span className="text-slate-600 mx-1">·</span>
                          <span
                            className={
                              trade.score >= 6 ? 'text-emerald-300 font-bold' : 'text-rose-300 font-bold'
                            }
                          >
                            {trade.score}/7
                          </span>
                        </td>
                        <td dir="ltr" className="py-3 px-3.5 whitespace-nowrap text-start">
                          <div
                            className={`font-bold ${
                              rVal > 0 ? 'text-emerald-400' : rVal < 0 ? 'text-rose-400' : 'text-slate-300'
                            }`}
                          >
                            {rVal >= 0 ? `+${rVal}R` : `${rVal}R`}{' '}
                            <span className="text-[10px] opacity-85">
                              ({usdVal >= 0 ? `+$${usdVal}` : `-$${Math.abs(usdVal)}`})
                            </span>
                          </div>
                          {trade.effectiveStatus === 'OPEN' && trade.livePrice !== undefined && (
                            <div className="text-[10px] text-slate-400">
                              Spot: {trade.livePrice}
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-3.5 font-sans whitespace-nowrap">
                          {onUpdateTradeStatus ? (
                            <select
                              value={trade.effectiveStatus}
                              onChange={(e) =>
                                onUpdateTradeStatus(trade.id, e.target.value as TradeOutcomeStatus)
                              }
                              className={`px-2 py-1 rounded-md border text-[11px] font-bold cursor-pointer bg-slate-900 ${getOutcomeBadgeClasses(
                                trade.effectiveStatus
                              )}`}
                            >
                              <option value="OPEN">{t('مفتوحة (OPEN)', 'OPEN')}</option>
                              <option value="TP1_HIT">{t('حقق TP1 ✓', 'TP1 HIT ✓')}</option>
                              <option value="TP1_BE">{t('TP1 + تعادل BE ✓', 'TP1 + BE ✓')}</option>
                              <option value="TP2_HIT">{t('حقق TP2 ✓✓', 'TP2 HIT ✓✓')}</option>
                              <option value="BREAKEVEN">{t('تعادل BE', 'BREAKEVEN')}</option>
                              <option value="STOPPED">{t('ستوب SL ✕', 'STOPPED ✕')}</option>
                            </select>
                          ) : (
                            <span
                              className={`px-2 py-0.5 rounded border text-[11px] font-bold ${getOutcomeBadgeClasses(
                                trade.effectiveStatus
                              )}`}
                            >
                              {trade.effectiveStatus}
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-3.5 font-sans text-slate-400 max-w-[200px] truncate">
                          {trade.saraFeedback?.mentorAdvice || trade.notes || '—'}
                        </td>
                        <td className="py-3 px-3 text-end whitespace-nowrap">
                          {onDeleteTrade && (
                            <button
                              type="button"
                              onClick={() => onDeleteTrade(trade.id)}
                              className="p-1.5 rounded-lg text-slate-500 hover:text-rose-400 hover:bg-rose-950/30 transition-colors cursor-pointer"
                              title={t('حذف الصفقة', 'Delete trade')}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Sub-tab 2: Signal Flips, Volatility Impulses & Triggered Alerts Telemetry Log */}
      {subTab === 'LOGS' && (
        <div className="bg-slate-950 border border-slate-800 rounded-2xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-800 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Filter className="w-4 h-4 text-cyan-400" />
              <h3 className="text-base font-bold text-white">
                {t('السجل التاريخي للإشارات والنبضات السعرية', 'Chronological Signal & Price Alert Telemetry Log')}
              </h3>
            </div>

            <div className="flex flex-wrap items-center gap-2 text-xs">
              <select
                value={logKindFilter}
                onChange={(e) => setLogKindFilter(e.target.value as LogKindFilter)}
                className="bg-slate-900 border border-slate-800 rounded-lg px-2.5 py-1.5 text-xs text-slate-200 cursor-pointer"
              >
                <option value="ALL">{t('كل الأحداث', 'All Events')}</option>
                <option value="SIGNAL_FLIP">{t('تغير الإشارات', 'Signal Flips')}</option>
                <option value="IMPULSE">{t('نبضات التقلب', 'ATR Impulses')}</option>
                <option value="BREAKOUT">{t('اختراقات BOS', 'BOS Breakouts')}</option>
                <option value="SWEEP">{t('كنس السيولة', 'Liquidity Sweeps')}</option>
                <option value="ALERT_HIT">{t('تنبيهات الأسعار', 'Price Alerts Hit')}</option>
              </select>

              <select
                value={logSymbolFilter}
                onChange={(e) => setLogSymbolFilter(e.target.value)}
                className="bg-slate-900 border border-slate-800 rounded-lg px-2.5 py-1.5 text-xs text-slate-200 cursor-pointer"
              >
                <option value="ALL">{t('كل الأصول', 'All Symbols')}</option>
                <option value="XAUUSD">XAUUSD</option>
                <option value="USOIL">USOIL</option>
                <option value="BTCUSD">BTCUSD</option>
                <option value="ETHUSD">ETHUSD</option>
                <option value="XAGUSD">XAGUSD</option>
                <option value="UKOIL">UKOIL</option>
                <option value="DXY">DXY</option>
                <option value="EURUSD">EURUSD</option>
              </select>
            </div>
          </div>

          {filteredLogs.length === 0 ? (
            <div className="p-12 text-center text-xs text-slate-400 space-y-2">
              <div className="font-bold text-slate-300">
                {t('لا توجد سجلات مطابقة في الجلسة الحالية بعد', 'No Telemetry Log Entries Yet')}
              </div>
              <p className="text-slate-500 max-w-md mx-auto">
                {t(
                  'يسجّل النظام آلياً كل انعكاس إشارة أو نبضة سيولة عنيفة أو كسر هيكل أو تفعيل تنبيه سعري هنا مع التوقيت الدقيق.',
                  'Every signal flip, ATR impulse, BOS breakout, and triggered price alert is automatically archived here with timestamps.'
                )}
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-start text-xs">
                <thead className="bg-slate-900/80 text-slate-400 border-b border-slate-800 font-medium">
                  <tr>
                    <th className="py-3 px-4 text-start">{t('التوقيت', 'Time')}</th>
                    <th className="py-3 px-4 text-start">{t('النوع', 'Type')}</th>
                    <th className="py-3 px-4 text-start">{t('الأصل / الفريم', 'Symbol / TF')}</th>
                    <th className="py-3 px-4 text-start">{t('الاتجاه', 'Bias')}</th>
                    <th className="py-3 px-4 text-start">{t('السعر', 'Price')}</th>
                    <th className="py-3 px-4 text-start">{t('الحدث والتفاصيل', 'Event & Diagnostics')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60 font-mono tabular-nums">
                  {filteredLogs.map((lg) => {
                    const badge = renderKindBadge(lg.kind);
                    return (
                      <tr key={lg.id} className="hover:bg-slate-900/40 transition-colors">
                        <td dir="ltr" className="py-3 px-4 text-slate-400 whitespace-nowrap">
                          {lg.timeDisplay}
                        </td>
                        <td className="py-3 px-4 font-sans whitespace-nowrap">
                          <span className={`px-2 py-0.5 rounded border text-[11px] font-bold ${badge.cls}`}>
                            {badge.label}
                          </span>
                        </td>
                        <td dir="ltr" className="py-3 px-4 whitespace-nowrap font-bold text-white">
                          {lg.symbol} <span className="text-slate-500 font-normal">({lg.timeframe})</span>
                        </td>
                        <td className="py-3 px-4 font-sans whitespace-nowrap">
                          <span
                            className={
                              lg.bias === 'BULLISH'
                                ? 'text-emerald-400 font-bold'
                                : lg.bias === 'BEARISH'
                                ? 'text-rose-400 font-bold'
                                : 'text-amber-300 font-bold'
                            }
                          >
                            {lg.bias === 'BULLISH'
                              ? t('صاعد ▲', 'Bullish ▲')
                              : lg.bias === 'BEARISH'
                              ? t('هابط ▼', 'Bearish ▼')
                              : t('تحايد —', 'Neutral —')}
                          </span>
                        </td>
                        <td dir="ltr" className="py-3 px-4 text-amber-300 font-bold whitespace-nowrap">
                          {lg.price.toFixed(lg.decimals)}
                        </td>
                        <td className="py-3 px-4 font-sans">
                          <div className="font-bold text-slate-100">
                            {lang === 'en' ? lg.titleEn : lg.titleAr}
                          </div>
                          <div className="text-[11px] text-slate-400 mt-0.5">
                            {lang === 'en' ? lg.detailEn : lg.detailAr}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
