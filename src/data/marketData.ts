import {
  AssetInfo,
  AssetType,
  Candle,
  InstrumentTrendSummary,
  LevelStrengthFactors,
  SupportResistanceZone,
  TimeframeType,
} from '../types/market';

export const ASSETS_DATA: Record<AssetType, AssetInfo> = {
  XAUUSD: {
    symbol: 'XAUUSD',
    nameAr: 'الذهب الفوري مقابل الدولار (XAU/USD)',
    nameEn: 'Spot Gold / US Dollar (XAU/USD)',
    currentPrice: 3625.0,
    change24h: 0.0,
    unit: '$/oz',
    description:
      'الذهب الفوري يتفاعل بدقة مع سيولة جلسات لندن ونيويورك، وعوائد السندات الحقيقية، ومؤشر الدولار، ومناطق تكتل الأوامر والفيبوناتشي.',
    descriptionEn:
      'Spot Gold responds directly to London/New York session liquidity, US real yields, DXY flow, and institutional order-block / Fibonacci levels.',
    keyLevels: {
      resistance: [3665.0, 3650.0, 3638.0],
      support: [3612.0, 3595.0, 3580.0],
    },
    typicalAtr: 15.0,
  },
  USOIL: {
    symbol: 'USOIL',
    nameAr: 'خام غرب تكساس الفوري (WTI Crude)',
    nameEn: 'WTI Crude Oil Spot (USOIL)',
    currentPrice: 71.5,
    change24h: 0.0,
    unit: '$/bbl',
    description:
      'خام غرب تكساس شديد الحساسية لبيانات مخزونات الطاقة الأسبوعية وقرارات الإنتاج ومستويات التذبذب الضمني OVX.',
    descriptionEn:
      'WTI Crude responds sharply to weekly EIA inventory releases, supply balances, and CBOE OVX implied energy volatility.',
    keyLevels: {
      resistance: [74.2, 73.1, 72.3],
      support: [70.6, 69.8, 68.5],
    },
    typicalAtr: 0.95,
  },
  BTCUSD: {
    symbol: 'BTCUSD',
    nameAr: 'البيتكوين مقابل الدولار (BTC/USD)',
    nameEn: 'Bitcoin / US Dollar Spot (BTC/USD)',
    currentPrice: 94500.0,
    change24h: 0.0,
    unit: '$/BTC',
    description:
      'البيتكوين يتداول على مدار 24/7 ويتأثر مباشرة بسيولة الدولار والعوائد الحقيقية وشهية المخاطرة مع تفاعل متغير مع الذهب.',
    descriptionEn:
      'Bitcoin trades continuously 24/7, driven by global USD liquidity, real yields, and risk appetite with dynamic Gold & Tech correlation.',
    keyLevels: {
      resistance: [96800, 95600, 95100],
      support: [93400, 92200, 90800],
    },
    typicalAtr: 680.0,
  },
  ETHUSD: {
    symbol: 'ETHUSD',
    nameAr: 'الإيثيريوم مقابل الدولار (ETH/USD)',
    nameEn: 'Ethereum / US Dollar Spot (ETH/USD)',
    currentPrice: 3150.0,
    change24h: 0.0,
    unit: '$/ETH',
    description:
      'الإيثيريوم يتداول 24/7 ببيتا أعلى من البيتكوين، ويعكس شهية السيولة نحو الأصول الرقمية والعقود الذكية.',
    descriptionEn:
      'Ethereum trades 24/7 with higher volatility beta vs. Bitcoin, reflecting broader institutional risk-on crypto liquidity.',
    keyLevels: {
      resistance: [3260, 3210, 3175],
      support: [3090, 3040, 2980],
    },
    typicalAtr: 38.0,
  },
};

export function syncLiveAssetsData(instruments: InstrumentTrendSummary[]): void {
  for (const inst of instruments) {
    if (
      inst.symbol === 'XAUUSD' ||
      inst.symbol === 'USOIL' ||
      inst.symbol === 'BTCUSD' ||
      inst.symbol === 'ETHUSD'
    ) {
      const target = ASSETS_DATA[inst.symbol];
      target.currentPrice = inst.price;
      target.change24h = inst.changePct;
      target.typicalAtr = inst.atr14 || target.typicalAtr;
      target.keyLevels = {
        resistance: [inst.r2, inst.r1, inst.high24h].sort((a, b) => b - a),
        support: [inst.s1, inst.low24h, inst.s2].sort((a, b) => b - a),
      };
    }
  }
}

export function generateCandles(
  asset: AssetType,
  timeframe: TimeframeType,
  count: number = 60,
  anchorPrice?: number
): Candle[] {
  const liveAnchor = anchorPrice ?? ASSETS_DATA[asset].currentPrice;
  const minVol =
    asset === 'BTCUSD' ? 120 : asset === 'ETHUSD' ? 6.5 : asset === 'XAUUSD' ? 3.5 : 0.35;
  const volatility = Math.max(minVol, ASSETS_DATA[asset].typicalAtr * 0.25);
  const basePrice = Number((liveAnchor - volatility * 4).toFixed(2));
  const candles: Candle[] = [];

  let currentClose = basePrice;
  const now = Date.now();
  const stepMs =
    timeframe === '5m'
      ? 5 * 60 * 1000
      : timeframe === '15m'
      ? 15 * 60 * 1000
      : timeframe === '1H'
      ? 60 * 60 * 1000
      : timeframe === '4H'
      ? 4 * 60 * 60 * 1000
      : 24 * 60 * 60 * 1000;

  let prevEma20 = basePrice;
  let prevEma50 = basePrice;
  let prevAtr = ASSETS_DATA[asset].typicalAtr;

  for (let i = count - 1; i >= 0; i--) {
    const timestamp = now - i * stepMs;
    const dateObj = new Date(timestamp);
    const timeLabel =
      timeframe === '1D'
        ? dateObj.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
        : dateObj.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false });

    const cyclePhase = Math.sin((count - i) / 7);
    const microTrend = count - i > 35 ? 1 : count - i > 18 ? -0.5 : 0.8;
    const delta =
      (Math.random() - 0.47) * volatility * 2.2 + microTrend * volatility * 0.35;

    const open = Number(currentClose.toFixed(2));
    const close = Number((open + delta).toFixed(2));
    const high = Number(
      (Math.max(open, close) + Math.random() * volatility * 1.2).toFixed(2)
    );
    const low = Number(
      (Math.min(open, close) - Math.random() * volatility * 1.2).toFixed(2)
    );
    currentClose = close;

    const isBigMove = Math.abs(close - open) > volatility * 1.3;
    const volumeBase =
      asset === 'BTCUSD' ? 2800 : asset === 'ETHUSD' ? 24000 : asset === 'XAUUSD' ? 18000 : 45000;
    const isInstitutional = isBigMove || Math.random() > 0.72;
    const volume = Math.floor(
      volumeBase *
        (isInstitutional ? 1.8 + Math.random() * 2.2 : 0.4 + Math.random() * 0.6)
    );

    const k20 = 2 / (20 + 1);
    const k50 = 2 / (50 + 1);
    const ema20 = Number((close * k20 + prevEma20 * (1 - k20)).toFixed(2));
    const ema50 = Number((close * k50 + prevEma50 * (1 - k50)).toFixed(2));
    prevEma20 = ema20;
    prevEma50 = ema50;

    const tr = Math.max(high - low, Math.abs(high - open), Math.abs(low - open));
    const atr14 = Number(((prevAtr * 13 + tr) / 14).toFixed(2));
    prevAtr = atr14;

    const baseWave = 48 + cyclePhase * 32 + (close > ema20 ? 10 : -10);
    const l3GeminiFast = Number(
      Math.min(96, Math.max(8, baseWave + Math.sin(i * 0.8) * 9)).toFixed(1)
    );
    const l3GeminiSlow = Number(
      Math.min(94, Math.max(12, baseWave - 6 + Math.cos(i * 0.5) * 8)).toFixed(1)
    );

    const rsi1978 = Number(
      Math.min(
        88,
        Math.max(
          18,
          50 + ((close - open) / (volatility * 1.5)) * 22 + Math.sin(i * 1.2) * 15
        )
      ).toFixed(1)
    );

    const inSqueeze = Math.abs(high - low) < atr14 * 0.72;

    candles.push({
      time: timeLabel,
      timestamp,
      open,
      high,
      low,
      close,
      volume,
      isInstitutionalVolume: isInstitutional,
      ema20,
      ema50,
      atr14,
      l3GeminiFast,
      l3GeminiSlow,
      rsi1978,
      inSqueeze,
      structureEvent: null,
    });
  }

  return candles;
}

export function getSampleZones(asset: AssetType): SupportResistanceZone[] {
  const p = ASSETS_DATA[asset].currentPrice;
  const atr = ASSETS_DATA[asset].typicalAtr;

  if (asset === 'XAUUSD' || asset === 'BTCUSD' || asset === 'ETHUSD') {
    const tag = asset === 'BTCUSD' ? 'btc' : asset === 'ETHUSD' ? 'eth' : 'gold';
    return [
      {
        id: `${tag}-res-1`,
        type: 'RESISTANCE',
        priceHigh: Number((p + atr * 1.5).toFixed(2)),
        priceLow: Number((p + atr * 1.1).toFixed(2)),
        timeframe: '4H',
        touchCount: 4,
        isBrick: true,
        strengthScore: 88,
        label: 'مقاومة مؤسساتية رئيسية (4H)',
        labelEn: 'Primary Institutional Resistance (4H)',
        isBroken: false,
      },
      {
        id: `${tag}-res-2`,
        type: 'RESISTANCE',
        priceHigh: Number((p + atr * 0.45).toFixed(2)),
        priceLow: Number((p + atr * 0.25).toFixed(2)),
        timeframe: '15m',
        touchCount: 1,
        isBrick: false,
        strengthScore: 35,
        label: 'مقاومة لحظية ثانوية (15m)',
        labelEn: 'Minor Intraday Resistance (15m)',
        isBroken: false,
      },
      {
        id: `${tag}-sup-1`,
        type: 'SUPPORT',
        priceHigh: Number((p - atr * 0.4).toFixed(2)),
        priceLow: Number((p - atr * 0.75).toFixed(2)),
        timeframe: '1H',
        touchCount: 3,
        isBrick: true,
        strengthScore: 82,
        label: 'منطقة طلب شرائية قوية (1H)',
        labelEn: 'Strong Demand Support Zone (1H)',
        isBroken: false,
      },
      {
        id: `${tag}-sup-2`,
        type: 'SUPPORT',
        priceHigh: Number((p - atr * 1.4).toFixed(2)),
        priceLow: Number((p - atr * 1.8).toFixed(2)),
        timeframe: '1D',
        touchCount: 5,
        isBrick: true,
        strengthScore: 95,
        label: 'دعم يومي هيكلي رئيسي (1D)',
        labelEn: 'Major Daily Structural Support (1D)',
        isBroken: false,
      },
    ];
  } else {
    return [
      {
        id: 'oil-res-1',
        type: 'RESISTANCE',
        priceHigh: Number((p + atr * 1.45).toFixed(2)),
        priceLow: Number((p + atr * 1.1).toFixed(2)),
        timeframe: '4H',
        touchCount: 3,
        isBrick: true,
        strengthScore: 85,
        label: 'منطقة عرض بيعية رئيسية (4H)',
        labelEn: 'Primary Supply Resistance (4H)',
        isBroken: false,
      },
      {
        id: 'oil-res-2',
        type: 'RESISTANCE',
        priceHigh: Number((p + atr * 0.4).toFixed(2)),
        priceLow: Number((p + atr * 0.22).toFixed(2)),
        timeframe: '15m',
        touchCount: 1,
        isBrick: false,
        strengthScore: 28,
        label: 'مقاومة لحظية ضعيفة (15m)',
        labelEn: 'Weak Intraday Shelf (15m)',
        isBroken: false,
      },
      {
        id: 'oil-sup-1',
        type: 'SUPPORT',
        priceHigh: Number((p - atr * 0.45).toFixed(2)),
        priceLow: Number((p - atr * 0.8).toFixed(2)),
        timeframe: '1H',
        touchCount: 3,
        isBrick: true,
        strengthScore: 78,
        label: 'دعم مؤسساتي متمركز (1H)',
        labelEn: 'Institutional Support Zone (1H)',
        isBroken: false,
      },
      {
        id: 'oil-sup-2',
        type: 'SUPPORT',
        priceHigh: Number((p - atr * 1.45).toFixed(2)),
        priceLow: Number((p - atr * 1.85).toFixed(2)),
        timeframe: '1D',
        touchCount: 4,
        isBrick: true,
        strengthScore: 92,
        label: 'قاعدة طلب يومية كبرى (1D)',
        labelEn: 'Major Daily Demand Base (1D)',
        isBroken: false,
      },
    ];
  }
}

export function calculateLevelStrength(
  factors: Omit<LevelStrengthFactors, 'score' | 'isBrick'>
): LevelStrengthFactors {
  let score = 0;

  if (factors.touchCount >= 3) score += 25;
  else if (factors.touchCount === 2) score += 16;
  else score += 8;

  if (factors.volumeQuality === 'institutional') score += 25;
  else if (factors.volumeQuality === 'normal') score += 14;
  else score += 5;

  if (factors.timeframe === '1D') score += 20;
  else if (factors.timeframe === '4H') score += 18;
  else if (factors.timeframe === '1H') score += 15;
  else score += 5;

  if (factors.recency === 'recent') score += 15;
  else if (factors.recency === 'moderate') score += 10;
  else score += 4;

  if (factors.reboundDynamics === 'sharp_v') score += 15;
  else if (factors.reboundDynamics === 'gradual') score += 9;
  else score += 3;

  const isBrick = score >= 65;

  return {
    ...factors,
    score,
    isBrick,
  };
}
