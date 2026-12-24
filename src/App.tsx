import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { BellRing, Globe, X, RotateCcw, LineChart } from 'lucide-react';
import {
  AppTabType,
  AssetType,
  Candle,
  JournalActivityEntry,
  LiveMacroResponse,
  LiveMarketResponse,
  MirrorDrawingLine,
  PriceAlertItem,
  SevenLayersState,
  SignalSymbol,
  TimeframeType,
  TradeOutcomeStatus,
  TradeSetup,
  TriggeredPriceAlertBanner,
} from './types/market';
import { ASSETS_DATA, syncLiveAssetsData } from './data/marketData';
import { fetchLiveMarketSnapshot } from './data/signalsEngine';
import { fetchLiveMacroSnapshot } from './data/newsData';
import { playPriceAlertChime, primeAlertAudio } from './utils/alertSound';
import { useLanguage } from './i18n/LanguageContext';
import { Navbar } from './components/Navbar';
import { VolatilityRiskBanner } from './components/VolatilityRiskBanner';
import { CurrencyLiquidityRadar } from './components/CurrencyLiquidityRadar';
import { SignalsHub } from './components/SignalsHub';
import { MarketChart } from './components/MarketChart';
import { ForecastPanel } from './components/ForecastPanel';
import { EconomicNewsPanel } from './components/EconomicNewsPanel';
import { PriceAlertsPanel } from './components/PriceAlertsPanel';
import { PositionSizeCalculator } from './components/PositionSizeCalculator';
import { FourMirrorsAndSevenLayers } from './components/FourMirrorsAndSevenLayers';
import { SaraAuditModal } from './components/SaraAuditModal';
import { TradingJournal } from './components/TradingJournal';
import { DeveloperSignatureCard } from './components/DeveloperSignatureCard';

export default function App() {
  const { lang, setLang, t } = useLanguage();

  const [activeTab, setActiveTab] = useState<AppTabType>('signals');
  const [selectedAsset, setSelectedAsset] = useState<AssetType>('XAUUSD');
  const [forecastSymbol, setForecastSymbol] = useState<SignalSymbol>('XAUUSD');
  const [requestedTimeframe, setRequestedTimeframe] = useState<{ tf: TimeframeType; seq: number } | null>(null);

  const [accountBalance, setAccountBalance] = useState<number>(() => {
    try {
      const saved = localStorage.getItem('market_mirror_risk_profile_v1');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (typeof parsed.accountBalance === 'number' && parsed.accountBalance >= 100) {
          return parsed.accountBalance;
        }
      }
    } catch {
      // ignore
    }
    return 5000;
  });
  const [riskPercent, setRiskPercent] = useState<number>(() => {
    try {
      const saved = localStorage.getItem('market_mirror_risk_profile_v1');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (typeof parsed.riskPercent === 'number' && parsed.riskPercent >= 0.1) {
          return parsed.riskPercent;
        }
      }
    } catch {
      // ignore
    }
    return 1;
  });

  useEffect(() => {
    try {
      localStorage.setItem(
        'market_mirror_risk_profile_v1',
        JSON.stringify({ accountBalance, riskPercent })
      );
    } catch {
      // ignore
    }
  }, [accountBalance, riskPercent]);

  const [liveMarket, setLiveMarket] = useState<LiveMarketResponse | null>(null);
  const [isLoadingLive, setIsLoadingLive] = useState<boolean>(true);
  const [liveError, setLiveError] = useState<string | null>(null);
  const [liveMacro, setLiveMacro] = useState<LiveMacroResponse | null>(null);
  const [isRefreshingMacro, setIsRefreshingMacro] = useState<boolean>(false);
  const [autoRefresh, setAutoRefresh] = useState<boolean>(true);
  const [isAuditModalOpen, setIsAuditModalOpen] = useState<boolean>(false);
  const hasMarketSnapshotRef = useRef<boolean>(false);
  const hasMacroSnapshotRef = useRef<boolean>(false);
  const [currentTradeLayers, setCurrentTradeLayers] = useState<SevenLayersState | undefined>(undefined);
  const [currentTradePreset, setCurrentTradePreset] = useState<
    | {
        direction: 'BUY' | 'SELL';
        timeframe: TimeframeType;
        entryPrice: number;
        stopLoss: number;
        takeProfit: number;
        notes: string;
      }
    | undefined
  >(undefined);

  useEffect(() => {
    setForecastSymbol(selectedAsset);
  }, [selectedAsset]);

  // Live Price Alerts States
  const [priceAlerts, setPriceAlerts] = useState<PriceAlertItem[]>(() => {
    try {
      const saved = localStorage.getItem('market_mirror_price_alerts_v1');
      if (saved) return JSON.parse(saved);
    } catch {
      // ignore storage errors
    }
    return [];
  });

  const [globalSoundEnabled, setGlobalSoundEnabled] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('market_mirror_alert_sound_v1');
      return saved !== '0';
    } catch {
      return true;
    }
  });

  const [triggeredBanners, setTriggeredBanners] = useState<TriggeredPriceAlertBanner[]>([]);

  useEffect(() => {
    try {
      localStorage.setItem('market_mirror_price_alerts_v1', JSON.stringify(priceAlerts));
    } catch {
      // ignore
    }
  }, [priceAlerts]);

  useEffect(() => {
    try {
      localStorage.setItem('market_mirror_alert_sound_v1', globalSoundEnabled ? '1' : '0');
    } catch {
      // ignore
    }
  }, [globalSoundEnabled]);

  const [mirrorLines, setMirrorLines] = useState<MirrorDrawingLine[]>(() => {
    const saved = localStorage.getItem('market_mirror_lines_live_v3');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && localStorage.getItem('market_mirror_lines_customized_v3')) {
          return parsed;
        }
      } catch (e) {
        console.error('Failed to parse mirror lines', e);
      }
    }
    // Seeded dynamically from the first real live snapshot in applyLiveMarketData (no hardcoded static prices)
    return [];
  });

  const [activityLogs, setActivityLogs] = useState<JournalActivityEntry[]>(() => {
    try {
      const saved = localStorage.getItem('market_mirror_activity_log_v1');
      if (saved) return JSON.parse(saved);
    } catch {
      // ignore
    }
    return [];
  });

  useEffect(() => {
    try {
      localStorage.setItem('market_mirror_activity_log_v1', JSON.stringify(activityLogs));
    } catch {
      // ignore
    }
  }, [activityLogs]);

  useEffect(() => {
    localStorage.setItem('market_mirror_lines_live_v3', JSON.stringify(mirrorLines));
  }, [mirrorLines]);

  const applyLiveMarketData = useCallback((data: LiveMarketResponse) => {
    syncLiveAssetsData(data.instruments);
    hasMarketSnapshotRef.current = true;
    setLiveMarket(data);
    setLiveError(null);

    if (Array.isArray(data.pulseEvents) && data.pulseEvents.length > 0) {
      setActivityLogs((prev) => {
        const existingIds = new Set(prev.map((p) => p.id));
        const incoming: JournalActivityEntry[] = [];
        for (const pe of data.pulseEvents || []) {
          if (existingIds.has(pe.id)) continue;
          incoming.push({
            id: pe.id,
            timestampIso: pe.timestampIso,
            timeDisplay: pe.timeDisplay,
            kind: pe.severity,
            symbol: pe.symbol,
            timeframe: pe.timeframe,
            bias: pe.bias,
            price: pe.price,
            decimals: pe.decimals,
            titleAr: pe.titleAr,
            titleEn: pe.titleEn,
            detailAr: pe.detailAr,
            detailEn: pe.detailEn,
          });
        }
        if (incoming.length === 0) return prev;
        return [...incoming, ...prev].slice(0, 150);
      });
    }

    const xau = data.instruments.find((i) => i.symbol === 'XAUUSD');
    const oil = data.instruments.find((i) => i.symbol === 'USOIL');
    const btc = data.instruments.find((i) => i.symbol === 'BTCUSD');
    const eth = data.instruments.find((i) => i.symbol === 'ETHUSD');

    if (!localStorage.getItem('market_mirror_price_alerts_seeded_v2') && xau && oil) {
      localStorage.setItem('market_mirror_price_alerts_seeded_v2', '1');
      setPriceAlerts((prev) => {
        if (prev.length > 0) return prev;
        const defaults: PriceAlertItem[] = [
          {
            id: 'default-alert-xau-r1',
            asset: 'XAUUSD',
            condition: 'ABOVE',
            targetPrice: Number(Math.max(xau.price + 6, xau.r1).toFixed(2)),
            createdAtPrice: xau.price,
            note: 'مقاومة R1 اليومية للذهب / Daily R1 Breakout',
            soundEnabled: true,
            visualEnabled: true,
            isActive: true,
            createdAtIso: new Date().toISOString(),
          },
          {
            id: 'default-alert-oil-s1',
            asset: 'USOIL',
            condition: 'BELOW',
            targetPrice: Number(Math.min(oil.price - 0.65, oil.s1).toFixed(2)),
            createdAtPrice: oil.price,
            note: 'اختبار دعم S1 للبترول / WTI S1 Support Test',
            soundEnabled: true,
            visualEnabled: true,
            isActive: true,
            createdAtIso: new Date().toISOString(),
          },
        ];
        if (btc) {
          defaults.push({
            id: 'default-alert-btc-r1',
            asset: 'BTCUSD',
            condition: 'ABOVE',
            targetPrice: Number(Math.max(btc.price + 450, btc.r1).toFixed(2)),
            createdAtPrice: btc.price,
            note: 'مقاومة R1 اليومية للبيتكوين / Bitcoin R1 Breakout',
            soundEnabled: true,
            visualEnabled: true,
            isActive: true,
            createdAtIso: new Date().toISOString(),
          });
        }
        return defaults;
      });
    }

    if (!localStorage.getItem('market_mirror_lines_customized_v3') && xau && oil) {
      const nextLines: MirrorDrawingLine[] = [
        {
          id: 'mirror-gold-res',
          asset: 'XAUUSD',
          type: 'HORIZONTAL',
          price: xau.r1,
          label: 'مقاومة R1 اليومية للذهب الفوري',
          labelEn: 'Live Daily R1 Resistance (XAUUSD)',
          color: '#ef4444',
          notes: `محسوبة من إغلاق وقمة السوق الفعلي (${xau.r1})`,
          notesEn: `Computed from real market High/Low/Close (${xau.r1})`,
          isActive: true,
        },
        {
          id: 'mirror-gold-liq',
          asset: 'XAUUSD',
          type: 'LIQUIDITY_ZONE',
          price: Number((xau.price + xau.atr14 * 0.15).toFixed(2)),
          priceEnd: Number((xau.price - xau.atr14 * 0.15).toFixed(2)),
          label: 'منطقة سيولة المحور الفوري (XAUUSD)',
          labelEn: 'Live Equilibrium Liquidity Zone (XAUUSD)',
          color: '#eab308',
          notes: 'نطاق تفاعل السعر اللحظي على الذهب',
          notesEn: 'Active spot Gold reaction zone',
          isActive: true,
        },
        {
          id: 'mirror-oil-res',
          asset: 'USOIL',
          type: 'HORIZONTAL',
          price: oil.r1,
          label: 'مقاومة R1 اليومية لخام غرب تكساس',
          labelEn: 'Live Daily R1 Resistance (USOIL)',
          color: '#ef4444',
          notes: `محسوبة من بيانات جلسة NYMEX (${oil.r1})`,
          notesEn: `Computed from NYMEX session data (${oil.r1})`,
          isActive: true,
        },
        {
          id: 'mirror-oil-liq',
          asset: 'USOIL',
          type: 'LIQUIDITY_ZONE',
          price: Number((oil.price + oil.atr14 * 0.15).toFixed(2)),
          priceEnd: Number((oil.price - oil.atr14 * 0.15).toFixed(2)),
          label: 'منطقة سيولة المحور الفوري (USOIL)',
          labelEn: 'Live Equilibrium Liquidity Zone (USOIL)',
          color: '#eab308',
          notes: 'نطاق تفاعل السعر اللحظي لخام WTI',
          notesEn: 'Active WTI Crude reaction zone',
          isActive: true,
        },
      ];
      if (btc) {
        nextLines.push(
          {
            id: 'mirror-btc-res',
            asset: 'BTCUSD',
            type: 'HORIZONTAL',
            price: btc.r1,
            label: 'مقاومة R1 اليومية للبيتكوين',
            labelEn: 'Live Daily R1 Resistance (BTCUSD)',
            color: '#ef4444',
            notes: `محسوبة من التداول المستمر 24/7 (${btc.r1})`,
            notesEn: `Computed from 24/7 Spot BTC feed (${btc.r1})`,
            isActive: true,
          },
          {
            id: 'mirror-btc-liq',
            asset: 'BTCUSD',
            type: 'LIQUIDITY_ZONE',
            price: Number((btc.price + btc.atr14 * 0.25).toFixed(2)),
            priceEnd: Number((btc.price - btc.atr14 * 0.25).toFixed(2)),
            label: 'نطاق توازن الفوليوم والسيولة (BTCUSD)',
            labelEn: 'Live Equilibrium Liquidity Zone (BTCUSD)',
            color: '#f97316',
            notes: 'منطقة تفاعل السعر اللحظي للبيتكوين',
            notesEn: 'Active Bitcoin spot reaction cluster',
            isActive: true,
          }
        );
      }
      if (eth) {
        nextLines.push(
          {
            id: 'mirror-eth-res',
            asset: 'ETHUSD',
            type: 'HORIZONTAL',
            price: eth.r1,
            label: 'مقاومة R1 اليومية للإيثيريوم',
            labelEn: 'Live Daily R1 Resistance (ETHUSD)',
            color: '#ef4444',
            notes: `محسوبة من التداول المستمر 24/7 (${eth.r1})`,
            notesEn: `Computed from 24/7 Spot ETH feed (${eth.r1})`,
            isActive: true,
          },
          {
            id: 'mirror-eth-liq',
            asset: 'ETHUSD',
            type: 'LIQUIDITY_ZONE',
            price: Number((eth.price + eth.atr14 * 0.25).toFixed(2)),
            priceEnd: Number((eth.price - eth.atr14 * 0.25).toFixed(2)),
            label: 'نطاق توازن الفوليوم والسيولة (ETHUSD)',
            labelEn: 'Live Equilibrium Liquidity Zone (ETHUSD)',
            color: '#818cf8',
            notes: 'منطقة تفاعل السعر اللحظي للإيثيريوم',
            notesEn: 'Active Ethereum spot reaction cluster',
            isActive: true,
          }
        );
      }
      setMirrorLines(nextLines);
    }
  }, []);

  const loadLiveMarket = useCallback(async (force = false) => {
    const showSpinner = force || !hasMarketSnapshotRef.current;
    try {
      if (showSpinner) setIsLoadingLive(true);
      const data = await fetchLiveMarketSnapshot(force);
      applyLiveMarketData(data);
    } catch (err) {
      setLiveError((err as Error).message || 'Connection error');
    } finally {
      if (showSpinner) setIsLoadingLive(false);
    }
  }, [applyLiveMarketData]);

  const loadLiveMacro = useCallback(async (force = false) => {
    const showSpinner = force || !hasMacroSnapshotRef.current;
    try {
      if (showSpinner) setIsRefreshingMacro(true);
      const macroData = await fetchLiveMacroSnapshot(force);
      hasMacroSnapshotRef.current = true;
      setLiveMacro(macroData);
    } catch (err) {
      console.warn('Macro feed refresh warning:', err);
    } finally {
      if (showSpinner) setIsRefreshingMacro(false);
    }
  }, []);

  useEffect(() => {
    loadLiveMarket(false);
    loadLiveMacro(false);
  }, [loadLiveMarket, loadLiveMacro]);

  useEffect(() => {
    if (!autoRefresh) return;

    let es: EventSource | null = null;
    let lastStreamPushAt = Date.now();

    const connectStream = () => {
      if (es || document.hidden) return;
      try {
        es = new EventSource('/api/live-stream');
        es.onmessage = (event) => {
          try {
            const parsed = JSON.parse(event.data) as LiveMarketResponse;
            if (parsed && Array.isArray(parsed.instruments)) {
              lastStreamPushAt = Date.now();
              applyLiveMarketData(parsed);
            }
          } catch {
            // Ignore malformed keepalive or partial chunk
          }
        };
        es.onerror = () => {};
      } catch {
        es = null;
      }
    };

    const closeStream = () => {
      if (es) {
        es.close();
        es = null;
      }
    };

    connectStream();

    const fallbackInterval = setInterval(() => {
      if (!document.hidden && Date.now() - lastStreamPushAt > 7500) {
        loadLiveMarket(false);
      }
    }, 8000);

    const macroInterval = setInterval(() => {
      if (!document.hidden) {
        loadLiveMacro(false);
      }
    }, 30000);

    const onVisibilityChange = () => {
      if (document.hidden) {
        closeStream();
      } else {
        connectStream();
        loadLiveMarket(false);
      }
    };

    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      closeStream();
      clearInterval(fallbackInterval);
      clearInterval(macroInterval);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [autoRefresh, applyLiveMarketData, loadLiveMarket, loadLiveMacro]);

  // Real-time evaluation of user Price Alerts against live Gold, Oil, Bitcoin & Ethereum prices
  useEffect(() => {
    if (!liveMarket || priceAlerts.length === 0) return;

    const priceByAsset = new Map<string, number>(
      liveMarket.instruments.map((i) => [i.symbol, i.price])
    );

    const newlyTriggered: { alert: PriceAlertItem; hitPrice: number }[] = [];

    for (const item of priceAlerts) {
      if (!item.isActive || item.triggeredAtIso) continue;
      const livePrice = priceByAsset.get(item.asset);
      if (livePrice === undefined) continue;

      const hit =
        (item.condition === 'ABOVE' && livePrice >= item.targetPrice) ||
        (item.condition === 'BELOW' && livePrice <= item.targetPrice);

      if (hit) {
        newlyTriggered.push({ alert: item, hitPrice: livePrice });
      }
    }

    if (newlyTriggered.length === 0) return;

    const nowIso = new Date().toISOString();
    const clockDisplay = new Date().toLocaleTimeString('en-GB', { hour12: false });
    const hitIds = new Set(newlyTriggered.map((x) => x.alert.id));

    setPriceAlerts((prev) =>
      prev.map((a) => {
        const match = newlyTriggered.find((x) => x.alert.id === a.id);
        if (!match || !hitIds.has(a.id)) return a;
        return {
          ...a,
          triggeredAtIso: nowIso,
          triggeredPrice: match.hitPrice,
        };
      })
    );

    const shouldPlaySound =
      globalSoundEnabled && newlyTriggered.some((x) => x.alert.soundEnabled);
    let soundPlayed = false;
    if (shouldPlaySound) {
      soundPlayed = playPriceAlertChime(newlyTriggered[0].alert.condition);
    }

    const newBanners: TriggeredPriceAlertBanner[] = newlyTriggered
      .filter((x) => x.alert.visualEnabled)
      .map((x) => ({
        id: `banner-${x.alert.id}-${Date.now()}`,
        alertId: x.alert.id,
        asset: x.alert.asset,
        condition: x.alert.condition,
        targetPrice: x.alert.targetPrice,
        triggeredPrice: x.hitPrice,
        note: x.alert.note,
        soundPlayed: soundPlayed && x.alert.soundEnabled,
        triggeredAtDisplay: clockDisplay,
      }));

    if (newBanners.length > 0) {
      setTriggeredBanners((prev) => [...newBanners, ...prev].slice(0, 4));
    }

    const alertLogEntries: JournalActivityEntry[] = newlyTriggered.map((x) => {
      const dec = x.alert.asset === 'BTCUSD' ? 0 : 2;
      return {
        id: `alert-log-${x.alert.id}-${Date.now()}`,
        timestampIso: nowIso,
        timeDisplay: clockDisplay,
        kind: 'ALERT_HIT',
        symbol: x.alert.asset,
        timeframe: '1H',
        bias: x.alert.condition === 'ABOVE' ? 'BULLISH' : 'BEARISH',
        price: x.hitPrice,
        decimals: dec,
        titleAr: `تفعيل تنبيه سعري على ${x.alert.asset} (${x.alert.condition === 'ABOVE' ? 'أعلى ≥' : 'أقل ≤'} ${x.alert.targetPrice})`,
        titleEn: `Price Alert Hit on ${x.alert.asset} (${x.alert.condition === 'ABOVE' ? '≥' : '≤'} ${x.alert.targetPrice})`,
        detailAr: x.alert.note,
        detailEn: x.alert.note,
      };
    });
    if (alertLogEntries.length > 0) {
      setActivityLogs((prev) => [...alertLogEntries, ...prev].slice(0, 150));
    }
  }, [liveMarket, priceAlerts, globalSoundEnabled]);

  const handleAddPriceAlert = (item: Omit<PriceAlertItem, 'id' | 'createdAtIso'>) => {
    localStorage.setItem('market_mirror_price_alerts_seeded_v2', '1');
    const created: PriceAlertItem = {
      ...item,
      id: `alert-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      createdAtIso: new Date().toISOString(),
    };
    setPriceAlerts((prev) => [created, ...prev]);
  };

  const handleDeletePriceAlert = (id: string) => {
    localStorage.setItem('market_mirror_price_alerts_seeded_v2', '1');
    setPriceAlerts((prev) => prev.filter((a) => a.id !== id));
    setTriggeredBanners((prev) => prev.filter((b) => b.alertId !== id));
  };

  const handleTogglePriceAlertActive = (id: string) => {
    setPriceAlerts((prev) =>
      prev.map((a) => (a.id === id ? { ...a, isActive: !a.isActive } : a))
    );
  };

  const handleRearmPriceAlert = (id: string, livePrice: number) => {
    setPriceAlerts((prev) =>
      prev.map((a) => {
        if (a.id !== id) return a;
        const step =
          a.asset === 'BTCUSD'
            ? 250
            : a.asset === 'ETHUSD'
            ? 15
            : a.asset === 'XAUUSD'
            ? 3
            : 0.35;
        const nextCondition: 'ABOVE' | 'BELOW' =
          a.targetPrice >= livePrice ? 'ABOVE' : 'BELOW';
        const adjustedTarget =
          Math.abs(a.targetPrice - livePrice) < 0.01
            ? Number((livePrice + (a.condition === 'ABOVE' ? step : -step)).toFixed(2))
            : a.targetPrice;
        return {
          ...a,
          condition: nextCondition,
          targetPrice: adjustedTarget,
          triggeredAtIso: undefined,
          triggeredPrice: undefined,
          isActive: true,
        };
      })
    );
    setTriggeredBanners((prev) => prev.filter((b) => b.alertId !== id));
  };

  const handleTestPriceAlert = (
    asset: AssetType,
    condition: 'ABOVE' | 'BELOW',
    price: number
  ) => {
    primeAlertAudio();
    const soundPlayed = globalSoundEnabled ? playPriceAlertChime(condition) : false;
    const clockDisplay = new Date().toLocaleTimeString('en-GB', { hour12: false });
    const testBanner: TriggeredPriceAlertBanner = {
      id: `test-banner-${Date.now()}`,
      alertId: 'test',
      asset,
      condition,
      targetPrice: price,
      triggeredPrice: price,
      note: t(
        'تنبيه تجريبي للتأكد من جاهزية الصوت والإشعار المرئي الفوري',
        'Live Alert Test — Audio chime & visual banner verified'
      ),
      soundPlayed,
      triggeredAtDisplay: clockDisplay,
    };
    setTriggeredBanners((prev) => [testBanner, ...prev].slice(0, 4));
  };

  const handleSaveMirrorLine = (line: MirrorDrawingLine) => {
    localStorage.setItem('market_mirror_lines_customized_v3', '1');
    setMirrorLines((prev) => [line, ...prev]);
  };

  const handleDeleteMirrorLine = (id: string) => {
    localStorage.setItem('market_mirror_lines_customized_v3', '1');
    setMirrorLines((prev) => prev.filter((l) => l.id !== id));
  };

  const handleToggleMirrorLine = (id: string) => {
    localStorage.setItem('market_mirror_lines_customized_v3', '1');
    setMirrorLines((prev) =>
      prev.map((l) => (l.id === id ? { ...l, isActive: !l.isActive } : l))
    );
  };

  const [trades, setTrades] = useState<TradeSetup[]>(() => {
    const saved = localStorage.getItem('market_mirror_trades_real_v3');
    if (saved) {
      try {
        return JSON.parse(saved);
      } catch (e) {
        console.error('Failed to parse saved trades', e);
      }
    }
    return [];
  });

  useEffect(() => {
    localStorage.setItem('market_mirror_trades_real_v3', JSON.stringify(trades));
  }, [trades]);

  const handleTradeSaved = (trade: TradeSetup) => {
    setTrades((prev) => [trade, ...prev]);
  };

  const handleUpdateTradeStatus = (
    tradeId: string,
    status: TradeOutcomeStatus,
    customExitPrice?: number
  ) => {
    setTrades((prev) =>
      prev.map((tr) => {
        if (tr.id !== tradeId) return tr;
        const riskDist = Math.max(0.0001, Math.abs(tr.entryPrice - tr.stopLoss));
        const isBuy = tr.direction === 'BUY';
        let exitPrice = customExitPrice;
        let realizedR: number | undefined;
        if (status === 'OPEN') {
          return {
            ...tr,
            status: 'OPEN',
            exitPrice: undefined,
            realizedR: undefined,
            closedAtIso: undefined,
          };
        }
        const tp1R = tr.tp1Price
          ? Math.abs(tr.tp1Price - tr.entryPrice) / riskDist
          : Math.max(1.2, Math.min(1.65, tr.riskReward * 0.65));

        if (status === 'TP2_HIT') {
          exitPrice = customExitPrice ?? tr.takeProfit;
          const tp2R = (isBuy ? exitPrice - tr.entryPrice : tr.entryPrice - exitPrice) / riskDist;
          realizedR = customExitPrice !== undefined
            ? Number(tp2R.toFixed(2))
            : Number((0.5 * tp1R + 0.5 * tp2R).toFixed(2));
        } else if (status === 'TP1_BE') {
          exitPrice = customExitPrice ?? tr.entryPrice;
          realizedR = Number((0.5 * tp1R).toFixed(2));
        } else if (status === 'TP1_HIT') {
          exitPrice =
            customExitPrice ??
            tr.tp1Price ??
            Number((tr.entryPrice + (isBuy ? 1 : -1) * riskDist * tp1R).toFixed(2));
          realizedR = Number(
            ((isBuy ? exitPrice - tr.entryPrice : tr.entryPrice - exitPrice) / riskDist).toFixed(2)
          );
        } else if (status === 'STOPPED') {
          exitPrice = customExitPrice ?? tr.stopLoss;
          realizedR =
            customExitPrice !== undefined
              ? Number(((isBuy ? exitPrice - tr.entryPrice : tr.entryPrice - exitPrice) / riskDist).toFixed(2))
              : -1;
        } else {
          exitPrice = customExitPrice ?? tr.entryPrice;
          realizedR =
            customExitPrice !== undefined
              ? Number(((isBuy ? exitPrice - tr.entryPrice : tr.entryPrice - exitPrice) / riskDist).toFixed(2))
              : 0;
        }
        return {
          ...tr,
          status,
          exitPrice,
          realizedR,
          closedAtIso: new Date().toISOString(),
        };
      })
    );
  };

  const handleDeleteTrade = (tradeId: string) => {
    setTrades((prev) => prev.filter((tr) => tr.id !== tradeId));
  };

  const handleClearJournal = () => {
    setTrades([]);
    localStorage.removeItem('market_mirror_trades_real_v3');
  };

  const handleClearActivityLogs = () => {
    setActivityLogs([]);
    localStorage.removeItem('market_mirror_activity_log_v1');
  };

  const handleChartAuditRequest = (candle: Candle) => {
    setCurrentTradeLayers({
      trend: candle.close > candle.ema20,
      trendDetail:
        candle.close > candle.ema20
          ? t('السعر أعلى من EMA (ترند صاعد)', 'Price above EMA20 (Bullish trend)')
          : t('السعر أسفل EMA (ترند هابط)', 'Price below EMA20 (Bearish trend)'),
      momentum: candle.l3GeminiFast < 80 && candle.l3GeminiSlow < 80,
      momentumDetail: `L3 Gemini: ${candle.l3GeminiFast} / ${candle.l3GeminiSlow}`,
      volume: candle.isInstitutionalVolume,
      volumeDetail: candle.isInstitutionalVolume
        ? t('وقود مؤسساتي حقيقي', 'Verified institutional RVOL')
        : t('فوليوم ضعيف', 'Low volume participation'),
      volatility: true,
      volatilityDetail: `ATR(14): ${candle.atr14}`,
      squeeze: candle.inSqueeze,
      squeezeDetail: candle.inSqueeze
        ? t('السوق في حالة انضغاط وتجميع', 'Active TTM Squeeze compression')
        : t('السوق في توسع سعري', 'Volatility expanded'),
      multiTimeframe: true,
      multiTimeframeDetail: t('تأكيد الفريم المتعدد', 'Multi-timeframe aligned'),
      smartMoney: !!candle.structureEvent,
      smartMoneyDetail: candle.structureEvent
        ? `${candle.structureEvent}`
        : t('منطقة سيولة سابقة', 'Prior liquidity zone'),
    });
    setCurrentTradePreset(undefined);
    setIsAuditModalOpen(true);
  };

  const activeAlertsCount = priceAlerts.filter((a) => a.isActive && !a.triggeredAtIso).length;
  const instruments = liveMarket?.instruments ?? [];
  const goldInstrument = instruments.find((i) => i.symbol === 'XAUUSD');
  const oilInstrument = instruments.find((i) => i.symbol === 'USOIL');
  const btcInstrument = instruments.find((i) => i.symbol === 'BTCUSD');
  const ethInstrument = instruments.find((i) => i.symbol === 'ETHUSD');
  const forecastInstrument =
    instruments.find((i) => i.symbol === forecastSymbol) ||
    instruments.find((i) => i.symbol === selectedAsset) ||
    instruments[0];
  const primarySignal =
    liveMarket?.signals.find((s) => s.symbol === selectedAsset) ||
    liveMarket?.signals[0] ||
    null;

  const { highConvictionBreakout, breakoutAssetDirections } = useMemo(() => {
    const dirMap = new Map<AssetType, 'BULLISH' | 'BEARISH' | 'COIL'>();
    const signals = liveMarket?.signals ?? [];
    const preMoves = liveMarket?.preMoveAlerts ?? [];

    const activeBreakouts = signals
      .filter(
        (s) =>
          (s.action === 'BUY' || s.action === 'SELL') &&
          (s.status === 'ACTIVE' || s.status === 'TP1_HIT') &&
          s.confluenceScore >= 5 &&
          !s.isExtended &&
          (s.signalKind === 'BREAKOUT' ||
            s.signalKind === 'SWEEP_REVERSAL' ||
            (s.confidencePct ?? 0) >= 75 ||
            s.triggerTagEn?.includes('BOS') ||
            s.triggerTagEn?.includes('CHoCH'))
      )
      .sort((a, b) => {
        const scoreA =
          (a.signalKind === 'BREAKOUT' ? 25 : a.signalKind === 'SWEEP_REVERSAL' ? 15 : 0) +
          a.confluenceScore * 10 +
          (a.confidencePct ?? 0);
        const scoreB =
          (b.signalKind === 'BREAKOUT' ? 25 : b.signalKind === 'SWEEP_REVERSAL' ? 15 : 0) +
          b.confluenceScore * 10 +
          (b.confidencePct ?? 0);
        return scoreB - scoreA;
      });

    for (const sig of activeBreakouts) {
      if (sig.coreAsset && !dirMap.has(sig.coreAsset)) {
        dirMap.set(sig.coreAsset, sig.action === 'BUY' ? 'BULLISH' : 'BEARISH');
      }
    }

    const highUrgencyCoils = preMoves
      .filter(
        (p) =>
          p.urgencyPct >= 82 &&
          (p.kind === 'SQUEEZE_COIL' ||
            p.kind === 'LIQUIDITY_MAGNET' ||
            p.kind === 'INTERMARKET_LEAD')
      )
      .sort((a, b) => b.urgencyPct - a.urgencyPct);

    for (const coil of highUrgencyCoils) {
      if (coil.coreAsset && !dirMap.has(coil.coreAsset)) {
        dirMap.set(coil.coreAsset, 'COIL');
      }
    }

    const topSig = activeBreakouts[0];
    if (topSig) {
      return {
        breakoutAssetDirections: dirMap,
        highConvictionBreakout: {
          mode: topSig.action === 'BUY' ? ('BULLISH' as const) : ('BEARISH' as const),
          symbol: topSig.symbol,
          coreAsset: topSig.coreAsset,
          timeframe: topSig.timeframe,
          metricText: `${topSig.confluenceScore}/7`,
          labelAr:
            topSig.action === 'BUY'
              ? `اختراق صاعد مؤكد: ${topSig.symbol} (${topSig.timeframe})`
              : `كسر هابط مؤكد: ${topSig.symbol} (${topSig.timeframe})`,
          labelEn:
            topSig.action === 'BUY'
              ? `Breakout Alert: ${topSig.symbol} ${topSig.timeframe} BUY`
              : `Breakout Alert: ${topSig.symbol} ${topSig.timeframe} SELL`,
        },
      };
    }

    const topCoil = highUrgencyCoils[0];
    if (topCoil) {
      return {
        breakoutAssetDirections: dirMap,
        highConvictionBreakout: {
          mode: 'COIL' as const,
          symbol: topCoil.symbol,
          coreAsset: topCoil.coreAsset,
          timeframe: topCoil.timeframe,
          metricText: `${topCoil.urgencyPct}%`,
          labelAr: `رادار ما قبل الانفجار: ${topCoil.symbol} (${topCoil.timeframe})`,
          labelEn: `Pre-Breakout Radar: ${topCoil.symbol} ${topCoil.timeframe}`,
        },
      };
    }

    return {
      breakoutAssetDirections: dirMap,
      highConvictionBreakout: null,
    };
  }, [liveMarket]);

  return (
    <div className="min-h-screen neon-app-canvas bg-slate-950 text-slate-100 flex flex-col font-sans selection:bg-amber-500/20">
      {/* Unified 4-Tab Top Bar */}
      <Navbar
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        selectedAsset={selectedAsset}
        tradesCount={trades.length}
        macroStatus={liveMacro?.tradingWindowStatus}
        onOpenAudit={() => setIsAuditModalOpen(true)}
      />

      {/* Compact Live Market Bar (Quotes, Breakout Radar, Alerts, Language Switcher) */}
      <div className="border-b border-slate-800/75 bg-[#090D16]/90 px-4 md:px-8 py-2">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-2.5 text-xs">
          <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-400">
            <span className="inline-flex items-center gap-1.5 text-emerald-400 font-semibold whitespace-nowrap">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
              {autoRefresh ? t('بث مباشر', 'Live Stream') : t('متوقف', 'Paused')}
            </span>
            <span className="text-slate-700" aria-hidden="true">|</span>
            <span className="hidden lg:inline text-slate-300 truncate max-w-[240px]">
              {lang === 'en'
                ? liveMarket?.activeSessionEn || 'Gold, Oil, Bitcoin & Ethereum Desk'
                : liveMarket?.activeSessionAr || 'الذهب، البترول، البيتكوين والإيثيريوم'}
            </span>

            {highConvictionBreakout && (
              <button
                type="button"
                onClick={() => {
                  if (highConvictionBreakout.coreAsset) {
                    setSelectedAsset(highConvictionBreakout.coreAsset);
                  }
                  setActiveTab('signals');
                }}
                className={`px-2.5 py-1 rounded-lg border transition-colors cursor-pointer inline-flex items-center gap-2 whitespace-nowrap shrink-0 ${
                  highConvictionBreakout.mode === 'BULLISH'
                    ? 'bg-emerald-500/10 border-emerald-500/35 text-emerald-300 hover:bg-emerald-500/15'
                    : highConvictionBreakout.mode === 'BEARISH'
                    ? 'bg-rose-500/10 border-rose-500/35 text-rose-300 hover:bg-rose-500/15'
                    : 'bg-amber-500/10 border-amber-500/35 text-amber-300 hover:bg-amber-500/15'
                }`}
                title={t(
                  'انقر لعرض إشارة الاختراق عالية الثقة في مركز الإشارات',
                  'Inspect high-conviction breakout signal in Signals Hub'
                )}
              >
                <span className="relative flex h-2.5 w-2.5 items-center justify-center shrink-0" aria-hidden="true">
                  <span
                    className={`radar-pulse-ring absolute inset-0 rounded-full ${
                      highConvictionBreakout.mode === 'BULLISH'
                        ? 'bg-emerald-400'
                        : highConvictionBreakout.mode === 'BEARISH'
                        ? 'bg-rose-400'
                        : 'bg-amber-400'
                    }`}
                  />
                  <span
                    className={`radar-pulse-ring-delay absolute inset-0 rounded-full ${
                      highConvictionBreakout.mode === 'BULLISH'
                        ? 'bg-emerald-400'
                        : highConvictionBreakout.mode === 'BEARISH'
                        ? 'bg-rose-400'
                        : 'bg-amber-400'
                    }`}
                  />
                  <span
                    className={`relative h-1.5 w-1.5 rounded-full ${
                      highConvictionBreakout.mode === 'BULLISH'
                        ? 'bg-emerald-400'
                        : highConvictionBreakout.mode === 'BEARISH'
                        ? 'bg-rose-400'
                        : 'bg-amber-400'
                    }`}
                  />
                </span>
                <span className="font-bold">
                  {lang === 'en' ? highConvictionBreakout.labelEn : highConvictionBreakout.labelAr}
                </span>
                <span dir="ltr" className="font-mono tabular-nums text-[10px] opacity-90">
                  {highConvictionBreakout.metricText}
                </span>
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 ms-auto">
            {/* Quick Alerts Indicator Button */}
            <button
              type="button"
              onClick={() => {
                primeAlertAudio();
                setActiveTab('risk-news');
              }}
              className="px-2.5 py-1.5 rounded-lg bg-[#0F1623] hover:bg-slate-800 border border-slate-800 text-slate-300 hover:text-amber-300 transition-colors cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
              title={t('التذبذب والأخبار الخطيرة والتنبيهات', 'Volatility, High-Impact News & Price Alerts')}
            >
              <BellRing className="w-3.5 h-3.5 text-amber-400" />
              <span>{t('التنبيهات', 'Alerts')}</span>
              <span dir="ltr" className="font-mono tabular-nums font-bold text-amber-300">
                {activeAlertsCount}
              </span>
            </button>

            {/* 4-Asset Live Price Switcher (Gold, WTI, BTC, ETH) */}
            <div className="flex items-center gap-1 p-0.5 bg-[#0F1623] border border-slate-800 rounded-lg overflow-x-auto max-w-full">
              {[
                {
                  id: 'XAUUSD' as AssetType,
                  label: t('الذهب', 'Gold'),
                  price: goldInstrument?.price,
                  decimals: 2,
                },
                {
                  id: 'USOIL' as AssetType,
                  label: t('البترول', 'WTI'),
                  price: oilInstrument?.price,
                  decimals: 2,
                },
                {
                  id: 'BTCUSD' as AssetType,
                  label: t('بيتكوين', 'BTC'),
                  price: btcInstrument?.price,
                  decimals: 0,
                },
                {
                  id: 'ETHUSD' as AssetType,
                  label: t('إيثيريوم', 'ETH'),
                  price: ethInstrument?.price,
                  decimals: 2,
                },
              ].map((item) => {
                const isSelected = selectedAsset === item.id;
                const breakoutDir = breakoutAssetDirections.get(item.id);
                const fallbackPrice = ASSETS_DATA[item.id].currentPrice;
                const displayPx =
                  typeof item.price === 'number'
                    ? item.price
                    : isLoadingLive
                    ? null
                    : fallbackPrice;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setSelectedAsset(item.id)}
                    className={`px-2.5 py-1 rounded font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 ${
                      isSelected
                        ? 'bg-amber-400 text-slate-950'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {breakoutDir && (
                      <span className="relative flex h-2 w-2 items-center justify-center shrink-0" aria-hidden="true">
                        <span
                          className={`radar-pulse-ring absolute inset-0 rounded-full ${
                            isSelected
                              ? 'bg-slate-950'
                              : breakoutDir === 'BULLISH'
                              ? 'bg-emerald-400'
                              : breakoutDir === 'BEARISH'
                              ? 'bg-rose-400'
                              : 'bg-amber-400'
                          }`}
                        />
                        <span
                          className={`relative h-1.5 w-1.5 rounded-full ${
                            isSelected
                              ? 'bg-slate-950'
                              : breakoutDir === 'BULLISH'
                              ? 'bg-emerald-400'
                              : breakoutDir === 'BEARISH'
                              ? 'bg-rose-400'
                              : 'bg-amber-400'
                          }`}
                        />
                      </span>
                    )}
                    <span>{item.label}</span>
                    <span dir="ltr" className="font-mono tabular-nums">
                      {displayPx !== null
                        ? displayPx.toLocaleString('en-US', {
                            minimumFractionDigits: item.decimals,
                            maximumFractionDigits: item.decimals,
                          })
                        : '—'}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Bilingual Language Switcher (AR | EN) */}
            <div
              className="flex items-center gap-0.5 p-1 bg-slate-950 border border-slate-800 rounded-lg"
              role="group"
              aria-label="Language switcher"
            >
              <Globe className="w-3.5 h-3.5 text-slate-400 mx-1.5 shrink-0" />
              <button
                type="button"
                onClick={() => setLang('ar')}
                className={`px-2 py-1 rounded font-bold transition-colors cursor-pointer ${
                  lang === 'ar'
                    ? 'bg-amber-400 text-slate-950'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                عربي
              </button>
              <button
                type="button"
                onClick={() => setLang('en')}
                className={`px-2 py-1 rounded font-mono font-bold transition-colors cursor-pointer ${
                  lang === 'en'
                    ? 'bg-amber-400 text-slate-950'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                EN
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Global Live Severe Volatility & High-Impact News Risk Guard */}
      <VolatilityRiskBanner
        selectedAsset={selectedAsset}
        liveMarket={liveMarket}
        liveMacro={liveMacro}
        onOpenRiskNews={() => setActiveTab('risk-news')}
      />

      {/* Global Visual Notification Banner for Triggered Live Price Alerts */}
      {triggeredBanners.length > 0 && (
        <div
          className="max-w-7xl w-full mx-auto px-4 md:px-6 lg:px-8 pt-4 space-y-2.5"
          role="alert"
          aria-live="assertive"
        >
          {triggeredBanners.map((banner) => {
            const liveInstPrice =
              liveMarket?.instruments.find((i) => i.symbol === banner.asset)?.price ??
              banner.triggeredPrice;

            return (
              <div
                key={banner.id}
                className="bg-slate-900 border border-amber-400 rounded-xl p-3.5 md:p-4 shadow-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="flex items-start gap-3">
                  <div className="w-9 h-9 rounded-lg bg-amber-400/15 border border-amber-400/40 flex items-center justify-center shrink-0 text-amber-300">
                    <BellRing className="w-4 h-4" />
                  </div>
                  <div className="space-y-0.5 text-xs">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-bold text-amber-300">
                        {t('تنبيه سعري فوري!', 'LIVE PRICE ALERT TRIGGERED!')}
                      </span>
                      <span className="font-mono font-bold text-white">{banner.asset}</span>
                      <span
                        className={`font-semibold ${
                          banner.condition === 'ABOVE' ? 'text-emerald-400' : 'text-rose-400'
                        }`}
                      >
                        {banner.condition === 'ABOVE'
                          ? t('اخترق/وصل لأعلى ≥', 'Reached Above ≥')
                          : t('هبط/وصل لأسفل ≤', 'Reached Below ≤')}
                      </span>
                      <span dir="ltr" className="font-mono tabular-nums font-bold text-white">
                        ${banner.targetPrice.toFixed(2)}
                      </span>
                      <span className="text-slate-500">·</span>
                      <span dir="ltr" className="font-mono tabular-nums text-slate-300">
                        {t('سعر التفعيل:', 'Hit:')} ${banner.triggeredPrice.toFixed(2)} (
                        {banner.triggeredAtDisplay})
                      </span>
                    </div>
                    <div className="text-slate-200 font-medium">{banner.note}</div>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0 self-end sm:self-center text-xs">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedAsset(banner.asset);
                      setActiveTab('terminal');
                    }}
                    className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-white font-semibold cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap"
                  >
                    <LineChart className="w-3.5 h-3.5 text-amber-300" />
                    <span>{t('فتح الشارت', 'Open Chart')}</span>
                  </button>

                  {banner.alertId !== 'test' && (
                    <button
                      type="button"
                      onClick={() => handleRearmPriceAlert(banner.alertId, liveInstPrice)}
                      className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-amber-300 font-semibold cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>{t('إعادة تفعيل', 'Rearm')}</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() =>
                      setTriggeredBanners((prev) => prev.filter((x) => x.id !== banner.id))
                    }
                    className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white cursor-pointer"
                    aria-label={t('إغلاق الإشعار', 'Dismiss alert')}
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Main Content Area — Effortless 4-Tab Quantitative Desk */}
      <main className="flex-1 max-w-7xl w-full mx-auto p-4 md:p-6 lg:p-8">
        <div key={activeTab} className="space-y-6">
          {activeTab === 'signals' && (
            <SignalsHub
              liveMarket={liveMarket}
              isLoadingLive={isLoadingLive}
              liveError={liveError}
              autoRefresh={autoRefresh}
              onToggleAutoRefresh={() => setAutoRefresh((v) => !v)}
              onManualRefresh={() => {
                loadLiveMarket(true);
                loadLiveMacro(true);
              }}
              selectedAsset={selectedAsset}
              onSelectAsset={setSelectedAsset}
              accountBalance={accountBalance}
              riskPercent={riskPercent}
              onChangeAccountBalance={setAccountBalance}
              onChangeRiskPercent={setRiskPercent}
              onRecordTrade={handleTradeSaved}
              onSaveMirrorLine={handleSaveMirrorLine}
              onOpenFullChart={(asset, tf) => {
                setSelectedAsset(asset);
                if (tf) {
                  setRequestedTimeframe((prev) => ({ tf, seq: (prev?.seq ?? 0) + 1 }));
                }
                setActiveTab('terminal');
              }}
              onOpenRiskNews={() => setActiveTab('risk-news')}
              onOpenJournal={() => setActiveTab('journal')}
              activeAlertsCount={activeAlertsCount}
              liveMacro={liveMacro}
            />
          )}

          {activeTab === 'terminal' && (
            <MarketChart
              asset={selectedAsset}
              requestedTimeframe={requestedTimeframe}
              accountBalance={accountBalance}
              riskPercent={riskPercent}
              onChangeAccountBalance={setAccountBalance}
              onChangeRiskPercent={setRiskPercent}
              mirrorLines={mirrorLines}
              liveInstrument={liveMarket?.instruments.find((i) => i.symbol === selectedAsset)}
              liveSignals={liveMarket?.signals}
              preMoveAlerts={liveMarket?.preMoveAlerts}
              liveMacro={liveMacro}
              onSelectAsset={setSelectedAsset}
              onTradeAuditRequest={handleChartAuditRequest}
              onDirectRecordTrade={handleTradeSaved}
            />
          )}

          {activeTab === 'risk-news' && (
            <div className="space-y-6">
              {forecastInstrument && (
                <ForecastPanel
                  instrument={forecastInstrument}
                  allInstruments={instruments}
                  onSelectInstrumentSymbol={setForecastSymbol}
                />
              )}

              <EconomicNewsPanel
                currentAsset={selectedAsset}
                onSelectAsset={setSelectedAsset}
                liveMacro={liveMacro}
                instruments={instruments}
                onRefreshMacro={() => loadLiveMacro(true)}
                isRefreshingMacro={isRefreshingMacro}
              />

              <CurrencyLiquidityRadar liquidityFlows={liveMacro?.liquidityFlows} />

              <PriceAlertsPanel
                alerts={priceAlerts}
                goldInstrument={goldInstrument}
                oilInstrument={oilInstrument}
                instruments={instruments}
                globalSoundEnabled={globalSoundEnabled}
                onToggleGlobalSound={() => setGlobalSoundEnabled((v) => !v)}
                onAddAlert={handleAddPriceAlert}
                onDeleteAlert={handleDeletePriceAlert}
                onToggleAlertActive={handleTogglePriceAlertActive}
                onRearmAlert={handleRearmPriceAlert}
                onTestAlert={handleTestPriceAlert}
              />
            </div>
          )}

          {activeTab === 'journal' && (
            <div className="space-y-8">
              <PositionSizeCalculator
                instruments={instruments}
                selectedSignal={primarySignal}
                accountBalance={accountBalance}
                riskPercent={riskPercent}
                onChangeAccountBalance={setAccountBalance}
                onChangeRiskPercent={setRiskPercent}
              />

              <TradingJournal
                trades={trades}
                instruments={instruments}
                activityLogs={activityLogs}
                accountBalance={accountBalance}
                riskPercent={riskPercent}
                onUpdateTradeStatus={handleUpdateTradeStatus}
                onDeleteTrade={handleDeleteTrade}
                onOpenAudit={() => setIsAuditModalOpen(true)}
                onClearJournal={handleClearJournal}
                onClearActivityLogs={handleClearActivityLogs}
              />

              <FourMirrorsAndSevenLayers
                asset={selectedAsset}
                liveMarket={liveMarket}
                mirrorLines={mirrorLines}
                onSaveMirrorLine={handleSaveMirrorLine}
                onDeleteMirrorLine={handleDeleteMirrorLine}
                onToggleMirrorLine={handleToggleMirrorLine}
                onSendToAudit={(layers) => {
                  setCurrentTradeLayers(layers);
                  setCurrentTradePreset(undefined);
                  setIsAuditModalOpen(true);
                }}
              />
            </div>
          )}
        </div>
      </main>

      {/* Developer Marwan Negm Neon Signature Card (visible across every workspace tab) */}
      <section className="max-w-7xl w-full mx-auto px-4 md:px-6 lg:px-8 pb-8">
        <DeveloperSignatureCard
          variant="full"
          onOpenChart={() => setActiveTab('terminal')}
          onOpenSignals={() => setActiveTab('signals')}
        />
      </section>

      {/* Quantitative Trade Audit Modal */}
      <SaraAuditModal
        isOpen={isAuditModalOpen}
        onClose={() => setIsAuditModalOpen(false)}
        asset={selectedAsset}
        livePrice={instruments.find((i) => i.symbol === selectedAsset)?.price}
        liveAtr={instruments.find((i) => i.symbol === selectedAsset)?.atr14}
        accountBalance={accountBalance}
        riskPercent={riskPercent}
        onChangeAccountBalance={setAccountBalance}
        onChangeRiskPercent={setRiskPercent}
        initialLayers={currentTradeLayers}
        initialTradePreset={currentTradePreset}
        onTradeSaved={handleTradeSaved}
      />

      {/* Clean Institutional Footer */}
      <footer className="border-t border-cyan-500/20 bg-slate-950/90 py-6 px-6 text-xs text-slate-500 text-center space-y-1">
        <p>
          {t(
            'منصة مرآة السوق الكمي · التحليل الهندسي للذهب والبترول والبيتكوين والإيثيريوم + مصفوفة الترابط الإحصائي CBOE & Crypto لحظياً',
            'Market Mirror Quantitative Desk · Institutional Geometric Analysis for Gold, Crude Oil, Bitcoin & Ethereum + Real-Time Cross-Asset Correlation'
          )}
        </p>
      </footer>
    </div>
  );
}
