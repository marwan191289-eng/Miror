import React, { useState, useEffect } from 'react';
import {
  AssetType,
  LiveMarketResponse,
  MirrorDrawingLine,
  SevenLayersState,
} from '../types/market';
import { ASSETS_DATA } from '../data/marketData';
import { useLanguage } from '../i18n/LanguageContext';

interface FourMirrorsAndSevenLayersProps {
  asset: AssetType;
  liveMarket?: LiveMarketResponse | null;
  mirrorLines?: MirrorDrawingLine[];
  onSaveMirrorLine?: (line: MirrorDrawingLine) => void;
  onDeleteMirrorLine?: (id: string) => void;
  onToggleMirrorLine?: (id: string) => void;
  onSendToAudit: (layers: SevenLayersState, score: number) => void;
}

export const FourMirrorsAndSevenLayers: React.FC<FourMirrorsAndSevenLayersProps> = ({
  asset,
  liveMarket,
  mirrorLines = [],
  onSaveMirrorLine,
  onDeleteMirrorLine,
  onToggleMirrorLine,
  onSendToAudit,
}) => {
  const { lang, t } = useLanguage();
  const assetInfo = ASSETS_DATA[asset];

  const lineStep =
    asset === 'BTCUSD' ? 250 : asset === 'ETHUSD' ? 18 : asset === 'XAUUSD' ? 8.0 : 0.8;

  const liveInst = liveMarket?.instruments.find((i) => i.symbol === asset);
  const spotPrice = liveInst?.price ?? assetInfo.currentPrice;
  const spotAtr = liveInst?.atr14 ?? assetInfo.typicalAtr;

  const [lineType, setLineType] = useState<'HORIZONTAL' | 'SLOPED' | 'VERTICAL_TIME' | 'LIQUIDITY_ZONE'>('HORIZONTAL');
  const [linePrice, setLinePrice] = useState<number>(
    Number((spotPrice + lineStep).toFixed(2))
  );
  const [linePriceEnd, setLinePriceEnd] = useState<number>(
    Number((spotPrice + lineStep * 2).toFixed(2))
  );

  React.useEffect(() => {
    const p = liveMarket?.instruments.find((i) => i.symbol === asset)?.price ?? ASSETS_DATA[asset].currentPrice;
    const step =
      asset === 'BTCUSD' ? 250 : asset === 'ETHUSD' ? 18 : asset === 'XAUUSD' ? 8.0 : 0.8;
    setLinePrice(Number((p + step).toFixed(2)));
    setLinePriceEnd(Number((p + step * 2).toFixed(2)));
    // Intentionally only reset on asset switch so live SSE ticks do not wipe user typing
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [asset]);

  const [lineTimeLabel, setLineTimeLabel] = useState<string>('NY Open 13:30 UTC');
  const [lineLabel, setLineLabel] = useState<string>('');
  const [lineColor, setLineColor] = useState<string>('#ef4444');
  const [lineNotes] = useState<string>('Mirror Studio Level');

  const [autoSyncLayers, setAutoSyncLayers] = useState<boolean>(true);
  const [layers, setLayers] = useState<SevenLayersState>({
    trend: true,
    trendDetail: 'EMA 20/50 trend aligned',
    momentum: true,
    momentumDetail: 'L3 Gemini < 80 with positive momentum spread',
    volume: true,
    volumeDetail: 'Institutional RVOL verified',
    volatility: true,
    volatilityDetail: 'Stop-Loss & Take-Profit calibrated via ATR(14)',
    squeeze: false,
    squeezeDetail: 'Active volatility expansion',
    multiTimeframe: true,
    multiTimeframeDetail: 'Multi-timeframe structural alignment',
    smartMoney: true,
    smartMoneyDetail: 'Order Block / FVG + BOS confirmed',
  });

  // Sync 7 layers directly from real live 1H/MTF market telemetry whenever autoSyncLayers is ON
  useEffect(() => {
    if (!autoSyncLayers || !liveInst) return;
    const tf1H = liveInst.trends['1H'];
    const rvol = tf1H.rvol ?? liveInst.rvol ?? 1;
    const adx = tf1H.adx14 ?? liveInst.adx14 ?? 20;
    const mom = tf1H.momentumValue;
    const inSqz = !!tf1H.inSqueeze;
    const struct = tf1H.structureCode;

    setLayers({
      trend: tf1H.bias !== 'NEUTRAL',
      trendDetail: `${lang === 'en' ? tf1H.emaRelationEn || tf1H.emaRelation : tf1H.emaRelation} (ADX: ${adx})`,
      momentum: mom > 22 && mom < 78,
      momentumDetail: `1H RSI/Momentum: ${mom} (${mom > 22 && mom < 78 ? t('نطاق آمن', 'Healthy zone') : t('تشبع', 'Extended')})`,
      volume: rvol >= 0.9 || adx >= 22,
      volumeDetail: `Live RVOL: ${rvol}x · ADX(14): ${adx}`,
      volatility: liveInst.atr14 > 0,
      volatilityDetail: `Live 1H ATR(14): $${liveInst.atr14} · Spread: $${liveInst.spread ?? 0}`,
      squeeze: inSqz || adx >= 25,
      squeezeDetail: inSqz
        ? t('انضغاط TTM Squeeze نشط حالياً', 'Active TTM Squeeze compression')
        : `ADX(14) = ${adx}`,
      multiTimeframe: liveInst.alignedCount >= 3,
      multiTimeframeDetail: `${liveInst.alignedCount}/4 ${t('فريمات متوافقة لحظياً', 'Timeframes aligned live')}`,
      smartMoney: struct !== 'RANGE' && struct !== 'نطاق',
      smartMoneyDetail: `Live 1H Structure: ${struct} · Pivot: ${liveInst.pivot}`,
    });
  }, [autoSyncLayers, liveInst, lang, t]);

  const [requiredScore, setRequiredScore] = useState<number>(6);

  const toggleLayer = (key: keyof SevenLayersState) => {
    setAutoSyncLayers(false);
    setLayers((prev) => ({
      ...prev,
      [key]: !prev[key],
    }));
  };

  const completedLayers = [
    layers.trend,
    layers.momentum,
    layers.volume,
    layers.volatility,
    layers.squeeze,
    layers.multiTimeframe,
    layers.smartMoney,
  ].filter(Boolean).length;

  const isApproved = completedLayers >= requiredScore;
  const assetName =
    asset === 'XAUUSD'
      ? t('الذهب', 'Gold')
      : asset === 'USOIL'
      ? t('البترول', 'WTI Crude')
      : asset === 'BTCUSD'
      ? t('البيتكوين', 'Bitcoin')
      : t('الإيثيريوم', 'Ethereum');

  const mirrorsData = [
    {
      num: 1,
      badgeCls: 'bg-orange-500/15 text-orange-400',
      title: t('المرآة ١: الاتجاه (Trend)', 'Mirror 1: Directional Trend'),
      sub: t('المتوسطات السعرية EMA 20/50', 'EMA 20 & EMA 50 Structure'),
      body: t(
        'يقيس موقع السعر الحالي مقارنة بمتوسطه المتحرك (EMA 20/50) وميل المتوسطات لتحديد الاتجاه المؤسساتي السائد وعدم الدخول عكس التيار.',
        'Evaluates spot price relative to EMA 20/50 and moving-average slope to ensure trades align with dominant institutional flow.'
      ),
      rule: t('قاعدة: التداول دائماً في اتجاه الميل المؤسساتي.', 'Rule: Never fade strong multi-EMA alignment.'),
    },
    {
      num: 2,
      badgeCls: 'bg-yellow-500/15 text-yellow-400',
      title: t('المرآة ٢: الزخم (Momentum)', 'Mirror 2: Institutional Momentum'),
      sub: t('مؤشر L3 Gemini بديل RSI التقليدي', 'L3 Gemini Fast/Slow Oscillator'),
      body: t(
        'يقيس تسارع السيولة المؤسساتية من 0 إلى 100 بدقة أعلى من مؤشر RSI التقليدي لعام 1978، ويمنع الشراء في مناطق التشبع فوق 80.',
        'Tracks institutional money velocity on a 0–100 scale, filtering out late overextended entries above 80 (or shorts below 18).'
      ),
      rule: t('قاعدة: ممنوع الشراء إذا تجاوز الخطان مستوى 80.', 'Rule: Block longs when Fast & Slow exceed 80.'),
    },
    {
      num: 3,
      badgeCls: 'bg-emerald-500/15 text-emerald-400',
      title: t('المرآة ٣: السيولة (Volume)', 'Mirror 3: Relative Volume (RVOL)'),
      sub: t('وقود المؤسسات مقابل سيولة الأفراد', 'Smart Money Fuel vs. Retail Chop'),
      body: t(
        'الحركة السعرية الحقيقية تحتاج وقوداً مؤسساتياً (RVOL ≥ 1.25×). الدخول في سوق تحركه سيولة أفراد ضعيفة يؤدي لصفقات عالقة في التذبذب.',
        'Valid breakouts require institutional volume participation (RVOL ≥ 1.25× 20-bar average) to avoid getting trapped in low-liquidity chop.'
      ),
      rule: t('شرط: وجود سيولة مؤسساتية داعمة للحركة.', 'Rule: Require RVOL expansion on trigger candles.'),
    },
    {
      num: 4,
      badgeCls: 'bg-sky-500/15 text-sky-400',
      title: t('المرآة ٤: التقلب (Volatility)', 'Mirror 4: ATR Volatility'),
      sub: t('مؤشر ATR(14) لحساب الوقف والهدف', 'Dynamic ATR(14) Stop & Target Sizing'),
      body: t(
        'يقيس مدى الحركة الفعلية للشموع عبر مؤشر ATR لتحديد وقف الخسارة والهدف خارج نطاق الضوضاء السعرية والذيول العشوائية.',
        'Quantifies true bar-to-bar range via Wilder’s ATR(14) so Stop-Loss and Take-Profit sit outside normal market noise.'
      ),
      rule: t('قاعدة: لا وقف خسارة عشوائي بدون مضاعف ATR.', 'Rule: Never place arbitrary fixed-pip stops.'),
    },
  ];

  const checklistItems = [
    {
      key: 'trend' as keyof SevenLayersState,
      title: t('الطبقة 1: الاتجاه (Trend — EMA 20/50)', 'Layer 1: Trend Alignment (EMA 20/50)'),
      desc: t(
        'السعر متوافق مع المتوسطات المتحركة EMA 20/50 على فريم التنفيذ.',
        'Price and EMA20/50 slope confirm directional bias on the execution timeframe.'
      ),
      category: t('مرآة 1', 'Mirror 1'),
    },
    {
      key: 'momentum' as keyof SevenLayersState,
      title: t('الطبقة 2: الزخم (Momentum — L3 Gemini)', 'Layer 2: Momentum (L3 Gemini)'),
      desc: t(
        'الخطان الأصفر والأحمر في نطاق آمن (< 80 للشراء) ويدعمان اتجاه الصفقة.',
        'Fast & Slow momentum lines are aligned and clear of overbought/oversold extremes.'
      ),
      category: t('مرآة 2', 'Mirror 2'),
    },
    {
      key: 'volume' as keyof SevenLayersState,
      title: t('الطبقة 3: الوقود المؤسساتي (Institutional RVOL)', 'Layer 3: Institutional Volume (RVOL)'),
      desc: t(
        'حجم التداول مدعوم بسيولة مؤسساتية حقيقية فوق المتوسط العشرين.',
        'Relative volume confirms institutional participation rather than thin retail flow.'
      ),
      category: t('مرآة 3', 'Mirror 3'),
    },
    {
      key: 'volatility' as keyof SevenLayersState,
      title: t('الطبقة 4: التقلب السعري (ATR Volatility)', 'Layer 4: ATR Volatility Calibration'),
      desc: t(
        'وقف الخسارة وجني الأرباح محسوبان ديناميكياً وفق مؤشر ATR(14).',
        'Stop-Loss and Take-Profit distances are calibrated to live ATR(14) volatility.'
      ),
      category: t('مرآة 4', 'Mirror 4'),
    },
    {
      key: 'squeeze' as keyof SevenLayersState,
      title: t('الطبقة 5: ضغط وانفجار السعر (TTM Squeeze)', 'Layer 5: TTM Volatility Squeeze / Release'),
      desc: t(
        'انطلاق السعر بعد مرحلة تجميع وضغط بولينجر داخل قنوات كيلتنر.',
        'Bollinger-inside-Keltner compression coiled or actively releasing into expansion.'
      ),
      category: t('طبقة مكملة', 'Confluence'),
    },
    {
      key: 'multiTimeframe' as keyof SevenLayersState,
      title: t('الطبقة 6: تطابق الفريمات (Multi-Timeframe)', 'Layer 6: Multi-Timeframe Alignment'),
      desc: t(
        'توافق اتجاه الفريم التنفيذي مع الفريمات الأعلى (15m + 1H + 4H).',
        'Execution timeframe aligns with higher-timeframe structure (1H / 4H).'
      ),
      category: t('طبقة مكملة', 'Confluence'),
    },
    {
      key: 'smartMoney' as keyof SevenLayersState,
      title: t('الطبقة 7: هيكل السوق والسيولة (BOS / FVG / OB)', 'Layer 7: Smart Money Structure (BOS / FVG / OB)'),
      desc: t(
        'تأكيد كسر الهيكل BOS أو CHoCH أو ارتداد من فجوة قيمة عادلة FVG / تكتل أوامر مؤسساتي.',
        'Confirmed BOS/CHoCH displacement or rejection from an unmitigated Order Block / FVG zone.'
      ),
      category: t('طبقة مكملة', 'Confluence'),
    },
  ];

  const activeAssetMirrorLines = mirrorLines.filter((l) => l.asset === asset && l.isActive);

  return (
    <div className="space-y-8">
      {/* Introduction Banner */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6">
        <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
          <div>
            <h2 className="text-xl md:text-2xl font-bold text-white mb-2">
              {t(
                'المرايات الأربع · ونظام الطبقات السبع (Seven Layers System)',
                'The 4 Market Mirrors & 7-Layer Quantitative Checklist'
              )}
            </h2>
            <p className="text-sm text-slate-300 max-w-3xl leading-relaxed">
              {t(
                `لا تعتمد على مؤشر منفرد عند تداول ${assetName}. يجمع هذا النظام بين المرايات الأربع الرئيسية (الاتجاه، الزخم، السيولة، التقلب) وثلاث طبقات هيكلية لتكوين شيك ليست دخول صارمة.`,
                `Never rely on a single indicator when trading ${assetName}. Combine the 4 primary Market Mirrors (Trend, Momentum, Volume, Volatility) with 3 structural confluence layers before committing capital.`
              )}
            </p>
          </div>

          <div
            className={`px-5 py-3 rounded-xl border text-center shrink-0 ${
              isApproved
                ? 'bg-emerald-500/15 border-emerald-500 text-emerald-300'
                : 'bg-rose-500/15 border-rose-500 text-rose-300'
            }`}
          >
            <div className="text-xs font-semibold">
              {t('نتيجة الشيك ليست', 'Checklist Score')}
            </div>
            <div dir="ltr" className="text-xl font-black font-mono tabular-nums">
              {completedLayers} / 7
            </div>
            <div className="text-[11px] font-bold mt-0.5">
              {isApproved
                ? t('صفقة مؤهلة للتنفيذ ✓', 'Qualified Setup ✓')
                : t('ممنوع الدخول — غير مكتملة', 'Stand Aside — Incomplete')}
            </div>
          </div>
        </div>
      </div>

      {/* Part 1: The 4 Mirrors */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-lg font-bold text-white">
            {t('المرايات الأربع (المحركات الأساسية للسوق)', 'The 4 Core Market Mirrors')}
          </h3>
          <span className="text-xs text-slate-400">
            {t('رؤية بانورامية 360° للسعر', '360° Quantitative Market Read')}
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          {mirrorsData.map((m) => (
            <div
              key={m.num}
              className="bg-slate-950 border border-slate-800 rounded-xl p-5 space-y-3 flex flex-col justify-between"
            >
              <div className="space-y-2.5">
                <div
                  className={`w-8 h-8 rounded-lg ${m.badgeCls} font-mono font-bold flex items-center justify-center text-sm`}
                >
                  {m.num}
                </div>
                <h4 className="text-base font-bold text-white">{m.title}</h4>
                <div className="text-xs text-amber-300 font-medium">{m.sub}</div>
                <p className="text-xs text-slate-400 leading-relaxed">{m.body}</p>
              </div>
              <div className="text-[11px] text-slate-300 bg-slate-900 p-2.5 rounded-lg border border-slate-800">
                {m.rule}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Part 1.5: Mirror Drawing & Level Studio */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-6 shadow-xl">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 border-b border-slate-800 pb-4">
          <div>
            <h3 className="text-base md:text-lg font-bold text-white">
              {t(
                'مرسم خطوط ومستويات المرايات الأربع (Mirror Lines Studio)',
                'Mirror Lines & Liquidity Zone Drawing Studio'
              )}
            </h3>
            <p className="text-xs text-slate-400 mt-1">
              {t(
                'أضف مستوياتك الأفقية والمائلة ومناطق السيولة لتظهر مباشرة على الشارت الهندسي الحي مع متابعة مسافة الاقتراب',
                'Plot horizontal levels, trendlines, and liquidity zones synchronized directly onto the live Geometric Chart'
              )}
            </p>
          </div>

          <div className="flex items-center gap-2 bg-slate-950 px-3 py-1.5 rounded-xl border border-slate-800 text-xs">
            <span className="text-slate-400">
              {t(`سعر ${assetName} الحي:`, `Live ${assetName}:`)}
            </span>
            <span dir="ltr" className="text-amber-400 font-mono font-bold tabular-nums">
              {spotPrice.toFixed(2)}
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Drawing Tool Panel (5 cols) */}
          <div className="lg:col-span-5 bg-slate-950 border border-slate-800 rounded-xl p-4 md:p-5 space-y-4">
            <span className="text-xs font-bold text-white block">
              {t('1. اختر نوع خط المرآة:', '1. Select Mirror Line Type:')}
            </span>
            <div className="grid grid-cols-2 gap-2 text-xs">
              {[
                {
                  id: 'HORIZONTAL' as const,
                  icon: '──',
                  title: t('خط أفقي', 'Horizontal Level'),
                  sub: t('دعم أو مقاومة', 'Support / Resistance'),
                  color: '#ef4444',
                },
                {
                  id: 'SLOPED' as const,
                  icon: '⟋',
                  title: t('خط مائل (ترند)', 'Trendline'),
                  sub: t('زاوية مسار السعر', 'Directional Slope'),
                  color: '#38bdf8',
                },
                {
                  id: 'LIQUIDITY_ZONE' as const,
                  icon: '▨',
                  title: t('منطقة سيولة', 'Liquidity Zone'),
                  sub: t('أوردر بلوك / FVG', 'Order Block / FVG'),
                  color: '#f59e0b',
                },
                {
                  id: 'VERTICAL_TIME' as const,
                  icon: '│',
                  title: t('خط زمني', 'Session Time'),
                  sub: t('افتتاح جلسة / خبر', 'Session / Catalyst'),
                  color: '#a855f7',
                },
              ].map((lt) => (
                <button
                  key={lt.id}
                  type="button"
                  onClick={() => {
                    setLineType(lt.id);
                    setLineColor(lt.color);
                  }}
                  className={`p-2.5 rounded-xl border text-start transition-all cursor-pointer ${
                    lineType === lt.id
                      ? 'bg-amber-500/20 border-amber-500 text-amber-300 font-bold'
                      : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-white'
                  }`}
                >
                  <div className="font-bold flex items-center gap-1.5">
                    <span>{lt.icon}</span>
                    <span>{lt.title}</span>
                  </div>
                  <div className="text-[10px] text-slate-400 mt-0.5">{lt.sub}</div>
                </button>
              ))}
            </div>

            {/* Price Controls */}
            <div className="space-y-2 text-xs">
              <div className="flex justify-between items-center gap-1 flex-wrap">
                <label className="text-slate-400 font-medium">
                  {t('مستوى السعر المستهدف:', 'Target Price Level:')}
                </label>
                <div className="flex gap-1">
                  <button
                    type="button"
                    onClick={() => setLinePrice(Number(spotPrice.toFixed(2)))}
                    className="px-2 py-0.5 bg-slate-900 border border-slate-800 rounded text-[10px] text-slate-300 hover:text-white cursor-pointer"
                  >
                    {t('السعر الحي', 'Spot')}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setLinePrice(
                        Number((spotPrice + spotAtr).toFixed(2))
                      )
                    }
                    dir="ltr"
                    className="px-2 py-0.5 bg-slate-900 border border-slate-800 rounded text-[10px] font-mono text-rose-300 hover:text-white cursor-pointer"
                  >
                    +1 ATR
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setLinePrice(
                        Number((spotPrice - spotAtr).toFixed(2))
                      )
                    }
                    dir="ltr"
                    className="px-2 py-0.5 bg-slate-900 border border-slate-800 rounded text-[10px] font-mono text-emerald-300 hover:text-white cursor-pointer"
                  >
                    -1 ATR
                  </button>
                </div>
              </div>

              <input
                type="number"
                step="0.01"
                dir="ltr"
                value={linePrice}
                onChange={(e) => setLinePrice(Number(e.target.value))}
                className="w-full bg-slate-900 border border-slate-800 rounded-lg p-2.5 text-white font-mono tabular-nums text-xs"
              />

              {lineType === 'LIQUIDITY_ZONE' && (
                <div className="pt-1 space-y-1">
                  <label className="text-slate-400 block text-[11px]">
                    {t('حد منطقة السيولة الثاني:', 'Zone Upper / Lower Bound:')}
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    dir="ltr"
                    value={linePriceEnd}
                    onChange={(e) => setLinePriceEnd(Number(e.target.value))}
                    className="w-full bg-slate-900 border border-slate-800 rounded-lg p-2.5 text-white font-mono tabular-nums text-xs"
                  />
                </div>
              )}

              {lineType === 'VERTICAL_TIME' && (
                <div className="pt-1 space-y-1">
                  <label className="text-slate-400 block text-[11px]">
                    {t('التوقيت الزمني:', 'Session Time Label:')}
                  </label>
                  <input
                    type="text"
                    value={lineTimeLabel}
                    onChange={(e) => setLineTimeLabel(e.target.value)}
                    className="w-full bg-slate-900 border border-slate-800 rounded-lg p-2 text-white text-xs"
                  />
                </div>
              )}
            </div>

            {/* Label and Color */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <label className="text-slate-400 block mb-1">
                  {t('اسم / وصف الخط:', 'Level Label:')}
                </label>
                <input
                  type="text"
                  value={lineLabel}
                  onChange={(e) => setLineLabel(e.target.value)}
                  placeholder={t('مثال: مقاومة أوردر بلوك 4H', 'e.g., 4H Order Block Resistance')}
                  className="w-full bg-slate-900 border border-slate-800 rounded-lg p-2 text-white text-xs"
                />
              </div>

              <div>
                <label className="text-slate-400 block mb-1">
                  {t('لون الخط:', 'Line Color:')}
                </label>
                <div className="flex gap-2 items-center pt-1">
                  {['#ef4444', '#10b981', '#f59e0b', '#38bdf8', '#a855f7'].map((col) => (
                    <button
                      key={col}
                      type="button"
                      onClick={() => setLineColor(col)}
                      style={{ backgroundColor: col }}
                      className={`w-6 h-6 rounded-md border-2 transition-transform cursor-pointer ${
                        lineColor === col
                          ? 'border-white scale-110'
                          : 'border-transparent opacity-80'
                      }`}
                    />
                  ))}
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                const textLabel =
                  lineLabel.trim() ||
                  (lang === 'en' ? 'Custom Mirror Level' : 'خط مرآة مخصص');
                const newLine: MirrorDrawingLine = {
                  id: `mirror-${Date.now()}`,
                  asset,
                  type: lineType,
                  price: linePrice,
                  priceEnd: lineType === 'LIQUIDITY_ZONE' ? linePriceEnd : undefined,
                  timeLabel: lineType === 'VERTICAL_TIME' ? lineTimeLabel : undefined,
                  label: textLabel,
                  labelEn: textLabel,
                  color: lineColor,
                  notes: lineNotes,
                  notesEn: lineNotes,
                  isActive: true,
                };
                if (onSaveMirrorLine) {
                  onSaveMirrorLine(newLine);
                }
                setLineLabel('');
              }}
              className="w-full py-2.5 rounded-xl font-bold text-xs bg-amber-400 hover:bg-amber-300 text-slate-950 cursor-pointer transition-colors"
            >
              {t('حفظ خط المرآة وتفعيل التنبيه', 'Save Mirror Line & Arm Proximity Alert')}
            </button>
          </div>

          {/* Interactive Visual Canvas & Saved Lines (7 cols) */}
          <div className="lg:col-span-7 space-y-4">
            <div className="bg-slate-950 border border-slate-800 rounded-xl p-4 space-y-3">
              <div className="flex justify-between items-center text-xs">
                <span className="font-bold text-white">
                  {t(
                    'معاينة خطوط المرايات الحية مقارنة بالسعر الحالي:',
                    'Active Mirror Lines vs. Live Spot Price:'
                  )}
                </span>
                <span className="text-[11px] text-slate-400 font-mono">
                  {activeAssetMirrorLines.length} {t('مفعل', 'active')}
                </span>
              </div>

              <div className="space-y-2 bg-slate-900/60 rounded-xl border border-slate-800 p-3 text-xs">
                <div className="flex justify-between items-center px-2.5 py-1.5 rounded bg-amber-500/10 border border-amber-400/40">
                  <span className="text-[11px] text-amber-300 font-bold">
                    {t(`السعر الحي (${assetName}):`, `Live Spot (${assetName}):`)}
                  </span>
                  <span dir="ltr" className="text-amber-400 font-mono font-bold tabular-nums">
                    {spotPrice.toFixed(2)}
                  </span>
                </div>

                {activeAssetMirrorLines.map((line) => {
                  const diff = line.price - spotPrice;
                  const isAbove = diff > 0;
                  const distanceAbs = Math.abs(diff);
                  const isVeryClose = distanceAbs < spotAtr * 0.8;
                  const mLabel = lang === 'en' ? line.labelEn || line.label : line.label;

                  return (
                    <div
                      key={line.id}
                      className={`p-2 rounded-lg border flex items-center justify-between text-[11px] transition-all ${
                        isVeryClose
                          ? 'bg-rose-950/35 border-rose-500/60 text-rose-200'
                          : 'bg-slate-950/80 border-slate-800 text-slate-300'
                      }`}
                    >
                      <div className="flex items-center gap-2 truncate">
                        <span
                          className="w-2.5 h-2.5 rounded-xs shrink-0"
                          style={{ backgroundColor: line.color }}
                        />
                        <span className="font-bold text-white truncate">{mLabel}</span>
                      </div>

                      <div dir="ltr" className="flex items-center gap-3 font-mono tabular-nums shrink-0">
                        <span className="font-bold" style={{ color: line.color }}>
                          {line.price} {line.priceEnd ? `– ${line.priceEnd}` : ''}
                        </span>
                        <span className="text-[10px] text-slate-400">
                          {isAbove ? `+${diff.toFixed(2)}` : `-${distanceAbs.toFixed(2)}`}
                        </span>
                      </div>
                    </div>
                  );
                })}

                {activeAssetMirrorLines.length === 0 && (
                  <div className="text-center py-6 text-slate-500 text-xs">
                    {t(
                      'لا توجد خطوط مرآة مفعلة على هذا الأصل حالياً.',
                      'No active Mirror Lines plotted for this instrument.'
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* Saved Lines Management Table */}
            {mirrorLines.filter((l) => l.asset === asset).length > 0 && (
              <div className="bg-slate-950 border border-slate-800 rounded-xl overflow-hidden text-xs">
                <div className="p-3 bg-slate-900 border-b border-slate-800 flex justify-between items-center">
                  <span className="font-bold text-white">
                    {t('إدارة مستويات المرايات المحفوظة:', 'Saved Mirror Levels:')}
                  </span>
                  <span className="text-[11px] text-emerald-400">
                    {t('متزامنة مع الشارت الحي', 'Synced with Live Chart')}
                  </span>
                </div>
                <div className="divide-y divide-slate-800/80 max-h-48 overflow-y-auto">
                  {mirrorLines
                    .filter((l) => l.asset === asset)
                    .map((line) => (
                      <div
                        key={line.id}
                        className="p-2.5 flex items-center justify-between hover:bg-slate-900/40 transition-colors"
                      >
                        <div className="flex items-center gap-2.5">
                          <span
                            className="w-3 h-1 rounded-xs shrink-0"
                            style={{ backgroundColor: line.color }}
                          />
                          <div>
                            <div className="font-bold text-white">
                              {lang === 'en' ? line.labelEn || line.label : line.label}
                            </div>
                            <div dir="ltr" className="text-[10px] text-slate-500 font-mono tabular-nums text-start">
                              {line.price} {line.priceEnd ? `→ ${line.priceEnd}` : ''}
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-2">
                          {onToggleMirrorLine && (
                            <button
                              type="button"
                              onClick={() => onToggleMirrorLine(line.id)}
                              className={`px-2 py-1 rounded text-[10px] font-bold cursor-pointer transition-colors ${
                                line.isActive
                                  ? 'bg-emerald-950 text-emerald-400 border border-emerald-800'
                                  : 'bg-slate-900 text-slate-500 border border-slate-800'
                              }`}
                            >
                              {line.isActive ? t('مفعل', 'Active') : t('معطل', 'Paused')}
                            </button>
                          )}
                          {onDeleteMirrorLine && (
                            <button
                              type="button"
                              onClick={() => onDeleteMirrorLine(line.id)}
                              className="text-slate-500 hover:text-rose-400 p-1 rounded transition-colors cursor-pointer"
                              title={t('حذف هذا الخط', 'Delete level')}
                            >
                              ✕
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Part 2: The 7 Layers Checklist */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-6">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 border-b border-slate-800 pb-4">
          <div>
            <h3 className="text-lg font-bold text-white">
              {t(
                'شيك ليست الطبقات السبع (Seven Layers Execution Checklist)',
                '7-Layer Institutional Execution Checklist'
              )}
            </h3>
            <p className="text-xs text-slate-400 mt-1">
              {t(
                'لا دخول في أي صفقة قبل استيفاء الحد الأدنى من طبقات التوافق الكمي.',
                'Click each layer to verify alignment before submitting your trade setup for audit.'
              )}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <button
              type="button"
              onClick={() => setAutoSyncLayers((v) => !v)}
              className={`px-3 py-1.5 rounded-lg border font-bold transition-colors cursor-pointer ${
                autoSyncLayers
                  ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                  : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-white'
              }`}
            >
              {autoSyncLayers
                ? t('مزامنة حية مع السوق ✓', 'Live Market Auto-Sync ✓')
                : t('تفعيل المزامنة الحية', 'Enable Live Auto-Sync')}
            </button>

            <span className="text-slate-400 font-medium">
              {t('الحد الأدنى:', 'Threshold:')}
            </span>
            <div className="flex items-center gap-1 bg-slate-950 p-1 rounded-lg border border-slate-800 font-mono">
              {[5, 6, 7].map((num) => (
                <button
                  key={num}
                  type="button"
                  onClick={() => setRequiredScore(num)}
                  dir="ltr"
                  className={`px-2.5 py-1 rounded font-bold cursor-pointer transition-colors ${
                    requiredScore === num
                      ? 'bg-amber-400 text-slate-950'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {num}/7
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="space-y-3">
          {checklistItems.map((item) => {
            const isChecked = !!layers[item.key];
            return (
              <div
                key={item.key}
                onClick={() => toggleLayer(item.key)}
                className={`p-4 rounded-xl border transition-all cursor-pointer flex items-start gap-4 ${
                  isChecked
                    ? 'bg-slate-950 border-amber-500/50'
                    : 'bg-slate-950/60 border-slate-800/80 opacity-65 hover:opacity-100'
                }`}
              >
                <div
                  className={`w-6 h-6 rounded-lg mt-0.5 flex items-center justify-center font-bold text-sm shrink-0 transition-colors ${
                    isChecked
                      ? 'bg-amber-400 text-slate-950'
                      : 'border-2 border-slate-700 text-transparent'
                  }`}
                >
                  ✓
                </div>

                <div className="flex-1 space-y-1">
                  <div className="flex items-center justify-between flex-wrap gap-2">
                    <span className="font-bold text-sm text-white flex items-center gap-2">
                      <span>{item.title}</span>
                      <span className="text-[10px] text-amber-400 bg-amber-950/60 px-2 py-0.5 rounded font-normal">
                        {item.category}
                      </span>
                    </span>
                    <span
                      className={`text-xs font-bold font-mono px-2 py-0.5 rounded ${
                        isChecked
                          ? 'text-emerald-400 bg-emerald-950/60'
                          : 'text-slate-500 bg-slate-900'
                      }`}
                    >
                      {isChecked ? t('مستوفى ✓', 'Confirmed ✓') : t('غير متوفر', 'Missing')}
                    </span>
                  </div>
                  <p className="text-xs text-slate-400">{item.desc}</p>
                </div>
              </div>
            );
          })}
        </div>

        {/* Verdict Box */}
        <div
          className={`p-6 rounded-2xl border transition-all flex flex-col md:flex-row items-center justify-between gap-6 ${
            isApproved
              ? 'bg-emerald-950/40 border-emerald-500/80 text-emerald-100'
              : 'bg-rose-950/40 border-rose-500/80 text-rose-100'
          }`}
        >
          <div className="text-center md:text-start">
            <div className="text-lg md:text-xl font-black">
              {isApproved
                ? t(
                    `السكور: ${completedLayers}/7 · الصفقة مستوفية لشروط النظام!`,
                    `Score: ${completedLayers}/7 · Institutional Setup Qualified!`
                  )
                : t(
                    `السكور: ${completedLayers}/7 والخطة تتطلب ${requiredScore}/7 — لا صفقة الآن!`,
                    `Score: ${completedLayers}/7 (Requires ${requiredScore}/7) — No Trade. Stand Aside!`
                  )}
            </div>
            <p className="text-xs md:text-sm opacity-90 mt-1 max-w-2xl leading-relaxed">
              {isApproved
                ? t(
                    `استوفيت الطبقات المطلوبة على ${assetName}. أرسل التقرير الآن للمدقق الكمي وإدارة المخاطر وتوثيقه في السجل.`,
                    `Confluence threshold met on ${assetName}. Submit your setup to the Quantitative Risk Auditor to verify position sizing and log it.`
                  )
                : t(
                    'التداول بدون اكتمال الشيك ليست يعيدك للتخمين العشوائي. انتظر اكتمال الشروط بصبر.',
                    'Entering with incomplete confluence exposes your equity to low-probability market chop. Wait patiently for alignment.'
                  )}
            </p>
          </div>

          <button
            type="button"
            onClick={() => onSendToAudit(layers, completedLayers)}
            className="px-6 py-3 rounded-xl font-bold text-slate-950 bg-amber-400 hover:bg-amber-300 transition-colors whitespace-nowrap shrink-0 cursor-pointer text-sm"
          >
            {t('تشغيل التدقيق الكمي للصفقة', 'Run Quantitative Setup Audit')}
          </button>
        </div>
      </div>
    </div>
  );
};
