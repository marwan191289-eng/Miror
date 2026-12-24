import React, { useState, useEffect, useMemo } from 'react';
import {
  RefreshCw,
  Search,
  Copy,
  Check,
  Plus,
  X,
  ArrowUpDown,
  BookmarkPlus,
  Crosshair,
  LineChart,
  BellRing,
  Layers,
  Zap,
  Grid3X3,
  Activity,
  ExternalLink,
} from 'lucide-react';
import {
  AssetType,
  ChartStructureMap,
  ExecutableSignal,
  InstrumentTrendSummary,
  LiveMacroResponse,
  LiveMarketResponse,
  MatrixTimeframeType,
  MirrorDrawingLine,
  SignalActionType,
  SignalSymbol,
  TimeframeType,
  TradeSetup,
  TrendBias,
} from '../types/market';
import { calculateSignalLotAndRisk } from '../data/signalsEngine';
import { LiquidityStructureDeck } from './LiquidityStructureDeck';
import { CryptoCorrelationPanel } from './CryptoCorrelationPanel';
import { PreMoveRadar } from './PreMoveRadar';
import { useLanguage } from '../i18n/LanguageContext';

interface SignalsHubProps {
  liveMarket: LiveMarketResponse | null;
  isLoadingLive: boolean;
  liveError: string | null;
  autoRefresh: boolean;
  onToggleAutoRefresh: () => void;
  onManualRefresh: () => void;
  selectedAsset: AssetType;
  onSelectAsset: (asset: AssetType) => void;
  accountBalance?: number;
  riskPercent?: number;
  onChangeAccountBalance?: (bal: number) => void;
  onChangeRiskPercent?: (risk: number) => void;
  onRecordTrade: (trade: TradeSetup) => void;
  onSaveMirrorLine: (line: MirrorDrawingLine) => void;
  onOpenFullChart: (asset: AssetType, timeframe?: TimeframeType) => void;
  onOpenRiskNews: () => void;
  onOpenJournal: () => void;
  activeAlertsCount: number;
  liveMacro?: LiveMacroResponse | null;
}

type ScopeFilter = 'ALL' | 'XAUUSD' | 'USOIL' | 'BTCUSD' | 'ETHUSD' | 'MACRO';
type DirectionFilter = 'ALL' | 'BUY' | 'SELL' | 'PENDING' | 'WAIT';
type RsiMtfFilter = 'ALL' | 'NO_LAG_CLEAN' | 'BULL_DIV' | 'BEAR_DIV';
type SortKey = 'CONFLUENCE' | 'RR' | 'RECENT';
export type DeskSectionView = 'SIGNALS_DESK' | 'MTF_MATRIX' | 'LIQUIDITY_MAP';

const MATRIX_TIMEFRAMES: MatrixTimeframeType[] = ['15m', '1H', '4H', '1D'];
const SIGNAL_TIMEFRAMES: TimeframeType[] = ['5m', '15m', '1H', '4H', '1D'];
const CORE_ASSETS: AssetType[] = ['XAUUSD', 'USOIL', 'BTCUSD', 'ETHUSD'];

function formatPrice(val: number, decimals: number): string {
  return val.toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

export const SignalsHub: React.FC<SignalsHubProps> = ({
  liveMarket,
  isLoadingLive,
  liveError,
  autoRefresh,
  onToggleAutoRefresh,
  onManualRefresh,
  selectedAsset,
  onSelectAsset,
  accountBalance: propBalance,
  riskPercent: propRisk,
  onChangeAccountBalance,
  onChangeRiskPercent,
  onRecordTrade,
  onSaveMirrorLine,
  onOpenFullChart,
  onOpenRiskNews,
  onOpenJournal,
  activeAlertsCount,
  liveMacro,
}) => {
  const { lang, isRtl, t } = useLanguage();

  const [deskSection, setDeskSection] = useState<DeskSectionView>('SIGNALS_DESK');

  const [customSignals, setCustomSignals] = useState<ExecutableSignal[]>(() => {
    try {
      const saved = localStorage.getItem('custom_market_signals_live_v2');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  const [scopeFilter, setScopeFilter] = useState<ScopeFilter>('ALL');
  const [directionFilter, setDirectionFilter] = useState<DirectionFilter>('ALL');
  const [timeframeFilter, setTimeframeFilter] = useState<TimeframeType | 'ALL'>('ALL');
  const [rsiMtfFilter, setRsiMtfFilter] = useState<RsiMtfFilter>('NO_LAG_CLEAN');
  const [highConfluenceOnly, setHighConfluenceOnly] = useState<boolean>(false);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [sortKey, setSortKey] = useState<SortKey>('CONFLUENCE');

  const [selectedSignalId, setSelectedSignalId] = useState<string>('live-xauusd-1h');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [journalSavedId, setJournalSavedId] = useState<string | null>(null);
  const [mirrorSavedId, setMirrorSavedId] = useState<string | null>(null);

  const [localBalance, setLocalBalance] = useState<number>(5000);
  const [localRisk, setLocalRisk] = useState<number>(1);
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

  // Custom signal form drawer
  const [showAddSignal, setShowAddSignal] = useState<boolean>(false);
  const [newSymbol, setNewSymbol] = useState<SignalSymbol>('XAUUSD');
  const [newTf, setNewTf] = useState<TimeframeType>('1H');
  const [newAction, setNewAction] = useState<SignalActionType>('SELL');
  const [newTrigger, setNewTrigger] = useState<string>('');
  const [newEntry, setNewEntry] = useState<string>('');
  const [newSl, setNewSl] = useState<string>('');
  const [newTp1, setNewTp1] = useState<string>('');
  const [newTp2, setNewTp2] = useState<string>('');

  useEffect(() => {
    localStorage.setItem('custom_market_signals_live_v2', JSON.stringify(customSignals));
  }, [customSignals]);

  const [structureTf, setStructureTf] = useState<TimeframeType>('1H');
  const [hubStructureMap, setHubStructureMap] = useState<ChartStructureMap | null>(null);
  const [isLoadingStructureMap, setIsLoadingStructureMap] = useState<boolean>(false);

  useEffect(() => {
    if (deskSection !== 'LIQUIDITY_MAP') return;
    let cancelled = false;
    setIsLoadingStructureMap(true);
    fetch(
      `/api/live-candles?asset=${encodeURIComponent(selectedAsset)}&timeframe=${encodeURIComponent(structureTf)}`,
      { cache: 'no-store' }
    )
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!cancelled && data?.structureMap) {
          setHubStructureMap(data.structureMap);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setIsLoadingStructureMap(false);
      });
    return () => {
      cancelled = true;
    };
  }, [deskSection, selectedAsset, structureTf, liveMarket?.updatedAtIso]);

  const instruments = liveMarket?.instruments ?? [];
  const serverSignals = liveMarket?.signals ?? [];

  const renderBiasText = (bias: TrendBias) => {
    if (bias === 'BULLISH') {
      return { symbol: '▲', label: t('صاعد', 'Bullish'), colorClass: 'text-emerald-400' };
    }
    if (bias === 'BEARISH') {
      return { symbol: '▼', label: t('هابط', 'Bearish'), colorClass: 'text-rose-400' };
    }
    return { symbol: '—', label: t('عرضي', 'Neutral'), colorClass: 'text-slate-400' };
  };

  const renderActionMeta = (action: SignalActionType) => {
    switch (action) {
      case 'BUY':
        return { symbol: '▲', label: t('شراء فوري', 'Market Buy'), colorClass: 'text-emerald-400' };
      case 'SELL':
        return { symbol: '▼', label: t('بيع فوري', 'Market Sell'), colorClass: 'text-rose-400' };
      case 'PENDING_BUY':
        return { symbol: '△', label: t('شراء معلق', 'Buy Limit'), colorClass: 'text-amber-300' };
      case 'PENDING_SELL':
        return { symbol: '▽', label: t('بيع معلق', 'Sell Limit'), colorClass: 'text-amber-300' };
      case 'WAIT':
        return { symbol: '⏸', label: t('تريث / حياد', 'Wait / Guard'), colorClass: 'text-slate-300' };
    }
  };

  const renderStatusLabel = (status: ExecutableSignal['status']) => {
    switch (status) {
      case 'ACTIVE':
        return { text: t('مفعلة بالسوق', 'Active Live'), colorClass: 'text-emerald-400' };
      case 'APPROACHING':
        return { text: t('قرب الدخول', 'Approaching'), colorClass: 'text-amber-300' };
      case 'TP1_HIT':
        return { text: t('حقق هدف ١', 'TP1 Reached'), colorClass: 'text-sky-400' };
      case 'MONITORING':
        return { text: t('مراقبة الجدار/المدى', 'Monitoring Level'), colorClass: 'text-slate-400' };
    }
  };

  const populateCustomFormFromSymbol = (sym: SignalSymbol, action: SignalActionType = newAction) => {
    const found = instruments.find((i) => i.symbol === sym);
    if (!found) return;
    const p = found.price;
    const a = found.atr14 || p * 0.005;
    const isBuy = action === 'BUY' || action === 'PENDING_BUY';
    setNewEntry(p.toFixed(found.decimals));
    setNewSl((isBuy ? p - a * 0.9 : p + a * 0.9).toFixed(found.decimals));
    setNewTp1((isBuy ? p + a * 1.4 : p - a * 1.4).toFixed(found.decimals));
    setNewTp2((isBuy ? p + a * 2.5 : p - a * 2.5).toFixed(found.decimals));
  };

  const allSignals = useMemo(() => {
    const priceBySymbol = Object.fromEntries(
      instruments.map((i) => [i.symbol, i.price])
    ) as Record<SignalSymbol, number>;

    const syncedCustom = customSignals.map((sig) => ({
      ...sig,
      currentPrice: priceBySymbol[sig.symbol] ?? sig.currentPrice,
    }));

    return [...syncedCustom, ...serverSignals];
  }, [customSignals, instruments, serverSignals]);

  const prevAssetSyncRef = React.useRef<AssetType>(selectedAsset);
  useEffect(() => {
    if (prevAssetSyncRef.current === selectedAsset) return;
    prevAssetSyncRef.current = selectedAsset;
    const preferred =
      allSignals.find((s) => s.coreAsset === selectedAsset && s.timeframe === '1H') ||
      allSignals.find((s) => s.coreAsset === selectedAsset);
    if (preferred) {
      setSelectedSignalId(preferred.id);
    }
  }, [selectedAsset, allSignals]);

  const coreInstruments = useMemo(
    () =>
      CORE_ASSETS.map((sym) => instruments.find((i) => i.symbol === sym)).filter(
        (x): x is InstrumentTrendSummary => Boolean(x)
      ),
    [instruments]
  );

  const scopedPreMoveAlerts = useMemo(() => {
    const all = liveMarket?.preMoveAlerts ?? [];
    if (scopeFilter === 'ALL') return all;
    if (scopeFilter === 'MACRO') return all.filter((a) => !a.coreAsset);
    return all.filter((a) => a.symbol === scopeFilter);
  }, [liveMarket?.preMoveAlerts, scopeFilter]);

  const filteredInstruments = useMemo(() => {
    return instruments.filter((inst) => {
      if (scopeFilter === 'XAUUSD') return inst.symbol === 'XAUUSD';
      if (scopeFilter === 'USOIL') return inst.symbol === 'USOIL';
      if (scopeFilter === 'BTCUSD') return inst.symbol === 'BTCUSD';
      if (scopeFilter === 'ETHUSD') return inst.symbol === 'ETHUSD';
      if (scopeFilter === 'MACRO') return !inst.coreAsset;
      return true;
    });
  }, [instruments, scopeFilter]);

  const filteredSignals = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = allSignals.filter((sig) => {
      if (scopeFilter === 'XAUUSD' && sig.symbol !== 'XAUUSD') return false;
      if (scopeFilter === 'USOIL' && sig.symbol !== 'USOIL') return false;
      if (scopeFilter === 'BTCUSD' && sig.symbol !== 'BTCUSD') return false;
      if (scopeFilter === 'ETHUSD' && sig.symbol !== 'ETHUSD') return false;
      if (scopeFilter === 'MACRO' && sig.coreAsset) return false;

      if (directionFilter === 'BUY' && sig.action !== 'BUY') return false;
      if (directionFilter === 'SELL' && sig.action !== 'SELL') return false;
      if (
        directionFilter === 'PENDING' &&
        sig.action !== 'PENDING_BUY' &&
        sig.action !== 'PENDING_SELL'
      ) {
        return false;
      }
      if (directionFilter === 'WAIT' && sig.action !== 'WAIT') return false;

      if (timeframeFilter !== 'ALL' && sig.timeframe !== timeframeFilter) return false;
      if (highConfluenceOnly && sig.confluenceScore < 6) return false;

      if (rsiMtfFilter !== 'ALL') {
        const mtf = sig.mtfRsi;
        if (rsiMtfFilter === 'NO_LAG_CLEAN') {
          if (sig.isExtended) return false;
          if (mtf && mtf.opposingDivCount > 0) return false;
          const isBuy = sig.action === 'BUY' || sig.action === 'PENDING_BUY';
          const isSell = sig.action === 'SELL' || sig.action === 'PENDING_SELL';
          if (mtf && isBuy && mtf.rsi15m >= 72 && mtf.rsi1H >= 69) return false;
          if (mtf && isSell && mtf.rsi15m <= 28 && mtf.rsi1H <= 31) return false;
        } else if (rsiMtfFilter === 'BULL_DIV') {
          if (!mtf || (mtf.div15m !== 'BULLISH' && mtf.div1H !== 'BULLISH' && mtf.div4H !== 'BULLISH')) {
            return false;
          }
        } else if (rsiMtfFilter === 'BEAR_DIV') {
          if (!mtf || (mtf.div15m !== 'BEARISH' && mtf.div1H !== 'BEARISH' && mtf.div4H !== 'BEARISH')) {
            return false;
          }
        }
      }

      if (q) {
        const hay = `${sig.symbol} ${sig.nameAr} ${sig.nameEn || ''} ${sig.triggerTagAr} ${
          sig.triggerTagEn || ''
        } ${sig.timeframe}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    return list.sort((a, b) => {
      if (sortKey === 'CONFLUENCE') {
        return (
          b.confluenceScore - a.confluenceScore ||
          (b.confidencePct ?? 0) - (a.confidencePct ?? 0) ||
          b.riskReward - a.riskReward
        );
      }
      if (sortKey === 'RR') {
        return b.riskReward - a.riskReward;
      }
      return a.updatedMinutesAgo - b.updatedMinutesAgo;
    });
  }, [
    allSignals,
    scopeFilter,
    directionFilter,
    timeframeFilter,
    rsiMtfFilter,
    highConfluenceOnly,
    searchQuery,
    sortKey,
  ]);

  const eliminatedLagCount = useMemo(() => {
    return allSignals.filter((sig) => {
      if (sig.isExtended) return true;
      const mtf = sig.mtfRsi;
      if (!mtf) return false;
      if (mtf.opposingDivCount > 0) return true;
      const isBuy = sig.action === 'BUY' || sig.action === 'PENDING_BUY';
      const isSell = sig.action === 'SELL' || sig.action === 'PENDING_SELL';
      return (isBuy && mtf.rsi15m >= 72 && mtf.rsi1H >= 69) || (isSell && mtf.rsi15m <= 28 && mtf.rsi1H <= 31);
    }).length;
  }, [allSignals]);

  const selectedSignal = useMemo(() => {
    return (
      allSignals.find((s) => s.id === selectedSignalId) ||
      filteredSignals[0] ||
      allSignals[0] ||
      null
    );
  }, [allSignals, filteredSignals, selectedSignalId]);

  const selectedInstrument: InstrumentTrendSummary | null = useMemo(() => {
    if (instruments.length === 0) return null;
    return (
      instruments.find((i) => i.symbol === selectedSignal?.symbol) ||
      instruments[0]
    );
  }, [instruments, selectedSignal]);

  const lotCalc = useMemo(() => {
    if (!selectedSignal) {
      return { lotSize: 0.01, riskUsd: 0, profitTp1Usd: 0, profitTp2Usd: 0, stopDistance: 0 };
    }
    return calculateSignalLotAndRisk(
      selectedSignal.symbol,
      accountBalance,
      riskPercent,
      selectedSignal.entryPrice,
      selectedSignal.stopLoss,
      selectedSignal.tp1,
      selectedSignal.tp2
    );
  }, [selectedSignal, accountBalance, riskPercent]);

  const lastUpdatedClock = useMemo(() => {
    if (!liveMarket?.updatedAtIso) return '—';
    return new Date(liveMarket.updatedAtIso).toLocaleTimeString('en-GB', { hour12: false });
  }, [liveMarket?.updatedAtIso]);

  const handleCopySignal = (sig: ExecutableSignal, includeLot = false) => {
    const dirLabel =
      sig.action === 'BUY'
        ? 'BUY'
        : sig.action === 'SELL'
        ? 'SELL'
        : sig.action === 'PENDING_BUY'
        ? 'BUY LIMIT'
        : sig.action === 'PENDING_SELL'
        ? 'SELL LIMIT'
        : 'WAIT GUARD';

    const lotSegment = includeLot ? ` | Lot: ${lotCalc.lotSize}` : '';
    const text = `${sig.symbol} (${sig.timeframe}) ${dirLabel} @ ${formatPrice(
      sig.entryPrice,
      sig.decimals
    )} | SL: ${formatPrice(sig.stopLoss, sig.decimals)} | TP1: ${formatPrice(
      sig.tp1,
      sig.decimals
    )} | TP2: ${formatPrice(sig.tp2, sig.decimals)} | R:R 1:${sig.riskReward}${lotSegment}`;

    navigator.clipboard?.writeText(text).catch(() => {});
    setCopiedId(includeLot ? `${sig.id}-ticket` : sig.id);
    setTimeout(() => setCopiedId(null), 1800);
  };

  const handleSelectInstrumentFromMatrix = (inst: InstrumentTrendSummary) => {
    if (inst.coreAsset && inst.coreAsset !== selectedAsset) {
      onSelectAsset(inst.coreAsset);
    }
    const matchingSig =
      allSignals.find((s) => s.symbol === inst.symbol && s.timeframe === '1H') ||
      allSignals.find((s) => s.symbol === inst.symbol);
    if (matchingSig) {
      setSelectedSignalId(matchingSig.id);
    }
  };

  const handleAddCustomSignal = (e: React.FormEvent) => {
    e.preventDefault();
    const inst = instruments.find((i) => i.symbol === newSymbol) || instruments[0];
    if (!inst) return;
    const entry = Number(newEntry);
    const sl = Number(newSl);
    const tp1 = Number(newTp1);
    const tp2 = Number(newTp2);
    if (!entry || !sl || !tp1 || !tp2 || entry === sl) return;

    const rr = Number((Math.abs(tp2 - entry) / Math.abs(entry - sl)).toFixed(2));
    const triggerText = newTrigger.trim();
    const created: ExecutableSignal = {
      id: `custom-sig-${Date.now()}`,
      symbol: inst.symbol,
      coreAsset: inst.coreAsset,
      nameAr: inst.nameAr,
      nameEn: inst.nameEn,
      decimals: inst.decimals,
      timeframe: newTf,
      action: newAction,
      status: newAction === 'BUY' || newAction === 'SELL' ? 'ACTIVE' : 'APPROACHING',
      triggerTagAr: triggerText || 'مستوى تنفيذي مخصص',
      triggerTagEn: triggerText || 'Custom Desk Execution Setup',
      currentPrice: inst.price,
      entryPrice: entry,
      stopLoss: sl,
      tp1,
      tp2,
      riskReward: rr,
      confluenceScore: 6,
      confidencePct: 86,
      updatedMinutesAgo: 0,
      sessionAr: 'مخصص',
      sessionEn: 'Custom Desk',
    };

    setCustomSignals((prev) => [created, ...prev]);
    setSelectedSignalId(created.id);
    setShowAddSignal(false);
  };

  const handleDeleteCustomSignal = (id: string) => {
    setCustomSignals((prev) => prev.filter((s) => s.id !== id));
  };

  const handleSaveSignalToJournal = (sig: ExecutableSignal) => {
    if (!sig.coreAsset || sig.action === 'WAIT') return;
    const isBuy = sig.action === 'BUY' || sig.action === 'PENDING_BUY';
    const sigCalc = calculateSignalLotAndRisk(
      sig.symbol,
      accountBalance,
      riskPercent,
      sig.entryPrice,
      sig.stopLoss,
      sig.tp1,
      sig.tp2
    );
    onRecordTrade({
      id: `sig-trade-${Date.now()}`,
      date: `${t('اليوم', 'Today')} ${lastUpdatedClock.slice(0, 5)}`,
      asset: sig.coreAsset,
      direction: isBuy ? 'BUY' : 'SELL',
      timeframe: sig.timeframe,
      entryPrice: sig.entryPrice,
      stopLoss: sig.stopLoss,
      takeProfit: sig.tp2,
      tp1Price: sig.tp1,
      riskReward: sig.riskReward,
      score: sig.confluenceScore,
      approved: sig.confluenceScore >= 6,
      status: 'OPEN',
      lotSize: sigCalc.lotSize,
      riskUsd: sigCalc.riskUsd,
      strategyBadge: lang === 'en' ? sig.triggerTagEn || sig.triggerTagAr : sig.triggerTagAr,
      layers: {
        trend: true,
        trendDetail: t('متوافق مع اتجاه السوق الفوري', 'Aligned with live market trend'),
        momentum: true,
        momentumDetail: t('زخم داعم', 'Supportive institutional momentum'),
        volume: true,
        volumeDetail: t('سيولة جلسة حقيقية', 'Verified session volume'),
        volatility: true,
        volatilityDetail: `ATR = ${selectedInstrument?.atr14 ?? 0}`,
        squeeze: sig.confluenceScore >= 6,
        squeezeDetail: t('توسع سعري', 'Volatility expansion'),
        multiTimeframe: sig.confluenceScore >= 6,
        multiTimeframeDetail: `${sig.timeframe}`,
        smartMoney: true,
        smartMoneyDetail: lang === 'en' ? sig.triggerTagEn || sig.triggerTagAr : sig.triggerTagAr,
      },
      notes: `${sig.symbol} | Live: ${sig.currentPrice} | TP1: ${sig.tp1} | TP2: ${sig.tp2}`,
    });
    setJournalSavedId(sig.id);
    setTimeout(() => setJournalSavedId(null), 2000);
  };

  const handlePinSignalToMirror = (sig: ExecutableSignal) => {
    if (!sig.coreAsset) return;
    const isBuy =
      sig.action === 'WAIT'
        ? (selectedInstrument?.forecast?.netQuantScore ?? 0) >= 0
        : sig.action === 'BUY' || sig.action === 'PENDING_BUY';
    onSaveMirrorLine({
      id: `mirror-sig-${Date.now()}`,
      asset: sig.coreAsset,
      type: 'HORIZONTAL',
      price: sig.entryPrice,
      label: `${isBuy ? 'شراء' : 'بيع'} ${sig.timeframe} — ${sig.triggerTagAr}`,
      labelEn: `${isBuy ? 'BUY' : 'SELL'} ${sig.timeframe} — ${
        sig.triggerTagEn || sig.triggerTagAr
      }`,
      color: isBuy ? '#10b981' : '#f43f5e',
      notes: `SL: ${sig.stopLoss} | TP1: ${sig.tp1} | TP2: ${sig.tp2}`,
      notesEn: `SL: ${sig.stopLoss} | TP1: ${sig.tp1} | TP2: ${sig.tp2}`,
      isActive: true,
    });
    setMirrorSavedId(sig.id);
    setTimeout(() => setMirrorSavedId(null), 2000);
  };

  const cycleSortKey = () => {
    setSortKey((prev) =>
      prev === 'CONFLUENCE' ? 'RR' : prev === 'RR' ? 'RECENT' : 'CONFLUENCE'
    );
  };

  const activeSignalsCount = allSignals.filter((s) => s.status === 'ACTIVE').length;
  const gvzVal = liveMacro?.volatilityGauges?.find((g) => g.symbol === 'GVZ')?.value;

  return (
    <div className="space-y-5">
      {/* Desk Header & Telemetry Controls */}
      <header className="flex flex-col xl:flex-row xl:items-center justify-between gap-4 pb-4 border-b border-slate-800/80">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-lg md:text-xl font-bold text-white tracking-tight">
              {t('مكتب الإشارات الكمية والتنفيذ المباشر', 'Quantitative Signals & Execution Desk')}
            </h1>
            <button
              type="button"
              onClick={onOpenRiskNews}
              className={`px-2 py-0.5 rounded border text-[11px] font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap ${
                liveMacro?.tradingWindowStatus === 'BLACKOUT'
                  ? 'bg-rose-500/15 border-rose-500/40 text-rose-300'
                  : liveMacro?.tradingWindowStatus === 'CAUTION'
                  ? 'bg-amber-500/15 border-amber-500/40 text-amber-300'
                  : 'bg-[#0F1623] border-slate-800 text-slate-300 hover:border-slate-700'
              }`}
              title={t('فتح التذبذب والأخبار والتنبيهات', 'Open Volatility, Macro News & Alerts')}
            >
              <BellRing className="w-3 h-3" />
              <span>
                {liveMacro?.tradingWindowStatus === 'BLACKOUT'
                  ? t('حظر أخبار حرجة', 'News Blackout')
                  : liveMacro?.tradingWindowStatus === 'CAUTION'
                  ? t('تذبذب مرتفع', 'High Vol Caution')
                  : t('البيئة الاقتصادية', 'Macro Guard')}
              </span>
              {gvzVal !== undefined && (
                <span dir="ltr" className="font-mono tabular-nums text-slate-400">
                  GVZ {gvzVal}
                </span>
              )}
              {activeAlertsCount > 0 && (
                <span dir="ltr" className="font-mono tabular-nums text-amber-300">
                  ({activeAlertsCount})
                </span>
              )}
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
            <span className="inline-flex items-center gap-1.5 text-emerald-400 font-medium">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" aria-hidden="true" />
              {lang === 'en'
                ? liveMarket?.sourceSummaryEn ||
                  liveMarket?.sourceSummary ||
                  'Connecting to live market data feed...'
                : liveMarket?.sourceSummary || 'جاري الاتصال بمزود الأسعار الفورية...'}
            </span>
            {liveMarket?.activeSessionAr && (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-slate-300">
                  {lang === 'en'
                    ? liveMarket.activeSessionEn || liveMarket.activeSessionAr
                    : liveMarket.activeSessionAr}
                </span>
              </>
            )}
            <span aria-hidden="true">·</span>
            <span>
              {t('التحديث:', 'Sync:')}{' '}
              <span dir="ltr" className="font-mono tabular-nums text-slate-200">
                {lastUpdatedClock}
              </span>
            </span>
            <span aria-hidden="true">·</span>
            <span>
              {t('إشارات نشطة:', 'Active:')}{' '}
              <span dir="ltr" className="font-mono tabular-nums text-amber-300 font-semibold">
                {activeSignalsCount}
              </span>
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onToggleAutoRefresh}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              autoRefresh
                ? 'bg-[#0F1623] border-emerald-500/40 text-emerald-300 hover:bg-slate-800/80'
                : 'bg-[#0F1623] border-slate-800 text-slate-400 hover:text-slate-200'
            }`}
          >
            {autoRefresh
              ? t('بث لحظي (3ث): مفعل', 'Live Stream (3s): ON')
              : t('تحديث تلقائي: متوقف', 'Auto-Sync: OFF')}
          </button>

          <button
            type="button"
            onClick={onManualRefresh}
            disabled={isLoadingLive}
            className="px-3 py-1.5 rounded-lg text-xs font-medium bg-[#0F1623] hover:bg-slate-800/80 border border-slate-800 text-slate-200 transition-colors cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 disabled:opacity-60"
            title={t('تحديث الأسعار الفورية من السوق الآن', 'Force refresh live market feed now')}
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoadingLive ? 'animate-spin' : ''}`} />
            <span>{t('تحديث فوري', 'Refresh')}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              if (!showAddSignal) {
                populateCustomFormFromSymbol(newSymbol, newAction);
              }
              setShowAddSignal((v) => !v);
            }}
            className="neon-cta-btn px-3.5 py-1.5 rounded-lg text-xs font-bold text-slate-950 transition-colors cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            {showAddSignal ? <X className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
            <span>{showAddSignal ? t('إغلاق', 'Close') : t('إشارة جديدة', 'New Signal')}</span>
          </button>
        </div>
      </header>

      {/* Sub-Navigation & Market Scope Bar */}
      <div className="bg-[#0F1623] border border-slate-800/80 rounded-xl p-2 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex flex-wrap items-center gap-1">
          {[
            {
              id: 'SIGNALS_DESK' as DeskSectionView,
              label: t('مكتب الإشارات والتنفيذ', 'Signals & Execution Desk'),
              icon: Activity,
            },
            {
              id: 'MTF_MATRIX' as DeskSectionView,
              label: t('مصفوفة الفريمات والترابط', 'MTF Matrix & Correlation'),
              icon: Grid3X3,
            },
            {
              id: 'LIQUIDITY_MAP' as DeskSectionView,
              label: t('الفيبوناتشي والأوردر بلوك', 'Fib · OB · Stop-Hunts'),
              icon: Layers,
            },
          ].map((sec) => {
            const IconComp = sec.icon;
            const active = deskSection === sec.id;
            return (
              <button
                key={sec.id}
                type="button"
                onClick={() => setDeskSection(sec.id)}
                className={`px-3 py-1.5 rounded-lg font-medium transition-colors cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap ${
                  active
                    ? 'bg-slate-800 text-amber-300 font-semibold border border-slate-700/80'
                    : 'text-slate-400 hover:text-slate-100'
                }`}
              >
                <IconComp className="w-3.5 h-3.5" />
                <span>{sec.label}</span>
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-1 p-0.5 bg-[#090D16] border border-slate-800/90 rounded-lg">
          {[
            { id: 'ALL' as ScopeFilter, label: t('كل الأسواق', 'All') },
            { id: 'XAUUSD' as ScopeFilter, label: 'XAUUSD' },
            { id: 'USOIL' as ScopeFilter, label: 'USOIL' },
            { id: 'BTCUSD' as ScopeFilter, label: 'BTCUSD' },
            { id: 'ETHUSD' as ScopeFilter, label: 'ETHUSD' },
            { id: 'MACRO' as ScopeFilter, label: t('ماكرو', 'Macro') },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setScopeFilter(tab.id);
                if (
                  tab.id === 'XAUUSD' ||
                  tab.id === 'USOIL' ||
                  tab.id === 'BTCUSD' ||
                  tab.id === 'ETHUSD'
                ) {
                  onSelectAsset(tab.id);
                }
              }}
              className={`px-2.5 py-1 rounded-md font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                scopeFilter === tab.id
                  ? 'bg-slate-800 text-white font-semibold'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Live Error Notice if Upstream Unreachable */}
      {liveError && (
        <div className="bg-rose-950/35 border border-rose-800/60 rounded-xl p-3.5 flex items-center justify-between gap-3 text-xs text-rose-200">
          <span>
            {t('تعذر تحديث الأسعار اللحظية:', 'Live market sync failed:')} {liveError}
          </span>
          <button
            type="button"
            onClick={onManualRefresh}
            className="px-3 py-1.5 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 text-white font-semibold cursor-pointer whitespace-nowrap"
          >
            {t('إعادة المحاولة', 'Retry')}
          </button>
        </div>
      )}

      {/* Initial Loading Skeleton */}
      {!liveMarket && isLoadingLive && (
        <div className="bg-[#0F1623] border border-slate-800/80 rounded-xl p-6 space-y-4">
          <div className="text-xs text-slate-300 font-medium">
            {t(
              'جاري جلب الأسعار الفورية الحقيقية وشموع الفريمات من الأسواق العالمية...',
              'Fetching live spot & futures market prices and multi-timeframe OHLCV candles...'
            )}
          </div>
          <div className="space-y-2.5">
            {[1, 2, 3, 4].map((r) => (
              <div key={r} className="h-11 bg-slate-800/40 rounded-lg neon-shimmer-bar" />
            ))}
          </div>
        </div>
      )}

      {/* Inline Custom Signal Drawer */}
      {showAddSignal && instruments.length > 0 && (
        <form
          onSubmit={handleAddCustomSignal}
          className="bg-[#0F1623] border border-amber-500/40 rounded-xl p-4 space-y-4"
        >
          <div className="flex items-center justify-between text-xs">
            <span className="font-bold text-white">
              {t(
                'إدراج إشارة تنفيذية مخصصة بالسعر الفوري',
                'Create Custom Executable Signal at Live Market Price'
              )}
            </span>
            <span className="text-slate-400">
              {t(
                'يتم حساب نسبة العائد للمخاطرة تلقائياً',
                'Risk-to-Reward ratio is computed automatically'
              )}
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-3 text-xs">
            <div>
              <label className="block text-slate-400 mb-1">{t('الأصل', 'Instrument')}</label>
              <select
                value={newSymbol}
                onChange={(e) => {
                  const sym = e.target.value as SignalSymbol;
                  setNewSymbol(sym);
                  populateCustomFormFromSymbol(sym, newAction);
                }}
                className="w-full bg-[#090D16] border border-slate-800 rounded-lg px-2.5 py-2 text-white"
              >
                {instruments.map((inst) => (
                  <option key={inst.symbol} value={inst.symbol}>
                    {inst.symbol} — {lang === 'en' ? inst.nameEn || inst.nameAr : inst.nameAr}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-slate-400 mb-1">{t('الفريم', 'Timeframe')}</label>
              <select
                value={newTf}
                onChange={(e) => setNewTf(e.target.value as TimeframeType)}
                className="w-full bg-[#090D16] border border-slate-800 rounded-lg px-2.5 py-2 text-white font-mono"
              >
                {SIGNAL_TIMEFRAMES.map((tf) => (
                  <option key={tf} value={tf}>
                    {tf}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-slate-400 mb-1">{t('نوع الأمر', 'Order Type')}</label>
              <select
                value={newAction}
                onChange={(e) => {
                  const act = e.target.value as SignalActionType;
                  setNewAction(act);
                  populateCustomFormFromSymbol(newSymbol, act);
                }}
                className="w-full bg-[#090D16] border border-slate-800 rounded-lg px-2.5 py-2 text-white"
              >
                <option value="BUY">{t('شراء فوري (BUY)', 'Market BUY')}</option>
                <option value="SELL">{t('بيع فوري (SELL)', 'Market SELL')}</option>
                <option value="PENDING_BUY">{t('شراء معلق (Limit)', 'BUY Limit')}</option>
                <option value="PENDING_SELL">{t('بيع معلق (Limit)', 'SELL Limit')}</option>
              </select>
            </div>

            <div>
              <label className="block text-slate-400 mb-1">{t('المحفز الفني', 'Setup Trigger')}</label>
              <input
                type="text"
                value={newTrigger}
                onChange={(e) => setNewTrigger(e.target.value)}
                placeholder={t('مثال: كسر BOS + FVG', 'e.g., BOS + FVG Retest')}
                className="w-full bg-[#090D16] border border-slate-800 rounded-lg px-2.5 py-2 text-white"
              />
            </div>

            <div>
              <label className="block text-slate-400 mb-1">{t('الدخول', 'Entry')}</label>
              <input
                type="number"
                step="any"
                dir="ltr"
                value={newEntry}
                onChange={(e) => setNewEntry(e.target.value)}
                className="w-full bg-[#090D16] border border-slate-800 rounded-lg px-2.5 py-2 text-white font-mono tabular-nums"
              />
            </div>

            <div>
              <label className="block text-slate-400 mb-1">{t('الوقف (SL)', 'Stop Loss')}</label>
              <input
                type="number"
                step="any"
                dir="ltr"
                value={newSl}
                onChange={(e) => setNewSl(e.target.value)}
                className="w-full bg-[#090D16] border border-slate-800 rounded-lg px-2.5 py-2 text-rose-300 font-mono tabular-nums"
              />
            </div>

            <div>
              <label className="block text-slate-400 mb-1">{t('هدف ١ (TP1)', 'Target 1')}</label>
              <input
                type="number"
                step="any"
                dir="ltr"
                value={newTp1}
                onChange={(e) => setNewTp1(e.target.value)}
                className="w-full bg-[#090D16] border border-slate-800 rounded-lg px-2.5 py-2 text-emerald-300 font-mono tabular-nums"
              />
            </div>

            <div>
              <label className="block text-slate-400 mb-1">{t('هدف ٢ (TP2)', 'Target 2')}</label>
              <div className="flex items-center gap-1.5">
                <input
                  type="number"
                  step="any"
                  dir="ltr"
                  value={newTp2}
                  onChange={(e) => setNewTp2(e.target.value)}
                  className="w-full bg-[#090D16] border border-slate-800 rounded-lg px-2.5 py-2 text-emerald-300 font-mono tabular-nums"
                />
                <button
                  type="submit"
                  className="px-3 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold cursor-pointer shrink-0"
                >
                  {t('حفظ', 'Save')}
                </button>
              </div>
            </div>
          </div>
        </form>
      )}

      {liveMarket && instruments.length > 0 && (
        <>
          {/* VIEW 1: PRIMARY SIGNALS & EXECUTION DESK */}
          {deskSection === 'SIGNALS_DESK' && (
            <div className="space-y-5">
              {/* Core 4-Instrument Live Signal Cards + Dynamic RSI Multi-Timeframe Divergence Strip */}
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2 text-slate-300 font-semibold">
                    <span>
                      {t('بطاقات الأصول الفورية ومصفوفة تباعد RSI المتعدد', 'Live Asset Cards & Multi-TF RSI Divergence Filter')}
                    </span>
                    {eliminatedLagCount > 0 && (
                      <span className="text-[11px] font-mono tabular-nums text-amber-300">
                        · {t(`تم استبعاد ${eliminatedLagCount} دخول متأخر/متضارب`, `${eliminatedLagCount} lagging filtered`)}
                      </span>
                    )}
                  </div>

                  {/* Dynamic RSI MTF Divergence Filter Controls directly on the Signal Cards */}
                  <div className="flex flex-wrap items-center gap-1 p-1 bg-[#090D16] border border-slate-800/90 rounded-lg text-[11px]">
                    {(
                      [
                        { id: 'NO_LAG_CLEAN', label: t('حذف الدخول المتأخر (MTF نظيف)', 'Zero-Lag Clean (No Div)') },
                        { id: 'BULL_DIV', label: t('تباعد صاعد ↗', 'Bullish Div ↗') },
                        { id: 'BEAR_DIV', label: t('تباعد هابط ↘', 'Bearish Div ↘') },
                        { id: 'ALL', label: t('عرض الكل', 'Show All') },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setRsiMtfFilter(opt.id)}
                        className={`px-2.5 py-1 rounded-md font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                          rsiMtfFilter === opt.id
                            ? 'bg-slate-800 text-amber-300 font-semibold'
                            : 'text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  {coreInstruments.map((inst) => {
                    const isFocused = inst.coreAsset === selectedAsset;
                    const isPositive = inst.change >= 0;
                    const overallMeta = renderBiasText(inst.overallBias);
                    const wf = inst.forecast?.walkForward;
                    const mtf = inst.mtfRsi;
                    const activeBullDiv =
                      mtf && (mtf.div15m === 'BULLISH' || mtf.div1H === 'BULLISH' || mtf.div4H === 'BULLISH');
                    const activeBearDiv =
                      mtf && (mtf.div15m === 'BEARISH' || mtf.div1H === 'BEARISH' || mtf.div4H === 'BEARISH');
                    const matchesRsiCardFilter =
                      rsiMtfFilter === 'ALL'
                        ? true
                        : rsiMtfFilter === 'BULL_DIV'
                        ? Boolean(activeBullDiv)
                        : rsiMtfFilter === 'BEAR_DIV'
                        ? Boolean(activeBearDiv)
                        : !mtf || mtf.isAlignedClean;

                    return (
                      <div
                        key={inst.symbol}
                        onClick={() => handleSelectInstrumentFromMatrix(inst)}
                        role="button"
                        tabIndex={0}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            handleSelectInstrumentFromMatrix(inst);
                          }
                        }}
                        className={`rounded-xl p-3.5 border transition-colors cursor-pointer ${
                          isFocused
                            ? 'bg-[#131C2E] border-amber-500/50'
                            : 'bg-[#0F1623] border-slate-800/80 hover:border-slate-700'
                        } ${!matchesRsiCardFilter ? 'opacity-60' : ''}`}
                      >
                        <div className="flex items-center justify-between gap-2 mb-1.5">
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="font-mono font-bold text-sm text-white">
                              {inst.symbol}
                            </span>
                            <span className="text-[11px] text-slate-400 truncate">
                              {lang === 'en' ? inst.nameEn || inst.nameAr : inst.nameAr}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              if (inst.coreAsset) onOpenFullChart(inst.coreAsset, '1H');
                            }}
                            className="p-1 rounded bg-[#090D16] hover:bg-slate-800 border border-slate-800 text-slate-400 hover:text-amber-300 transition-colors cursor-pointer"
                            title={t('فتح في الشارت التفاعلي', 'Open in Interactive Chart')}
                          >
                            <ExternalLink className="w-3 h-3" />
                          </button>
                        </div>

                        <div className="flex items-baseline justify-between gap-2">
                          <span
                            dir="ltr"
                            className="font-mono tabular-nums text-lg font-bold text-white"
                          >
                            {formatPrice(inst.price, inst.decimals)}
                          </span>
                          <span
                            dir="ltr"
                            className={`font-mono tabular-nums text-xs font-semibold ${
                              isPositive ? 'text-emerald-400' : 'text-rose-400'
                            }`}
                          >
                            {isPositive ? '+' : ''}
                            {inst.changePct.toFixed(2)}%
                          </span>
                        </div>

                        {/* Live Multi-Timeframe RSI & Divergence Strip on Card */}
                        {mtf && (
                          <div className="mt-2 pt-1.5 border-t border-slate-800/60 flex items-center justify-between gap-1.5 text-[10px] font-mono tabular-nums">
                            <div dir="ltr" className="flex items-center gap-1.5 text-slate-400">
                              <span className={mtf.div15m !== 'NONE' ? 'text-amber-300 font-bold' : ''}>
                                15m:{mtf.rsi15m}
                              </span>
                              <span className="text-slate-700">·</span>
                              <span className={mtf.div1H !== 'NONE' ? 'text-amber-300 font-bold' : ''}>
                                1H:{mtf.rsi1H}
                              </span>
                              <span className="text-slate-700">·</span>
                              <span className={mtf.div4H !== 'NONE' ? 'text-amber-300 font-bold' : ''}>
                                4H:{mtf.rsi4H}
                              </span>
                            </div>
                            <span
                              className={`font-sans font-semibold ${
                                activeBullDiv
                                  ? 'text-emerald-400'
                                  : activeBearDiv
                                  ? 'text-rose-400'
                                  : mtf.isAlignedClean
                                  ? 'text-sky-400'
                                  : 'text-amber-300'
                              }`}
                            >
                              {activeBullDiv
                                ? t('تباعد صاعد ↗', 'Bull Div ↗')
                                : activeBearDiv
                                ? t('تباعد هابط ↘', 'Bear Div ↘')
                                : mtf.isAlignedClean
                                ? t('MTF نظيف', 'MTF Clean')
                                : t('تشبع حرج', 'Stretched')}
                            </span>
                          </div>
                        )}

                        <div className="mt-2 pt-2 border-t border-slate-800/80 flex items-center justify-between gap-2 text-[11px]">
                          <span className={`font-semibold ${overallMeta.colorClass}`}>
                            {overallMeta.symbol}{' '}
                            {lang === 'en'
                              ? inst.overallLabelEn || inst.overallLabelAr
                              : inst.overallLabelAr}
                          </span>
                          {wf && wf.totalSetups > 0 ? (
                            <span
                              dir="ltr"
                              className="font-mono tabular-nums text-slate-400"
                              title={t(
                                'نتائج الاختبار المتدحرج على شموع 1H الحقيقية',
                                'Out-of-sample Walk-Forward validation on live 1H bars'
                              )}
                            >
                              WF {wf.winRatePct}% · PF {wf.profitFactor}
                            </span>
                          ) : (
                            <span dir="ltr" className="font-mono tabular-nums text-slate-400">
                              ATR {formatPrice(inst.atr14, inst.decimals)}
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Pre-Move Alpha Radar: Early Warnings BEFORE Breakouts, Sweeps & Reversals */}
              {liveMarket?.preMoveAlerts && liveMarket.preMoveAlerts.length > 0 && (
                <PreMoveRadar
                  alerts={scopedPreMoveAlerts.length > 0 ? scopedPreMoveAlerts : liveMarket.preMoveAlerts}
                  onSaveMirrorLine={onSaveMirrorLine}
                  onOpenChart={onOpenFullChart}
                />
              )}

              {/* Main Signals Screener (8 cols) + Selected Signal Execution Ticket (4 cols) */}
              <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
                {/* Signals Table Column */}
                <section className="xl:col-span-8 bg-[#0F1623] border border-slate-800/80 rounded-xl overflow-hidden">
                  {/* Filter & Search Toolbar */}
                  <div className="p-3.5 border-b border-slate-800/80 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      {/* Direction Filter */}
                      <div className="flex items-center gap-1 p-1 bg-[#090D16] border border-slate-800/90 rounded-lg text-xs">
                        {[
                          { id: 'ALL' as DirectionFilter, label: t('الكل', 'All') },
                          { id: 'BUY' as DirectionFilter, label: t('شراء ▲', 'Buy ▲') },
                          { id: 'SELL' as DirectionFilter, label: t('بيع ▼', 'Sell ▼') },
                          { id: 'PENDING' as DirectionFilter, label: t('معلقة', 'Limit') },
                          { id: 'WAIT' as DirectionFilter, label: t('حياد', 'Wait') },
                        ].map((d) => (
                          <button
                            key={d.id}
                            type="button"
                            onClick={() => setDirectionFilter(d.id)}
                            className={`px-2.5 py-1 rounded font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                              directionFilter === d.id
                                ? 'bg-slate-800 text-white'
                                : 'text-slate-400 hover:text-slate-200'
                            }`}
                          >
                            {d.label}
                          </button>
                        ))}
                      </div>

                      {/* Timeframe Filter */}
                      <div className="flex items-center gap-1 p-1 bg-[#090D16] border border-slate-800/90 rounded-lg text-xs">
                        {(['ALL', ...SIGNAL_TIMEFRAMES] as const).map((tf) => (
                          <button
                            key={tf}
                            type="button"
                            onClick={() => setTimeframeFilter(tf)}
                            className={`px-2 py-1 rounded font-mono transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                              timeframeFilter === tf
                                ? 'bg-slate-800 text-amber-300 font-bold'
                                : 'text-slate-400 hover:text-slate-200'
                            }`}
                          >
                            {tf === 'ALL' ? t('الكل', 'All') : tf}
                          </button>
                        ))}
                      </div>

                      {/* Confluence + Sort */}
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setHighConfluenceOnly((v) => !v)}
                          className={`px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                            highConfluenceOnly
                              ? 'bg-amber-500/15 border-amber-500/40 text-amber-300'
                              : 'bg-[#090D16] border-slate-800 text-slate-400 hover:text-slate-200'
                          }`}
                        >
                          {t('6/7+ فقط', '6/7+ Only')}
                        </button>

                        <button
                          type="button"
                          onClick={cycleSortKey}
                          className="px-2.5 py-1.5 rounded-lg text-xs font-medium bg-[#090D16] border border-slate-800 text-slate-300 hover:text-white transition-colors cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
                        >
                          <ArrowUpDown className="w-3.5 h-3.5 text-slate-400" />
                          <span>
                            {sortKey === 'CONFLUENCE'
                              ? t('التوافق', 'Confluence')
                              : sortKey === 'RR'
                              ? t('العائد', 'R:R')
                              : t('الأحدث', 'Recent')}
                          </span>
                        </button>
                      </div>
                    </div>

                    {/* Search Input */}
                    <div className="relative">
                      <Search
                        className={`w-3.5 h-3.5 text-slate-500 absolute ${
                          isRtl ? 'right-3' : 'left-3'
                        } top-1/2 -translate-y-1/2 pointer-events-none`}
                      />
                      <input
                        type="text"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder={t(
                          'بحث سريع بالرمز أو المحفز الفني (XAUUSD, USOIL, BTCUSD, BOS, FVG, 1H)...',
                          'Filter by symbol, timeframe, or institutional setup (XAUUSD, USOIL, BTCUSD, BOS, FVG, 1H)...'
                        )}
                        className={`w-full bg-[#090D16] border border-slate-800 focus:border-slate-600 rounded-lg ${
                          isRtl ? 'pr-9 pl-8' : 'pl-9 pr-8'
                        } py-1.5 text-xs text-white placeholder:text-slate-500 outline-none`}
                      />
                      {searchQuery && (
                        <button
                          type="button"
                          onClick={() => setSearchQuery('')}
                          className={`absolute ${
                            isRtl ? 'left-2.5' : 'right-2.5'
                          } top-1/2 -translate-y-1/2 text-slate-400 hover:text-white cursor-pointer`}
                          aria-label={t('مسح البحث', 'Clear search')}
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Executable Signals Table */}
                  {filteredSignals.length === 0 ? (
                    <div className="p-10 text-center space-y-3">
                      <p className="text-sm text-slate-300 font-medium">
                        {t(
                          'لا توجد إشارات مطابقة لمعايير الفلترة الحالية',
                          'No executable signals match the active filter criteria'
                        )}
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          setScopeFilter('ALL');
                          setDirectionFilter('ALL');
                          setTimeframeFilter('ALL');
                          setRsiMtfFilter('ALL');
                          setHighConfluenceOnly(false);
                          setSearchQuery('');
                        }}
                        className="px-4 py-2 rounded-lg text-xs font-bold bg-slate-800 hover:bg-slate-700 text-white transition-colors cursor-pointer"
                      >
                        {t('إعادة ضبط الفلاتر', 'Reset Filters')}
                      </button>
                    </div>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-start border-collapse">
                        <thead>
                          <tr className="border-b border-slate-800/90 text-[11px] text-slate-400 bg-[#0B101B]">
                            <th className="py-2.5 px-3.5 font-medium whitespace-nowrap text-start">
                              {t('الأصل / الفريم', 'Symbol / TF')}
                            </th>
                            <th className="py-2.5 px-3 font-medium whitespace-nowrap text-start">
                              {t('الإشارة', 'Action')}
                            </th>
                            <th className="py-2.5 px-3 font-medium whitespace-nowrap text-start">
                              {t('المحفز الفني', 'Setup Trigger')}
                            </th>
                            <th className="py-2.5 px-3 font-medium whitespace-nowrap text-end">
                              {t('الدخول', 'Entry')}
                            </th>
                            <th className="py-2.5 px-3 font-medium whitespace-nowrap text-end">
                              {t('الوقف SL', 'Stop SL')}
                            </th>
                            <th className="py-2.5 px-3 font-medium whitespace-nowrap text-end">
                              {t('هدف ١', 'TP1')}
                            </th>
                            <th className="py-2.5 px-3 font-medium whitespace-nowrap text-end">
                              {t('هدف ٢', 'TP2')}
                            </th>
                            <th className="py-2.5 px-2.5 font-medium whitespace-nowrap text-center">
                              {t('العائد', 'R:R')}
                            </th>
                            <th className="py-2.5 px-2.5 font-medium whitespace-nowrap text-center">
                              {t('القوة', 'Score')}
                            </th>
                            <th className="py-2.5 px-3 font-medium whitespace-nowrap text-center">
                              {t('نسخ', 'Copy')}
                            </th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-800/70 text-xs">
                          {filteredSignals.map((sig) => {
                            const isSelected = selectedSignal?.id === sig.id;
                            const actionMeta = renderActionMeta(sig.action);
                            const statusMeta = renderStatusLabel(sig.status);
                            const isCustom = sig.id.startsWith('custom-sig-');

                            return (
                              <tr
                                key={sig.id}
                                onClick={() => {
                                  setSelectedSignalId(sig.id);
                                  if (sig.coreAsset && sig.coreAsset !== selectedAsset) {
                                    onSelectAsset(sig.coreAsset);
                                  }
                                }}
                                className={`transition-colors cursor-pointer ${
                                  isSelected ? 'bg-[#162033]' : 'hover:bg-slate-800/35'
                                }`}
                              >
                                <td className="py-2.5 px-3.5 whitespace-nowrap">
                                  <div className="flex items-center gap-1.5">
                                    <span className="font-mono font-bold text-white">
                                      {sig.symbol}
                                    </span>
                                    <span className="text-slate-600">·</span>
                                    <span className="font-mono text-amber-300 font-semibold">
                                      {sig.timeframe}
                                    </span>
                                  </div>
                                  <div className="text-[11px] text-slate-400">
                                    {lang === 'en' ? sig.nameEn || sig.nameAr : sig.nameAr}
                                  </div>
                                </td>

                                <td className="py-2.5 px-3 whitespace-nowrap">
                                  <div className={`font-bold ${actionMeta.colorClass}`}>
                                    {actionMeta.symbol} {actionMeta.label}
                                  </div>
                                  <div className={`text-[11px] ${statusMeta.colorClass}`}>
                                    {statusMeta.text}
                                  </div>
                                </td>

                                <td className="py-2.5 px-3 whitespace-nowrap">
                                  <div className="text-slate-200 font-medium">
                                    {lang === 'en'
                                      ? sig.triggerTagEn || sig.triggerTagAr
                                      : sig.triggerTagAr}
                                  </div>
                                  <div className="text-[11px] text-slate-500">
                                    {lang === 'en'
                                      ? sig.sessionEn || sig.sessionAr
                                      : sig.sessionAr}
                                    {sig.isExtended && sig.extensionAtr !== undefined && (
                                      <>
                                        <span aria-hidden="true"> · </span>
                                        <span className="text-amber-300 font-medium">
                                          {t(
                                            `منع مطاردة (+${sig.extensionAtr}×ATR)`,
                                            `Anti-Chase (+${sig.extensionAtr}×ATR)`
                                          )}
                                        </span>
                                      </>
                                    )}
                                  </div>
                                </td>

                                <td
                                  dir="ltr"
                                  className="py-2.5 px-3 font-mono tabular-nums font-bold text-white text-end whitespace-nowrap"
                                >
                                  {formatPrice(sig.entryPrice, sig.decimals)}
                                </td>

                                <td
                                  dir="ltr"
                                  className="py-2.5 px-3 font-mono tabular-nums text-rose-400 text-end whitespace-nowrap"
                                >
                                  {formatPrice(sig.stopLoss, sig.decimals)}
                                </td>

                                <td
                                  dir="ltr"
                                  className="py-2.5 px-3 font-mono tabular-nums text-emerald-300 text-end whitespace-nowrap"
                                >
                                  {formatPrice(sig.tp1, sig.decimals)}
                                </td>

                                <td
                                  dir="ltr"
                                  className="py-2.5 px-3 font-mono tabular-nums font-semibold text-emerald-400 text-end whitespace-nowrap"
                                >
                                  {formatPrice(sig.tp2, sig.decimals)}
                                </td>

                                <td
                                  dir="ltr"
                                  className="py-2.5 px-2.5 font-mono tabular-nums text-amber-300 text-center whitespace-nowrap"
                                >
                                  1:{sig.riskReward}
                                </td>

                                <td
                                  dir="ltr"
                                  className={`py-2.5 px-2.5 font-mono tabular-nums font-bold text-center whitespace-nowrap ${
                                    sig.confluenceScore >= 6 ? 'text-emerald-400' : 'text-slate-300'
                                  }`}
                                >
                                  <div>{sig.confluenceScore}/7</div>
                                  {sig.confidencePct !== undefined && (
                                    <div className="text-[10px] text-slate-400 font-normal">
                                      {sig.confidencePct}%
                                    </div>
                                  )}
                                </td>

                                <td
                                  className="py-2.5 px-3 text-center whitespace-nowrap"
                                  onClick={(e) => e.stopPropagation()}
                                >
                                  <div className="inline-flex items-center gap-1">
                                    <button
                                      type="button"
                                      onClick={() => handleCopySignal(sig, false)}
                                      className="p-1.5 rounded-md bg-[#090D16] hover:bg-slate-800 border border-slate-800 text-slate-300 hover:text-white transition-colors cursor-pointer"
                                      title={t('نسخ مستويات الإشارة', 'Copy signal levels')}
                                    >
                                      {copiedId === sig.id ? (
                                        <Check className="w-3.5 h-3.5 text-emerald-400" />
                                      ) : (
                                        <Copy className="w-3.5 h-3.5" />
                                      )}
                                    </button>
                                    {isCustom && (
                                      <button
                                        type="button"
                                        onClick={() => handleDeleteCustomSignal(sig.id)}
                                        className="p-1.5 rounded-md bg-[#090D16] hover:bg-rose-950 border border-slate-800 text-slate-400 hover:text-rose-300 transition-colors cursor-pointer"
                                        title={t('حذف الإشارة المخصصة', 'Delete custom signal')}
                                      >
                                        <X className="w-3.5 h-3.5" />
                                      </button>
                                    )}
                                  </div>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </section>

                {/* Focused Execution Ticket Panel (4 cols) */}
                {selectedSignal && selectedInstrument && (
                  <aside className="xl:col-span-4 bg-[#0F1623] border border-slate-800/90 rounded-xl divide-y divide-slate-800/80 overflow-hidden">
                    {/* Ticket Header */}
                    <div className="p-4 space-y-2.5">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="text-base font-mono font-bold text-white">
                              {selectedSignal.symbol}
                            </span>
                            <span className="text-slate-600">·</span>
                            <span className="text-xs font-mono font-bold text-amber-300">
                              {selectedSignal.timeframe}
                            </span>
                            <span className="text-slate-600">·</span>
                            <span
                              className={`text-xs font-bold ${
                                renderActionMeta(selectedSignal.action).colorClass
                              }`}
                            >
                              {renderActionMeta(selectedSignal.action).symbol}{' '}
                              {renderActionMeta(selectedSignal.action).label}
                            </span>
                          </div>
                          <div className="text-xs text-slate-300 mt-0.5">
                            {lang === 'en'
                              ? selectedSignal.nameEn || selectedSignal.nameAr
                              : selectedSignal.nameAr}{' '}
                            —{' '}
                            {lang === 'en'
                              ? selectedSignal.triggerTagEn || selectedSignal.triggerTagAr
                              : selectedSignal.triggerTagAr}
                          </div>
                        </div>

                        <div className="text-end shrink-0">
                          <div className="text-[10px] text-slate-400">
                            {t('السعر الفوري', 'Live Spot')}
                          </div>
                          <div
                            dir="ltr"
                            className="text-sm font-mono tabular-nums font-bold text-white"
                          >
                            {formatPrice(selectedSignal.currentPrice, selectedSignal.decimals)}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center justify-between text-[11px] text-slate-400">
                        <span>
                          {t('الفرق عن الدخول:', 'Entry Delta:')}{' '}
                          <b dir="ltr" className="font-mono tabular-nums text-slate-200">
                            {formatPrice(
                              Math.abs(selectedSignal.currentPrice - selectedSignal.entryPrice),
                              selectedSignal.decimals
                            )}
                          </b>
                        </span>
                        <span dir="ltr" className="font-mono tabular-nums text-[10px] text-slate-400">
                          {selectedSignal.adx14 !== undefined ? `ADX ${selectedSignal.adx14} · ` : ''}
                          {selectedSignal.expectedHitProbPct !== undefined
                            ? `P(TP1): ${selectedSignal.expectedHitProbPct}% · `
                            : ''}
                          {selectedSignal.confidencePct !== undefined
                            ? `${selectedSignal.confidencePct}% Conf`
                            : selectedInstrument.sourceLabel}
                        </span>
                      </div>

                      {(selectedSignal.structuralReasonAr || selectedSignal.structuralReasonEn) && (
                        <div className="text-[11px] text-slate-300 bg-[#090D16] border border-slate-800/80 rounded-lg px-2.5 py-1.5">
                          {lang === 'en'
                            ? selectedSignal.structuralReasonEn || selectedSignal.structuralReasonAr
                            : selectedSignal.structuralReasonAr}
                        </div>
                      )}

                      {selectedSignal.mtfRsi && (
                        <div className="bg-[#090D16] border border-slate-800/80 rounded-lg px-2.5 py-2 flex items-center justify-between gap-2 text-[11px]">
                          <div dir="ltr" className="font-mono tabular-nums flex items-center gap-2 text-slate-300">
                            <span>
                              15m <b className="text-white">{selectedSignal.mtfRsi.rsi15m}</b>
                              {selectedSignal.mtfRsi.div15m !== 'NONE' && (
                                <span className={selectedSignal.mtfRsi.div15m === 'BULLISH' ? 'text-emerald-400' : 'text-rose-400'}>
                                  {selectedSignal.mtfRsi.div15m === 'BULLISH' ? '↗' : '↘'}
                                </span>
                              )}
                            </span>
                            <span className="text-slate-700">·</span>
                            <span>
                              1H <b className="text-white">{selectedSignal.mtfRsi.rsi1H}</b>
                              {selectedSignal.mtfRsi.div1H !== 'NONE' && (
                                <span className={selectedSignal.mtfRsi.div1H === 'BULLISH' ? 'text-emerald-400' : 'text-rose-400'}>
                                  {selectedSignal.mtfRsi.div1H === 'BULLISH' ? '↗' : '↘'}
                                </span>
                              )}
                            </span>
                            <span className="text-slate-700">·</span>
                            <span>
                              4H <b className="text-white">{selectedSignal.mtfRsi.rsi4H}</b>
                              {selectedSignal.mtfRsi.div4H !== 'NONE' && (
                                <span className={selectedSignal.mtfRsi.div4H === 'BULLISH' ? 'text-emerald-400' : 'text-rose-400'}>
                                  {selectedSignal.mtfRsi.div4H === 'BULLISH' ? '↗' : '↘'}
                                </span>
                              )}
                            </span>
                          </div>
                          <span
                            className={`font-semibold whitespace-nowrap ${
                              selectedSignal.mtfRsi.isAlignedClean ? 'text-emerald-400' : 'text-amber-300'
                            }`}
                          >
                            {selectedSignal.mtfRsi.isAlignedClean
                              ? t('فلتر RSI متعدد نظيف', 'MTF RSI Clean')
                              : t('تعارض/تمدد — غير ملاحق', 'MTF Guard Active')}
                          </span>
                        </div>
                      )}

                      {(selectedSignal.invalidationNoteAr || selectedSignal.invalidationNoteEn) && (
                        <div className="text-[11px] text-rose-300/90 bg-rose-950/20 border border-rose-900/40 rounded-lg px-2.5 py-1.5">
                          {lang === 'en'
                            ? selectedSignal.invalidationNoteEn || selectedSignal.invalidationNoteAr
                            : selectedSignal.invalidationNoteAr}
                        </div>
                      )}
                    </div>

                    {/* Real 1H Price & Levels Plot */}
                    <div className="p-4 bg-[#0B101B]">
                      {(() => {
                        const candles = selectedInstrument.candles1H;
                        if (candles.length === 0) return null;
                        const allPrices = [
                          ...candles.flatMap((c) => [c.high, c.low]),
                          selectedSignal.entryPrice,
                          selectedSignal.stopLoss,
                          selectedSignal.tp1,
                          selectedSignal.tp2,
                        ];
                        const minP = Math.min(...allPrices);
                        const maxP = Math.max(...allPrices);
                        const span = (maxP - minP || 1) * 1.12;
                        const baseMin = minP - (maxP - minP) * 0.06;

                        const W = 340;
                        const H = 168;
                        const plotRight = 264;
                        const toY = (val: number) => H - 10 - ((val - baseMin) / span) * (H - 20);

                        const stepX = plotRight / candles.length;
                        const ema20Points = candles
                          .map(
                            (c, idx) =>
                              `${(idx * stepX + stepX / 2).toFixed(1)},${toY(c.ema20).toFixed(1)}`
                          )
                          .join(' ');
                        const ema50Points = candles
                          .map(
                            (c, idx) =>
                              `${(idx * stepX + stepX / 2).toFixed(1)},${toY(c.ema50).toFixed(1)}`
                          )
                          .join(' ');

                        const levelLines = [
                          {
                            label: 'TP2',
                            price: selectedSignal.tp2,
                            stroke: '#10b981',
                            textFill: '#34d399',
                            dash: '3,3',
                          },
                          {
                            label: 'TP1',
                            price: selectedSignal.tp1,
                            stroke: '#34d399',
                            textFill: '#6ee7b7',
                            dash: '2,3',
                          },
                          {
                            label: 'Entry',
                            price: selectedSignal.entryPrice,
                            stroke: '#fbbf24',
                            textFill: '#fcd34d',
                            dash: '',
                          },
                          {
                            label: 'SL',
                            price: selectedSignal.stopLoss,
                            stroke: '#f43f5e',
                            textFill: '#fda4af',
                            dash: '3,3',
                          },
                        ];

                        return (
                          <div className="space-y-1.5">
                            <div className="flex items-center justify-between text-[11px] text-slate-400">
                              <span>
                                {t('شموع السوق الحقيقية (1H)', 'Live 1H Candles & Execution Levels')}
                              </span>
                              <span dir="ltr" className="font-mono">
                                EMA 20 / 50
                              </span>
                            </div>
                            <svg
                              viewBox={`0 0 ${W} ${H}`}
                              className="w-full h-40 select-none"
                              role="img"
                              aria-label={`${selectedSignal.symbol} 1H levels`}
                            >
                              {levelLines.map((lv) => {
                                const y = toY(lv.price);
                                return (
                                  <g key={lv.label}>
                                    <line
                                      x1={0}
                                      y1={y}
                                      x2={plotRight}
                                      y2={y}
                                      stroke={lv.stroke}
                                      strokeWidth={lv.label === 'Entry' ? 1.3 : 1}
                                      strokeDasharray={lv.dash || undefined}
                                      opacity={0.85}
                                    />
                                    <text
                                      x={W - 2}
                                      y={y + 3.5}
                                      textAnchor="end"
                                      fill={lv.textFill}
                                      fontSize="9"
                                      fontFamily="JetBrains Mono, monospace"
                                    >
                                      {lv.label} {formatPrice(lv.price, selectedSignal.decimals)}
                                    </text>
                                  </g>
                                );
                              })}

                              <polyline
                                fill="none"
                                stroke="#38bdf8"
                                strokeWidth="1.2"
                                opacity="0.75"
                                points={ema20Points}
                              />
                              <polyline
                                fill="none"
                                stroke="#a855f7"
                                strokeWidth="1.1"
                                opacity="0.6"
                                points={ema50Points}
                              />

                              {candles.map((c, idx) => {
                                const cx = idx * stepX + stepX / 2;
                                const isUp = c.close >= c.open;
                                const yHigh = toY(c.high);
                                const yLow = toY(c.low);
                                const yTop = toY(Math.max(c.open, c.close));
                                const yBot = toY(Math.min(c.open, c.close));
                                const bodyH = Math.max(1.5, yBot - yTop);
                                const color = isUp ? '#10b981' : '#f43f5e';
                                return (
                                  <g key={idx}>
                                    <line
                                      x1={cx}
                                      y1={yHigh}
                                      x2={cx}
                                      y2={yLow}
                                      stroke={color}
                                      strokeWidth="1"
                                    />
                                    <rect
                                      x={cx - Math.max(1.5, stepX * 0.3)}
                                      y={yTop}
                                      width={Math.max(3, stepX * 0.6)}
                                      height={bodyH}
                                      fill={color}
                                    />
                                  </g>
                                );
                              })}
                            </svg>
                          </div>
                        );
                      })()}
                    </div>

                    {/* 4-Column Exact Levels Strip */}
                    <div
                      className={`grid grid-cols-4 divide-x ${
                        isRtl ? 'divide-x-reverse' : ''
                      } divide-slate-800/80 text-center`}
                    >
                      <div className="p-2.5">
                        <div className="text-[10px] text-slate-400 mb-0.5">
                          {t('الدخول', 'Entry')}
                        </div>
                        <div
                          dir="ltr"
                          className="text-xs font-mono tabular-nums font-bold text-amber-300"
                        >
                          {formatPrice(selectedSignal.entryPrice, selectedSignal.decimals)}
                        </div>
                      </div>
                      <div className="p-2.5">
                        <div className="text-[10px] text-slate-400 mb-0.5">
                          {t('الوقف SL', 'Stop SL')}
                        </div>
                        <div
                          dir="ltr"
                          className="text-xs font-mono tabular-nums font-bold text-rose-400"
                        >
                          {formatPrice(selectedSignal.stopLoss, selectedSignal.decimals)}
                        </div>
                      </div>
                      <div className="p-2.5">
                        <div className="text-[10px] text-slate-400 mb-0.5">
                          {t('هدف ١', 'TP1')}
                        </div>
                        <div
                          dir="ltr"
                          className="text-xs font-mono tabular-nums font-bold text-emerald-300"
                        >
                          {formatPrice(selectedSignal.tp1, selectedSignal.decimals)}
                        </div>
                      </div>
                      <div className="p-2.5">
                        <div className="text-[10px] text-slate-400 mb-0.5">
                          {t('هدف ٢', 'TP2')}
                        </div>
                        <div
                          dir="ltr"
                          className="text-xs font-mono tabular-nums font-bold text-emerald-400"
                        >
                          {formatPrice(selectedSignal.tp2, selectedSignal.decimals)}
                        </div>
                      </div>
                    </div>

                    {/* Ticket Sizing Preview */}
                    <div className="p-4 space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <button
                          type="button"
                          onClick={onOpenJournal}
                          className="font-bold text-white hover:text-amber-300 transition-colors cursor-pointer"
                          title={t('فتح حاسبة المخاطرة وسجل الصفقات', 'Open Full Risk Calc & Journal')}
                        >
                          {t('حجم العقد والمخاطرة ↗', 'Position Sizing ↗')}
                        </button>
                        <div className="flex items-center gap-1.5">
                          <select
                            value={accountBalance}
                            onChange={(e) => setAccountBalance(Number(e.target.value))}
                            dir="ltr"
                            aria-label={t('رصيد المحفظة', 'Account Equity')}
                            className="bg-[#090D16] border border-slate-800 rounded px-1.5 py-0.5 text-[10px] font-mono text-slate-200 cursor-pointer"
                          >
                            {[1000, 2500, 5000, 10000, 25000, 50000].map((bal) => (
                              <option key={bal} value={bal}>
                                ${bal.toLocaleString('en-US')}
                              </option>
                            ))}
                          </select>
                          <div className="flex items-center gap-0.5 bg-[#090D16] border border-slate-800 rounded p-0.5">
                            {[0.5, 1, 2].map((r) => (
                              <button
                                key={r}
                                type="button"
                                onClick={() => setRiskPercent(r)}
                                dir="ltr"
                                className={`px-1.5 py-0.5 rounded text-[10px] font-mono tabular-nums font-bold cursor-pointer transition-colors ${
                                  riskPercent === r
                                    ? 'bg-amber-500 text-slate-950'
                                    : 'text-slate-400 hover:text-white'
                                }`}
                              >
                                {r}%
                              </button>
                            ))}
                          </div>
                          <span
                            dir="ltr"
                            className="font-mono tabular-nums text-amber-300 font-semibold"
                          >
                            1:{selectedSignal.riskReward}
                          </span>
                        </div>
                      </div>

                      <div className="grid grid-cols-3 gap-2 text-xs">
                        <div className="bg-[#090D16] border border-slate-800/80 rounded-lg p-2">
                          <div className="text-[10px] text-slate-400">
                            {t('حجم العقد', 'Lot Size')}
                          </div>
                          <div
                            dir="ltr"
                            className="font-mono tabular-nums font-bold text-amber-300 text-sm mt-0.5"
                          >
                            {lotCalc.lotSize} Lot
                          </div>
                        </div>
                        <div className="bg-[#090D16] border border-slate-800/80 rounded-lg p-2">
                          <div className="text-[10px] text-slate-400">
                            {t(`المخاطرة (${riskPercent}%)`, `Risk (${riskPercent}%)`)}
                          </div>
                          <div
                            dir="ltr"
                            className="font-mono tabular-nums font-bold text-rose-400 text-sm mt-0.5"
                          >
                            -${lotCalc.riskUsd}
                          </div>
                        </div>
                        <div className="bg-[#090D16] border border-slate-800/80 rounded-lg p-2">
                          <div className="text-[10px] text-slate-400">
                            {t('عائد TP2', 'TP2 Profit')}
                          </div>
                          <div
                            dir="ltr"
                            className="font-mono tabular-nums font-bold text-emerald-400 text-sm mt-0.5"
                          >
                            +${lotCalc.profitTp2Usd}
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Key Intraday Pivot & VWAP Levels */}
                    <div className="p-4 space-y-2">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-bold text-white">
                          {t('المحاور اليومية الحقيقية', 'Live Floor Pivots & VWAP')}
                        </span>
                        <span dir="ltr" className="text-[11px] font-mono tabular-nums text-slate-400">
                          VWAP: {formatPrice(selectedInstrument.vwap, selectedInstrument.decimals)}
                        </span>
                      </div>

                      <div className="grid grid-cols-5 gap-1.5 text-center text-[11px]">
                        {[
                          { label: 'R2', val: selectedInstrument.r2, cls: 'text-rose-400' },
                          { label: 'R1', val: selectedInstrument.r1, cls: 'text-rose-300' },
                          { label: 'Pivot', val: selectedInstrument.pivot, cls: 'text-amber-300' },
                          { label: 'S1', val: selectedInstrument.s1, cls: 'text-emerald-300' },
                          { label: 'S2', val: selectedInstrument.s2, cls: 'text-emerald-400' },
                        ].map((lv) => {
                          const isNearest =
                            Math.abs(selectedInstrument.price - lv.val) <=
                            selectedInstrument.atr14 * 0.25;
                          return (
                            <div
                              key={lv.label}
                              className={`py-1.5 px-1 rounded border ${
                                isNearest
                                  ? 'bg-slate-800 border-amber-500/40'
                                  : 'bg-[#090D16] border-slate-800/80'
                              }`}
                            >
                              <div className="text-[10px] text-slate-400 font-mono">{lv.label}</div>
                              <div
                                dir="ltr"
                                className={`font-mono tabular-nums font-semibold ${lv.cls}`}
                              >
                                {formatPrice(lv.val, selectedInstrument.decimals)}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    {/* Direct Execution Actions */}
                    <div className="p-4 space-y-2.5">
                      <button
                        type="button"
                        onClick={() => handleCopySignal(selectedSignal, true)}
                        className="neon-cta-btn w-full py-2.5 px-4 rounded-lg text-xs font-bold text-slate-950 transition-colors cursor-pointer inline-flex items-center justify-center gap-2"
                      >
                        {copiedId === `${selectedSignal.id}-ticket` ? (
                          <>
                            <Check className="w-4 h-4" />
                            <span>
                              {t(
                                'تم نسخ تذكرة الصفقة مع حجم العقد',
                                'Full Trade Ticket Copied with Lot Size'
                              )}
                            </span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-4 h-4" />
                            <span>
                              {t('نسخ تذكرة الصفقة كاملة', 'Copy Full Execution Ticket')}
                            </span>
                          </>
                        )}
                      </button>

                      {selectedSignal.coreAsset && (
                        <div className="grid grid-cols-3 gap-2 text-xs">
                          <button
                            type="button"
                            disabled={selectedSignal.action === 'WAIT'}
                            onClick={() => handleSaveSignalToJournal(selectedSignal)}
                            className="py-2 px-2.5 rounded-lg bg-[#090D16] hover:bg-slate-800 border border-slate-800 text-slate-200 transition-colors cursor-pointer inline-flex items-center justify-center gap-1.5 whitespace-nowrap disabled:opacity-45 disabled:cursor-not-allowed"
                          >
                            <BookmarkPlus className="w-3.5 h-3.5 text-amber-300" />
                            <span>
                              {selectedSignal.action === 'WAIT'
                                ? t('تريث', 'Wait')
                                : journalSavedId === selectedSignal.id
                                ? t('حُفظت ✓', 'Saved ✓')
                                : t('بالدفتر', 'Journal')}
                            </span>
                          </button>

                          <button
                            type="button"
                            onClick={() => handlePinSignalToMirror(selectedSignal)}
                            className="py-2 px-2.5 rounded-lg bg-[#090D16] hover:bg-slate-800 border border-slate-800 text-slate-200 transition-colors cursor-pointer inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
                          >
                            <Crosshair className="w-3.5 h-3.5 text-emerald-400" />
                            <span>
                              {mirrorSavedId === selectedSignal.id
                                ? t('ثُبت ✓', 'Pinned ✓')
                                : t('مرآة', 'Mirror')}
                            </span>
                          </button>

                          <button
                            type="button"
                            onClick={() =>
                              onOpenFullChart(selectedSignal.coreAsset!, selectedSignal.timeframe)
                            }
                            className="py-2 px-2.5 rounded-lg bg-[#090D16] hover:bg-slate-800 border border-slate-800 text-slate-200 transition-colors cursor-pointer inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
                          >
                            <LineChart className="w-3.5 h-3.5 text-sky-400" />
                            <span>{t('الشارت', 'Chart')}</span>
                          </button>
                        </div>
                      )}
                    </div>
                  </aside>
                )}
              </div>

              {/* Compact Live Impulse Pulse Strip */}
              {liveMarket?.pulseEvents && liveMarket.pulseEvents.length > 0 && (
                <section className="bg-[#0F1623] border border-slate-800/80 rounded-xl p-3.5 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2">
                      <Zap className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                      <h2 className="font-bold text-white">
                        {t(
                          'رادار نبض السوق والانفجارات السعرية اللحظية',
                          'Real-Time Market Impulse & Signal Flip Pulse'
                        )}
                      </h2>
                    </div>
                    <span className="text-[11px] text-slate-400">
                      {t('تحديث لحظي لاختراقات السيولة', 'Live breakout & sweep stream')}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-2.5">
                    {liveMarket.pulseEvents.slice(0, 4).map((ev) => {
                      const isBull = ev.bias === 'BULLISH';
                      const isBear = ev.bias === 'BEARISH';
                      const deltaPos = ev.moveDelta >= 0;
                      const sevStyle =
                        ev.severity === 'SIGNAL_FLIP'
                          ? 'bg-amber-500/15 text-amber-300 border-amber-500/40'
                          : ev.severity === 'BREAKOUT'
                          ? 'bg-cyan-500/15 text-cyan-300 border-cyan-500/40'
                          : ev.severity === 'SWEEP'
                          ? 'bg-purple-500/15 text-purple-300 border-purple-500/40'
                          : isBull
                          ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40'
                          : 'bg-rose-500/15 text-rose-300 border-rose-500/40';
                      const sevLabel =
                        ev.severity === 'SIGNAL_FLIP'
                          ? t('تغيّر إشارة', 'Flip')
                          : ev.severity === 'BREAKOUT'
                          ? t('اختراق', 'Breakout')
                          : ev.severity === 'SWEEP'
                          ? t('سحب سيولة', 'Sweep')
                          : t('نبضة', 'Impulse');

                      return (
                        <button
                          key={ev.id}
                          type="button"
                          onClick={() => {
                            if (ev.coreAsset && ev.coreAsset !== selectedAsset) {
                              onSelectAsset(ev.coreAsset);
                            }
                            const matchSig =
                              allSignals.find(
                                (s) => s.symbol === ev.symbol && s.timeframe === ev.timeframe
                              ) || allSignals.find((s) => s.symbol === ev.symbol);
                            if (matchSig) {
                              setSelectedSignalId(matchSig.id);
                            }
                          }}
                          className="text-start bg-[#090D16] hover:bg-slate-900 border border-slate-800/80 hover:border-slate-700 rounded-lg p-2.5 transition-colors cursor-pointer space-y-1"
                        >
                          <div className="flex items-center justify-between gap-2 text-[11px]">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <span className="font-mono font-bold text-white">{ev.symbol}</span>
                              <span
                                dir="ltr"
                                className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-slate-800 text-slate-300"
                              >
                                {ev.timeframe}
                              </span>
                              <span className={`px-1.5 py-0.5 rounded border text-[10px] font-semibold ${sevStyle}`}>
                                {sevLabel}
                              </span>
                            </div>
                            <span dir="ltr" className="font-mono tabular-nums text-[10px] text-slate-500 shrink-0">
                              {ev.timeDisplay}
                            </span>
                          </div>

                          <div className="flex items-baseline justify-between gap-2">
                            <span
                              className={`text-xs font-semibold truncate ${
                                isBull ? 'text-emerald-300' : isBear ? 'text-rose-300' : 'text-amber-300'
                              }`}
                            >
                              {lang === 'en' ? ev.titleEn : ev.titleAr}
                            </span>
                            <span
                              dir="ltr"
                              className={`font-mono tabular-nums text-[11px] font-bold shrink-0 ${
                                deltaPos ? 'text-emerald-400' : 'text-rose-400'
                              }`}
                            >
                              {deltaPos ? '+' : ''}
                              {ev.movePct.toFixed(2)}%
                            </span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </section>
              )}
            </div>
          )}

          {/* VIEW 2: FULL MULTI-TIMEFRAME MATRIX & CORRELATION LAB */}
          {deskSection === 'MTF_MATRIX' && (
            <div className="space-y-5">
              <section className="bg-[#0F1623] border border-slate-800/80 rounded-xl overflow-hidden">
                <div className="px-4 py-3 border-b border-slate-800/80 flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-sm font-bold text-white">
                    {t(
                      'الأسعار الفورية الحقيقية ومصفوفة الاتجاهات متعددة الفريمات',
                      'Real-Time Market Quotes & Multi-Timeframe Quantitative Matrix'
                    )}
                  </h2>
                  <span className="text-xs text-slate-400">
                    {t(
                      'انقر على أي أصل للتركيز على إشاراته والانتقال للتنفيذ',
                      'Click any instrument row to sync desk signals'
                    )}
                  </span>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-start border-collapse">
                    <thead>
                      <tr className="border-b border-slate-800/90 text-[11px] text-slate-400 bg-[#0B101B]">
                        <th className="py-2.5 px-4 font-medium whitespace-nowrap text-start">
                          {t('الأصل والمصدر', 'Instrument & Feed')}
                        </th>
                        <th className="py-2.5 px-4 font-medium whitespace-nowrap text-end">
                          {t('السعر الفوري (Bid / Ask)', 'Live Spot (Bid / Ask)')}
                        </th>
                        <th className="py-2.5 px-4 font-medium whitespace-nowrap text-start">
                          {t('التغير اليومي ونطاق الجلسة', '24h Change & Session Range')}
                        </th>
                        <th className="py-2.5 px-3 font-medium text-center whitespace-nowrap text-amber-300">
                          5m
                        </th>
                        <th className="py-2.5 px-3 font-medium text-center whitespace-nowrap">15m</th>
                        <th className="py-2.5 px-3 font-medium text-center whitespace-nowrap">1H</th>
                        <th className="py-2.5 px-3 font-medium text-center whitespace-nowrap">4H</th>
                        <th className="py-2.5 px-3 font-medium text-center whitespace-nowrap">1D</th>
                        <th className="py-2.5 px-4 font-medium whitespace-nowrap text-start">
                          {t('النظام · ADX · الاختبار المتدحرج', 'Regime · ADX · Walk-Forward')}
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/70 text-xs">
                      {filteredInstruments.map((inst) => {
                        const isSelectedInst = selectedInstrument?.symbol === inst.symbol;
                        const isPositive = inst.change >= 0;
                        const rangeSpan = Math.max(0.0001, inst.high24h - inst.low24h);
                        const rangePosPct = Math.min(
                          100,
                          Math.max(0, ((inst.price - inst.low24h) / rangeSpan) * 100)
                        );

                        const spMin = Math.min(...inst.sparkline);
                        const spMax = Math.max(...inst.sparkline);
                        const spRange = spMax - spMin || 1;
                        const sparkPoints = inst.sparkline
                          .map((v, idx) => {
                            const x = (idx / Math.max(1, inst.sparkline.length - 1)) * 88;
                            const y = 24 - ((v - spMin) / spRange) * 20;
                            return `${x.toFixed(1)},${y.toFixed(1)}`;
                          })
                          .join(' ');

                        const overallMeta = renderBiasText(inst.overallBias);

                        return (
                          <tr
                            key={inst.symbol}
                            onClick={() => {
                              handleSelectInstrumentFromMatrix(inst);
                              setDeskSection('SIGNALS_DESK');
                            }}
                            className={`transition-colors cursor-pointer ${
                              isSelectedInst ? 'bg-[#162033]' : 'hover:bg-slate-800/35'
                            }`}
                          >
                            <td className="py-3 px-4 whitespace-nowrap">
                              <div className="flex items-baseline gap-2">
                                <span className="font-mono font-bold text-white">{inst.symbol}</span>
                                <span className="text-[11px] text-slate-400">
                                  {lang === 'en'
                                    ? inst.categoryEn || inst.categoryAr
                                    : inst.categoryAr}
                                </span>
                              </div>
                              <div className="text-[11px] text-slate-300">
                                {lang === 'en' ? inst.nameEn || inst.nameAr : inst.nameAr}
                              </div>
                            </td>

                            <td className="py-3 px-4 whitespace-nowrap text-end">
                              <div
                                dir="ltr"
                                className="font-mono tabular-nums font-bold text-sm text-white"
                              >
                                {formatPrice(inst.price, inst.decimals)}
                              </div>
                              <div
                                dir="ltr"
                                className="font-mono tabular-nums text-[10px] text-slate-400"
                              >
                                {formatPrice(inst.bid, inst.decimals)} /{' '}
                                {formatPrice(inst.ask, inst.decimals)}
                              </div>
                            </td>

                            <td className="py-3 px-4 whitespace-nowrap min-w-[205px]">
                              <div className="flex items-center justify-between gap-3 mb-1">
                                <span
                                  dir="ltr"
                                  className={`font-mono tabular-nums text-[11px] font-semibold ${
                                    isPositive ? 'text-emerald-400' : 'text-rose-400'
                                  }`}
                                >
                                  {isPositive ? '+' : ''}
                                  {formatPrice(inst.change, inst.decimals)} ({isPositive ? '+' : ''}
                                  {inst.changePct.toFixed(2)}%)
                                </span>

                                <svg
                                  width="88"
                                  height="24"
                                  viewBox="0 0 88 24"
                                  className="shrink-0 overflow-visible"
                                  aria-hidden="true"
                                >
                                  <polyline
                                    fill="none"
                                    stroke={isPositive ? '#34d399' : '#fb7185'}
                                    strokeWidth="1.6"
                                    points={sparkPoints}
                                  />
                                </svg>
                              </div>

                              <div className="space-y-0.5">
                                <div className="h-1.5 bg-slate-800 rounded-sm relative overflow-hidden">
                                  <div
                                    className="h-full bg-amber-400/80 rounded-sm"
                                    style={{ width: `${rangePosPct.toFixed(0)}%` }}
                                  />
                                </div>
                                <div
                                  dir="ltr"
                                  className="flex justify-between text-[10px] font-mono tabular-nums text-slate-500"
                                >
                                  <span>L: {formatPrice(inst.low24h, inst.decimals)}</span>
                                  <span>H: {formatPrice(inst.high24h, inst.decimals)}</span>
                                </div>
                              </div>
                            </td>

                            {(() => {
                              const cell5 = inst.trend5m || inst.trends['15m'];
                              const meta5 = renderBiasText(cell5.bias);
                              const struct5 =
                                cell5.structureCode === 'نطاق'
                                  ? lang === 'en'
                                    ? 'RANGE'
                                    : 'نطاق'
                                  : cell5.structureCode;
                              return (
                                <td className="py-3 px-3 text-center whitespace-nowrap bg-amber-500/[0.03]">
                                  <div className={`font-semibold ${meta5.colorClass}`}>
                                    {meta5.symbol} {meta5.label}
                                  </div>
                                  <div
                                    dir="ltr"
                                    className="text-[10px] text-slate-400 font-mono tabular-nums"
                                  >
                                    {struct5} · RSI {cell5.momentumValue}
                                  </div>
                                </td>
                              );
                            })()}

                            {MATRIX_TIMEFRAMES.map((tf) => {
                              const cell = inst.trends[tf];
                              const meta = renderBiasText(cell.bias);
                              const structDisplay =
                                cell.structureCode === 'نطاق'
                                  ? lang === 'en'
                                    ? 'RANGE'
                                    : 'نطاق'
                                  : cell.structureCode;
                              return (
                                <td key={tf} className="py-3 px-3 text-center whitespace-nowrap">
                                  <div className={`font-semibold ${meta.colorClass}`}>
                                    {meta.symbol} {meta.label}
                                  </div>
                                  <div
                                    dir="ltr"
                                    className="text-[10px] text-slate-400 font-mono tabular-nums"
                                  >
                                    {structDisplay} · RSI {cell.momentumValue}
                                  </div>
                                </td>
                              );
                            })}

                            <td className="py-3 px-4 whitespace-nowrap">
                              <div className={`font-bold ${overallMeta.colorClass}`}>
                                {overallMeta.symbol}{' '}
                                {lang === 'en'
                                  ? inst.overallLabelEn || inst.overallLabelAr
                                  : inst.overallLabelAr}
                              </div>
                              <div className="flex items-center gap-1.5 text-[10px] text-slate-300 mt-0.5">
                                <span>
                                  {lang === 'en'
                                    ? inst.regimeEn || inst.regimeAr
                                    : inst.regimeAr}
                                </span>
                                {inst.forecast?.walkForward && inst.forecast.walkForward.totalSetups > 0 && (
                                  <span
                                    dir="ltr"
                                    className="px-1.5 py-0.5 rounded bg-slate-800 text-amber-300 font-mono font-semibold"
                                  >
                                    WF {inst.forecast.walkForward.winRatePct}% · PF {inst.forecast.walkForward.profitFactor}
                                  </span>
                                )}
                              </div>
                              <div
                                dir="ltr"
                                className="text-[10px] text-slate-400 font-mono tabular-nums mt-0.5"
                              >
                                ATR {formatPrice(inst.atr14, inst.decimals)}
                                {inst.adx14 !== undefined ? ` · ADX ${inst.adx14}` : ''}
                                {inst.rvol !== undefined ? ` · RVOL ${inst.rvol}×` : ''}
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </section>

              {liveMarket.correlations && (
                <CryptoCorrelationPanel
                  correlations={liveMarket.correlations}
                  instruments={instruments}
                  selectedAsset={selectedAsset}
                  onSelectAsset={onSelectAsset}
                />
              )}
            </div>
          )}

          {/* VIEW 3: FIBONACCI, VOLUME CLUSTERS, ORDER BLOCKS & STOP-HUNT MAP */}
          {deskSection === 'LIQUIDITY_MAP' && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2">
                  <span className="text-slate-400 font-medium">
                    {t('الأصل النشط:', 'Active Asset:')}
                  </span>
                  {CORE_ASSETS.map((a) => (
                    <button
                      key={a}
                      type="button"
                      onClick={() => onSelectAsset(a)}
                      className={`px-2.5 py-1 rounded-md font-mono font-bold cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
                        selectedAsset === a
                          ? 'bg-amber-500 text-slate-950'
                          : 'bg-[#0F1623] text-slate-300 border border-slate-800 hover:text-white'
                      }`}
                    >
                      {a}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => onOpenFullChart(selectedAsset)}
                  className="px-3 py-1 rounded-md bg-[#0F1623] hover:bg-slate-800 border border-slate-800 text-amber-300 font-semibold cursor-pointer inline-flex items-center gap-1.5"
                >
                  <LineChart className="w-3.5 h-3.5" />
                  <span>{t('معاينة الطبقات على الشارت الحي', 'Open Overlays on Live Chart')}</span>
                </button>
              </div>
              <LiquidityStructureDeck
                structureMap={hubStructureMap}
                isLoading={isLoadingStructureMap}
                onSelectTimeframe={setStructureTf}
              />
            </div>
          )}
        </>
      )}
    </div>
  );
};
