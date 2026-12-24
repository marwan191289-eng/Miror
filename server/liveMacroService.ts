import { getLiveMarketSnapshot } from './liveMarketService.ts';
import type {
  AssetType,
  CurrencyLiquidityItem,
  LiquidityDirection,
  LiquidityFlowSnapshot,
  LiveEconomicEvent,
  LiveMacroResponse,
  LiveVolatilityGauge,
  NewsImpactCategory,
  NewsPriceImpactForecast,
  StablecoinFlowItem,
} from '../src/types/market.ts';

const BROWSER_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';

interface RawTvCalendarEvent {
  id: string;
  title: string;
  country: string;
  currency?: string;
  date: string;
  importance: number; // 1 = High, 0 = Medium, -1 = Low
  actual?: number | null;
  forecast?: number | null;
  previous?: number | null;
  scale?: string;
  unit?: string;
  source?: string;
}

interface RawYahooQuote {
  price: number;
  prevClose: number;
  high24h: number;
  low24h: number;
}

let cachedVolatility: { ts: number; gauges: RawGaugeMap } | null = null;
let cachedCalendar: { ts: number; source: string; rawEvents: LiveEconomicEvent[] } | null = null;
let cachedLiquidityFlows: { ts: number; data: LiquidityFlowSnapshot } | null = null;
let inflightVolatilityPromise: Promise<RawGaugeMap> | null = null;
let inflightCalendarPromise: Promise<{ source: string; events: LiveEconomicEvent[] }> | null = null;
let inflightLiquidityPromise: Promise<LiquidityFlowSnapshot> | null = null;

type GaugeKey = 'GVZ' | 'OVX' | 'VIX' | 'US10Y';
type RawGaugeMap = Partial<Record<GaugeKey, RawYahooQuote>>;

function roundTo(val: number, decimals: number): number {
  const f = Math.pow(10, decimals);
  return Math.round(val * f) / f;
}

async function fetchYahooIndexQuote(ticker: string): Promise<RawYahooQuote | null> {
  const hosts = ['query1.finance.yahoo.com', 'query2.finance.yahoo.com'];
  for (const host of hosts) {
    try {
      const url = `https://${host}/v8/finance/chart/${encodeURIComponent(
        ticker
      )}?interval=15m&range=2d&includePrePost=true`;
      const res = await fetch(url, {
        headers: {
          'User-Agent': BROWSER_UA,
          Accept: 'application/json',
        },
        signal: AbortSignal.timeout(6500),
      });
      if (!res.ok) continue;
      const json = (await res.json()) as any;
      const result = json?.chart?.result?.[0];
      if (!result?.meta) continue;

      const meta = result.meta;
      const q = result?.indicators?.quote?.[0] || {};
      const highs = (q.high || []).filter((n: unknown): n is number => typeof n === 'number' && Number.isFinite(n));
      const lows = (q.low || []).filter((n: unknown): n is number => typeof n === 'number' && Number.isFinite(n));
      const closes = (q.close || []).filter((n: unknown): n is number => typeof n === 'number' && Number.isFinite(n));

      const price = Number(meta.regularMarketPrice ?? closes[closes.length - 1]);
      if (!Number.isFinite(price) || price <= 0) continue;

      const prevClose = Number(meta.chartPreviousClose ?? meta.previousClose ?? price);
      const safePrev = Number.isFinite(prevClose) && prevClose > 0 ? prevClose : price;
      const recentHighs = highs.slice(-32).filter((n: number) => n > 0);
      const recentLows = lows.slice(-32).filter((n: number) => n > 0);
      const metaHigh = Number(meta.regularMarketDayHigh);
      const metaLow = Number(meta.regularMarketDayLow);
      const high24h =
        Number.isFinite(metaHigh) && metaHigh > 0
          ? metaHigh
          : Math.max(...recentHighs, price, safePrev);
      const low24h =
        Number.isFinite(metaLow) && metaLow > 0
          ? metaLow
          : Math.min(...recentLows, price, safePrev);

      return {
        price,
        prevClose: safePrev,
        high24h,
        low24h,
      };
    } catch {
      // try fallback host
    }
  }
  return null;
}

async function refreshVolatilityGauges(): Promise<RawGaugeMap> {
  const [gvz, ovx, vix, us10y] = await Promise.all([
    fetchYahooIndexQuote('^GVZ'),
    fetchYahooIndexQuote('^OVX'),
    fetchYahooIndexQuote('^VIX'),
    fetchYahooIndexQuote('^TNX'),
  ]);

  const map: RawGaugeMap = {};
  if (gvz) map.GVZ = gvz;
  if (ovx) map.OVX = ovx;
  if (vix) map.VIX = vix;
  if (us10y) map.US10Y = us10y;

  if (Object.keys(map).length > 0) {
    cachedVolatility = { ts: Date.now(), gauges: map };
    return map;
  }

  return cachedVolatility?.gauges ?? {};
}

async function getRawVolatilityGauges(force = false): Promise<RawGaugeMap> {
  const now = Date.now();
  if (!force && cachedVolatility) {
    const age = now - cachedVolatility.ts;
    if (age < 20_000) {
      return cachedVolatility.gauges;
    }
    if (age < 120_000) {
      if (!inflightVolatilityPromise) {
        inflightVolatilityPromise = refreshVolatilityGauges().finally(() => {
          inflightVolatilityPromise = null;
        });
      }
      return cachedVolatility.gauges;
    }
  }

  if (!inflightVolatilityPromise) {
    inflightVolatilityPromise = refreshVolatilityGauges().finally(() => {
      inflightVolatilityPromise = null;
    });
  }
  return inflightVolatilityPromise;
}

function formatMacroNumber(
  val: number | null | undefined,
  scale?: string,
  unit?: string
): string | null {
  if (val === null || val === undefined || !Number.isFinite(val)) return null;
  const formattedNum =
    Math.abs(val) >= 100
      ? roundTo(val, 1).toString()
      : Math.abs(val) >= 10
      ? roundTo(val, 2).toString()
      : roundTo(val, 3).toString();
  const s = scale ? scale.trim() : '';
  const u = unit ? unit.trim() : '';
  if (u === '%') return `${formattedNum}%`;
  if (u === '$' || u === '£' || u === '€') return `${u}${formattedNum}${s}`;
  return `${formattedNum}${s}${u ? ` ${u}` : ''}`.trim();
}

function translateSourceAr(sourceEn: string): string {
  const s = sourceEn.toLowerCase();
  if (s.includes('energy information') || s.includes('eia')) {
    return 'إدارة معلومات الطاقة الأمريكية (EIA)';
  }
  if (s.includes('american petroleum') || s.includes('api')) {
    return 'معهد البترول الأمريكي (API)';
  }
  if (s.includes('baker hughes')) {
    return 'شركة بيكر هيوز لخدمات الطاقة (Baker Hughes)';
  }
  if (s.includes('labour statistics') || s.includes('labor statistics') || s.includes('bls')) {
    return 'مكتب إحصاءات العمل الأمريكي (BLS)';
  }
  if (s.includes('federal reserve') || s.includes('fomc')) {
    return 'الاحتياطي الفيدرالي الأمريكي (Fed)';
  }
  if (s.includes('automatic data processing') || s.includes('adp')) {
    return 'مؤسسة ADP لبيانات التوظيف الأمريكي';
  }
  if (s.includes('supply management') || s.includes('ism')) {
    return 'معهد إدارة التوريدات الأمريكي (ISM)';
  }
  if (s.includes('department of the treasury') || s.includes('treasury')) {
    return 'وزارة الخزانة الأمريكية (US Treasury)';
  }
  if (s.includes('census bureau')) {
    return 'مكتب الإحصاء الأمريكي (Census Bureau)';
  }
  if (s.includes('bureau of economic analysis') || s.includes('bea')) {
    return 'مكتب التحليل الاقتصادي الأمريكي (BEA)';
  }
  if (s.includes('michigan')) {
    return 'جامعة ميشيغان للأبحاث الاقتصادية';
  }
  if (s.includes('department of labour') || s.includes('department of labor')) {
    return 'وزارة العمل الأمريكية (DOL)';
  }
  if (s.includes('eurostat')) {
    return 'مكتب الإحصاء الأوروبي (Eurostat)';
  }
  if (s.includes('european central bank') || s.includes('ecb')) {
    return 'البنك المركزي الأوروبي (ECB)';
  }
  if (s.includes('bank of england') || s.includes('boe')) {
    return 'بنك إنجلترا المركزي (BoE)';
  }
  if (s.includes('national statistics')) {
    return 'مكتب الإحصاءات الوطنية البريطاني (ONS)';
  }
  if (s.includes('realtors')) {
    return 'الرابطة الوطنية للوسطاء العقاريين (NAR)';
  }
  if (s.includes('s&p global') || s.includes('markit')) {
    return 'مؤسسة S&P Global لمؤشرات مديري المشتريات';
  }
  return sourceEn || 'البيانات الاقتصادية الرسمية';
}

function translateMacroTitleAr(titleEn: string, country: string): string {
  const t = titleEn.trim();
  const low = t.toLowerCase();
  const prefix =
    country === 'US' || country === 'USD'
      ? 'الأمريكي'
      : country === 'EU' || country === 'EUR'
      ? 'الأوروبي'
      : country === 'GB' || country === 'GBP'
      ? 'البريطاني'
      : country === 'CA' || country === 'CAD'
      ? 'الكندي'
      : '';

  if (low.includes('eia crude oil stocks change') || low === 'crude oil inventories') {
    return 'تغير مخزونات النفط الخام الأمريكي الرسمي (EIA)';
  }
  if (low.includes('api crude oil stock change') || low.includes('api weekly statistical')) {
    return 'تقرير معهد البترول لمخزونات الخام الأمريكي (API)';
  }
  if (low.includes('eia gasoline stocks')) {
    return 'تغير مخزونات البنزين الأمريكية (EIA)';
  }
  if (low.includes('eia distillate')) {
    return 'تغير مخزونات المقطرات النفطية الأمريكية (EIA)';
  }
  if (low.includes('baker hughes oil rig count') || low.includes('baker hughes total rig')) {
    return 'تقرير بيكر هيوز لمنصات حفر النفط النشطة (Baker Hughes)';
  }
  if (low.includes('baker hughes gas rig count')) {
    return 'تقرير بيكر هيوز لمنصات الغاز الطبيعي النشطة';
  }
  if (low.includes('natural gas') && low.includes('storage')) {
    return 'تقرير مخزونات الغاز الطبيعي الأمريكي (EIA)';
  }
  if (low.includes('opec')) {
    return `تقرير / اجتماع منظمة أوبك للطاقة (${t})`;
  }
  if (low.includes('non farm payrolls') || low.includes('non-farm employment')) {
    return 'تقرير الوظائف غير الزراعية الأمريكي (NFP)';
  }
  if (low === 'unemployment rate') {
    return `معدل البطالة ${prefix}`.trim();
  }
  if (low.includes('average hourly earnings')) {
    return `متوسط الأجور في الساعة ${prefix} (${low.includes('yoy') || low.includes('y/y') ? 'سنوي' : 'شهري'})`;
  }
  if (low.includes('adp employment')) {
    return 'التغير في وظائف القطاع الخاص غير الزراعي الأمريكي (ADP)';
  }
  if (low.includes('jolts job openings')) {
    return 'فرص العمل الشاغرة الأمريكية (JOLTS)';
  }
  if (low.includes('initial jobless claims') || low === 'unemployment claims') {
    return 'معدلات شكاوى البطالة الأولية الأسبوعية الأمريكية';
  }
  if (low.includes('continuing jobless claims')) {
    return 'مطالبات البطالة المستمرة الأمريكية';
  }
  if (low.includes('core inflation rate yoy') || low.includes('core cpi') && (low.includes('yoy') || low.includes('y/y'))) {
    return `معدل التضخم الأساسي السنوي ${prefix} (Core CPI YoY)`;
  }
  if (low.includes('core inflation rate mom') || low.includes('core cpi') && (low.includes('mom') || low.includes('m/m'))) {
    return `معدل التضخم الأساسي الشهري ${prefix} (Core CPI MoM)`;
  }
  if (low.includes('inflation rate yoy') || (low.includes('cpi') && (low.includes('yoy') || low.includes('y/y')))) {
    return `مؤشر أسعار المستهلكين السنوي ${prefix} (CPI YoY)`;
  }
  if (low.includes('inflation rate mom') || (low.includes('cpi') && (low.includes('mom') || low.includes('m/m')))) {
    return `مؤشر أسعار المستهلكين الشهري ${prefix} (CPI MoM)`;
  }
  if (low.includes('core pce price index')) {
    return 'مؤشر نفقات الاستهلاك الشخصي الأساسي المفضل للفيدرالي (Core PCE)';
  }
  if (low.includes('ppi') || low.includes('producer price')) {
    return `مؤشر أسعار المنتجين ${prefix} (PPI)`;
  }
  if (low.includes('ism manufacturing pmi')) {
    return 'مؤشر ISM لمديري المشتريات الصناعي الأمريكي';
  }
  if (low.includes('ism services pmi') || low.includes('ism non-manufacturing')) {
    return 'مؤشر ISM لمديري المشتريات الخدمي الأمريكي';
  }
  if (low.includes('s&p global manufacturing pmi') || low.includes('manufacturing pmi')) {
    return `مؤشر مديري المشتريات الصناعي ${prefix} (PMI)`;
  }
  if (low.includes('s&p global services pmi') || low.includes('services pmi')) {
    return `مؤشر مديري المشتريات الخدمي ${prefix} (PMI)`;
  }
  if (low === 'cpi' || low === 'consumer price index' || low === 'cpi index') {
    return `مؤشر أسعار المستهلكين القياسي ${prefix} (CPI)`.trim();
  }
  if (low === 'core cpi' || low === 'core consumer price index') {
    return `مؤشر أسعار المستهلكين الأساسي ${prefix} (Core CPI)`.trim();
  }
  if (low === 'interest rate' || low.includes('interest rate decision') || low.includes('rate decision')) {
    return country === 'US' || country === 'USD'
      ? 'قرار الفائدة الفيدرالي الأمريكي (Fed Rate Decision)'
      : country === 'EU' || country === 'EUR'
      ? 'قرار الفائدة للبنك المركزي الأوروبي (ECB Rate)'
      : country === 'GB' || country === 'GBP'
      ? 'قرار الفائدة لبنك إنجلترا المركزي (BoE Rate)'
      : `قرار سعر الفائدة ${prefix}`.trim();
  }
  if (low.includes('press conference') || low.includes('fomc statement') || low.includes('monetary policy statement')) {
    return country === 'EU' || country === 'EUR'
      ? 'المؤتمر الصحفي وبيان السياسة النقدية الأوروبي (ECB)'
      : 'المؤتمر الصحفي وبيان السياسة النقدية الفيدرالي (FOMC)';
  }
  if (low.includes('fed interest rate') || low.includes('fomc')) {
    return `بيان وقرار الاحتياطي الفيدرالي الأمريكي (${t})`;
  }
  if (low.includes('powell')) {
    return 'خطاب رئيس الاحتياطي الفيدرالي جيروم باول';
  }
  if (low.includes('michigan consumer sentiment')) {
    return 'مؤشر ثقة المستهلك الأمريكي (جامعة ميشيغان)';
  }
  if (low.includes('michigan') && low.includes('inflation')) {
    return 'توقعات التضخم لجامعة ميشيغان الأمريكية';
  }
  if (low.includes('retail sales')) {
    return `مبيعات التجزئة ${prefix} (${low.includes('core') ? 'الأساسية' : 'الإجمالية'})`.trim();
  }
  if (low.includes('gdp growth rate') || low.startsWith('gdp ')) {
    return `معدل نمو الناتج المحلي الإجمالي ${prefix} (GDP)`.trim();
  }
  if (low.includes('10-year note auction')) {
    return 'مزاد السندات الأمريكية لأجل 10 سنوات (عائد الخزانة)';
  }
  if (low.includes('30-year bond auction')) {
    return 'مزاد السندات الأمريكية الطويلة لأجل 30 سنة';
  }
  if (low.includes('durable goods')) {
    return 'طلبيات السلع المعمرة الأمريكية';
  }
  if (low.includes('factory orders')) {
    return 'طلبيات المصانع الأمريكية الشهرية';
  }
  if (low.includes('existing home sales')) {
    return 'مبيعات المنازل القائمة الأمريكية';
  }
  if (low.includes('new home sales')) {
    return 'مبيعات المنازل الجديدة الأمريكية';
  }
  if (low.includes('building permits')) {
    return 'تصاريح البناء الأمريكية';
  }
  if (low.includes('trade balance')) {
    return `الميزان التجاري ${prefix}`.trim();
  }
  if (low.includes('election')) {
    return `حدث سياسي / انتخابي أمريكي (${t})`;
  }

  return `${t}${prefix ? ` (${prefix})` : ''}`;
}

function classifyAssetAndRule(
  titleEn: string,
  impact: 'HIGH' | 'MEDIUM'
): {
  asset: AssetType | 'BOTH';
  expectedVolatility: 'EXTREME' | 'HIGH' | 'MODERATE';
  ruleAr: string;
  ruleEn: string;
} {
  const low = titleEn.toLowerCase();

  // Energy / Crude Oil specific events
  if (
    /crude|oil|eia|api |gasoline|distillate|rig count|baker hughes|opec|natural gas/.test(low)
  ) {
    const isMajorInventory = /crude oil stock|crude oil inventories|opec/.test(low);
    return {
      asset: 'USOIL',
      expectedVolatility: isMajorInventory ? 'EXTREME' : 'HIGH',
      ruleAr: isMajorInventory
        ? 'محرك مباشر لسيولة خام غرب تكساس (WTI): تجنب الدخول قبل التقرير بـ 20 دقيقة وانتظر استقرار السبريد وتشكّل فجوة FVG واضحة.'
        : 'بيانات طاقة مؤثرة على عقود خام NYMEX؛ راقب تفاعل السعر مع محاور الدعم والمقاومة اليومية.',
      ruleEn: isMajorInventory
        ? 'Primary WTI Crude liquidity catalyst: stand aside 20m pre-release and wait for post-print spread normalization & FVG displacement.'
        : 'Energy supply/inventory catalyst impacting NYMEX WTI order flow around intraday Pivot/S1/R1 levels.',
    };
  }

  // Dual Gold + Oil macro shocks (CPI, FOMC, NFP, GDP)
  if (
    /non farm|non-farm|inflation rate|cpi|pce|fomc|fed interest rate|powell/.test(low)
  ) {
    return {
      asset: /inflation|cpi|fomc|fed interest|non farm|non-farm/.test(low) ? 'BOTH' : 'XAUUSD',
      expectedVolatility: 'EXTREME',
      ruleAr:
        'حدث ماكرو من الفئة الأولى يحرك الدولار وعوائد السندات بعنف: يُنصح بتجميد الأوامر المعلقة على الذهب والبترول حتى إغلاق أول شمعة 15m بعد الصدور.',
      ruleEn:
        'Tier-1 USD & real-yield shock repricing Gold and Dollar-denominated Crude: suspend resting limit orders until the first post-release 15m close.',
    };
  }

  // Gold / USD Yield & Labor events
  return {
    asset: 'XAUUSD',
    expectedVolatility: impact === 'HIGH' ? 'HIGH' : 'MODERATE',
    ruleAr:
      impact === 'HIGH'
        ? 'يؤثر مباشرة على مؤشر الدولار (DXY) وعوائد الخزانة وبالتالي حركة الذهب (XAUUSD)؛ التزم بوقف الخسارة المحسوب عبر ATR(14).'
        : 'مؤشر داعم لتوجهات السيولة في جلسة نيويورك؛ تأكد من توافق الطبقات السبع قبل التنفيذ.',
    ruleEn:
      impact === 'HIGH'
        ? 'Directly impacts DXY & US Treasury yields driving Spot Gold (XAU/USD); enforce strict ATR(14)-calibrated Stop-Loss protection.'
        : 'Secondary macro flow driver for NY session Gold liquidity; verify 7-Layer alignment prior to entry.',
  };
}

function buildNewsImpactForecast(params: {
  titleEn: string;
  asset: AssetType | 'BOTH';
  impact: 'HIGH' | 'MEDIUM';
  actualNum: number | null;
  forecastNum: number | null;
  previousNum: number | null;
  prevFormatted: string;
  forecastFormatted: string;
  actualFormatted: string | null;
}): NewsPriceImpactForecast {
  const low = params.titleEn.toLowerCase();

  let category: NewsImpactCategory = 'GROWTH_PMI';
  let impactsCrypto = false;
  let atrMultiplier = params.impact === 'HIGH' ? 1.75 : 1.05;
  // true when Higher Actual (> Forecast) is BULLISH for Primary Asset (e.g. Jobless Claims / Unemployment -> Bullish Gold/BTC)
  // false when Higher Actual (> Forecast) is BEARISH for Primary Asset (e.g. CPI/Fed Rate -> Bearish Gold/BTC; EIA Crude Build -> Bearish Oil)
  let higherIsBullishForPrimary = false;

  if (/crude|oil|eia|api |gasoline|distillate|rig count|baker hughes|opec|natural gas/.test(low)) {
    category = 'ENERGY_INVENTORY';
    impactsCrypto = false;
    atrMultiplier = /crude oil stock|crude oil inventories|opec/.test(low) ? 2.15 : 1.45;
    // Higher inventory build (> forecast) = supply glut = BEARISH USOIL; rig drop = tighter supply
    higherIsBullishForPrimary = false;
  } else if (/cpi|inflation|pce|ppi|producer price/.test(low)) {
    category = 'INFLATION';
    impactsCrypto = true;
    atrMultiplier = /core cpi|core inflation|inflation rate|core pce/.test(low) ? 2.55 : 1.7;
    // Higher inflation = Hawkish Fed & higher yields = BEARISH Gold & Crypto
    higherIsBullishForPrimary = false;
  } else if (/interest rate|fomc|fed |powell|ecb|bank of england|monetary policy|press conference/.test(low)) {
    category = 'CENTRAL_BANK';
    impactsCrypto = true;
    atrMultiplier = /interest rate|fomc|powell/.test(low) ? 2.65 : 1.75;
    higherIsBullishForPrimary = false;
  } else if (/unemployment rate|jobless claims|unemployment claims|continuing/.test(low)) {
    category = 'LABOR';
    impactsCrypto = true;
    atrMultiplier = /unemployment rate/.test(low) ? 2.1 : 1.35;
    // Higher unemployment/claims = labor softening = dovish Fed = BULLISH Gold & Crypto
    higherIsBullishForPrimary = true;
  } else if (/non farm|non-farm|adp employment|jolts|average hourly earnings/.test(low)) {
    category = 'LABOR';
    impactsCrypto = true;
    atrMultiplier = /non farm|non-farm/.test(low) ? 2.5 : 1.65;
    // Stronger payrolls/wages = Hawkish USD = BEARISH Gold & Crypto
    higherIsBullishForPrimary = false;
  } else if (/auction|yield|treasury|note|bond/.test(low)) {
    category = 'BOND_YIELD';
    impactsCrypto = true;
    atrMultiplier = 1.35;
    higherIsBullishForPrimary = false;
  } else {
    category = 'GROWTH_PMI';
    impactsCrypto = /gdp|retail sales|ism/.test(low);
    atrMultiplier = params.impact === 'HIGH' ? 1.85 : 1.15;
    higherIsBullishForPrimary = false;
  }

  const aboveForecastAssetDir: 'BULLISH' | 'BEARISH' = higherIsBullishForPrimary ? 'BULLISH' : 'BEARISH';
  const belowForecastAssetDir: 'BULLISH' | 'BEARISH' = higherIsBullishForPrimary ? 'BEARISH' : 'BULLISH';

  // Compare Forecast vs Previous to assess what consensus prices in
  let consensusTrend: NewsPriceImpactForecast['consensusTrend'] = 'UNKNOWN';
  let expectedBias: NewsPriceImpactForecast['expectedBias'] = 'MIXED';
  let consensusBiasSummaryAr = 'الإجماع متوازن قرب القراءة السابقة — توقع حركة ثنائية الاتجاه عند الصدور ثم استقرار مع اتجاه المفاجأة.';
  let consensusBiasSummaryEn = 'Consensus sits close to the prior print — expect initial two-sided whipsaw followed by directional continuation on surprise.';

  if (
    typeof params.forecastNum === 'number' &&
    typeof params.previousNum === 'number' &&
    Number.isFinite(params.forecastNum) &&
    Number.isFinite(params.previousNum)
  ) {
    const diff = params.forecastNum - params.previousNum;
    const tol = Math.max(1e-5, Math.abs(params.previousNum) * 0.015);
    if (Math.abs(diff) <= tol) {
      consensusTrend = 'FLAT';
      expectedBias = 'MIXED';
      consensusBiasSummaryAr = `التوقعات ثابتة عند ${params.forecastFormatted} (السابق ${params.prevFormatted}) — أي انحراف طفيف سيشعل اندفاعاً حاداً عكس التمركز.`;
      consensusBiasSummaryEn = `Consensus holds flat at ${params.forecastFormatted} vs ${params.prevFormatted} prior — even a minor surprise can ignite a sharp breakout.`;
    } else if (diff > 0) {
      consensusTrend = 'HOTTER';
      expectedBias = aboveForecastAssetDir;
      consensusBiasSummaryAr =
        category === 'ENERGY_INVENTORY'
          ? `السوق يسعّر ارتفاع المخزونات من ${params.prevFormatted} إلى ${params.forecastFormatted} (ضغط مسبق على البترول ما لم تأتِ سحوبات مفاجئة).`
          : higherIsBullishForPrimary
          ? `الإجماع يتوقع ارتفاع البطالة/المطالبات إلى ${params.forecastFormatted} مقابل ${params.prevFormatted} — ميل داعم لصعود الذهب والعملات الرقمية.`
          : `السوق يتوقع تسارع المؤشر من ${params.prevFormatted} إلى ${params.forecastFormatted} — حذر من ضغط بيعي على الذهب والكريبتو لصالح الدولار.`;
      consensusBiasSummaryEn =
        category === 'ENERGY_INVENTORY'
          ? `Market prices a larger inventory build (${params.forecastFormatted} vs ${params.prevFormatted}) — headwind for WTI unless an unexpected draw prints.`
          : higherIsBullishForPrimary
          ? `Consensus anticipates softer labor (${params.forecastFormatted} vs ${params.prevFormatted}) — pre-release tailwind for Gold & Crypto.`
          : `Consensus forecasts acceleration (${params.forecastFormatted} vs ${params.prevFormatted}) — hawkish USD bias pressuring Gold & Crypto.`;
    } else {
      consensusTrend = 'COOLER';
      expectedBias = belowForecastAssetDir;
      consensusBiasSummaryAr =
        category === 'ENERGY_INVENTORY'
          ? `التوقعات تميل لتقلص المخزون/زيادة السحب (${params.forecastFormatted} مقابل ${params.prevFormatted}) — ميل داعم لصعود خام البترول WTI.`
          : higherIsBullishForPrimary
          ? `الإجماع يتوقع تحسن التوظيف/انخفاض المطالبات إلى ${params.forecastFormatted} — قد يدعم الدولار ويضغط لحظياً على الذهب.`
          : `الإجماع يتوقع تباطؤ/تهدئة المؤشر من ${params.prevFormatted} إلى ${params.forecastFormatted} — ميل إيجابي صعودي للذهب والبيتكوين عند تحقق التهدئة.`;
      consensusBiasSummaryEn =
        category === 'ENERGY_INVENTORY'
          ? `Consensus projects tighter crude supply (${params.forecastFormatted} vs ${params.prevFormatted}) — bullish tailwind for WTI Crude.`
          : higherIsBullishForPrimary
          ? `Consensus expects tighter labor (${params.forecastFormatted} vs ${params.prevFormatted}) — USD supportive, intraday headwind for Gold.`
          : `Consensus forecasts cooling (${params.forecastFormatted} vs ${params.prevFormatted}) — supportive bullish lean for Gold & Bitcoin if confirmed.`;
    }
  }

  let aboveForecastScenarioAr = '';
  let aboveForecastScenarioEn = '';
  let belowForecastScenarioAr = '';
  let belowForecastScenarioEn = '';

  if (category === 'ENERGY_INVENTORY') {
    aboveForecastScenarioAr = 'أعلى من المتوقع = ارتفاع مخزون الخام وفائض معروض ← هبوط ضاغط على البترول USOIL.';
    aboveForecastScenarioEn = 'Actual > Forecast = Bigger crude build / surplus supply → Bearish pressure on WTI Oil.';
    belowForecastScenarioAr = 'أقل من المتوقع = سحب أقوى من المخزونات ← انطلاقة صعودية لخام البترول USOIL.';
    belowForecastScenarioEn = 'Actual < Forecast = Stronger inventory draw / tight supply → Bullish impulse for WTI Oil.';
  } else if (higherIsBullishForPrimary) {
    aboveForecastScenarioAr = 'أعلى من المتوقع = تباطؤ سوق العمل وإضعاف الدولار ← اتجاه صعودي للذهب XAU والبيتكوين.';
    aboveForecastScenarioEn = 'Actual > Forecast = Softer labor & dovish Fed pricing → Bullish USD-inverse rally in Gold & Crypto.';
    belowForecastScenarioAr = 'أقل من المتوقع = متانة سوق العمل ودعم الدولار ← ضغط هبوطي على الذهب والعملات الرقمية.';
    belowForecastScenarioEn = 'Actual < Forecast = Resilient labor & hawkish DXY bid → Bearish pressure on Gold & Crypto.';
  } else if (category === 'INFLATION' || category === 'CENTRAL_BANK' || category === 'BOND_YIELD') {
    aboveForecastScenarioAr = 'أعلى من المتوقع = تشدد فائدة/تضخم وصعود عوائد السندات ← ضغط هبوطي على الذهب والبيتكوين والبترول.';
    aboveForecastScenarioEn = 'Actual > Forecast = Hawkish rates/inflation & higher US10Y yields → Bearish shock on Gold, Crypto & WTI.';
    belowForecastScenarioAr = 'أقل من المتوقع = انحسار التضخم وتراجع عوائد السندات ← موجة صعود قوية للذهب والبيتكوين.';
    belowForecastScenarioEn = 'Actual < Forecast = Disinflation / dovish pivot & lower yields → Strong bullish rally in Gold & Crypto.';
  } else {
    aboveForecastScenarioAr = 'أعلى من المتوقع = قوة الاقتصاد الأمريكي وارتفاع الدولار ← ضغط هبوطي على الذهب ودعم طلب البترول.';
    aboveForecastScenarioEn = 'Actual > Forecast = Stronger US growth boosting DXY → Gold headwind, modest WTI demand support.';
    belowForecastScenarioAr = 'أقل من المتوقع = تباطؤ اقتصادي وتوقعات تيسير نقدي ← صعود للذهب كملاذ وهبوط البترول.';
    belowForecastScenarioEn = 'Actual < Forecast = Growth slowdown & easing bets → Bullish safe-haven Gold bid, WTI demand drag.';
  }

  let realizedImpactAr: string | undefined;
  let realizedImpactEn: string | undefined;
  if (
    params.actualFormatted !== null &&
    typeof params.actualNum === 'number' &&
    typeof params.forecastNum === 'number' &&
    Number.isFinite(params.actualNum) &&
    Number.isFinite(params.forecastNum)
  ) {
    const diff = params.actualNum - params.forecastNum;
    const eps = Math.max(1e-6, Math.abs(params.forecastNum) * 0.005);
    if (Math.abs(diff) <= eps) {
      realizedImpactAr = 'النتيجة الفعلية مطابقة للتوقعات — تذبذب سريع ثم عودة لاتجاه الإغلاق وتوازن الفوليوم (POC).';
      realizedImpactEn = 'Printed Inline with consensus — expect liquidity sweep then mean reversion to POC/VWAP.';
    } else if (diff > 0) {
      realizedImpactAr =
        aboveForecastAssetDir === 'BULLISH'
          ? `قراءة أعلى من التوقع (${params.actualFormatted} مقابل ${params.forecastFormatted}): داعم صعودي للأصل المستهدف.`
          : `قراءة أعلى من التوقع (${params.actualFormatted} مقابل ${params.forecastFormatted}): ضاغط هبوطي — تفوّق للسيناريو البيعي.`;
      realizedImpactEn =
        aboveForecastAssetDir === 'BULLISH'
          ? `Higher than expected (${params.actualFormatted} vs ${params.forecastFormatted}): Bullish realized impulse.`
          : `Higher than expected (${params.actualFormatted} vs ${params.forecastFormatted}): Bearish realized pressure.`;
    } else {
      realizedImpactAr =
        belowForecastAssetDir === 'BULLISH'
          ? `قراءة أقل من التوقع (${params.actualFormatted} مقابل ${params.forecastFormatted}): محفز صعودي قوي للأصل.`
          : `قراءة أقل من التوقع (${params.actualFormatted} مقابل ${params.forecastFormatted}): ضغط هبوطي على الأصل.`;
      realizedImpactEn =
        belowForecastAssetDir === 'BULLISH'
          ? `Lower than expected (${params.actualFormatted} vs ${params.forecastFormatted}): Bullish realized catalyst.`
          : `Lower than expected (${params.actualFormatted} vs ${params.forecastFormatted}): Bearish realized drag.`;
    }
  }

  return {
    category,
    impactsCrypto,
    atrMultiplier,
    consensusTrend,
    expectedBias,
    aboveForecastAssetDir,
    belowForecastAssetDir,
    aboveForecastScenarioAr,
    aboveForecastScenarioEn,
    belowForecastScenarioAr,
    belowForecastScenarioEn,
    consensusBiasSummaryAr,
    consensusBiasSummaryEn,
    realizedImpactAr,
    realizedImpactEn,
  };
}

function isRelevantInstitutionalEvent(ev: RawTvCalendarEvent): boolean {
  const title = (ev.title || '').trim();
  const low = title.toLowerCase();
  if (!title) return false;

  // Exclude noisy auction sub-metrics & minor mortgage sub-lines
  if (
    /4-week bill|8-week bill|13-week bill|17-week bill|3-month bill|6-month bill|52-week bill/.test(low) ||
    /allotted at high|total accepted|mba 5\/1|mba 15-year|mba 30-year|wasde|poultry|dairy|rics house|brc retail|cpi-w|nsa|seasonally adjusted/.test(low) ||
    /api cushing|api product|api crude runs|api heating|api crude imports|eia ethanol/.test(low)
  ) {
    return false;
  }

  // Always include key Crude Oil & Energy inventory / rig reports
  if (
    /eia crude oil stocks change|api crude oil stock change|eia gasoline stocks change|baker hughes .*rig count|crude oil inventories|opec/.test(
      low
    )
  ) {
    return true;
  }

  // Include High-impact US / EU / GB macro events
  if (ev.importance >= 1 && (ev.country === 'US' || ev.country === 'EU' || ev.country === 'GB')) {
    return true;
  }

  // Include Medium-impact US key macro catalysts for Gold/USD
  if (
    ev.importance >= 0 &&
    ev.country === 'US' &&
    /adp employment|initial jobless|ism |pmi|jolts|ppi|core |inflation|cpi|retail sales|michigan|10-year note bid|30-year bond bid|powell|fomc|fed |gdp|factory orders|durable goods|average hourly/.test(
      low
    )
  ) {
    return true;
  }

  return false;
}

async function fetchLiveEconomicCalendar(force = false): Promise<{
  source: string;
  events: LiveEconomicEvent[];
}> {
  const now = Date.now();
  if (!force && cachedCalendar) {
    const age = now - cachedCalendar.ts;
    const withFreshStatus = () => ({
      source: cachedCalendar!.source,
      events: cachedCalendar!.rawEvents.map((e) => ({
        ...e,
        status: computeEventStatus(e.timestampMs, e.actualFormatted !== null, now),
      })),
    });
    if (age < 60_000) {
      return withFreshStatus();
    }
    if (age < 300_000) {
      if (!inflightCalendarPromise) {
        inflightCalendarPromise = fetchLiveEconomicCalendar(true)
          .catch(() => withFreshStatus())
          .finally(() => {
            inflightCalendarPromise = null;
          });
      }
      return withFreshStatus();
    }
  }

  // Primary Live Feed: Official Real-Time Global Economic Calendar API (UTC timestamps + live actuals)
  try {
    const fromIso = new Date(now - 18 * 3600 * 1000).toISOString();
    const toIso = new Date(now + 8 * 24 * 3600 * 1000).toISOString();
    const url = `https://economic-calendar.tradingview.com/events?from=${encodeURIComponent(
      fromIso
    )}&to=${encodeURIComponent(toIso)}&countries=US,EU,GB`;

    const res = await fetch(url, {
      headers: {
        Origin: 'https://www.tradingview.com',
        Referer: 'https://www.tradingview.com/',
        'User-Agent': BROWSER_UA,
        Accept: 'application/json',
      },
      signal: AbortSignal.timeout(7500),
    });

    if (res.ok) {
      const json = (await res.json()) as { status?: string; result?: RawTvCalendarEvent[] };
      const rawList = Array.isArray(json.result) ? json.result : [];
      const filtered = rawList.filter(isRelevantInstitutionalEvent);

      // Deduplicate same timestamp + similar title if needed & sort chronologically
      const seenKeys = new Set<string>();
      const mapped: LiveEconomicEvent[] = [];

      for (const item of filtered) {
        const tsMs = Date.parse(item.date);
        if (!Number.isFinite(tsMs)) continue;
        const dedupKey = `${item.country}-${item.title.toLowerCase()}-${Math.floor(tsMs / 60000)}`;
        if (seenKeys.has(dedupKey)) continue;
        seenKeys.add(dedupKey);

        const lowTitle = item.title.toLowerCase();
        const isMajorOil = /eia crude oil stocks|api crude oil stock|crude oil inventories|opec/.test(
          lowTitle
        );
        const impact: 'HIGH' | 'MEDIUM' =
          item.importance >= 1 || isMajorOil ? 'HIGH' : 'MEDIUM';

        const prevStr = formatMacroNumber(item.previous, item.scale, item.unit) ?? '—';
        const fcstStr = formatMacroNumber(item.forecast, item.scale, item.unit) ?? '—';
        const actStr = formatMacroNumber(item.actual, item.scale, item.unit);

        let surpriseDirection: 'BEAT' | 'MISS' | 'INLINE' | null = null;
        if (
          typeof item.actual === 'number' &&
          typeof item.forecast === 'number' &&
          Number.isFinite(item.actual) &&
          Number.isFinite(item.forecast)
        ) {
          if (Math.abs(item.actual - item.forecast) < 1e-6) {
            surpriseDirection = 'INLINE';
          } else {
            surpriseDirection = item.actual > item.forecast ? 'BEAT' : 'MISS';
          }
        }

        const meta = classifyAssetAndRule(item.title, impact);
        const srcEn = item.source?.trim() || (item.country === 'US' ? 'U.S. Macro Release' : 'Official Release');
        const numericPrev = typeof item.previous === 'number' && Number.isFinite(item.previous) ? item.previous : null;
        const numericFcst = typeof item.forecast === 'number' && Number.isFinite(item.forecast) ? item.forecast : null;
        const numericAct = typeof item.actual === 'number' && Number.isFinite(item.actual) ? item.actual : null;
        const impactForecast = buildNewsImpactForecast({
          titleEn: item.title,
          asset: meta.asset,
          impact,
          actualNum: numericAct,
          forecastNum: numericFcst,
          previousNum: numericPrev,
          prevFormatted: prevStr,
          forecastFormatted: fcstStr,
          actualFormatted: actStr,
        });

        mapped.push({
          id: `tv-${item.id}`,
          asset: meta.asset,
          country: item.country,
          currency: item.currency || (item.country === 'US' ? 'USD' : item.country === 'EU' ? 'EUR' : 'GBP'),
          timestampIso: new Date(tsMs).toISOString(),
          timestampMs: tsMs,
          status: computeEventStatus(tsMs, actStr !== null, now),
          titleEn: item.title,
          titleAr: translateMacroTitleAr(item.title, item.country),
          sourceEn: srcEn,
          sourceAr: translateSourceAr(srcEn),
          impact,
          previousFormatted: prevStr,
          forecastFormatted: fcstStr,
          actualFormatted: actStr,
          numericPrevious: numericPrev,
          numericForecast: numericFcst,
          numericActual: numericAct,
          surpriseDirection,
          expectedVolatility: meta.expectedVolatility,
          institutionalRuleAr: meta.ruleAr,
          institutionalRuleEn: meta.ruleEn,
          impactForecast,
        });
      }

      mapped.sort((a, b) => a.timestampMs - b.timestampMs);

      if (mapped.length > 0) {
        const sourceLabel = 'Live Global Economic Calendar (BLS · EIA · Fed · API · Eurostat)';
        cachedCalendar = { ts: now, source: sourceLabel, rawEvents: mapped };
        return { source: sourceLabel, events: mapped };
      }
    }
  } catch (err) {
    console.warn('Primary economic calendar fetch warning:', (err as Error).message);
  }

  // Secondary Live Feed: FairEconomy Weekly Calendar JSON
  try {
    const ffRes = await fetch('https://nfs.faireconomy.media/ff_calendar_thisweek.json', {
      headers: { 'User-Agent': BROWSER_UA, Accept: 'application/json' },
      signal: AbortSignal.timeout(6500),
    });
    if (ffRes.ok) {
      const ffJson = (await ffRes.json()) as any[];
      const mapped: LiveEconomicEvent[] = [];
      for (let idx = 0; idx < ffJson.length; idx++) {
        const e = ffJson[idx];
        const country = String(e.country || '');
        const impactRaw = String(e.impact || '');
        const title = String(e.title || '');
        const isOil = /crude|oil|opec|gas/i.test(title);
        if (
          !(
            (country === 'USD' || country === 'EUR' || country === 'GBP' || isOil) &&
            (impactRaw === 'High' || impactRaw === 'Medium' || isOil)
          )
        ) {
          continue;
        }
        const tsMs = Date.parse(e.date);
        if (!Number.isFinite(tsMs) || tsMs < now - 24 * 3600 * 1000) continue;
        const impact: 'HIGH' | 'MEDIUM' = impactRaw === 'High' || isOil ? 'HIGH' : 'MEDIUM';
        const meta = classifyAssetAndRule(title, impact);
        const actualVal = e.actual && String(e.actual).trim() !== '' ? String(e.actual).trim() : null;
        const prevStr = e.previous ? String(e.previous) : '—';
        const fcstStr = e.forecast ? String(e.forecast) : '—';
        const parseClean = (s: string | null) => {
          if (!s) return null;
          const n = parseFloat(s.replace(/[^0-9.\-]/g, ''));
          return Number.isFinite(n) ? n : null;
        };
        const numPrev = parseClean(prevStr);
        const numFcst = parseClean(fcstStr);
        const numAct = parseClean(actualVal);

        mapped.push({
          id: `ff-${idx}-${tsMs}`,
          asset: meta.asset,
          country: country === 'USD' ? 'US' : country === 'EUR' ? 'EU' : country,
          currency: country,
          timestampIso: new Date(tsMs).toISOString(),
          timestampMs: tsMs,
          status: computeEventStatus(tsMs, actualVal !== null, now),
          titleEn: title,
          titleAr: translateMacroTitleAr(title, country),
          sourceEn: isOil ? 'U.S. Energy Information Administration (EIA)' : `${country} Official Macro Calendar`,
          sourceAr: isOil ? 'إدارة معلومات الطاقة الأمريكية (EIA)' : 'الأجندة الاقتصادية الرسمية',
          impact,
          previousFormatted: prevStr,
          forecastFormatted: fcstStr,
          actualFormatted: actualVal,
          numericPrevious: numPrev,
          numericForecast: numFcst,
          numericActual: numAct,
          surpriseDirection: null,
          expectedVolatility: meta.expectedVolatility,
          institutionalRuleAr: meta.ruleAr,
          institutionalRuleEn: meta.ruleEn,
          impactForecast: buildNewsImpactForecast({
            titleEn: title,
            asset: meta.asset,
            impact,
            actualNum: numAct,
            forecastNum: numFcst,
            previousNum: numPrev,
            prevFormatted: prevStr,
            forecastFormatted: fcstStr,
            actualFormatted: actualVal,
          }),
        });
      }

      mapped.sort((a, b) => a.timestampMs - b.timestampMs);
      if (mapped.length > 0) {
        const sourceLabel = 'Live FX & Commodity Macro Calendar';
        cachedCalendar = { ts: now, source: sourceLabel, rawEvents: mapped };
        return { source: sourceLabel, events: mapped };
      }
    }
  } catch {
    // fallback to cached if any
  }

  if (cachedCalendar) {
    return {
      source: cachedCalendar.source,
      events: cachedCalendar.rawEvents.map((e) => ({
        ...e,
        status: computeEventStatus(e.timestampMs, e.actualFormatted !== null, now),
      })),
    };
  }

  return { source: 'Unavailable', events: [] };
}

function computeEventStatus(
  timestampMs: number,
  hasActual: boolean,
  nowMs: number
): 'UPCOMING' | 'IMMINENT' | 'LIVE_NOW' | 'RELEASED' {
  const diffMs = timestampMs - nowMs;
  if (hasActual || diffMs < -15 * 60 * 1000) return 'RELEASED';
  if (diffMs <= 5 * 60 * 1000 && diffMs >= -15 * 60 * 1000) return 'LIVE_NOW';
  if (diffMs > 0 && diffMs <= 3 * 3600 * 1000) return 'IMMINENT';
  return 'UPCOMING';
}

interface RawFxFlowQuote {
  price: number;
  prevClose: number;
  rvol: number;
  turnover24hUsdM: number;
}

function formatSignedUsdMServer(valM: number): string {
  const abs = Math.abs(valM);
  const sign = valM > 0 ? '+' : valM < 0 ? '-' : '';
  if (abs >= 1000) {
    return `${sign}$${(abs / 1000).toFixed(2)}B`;
  }
  return `${sign}$${abs.toFixed(1)}M`;
}

async function fetchYahooHourlyFlow(
  ticker: string,
  contractBaseUnits: number
): Promise<RawFxFlowQuote | null> {
  const hosts = ['query1.finance.yahoo.com', 'query2.finance.yahoo.com'];
  for (const host of hosts) {
    try {
      const url = `https://${host}/v8/finance/chart/${encodeURIComponent(
        ticker
      )}?interval=1h&range=5d&includePrePost=true`;
      const res = await fetch(url, {
        headers: {
          'User-Agent': BROWSER_UA,
          Accept: 'application/json',
        },
        signal: AbortSignal.timeout(5500),
      });
      if (!res.ok) continue;
      const json = (await res.json()) as any;
      const result = json?.chart?.result?.[0];
      if (!result?.meta) continue;

      const meta = result.meta;
      const q = result?.indicators?.quote?.[0] || {};
      const timestamps: unknown[] = result.timestamp || [];
      const rawCloses: unknown[] = q.close || [];
      const rawVols: unknown[] = q.volume || [];

      const closes = rawCloses.filter(
        (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n)
      );

      const pairedBars: { ts: number; vol: number; utcHour: number }[] = [];
      for (let i = 0; i < rawVols.length; i++) {
        const v = Number(rawVols[i]);
        const ts = Number(timestamps[i]);
        if (Number.isFinite(v) && v > 0) {
          const utcHour = Number.isFinite(ts) ? new Date(ts * 1000).getUTCHours() : -1;
          pairedBars.push({ ts, vol: v, utcHour });
        }
      }

      const price = Number(meta.regularMarketPrice ?? closes[closes.length - 1]);
      if (!Number.isFinite(price) || price <= 0) continue;

      const prevClose = Number(meta.chartPreviousClose ?? meta.previousClose ?? price);
      const safePrev = Number.isFinite(prevClose) && prevClose > 0 ? prevClose : price;

      let rvol = 1.0;
      let turnover24hUsdM = 0;

      if (pairedBars.length >= 6) {
        // Use the higher of the live partial bar and just-closed completed bar so a fresh 2-min bar doesn't zero out RVOL
        const lastIdx = pairedBars.length - 1;
        const completedIdx = pairedBars.length - 2;
        const recentPeak = Math.max(pairedBars[lastIdx].vol, pairedBars[completedIdx].vol);
        const refHour = pairedBars[completedIdx].utcHour;

        // Compare against same-session UTC hours over the past 5 days when available to avoid Asian vs NY distortion
        const historyBars = pairedBars.slice(0, Math.max(0, pairedBars.length - 2));
        const sameSessionBars =
          refHour >= 0
            ? historyBars.filter((b) => b.utcHour >= 0 && Math.abs(b.utcHour - refHour) <= 1)
            : [];

        const baselinePool =
          sameSessionBars.length >= 3
            ? sameSessionBars.map((b) => b.vol)
            : historyBars.slice(-24).map((b) => b.vol);

        let avgBase = recentPeak;
        if (baselinePool.length > 0) {
          const sorted = [...baselinePool].sort((a, b) => a - b);
          const median = sorted[Math.floor(sorted.length / 2)];
          const mean = baselinePool.reduce((s, v) => s + v, 0) / baselinePool.length;
          avgBase = median * 0.55 + mean * 0.45;
        }
        rvol = avgBase > 0 ? Math.min(4.5, Math.max(0.25, roundTo(recentPeak / avgBase, 2))) : 1.0;

        const sum24 = pairedBars.slice(-24).reduce((s, b) => s + b.vol, 0);
        const unitUsd = contractBaseUnits > 0 ? contractBaseUnits * price : price;
        turnover24hUsdM = roundTo((sum24 * unitUsd) / 1e6, 1);
      }

      return {
        price,
        prevClose: safePrev,
        rvol,
        turnover24hUsdM,
      };
    } catch {
      // try fallback host
    }
  }
  return null;
}

const TRACKED_STABLECOINS: {
  symbol: string;
  nameAr: string;
  nameEn: string;
  pegCurrency: 'USD' | 'EUR';
}[] = [
  { symbol: 'USDT', nameAr: 'تيثر دولار (Tether USDT)', nameEn: 'Tether USD (USDT)', pegCurrency: 'USD' },
  { symbol: 'USDC', nameAr: 'سيركل دولار (Circle USDC)', nameEn: 'Circle USD Coin (USDC)', pegCurrency: 'USD' },
  { symbol: 'USDe', nameAr: 'إيثينا دولار (Ethena USDe)', nameEn: 'Ethena USDe', pegCurrency: 'USD' },
  { symbol: 'DAI', nameAr: 'داي المستقرة (Maker DAI)', nameEn: 'MakerDAO DAI', pegCurrency: 'USD' },
  { symbol: 'PYUSD', nameAr: 'باي بال دولار (PayPal USD)', nameEn: 'PayPal USD (PYUSD)', pegCurrency: 'USD' },
  { symbol: 'EURC', nameAr: 'يورو سيركل الرقمي (EURC)', nameEn: 'Circle Euro Coin (EURC)', pegCurrency: 'EUR' },
  { symbol: 'FDUSD', nameAr: 'فيرست ديجيتال (FDUSD)', nameEn: 'First Digital USD (FDUSD)', pegCurrency: 'USD' },
];

async function refreshLiquidityFlows(): Promise<LiquidityFlowSnapshot> {
  const [dxySpot, uupEtf, eurFut, gbpFut, jpyFut, llamaRes] = await Promise.all([
    fetchYahooHourlyFlow('DX-Y.NYB', 0),
    fetchYahooHourlyFlow('UUP', 0),
    fetchYahooHourlyFlow('6E=F', 125_000),
    fetchYahooHourlyFlow('6B=F', 62_500),
    fetchYahooHourlyFlow('6J=F', 12_500_000),
    fetch('https://stablecoins.llama.fi/stablecoins?includePrices=true', {
      headers: { 'User-Agent': BROWSER_UA, Accept: 'application/json' },
      signal: AbortSignal.timeout(6000),
    })
      .then((r) => (r.ok ? r.json() : null))
      .catch(() => null),
  ]);

  const eurUsdSpot = eurFut?.price && eurFut.price > 0.5 ? eurFut.price : 1.085;
  const stablecoins: StablecoinFlowItem[] = [];
  let totalStablecoinCapUsdB = 0;
  let totalStablecoinFlow24hUsdM = 0;
  let totalStablecoinFlow7dUsdM = 0;

  const trackedSet = new Set(TRACKED_STABLECOINS.map((m) => m.symbol.toUpperCase()));
  const peggedAssets: any[] = llamaRes?.peggedAssets || [];
  if (peggedAssets.length > 0) {
    for (const asset of peggedAssets) {
      const sym = String(asset?.symbol || '').toUpperCase();
      const cap = Number(asset?.circulating?.peggedUSD ?? 0);
      if (!Number.isFinite(cap) || cap <= 0) continue;

      totalStablecoinCapUsdB += cap / 1e9;

      // Guard against newly indexed or metadata-lacking stablecoins poisoning 24h/7d net flows
      const rawPrevD = Number(asset?.circulatingPrevDay?.peggedUSD ?? NaN);
      const rawPrevW = Number(asset?.circulatingPrevWeek?.peggedUSD ?? NaN);
      const hasValidPrevD =
        Number.isFinite(rawPrevD) &&
        rawPrevD > 0 &&
        (trackedSet.has(sym) || cap >= 2e9 || Math.abs(cap - rawPrevD) / rawPrevD <= 0.35);
      const hasValidPrevW =
        Number.isFinite(rawPrevW) &&
        rawPrevW > 0 &&
        (trackedSet.has(sym) || cap >= 2e9 || Math.abs(cap - rawPrevW) / rawPrevW <= 0.65);

      if (hasValidPrevD) {
        totalStablecoinFlow24hUsdM += (cap - rawPrevD) / 1e6;
      }
      if (hasValidPrevW) {
        totalStablecoinFlow7dUsdM += (cap - rawPrevW) / 1e6;
      }
    }

    for (const meta of TRACKED_STABLECOINS) {
      const match = peggedAssets.find(
        (a: any) => String(a?.symbol || '').toUpperCase() === meta.symbol.toUpperCase()
      );
      if (!match) continue;

      const fxScale = meta.pegCurrency === 'EUR' ? eurUsdSpot : 1;
      const rawCur =
        Number(match?.circulating?.peggedUSD) ||
        Number(match?.circulating?.peggedEUR || 0) * fxScale;
      const rawPrevD =
        Number(match?.circulatingPrevDay?.peggedUSD) ||
        Number(match?.circulatingPrevDay?.peggedEUR || 0) * fxScale ||
        rawCur;
      const rawPrevW =
        Number(match?.circulatingPrevWeek?.peggedUSD) ||
        Number(match?.circulatingPrevWeek?.peggedEUR || 0) * fxScale ||
        rawCur;

      if (!Number.isFinite(rawCur) || rawCur <= 0) continue;

      const supplyUsdB = roundTo(rawCur / 1e9, 2);
      const flow24hUsdM = roundTo((rawCur - rawPrevD) / 1e6, 1);
      const flow7dUsdM = roundTo((rawCur - rawPrevW) / 1e6, 1);
      const flow24hPct = rawPrevD > 0 ? roundTo(((rawCur - rawPrevD) / rawPrevD) * 100, 2) : 0;

      const surgeThresholdM = meta.pegCurrency === 'EUR' ? 18 : 220;
      const surgeThresholdPct = meta.pegCurrency === 'EUR' ? 3.0 : 0.9;

      let direction: LiquidityDirection = 'NEUTRAL';
      let isMassiveSurge = false;
      if (flow24hUsdM >= surgeThresholdM || (flow24hUsdM >= 60 && flow24hPct >= surgeThresholdPct)) {
        direction = 'MASSIVE_INFLOW';
        isMassiveSurge = true;
      } else if (
        flow24hUsdM <= -surgeThresholdM ||
        (flow24hUsdM <= -60 && flow24hPct <= -surgeThresholdPct)
      ) {
        direction = 'MASSIVE_OUTFLOW';
        isMassiveSurge = true;
      } else if (flow24hUsdM >= 15) {
        direction = 'INFLOW';
      } else if (flow24hUsdM <= -15) {
        direction = 'OUTFLOW';
      }

      stablecoins.push({
        symbol: meta.symbol,
        pegCurrency: meta.pegCurrency,
        nameAr: meta.nameAr,
        nameEn: meta.nameEn,
        supplyUsdB,
        flow24hUsdM,
        flow7dUsdM,
        flow24hPct,
        direction,
        isMassiveSurge,
      });
    }
  }

  totalStablecoinCapUsdB = roundTo(totalStablecoinCapUsdB, 2);
  totalStablecoinFlow24hUsdM = roundTo(totalStablecoinFlow24hUsdM, 1);
  totalStablecoinFlow7dUsdM = roundTo(totalStablecoinFlow7dUsdM, 1);

  const currencies: CurrencyLiquidityItem[] = [];

  const classifyCurrency = (
    chgPct: number,
    rvol: number
  ): { direction: LiquidityDirection; isMassiveSurge: boolean } => {
    if (rvol >= 1.5 && chgPct >= 0.22) return { direction: 'MASSIVE_INFLOW', isMassiveSurge: true };
    if (rvol >= 1.5 && chgPct <= -0.22) return { direction: 'MASSIVE_OUTFLOW', isMassiveSurge: true };
    if (chgPct >= 0.14 || (rvol >= 1.25 && chgPct > 0.05)) return { direction: 'INFLOW', isMassiveSurge: false };
    if (chgPct <= -0.14 || (rvol >= 1.25 && chgPct < -0.05)) return { direction: 'OUTFLOW', isMassiveSurge: false };
    return { direction: 'NEUTRAL', isMassiveSurge: false };
  };

  if (dxySpot || uupEtf) {
    const refPrice = dxySpot?.price ?? uupEtf!.price;
    const refPrev = dxySpot?.prevClose ?? uupEtf!.prevClose;
    const chgPct = refPrev > 0 ? roundTo(((refPrice - refPrev) / refPrev) * 100, 2) : 0;
    const rvol = uupEtf?.rvol ?? 1.0;
    const { direction, isMassiveSurge } = classifyCurrency(chgPct, rvol);
    currencies.push({
      code: 'USD',
      tickerLabel: 'DXY / UUP',
      nameAr: 'الدولار الأمريكي (USD Index)',
      nameEn: 'US Dollar Liquidity (DXY / UUP)',
      price: roundTo(refPrice, 3),
      changePct: chgPct,
      rvol,
      volumeHeadlineUsdM: uupEtf?.turnover24hUsdM ?? 0,
      direction,
      isMassiveSurge,
      marketImpactAr:
        direction === 'MASSIVE_INFLOW' || direction === 'INFLOW'
          ? 'قوة سيولة الدولار تضغط هبوطياً على الذهب واليورو والبيتكوين'
          : direction === 'MASSIVE_OUTFLOW' || direction === 'OUTFLOW'
          ? 'خروج سيولة من الدولار يدعم انطلاقة الذهب واليورو والأصول الرقمية'
          : 'سيولة متزنة للدولار — السوق ينتظر محفزاً اقتصادياً',
      marketImpactEn:
        direction === 'MASSIVE_INFLOW' || direction === 'INFLOW'
          ? 'Strong USD capital inflow weighs on Gold, EUR/USD, and Crypto'
          : direction === 'MASSIVE_OUTFLOW' || direction === 'OUTFLOW'
          ? 'USD liquidity rotation supports rallies in Gold, EUR, and BTC/ETH'
          : 'Balanced USD institutional volume; awaiting macro catalyst',
    });
  }

  if (eurFut) {
    const chgPct = eurFut.prevClose > 0 ? roundTo(((eurFut.price - eurFut.prevClose) / eurFut.prevClose) * 100, 2) : 0;
    const { direction, isMassiveSurge } = classifyCurrency(chgPct, eurFut.rvol);
    currencies.push({
      code: 'EUR',
      tickerLabel: 'EUR/USD · 6E=F',
      nameAr: 'اليورو الأوروبي (CME Euro FX)',
      nameEn: 'Euro Institutional Flow (6E=F)',
      price: roundTo(eurFut.price, 4),
      changePct: chgPct,
      rvol: eurFut.rvol,
      volumeHeadlineUsdM: eurFut.turnover24hUsdM,
      direction,
      isMassiveSurge,
      marketImpactAr:
        direction === 'MASSIVE_INFLOW' || direction === 'INFLOW'
          ? 'تدفّق سيولة قوي نحو اليورو يضعف مؤشر الدولار ويدعم صعود الذهب'
          : direction === 'MASSIVE_OUTFLOW' || direction === 'OUTFLOW'
          ? 'ضغط بيعي وسيولة خارجة من اليورو تعزز قوة الدولار مؤقتاً'
          : 'تدفقات متزنة لعقود اليورو في بورصة CME',
      marketImpactEn:
        direction === 'MASSIVE_INFLOW' || direction === 'INFLOW'
          ? 'Heavy EUR institutional buying softens DXY and boosts Gold'
          : direction === 'MASSIVE_OUTFLOW' || direction === 'OUTFLOW'
          ? 'EUR capital outflow strengthens DXY and caps precious metals'
          : 'Steady institutional turnover in CME Euro FX contracts',
    });
  }

  if (gbpFut) {
    const chgPct = gbpFut.prevClose > 0 ? roundTo(((gbpFut.price - gbpFut.prevClose) / gbpFut.prevClose) * 100, 2) : 0;
    const { direction, isMassiveSurge } = classifyCurrency(chgPct, gbpFut.rvol);
    currencies.push({
      code: 'GBP',
      tickerLabel: 'GBP/USD · 6B=F',
      nameAr: 'الجنيه الإسترليني (CME GBP)',
      nameEn: 'British Pound Flow (6B=F)',
      price: roundTo(gbpFut.price, 4),
      changePct: chgPct,
      rvol: gbpFut.rvol,
      volumeHeadlineUsdM: gbpFut.turnover24hUsdM,
      direction,
      isMassiveSurge,
      marketImpactAr:
        chgPct >= 0
          ? 'تدفقات إيجابية في الإسترليني تؤكد ضعف الدولار واتساع شهية المخاطرة'
          : 'تراجع الإسترليني يشير إلى تحوّل سيولة نحو الدولار كملاذ نقدي',
      marketImpactEn:
        chgPct >= 0
          ? 'Positive GBP flow confirms broader USD softness & risk appetite'
          : 'GBP outflow points to defensive USD cash rotation',
    });
  }

  if (jpyFut) {
    const chgPct = jpyFut.prevClose > 0 ? roundTo(((jpyFut.price - jpyFut.prevClose) / jpyFut.prevClose) * 100, 2) : 0;
    const { direction, isMassiveSurge } = classifyCurrency(chgPct, jpyFut.rvol);
    currencies.push({
      code: 'JPY',
      tickerLabel: 'JPY/USD · 6J=F',
      nameAr: 'الين الياباني (ملاذ آمن)',
      nameEn: 'Japanese Yen Flow (6J=F)',
      price: roundTo(jpyFut.price, 6),
      changePct: chgPct,
      rvol: jpyFut.rvol,
      volumeHeadlineUsdM: jpyFut.turnover24hUsdM,
      direction,
      isMassiveSurge,
      marketImpactAr:
        chgPct >= 0.25
          ? 'اندفاع سيولة التحوط نحو الين يرفع احتمالية صعود الذهب وتقلب الأسهم'
          : 'استقرار الين يشير إلى غياب ذعر الكاري تريد حالياً',
      marketImpactEn:
        chgPct >= 0.25
          ? 'Safe-haven JPY inflow aligns with higher Gold demand & carry unwind'
          : 'Calm JPY flow indicates no acute carry-trade liquidation',
    });
  }

  const surgeStables = stablecoins.filter((s) => s.isMassiveSurge);
  const surgeCurrencies = currencies.filter((c) => c.isMassiveSurge);
  const tier1NetFlowM =
    (stablecoins.find((s) => s.symbol === 'USDT')?.flow24hUsdM ?? 0) +
    (stablecoins.find((s) => s.symbol === 'USDC')?.flow24hUsdM ?? 0);
  const netStableMassive = Math.abs(totalStablecoinFlow24hUsdM) >= 350;
  const hasMassiveAlert = surgeStables.length > 0 || surgeCurrencies.length > 0 || netStableMassive;

  const usdItem = currencies.find((c) => c.code === 'USD');
  const eurItem = currencies.find((c) => c.code === 'EUR');

  let overallRegime: LiquidityFlowSnapshot['overallRegime'] = 'BALANCED';
  if (
    totalStablecoinFlow24hUsdM >= 250 ||
    (surgeStables.some((s) => s.direction === 'MASSIVE_INFLOW') && totalStablecoinFlow24hUsdM > 0)
  ) {
    overallRegime = 'RISK_ON_CRYPTO_INFLOW';
  } else if (
    totalStablecoinFlow24hUsdM <= -250 ||
    (surgeStables.some((s) => s.direction === 'MASSIVE_OUTFLOW') && tier1NetFlowM < -120)
  ) {
    overallRegime = 'RISK_OFF_STABLE_OUTFLOW';
  } else if (usdItem?.direction === 'MASSIVE_INFLOW') {
    overallRegime = 'USD_DOMINANCE_SQUEEZE';
  } else if (eurItem?.direction === 'MASSIVE_INFLOW') {
    overallRegime = 'EUR_ROTATION_INFLOW';
  }

  const formattedTotalFlow = formatSignedUsdMServer(totalStablecoinFlow24hUsdM);
  let alertHeadlineAr = 'تدفقات السيولة النقدية والعملات المستقرة متوازنة حالياً';
  let alertHeadlineEn = 'Fiat & Stablecoin Institutional Liquidity Flows Are Balanced';
  let alertDetailAr = `إجمالي صافي تدفق العملات المستقرة خلال 24 ساعة: ${formattedTotalFlow} من إجمالي معروض $${totalStablecoinCapUsdB}B.`;
  let alertDetailEn = `Aggregate 24h stablecoin net mint/burn flow: ${formattedTotalFlow} across $${totalStablecoinCapUsdB}B total supply.`;

  if (hasMassiveAlert) {
    const partsAr: string[] = [];
    const partsEn: string[] = [];

    for (const st of surgeStables) {
      const fmtSt = formatSignedUsdMServer(st.flow24hUsdM);
      partsAr.push(
        st.flow24hUsdM >= 0
          ? `سيولة ضخمة داخلة لـ ${st.symbol} (${fmtSt} / 24س)`
          : `سحب سيولة ضخم من ${st.symbol} (${fmtSt} / 24س)`
      );
      partsEn.push(
        `${st.symbol} ${st.flow24hUsdM >= 0 ? 'Massive Mint/Inflow' : 'Heavy Burn/Outflow'} (${fmtSt} 24h)`
      );
    }

    for (const fx of surgeCurrencies) {
      partsAr.push(
        fx.direction === 'MASSIVE_INFLOW'
          ? `اندفاع سيولة مؤسساتية على ${fx.nameAr} (RVOL ${fx.rvol}×)`
          : `خروج سيولة مكثف من ${fx.nameAr} (RVOL ${fx.rvol}×)`
      );
      partsEn.push(
        `${fx.code} ${fx.direction === 'MASSIVE_INFLOW' ? 'Institutional Surge Inflow' : 'Heavy Outflow'} (RVOL ${fx.rvol}×)`
      );
    }

    if (partsAr.length === 0 && netStableMassive) {
      partsAr.push(
        totalStablecoinFlow24hUsdM >= 0
          ? `ضخ سيولة مستقرة جماعي للسوق (${formattedTotalFlow} / 24س)`
          : `انكماش سيولة مستقرة جماعي (${formattedTotalFlow} / 24س)`
      );
      partsEn.push(
        `Aggregate Stablecoin ${totalStablecoinFlow24hUsdM >= 0 ? 'Net Inflow Surge' : 'Net Outflow'} (${formattedTotalFlow} 24h)`
      );
    }

    alertHeadlineAr = `تنبيه سيولة ضخمة: ${partsAr.slice(0, 2).join(' · ')}`;
    alertHeadlineEn = `MASSIVE LIQUIDITY ALERT: ${partsEn.slice(0, 2).join(' · ')}`;

    alertDetailAr =
      overallRegime === 'RISK_ON_CRYPTO_INFLOW'
        ? `السيولة المستقرة الجديدة (Dry Powder: ${formattedTotalFlow}) ترفع احتمالية اندفاع شرائي في البيتكوين والإيثيريوم وتوسّع سيولة السوق.`
        : overallRegime === 'RISK_OFF_STABLE_OUTFLOW'
        ? `انكماش وحرق سيولة مستقرة (${formattedTotalFlow}) يقلّص القوة الشرائية الفورية ويفرض حذراً تكتيكياً على العملات الرقمية.`
        : overallRegime === 'USD_DOMINANCE_SQUEEZE'
        ? 'تركّز السيولة المؤسساتية في الدولار (USD) يرفع احتمالية ضغط هبوطي على الذهب واليورو والعملات الرقمية.'
        : 'مراقبة التحوّل في تدفق السيولة بين العملات الرئيسية والمستقرة لتأكيد اتجاه الاختراق القادم.';
    alertDetailEn =
      overallRegime === 'RISK_ON_CRYPTO_INFLOW'
        ? `Fresh stablecoin dry powder (${formattedTotalFlow}) fuels bullish liquidity expansion on BTC & ETH.`
        : overallRegime === 'RISK_OFF_STABLE_OUTFLOW'
        ? `Significant stablecoin redemption/outflow (${formattedTotalFlow}) drains spot buying power and warrants tactical caution on BTC & ETH.`
        : overallRegime === 'USD_DOMINANCE_SQUEEZE'
        ? 'Concentrated institutional USD buying creates short-term headwinds for Gold, EUR, and Risk assets.'
        : 'Monitor major FX vs Stablecoin capital rotation to confirm the next directional breakout.';
  }

  return {
    updatedAtIso: new Date().toISOString(),
    overallRegime,
    hasMassiveAlert,
    alertHeadlineAr,
    alertHeadlineEn,
    alertDetailAr,
    alertDetailEn,
    totalStablecoinCapUsdB,
    totalStablecoinFlow24hUsdM,
    totalStablecoinFlow7dUsdM,
    currencies,
    stablecoins,
    sources: 'DefiLlama Stablecoin Treasury API + CME FX Futures & UUP Institutional Flow',
  };
}

async function getLiveLiquidityFlows(force = false): Promise<LiquidityFlowSnapshot> {
  const now = Date.now();
  if (!force && cachedLiquidityFlows) {
    const age = now - cachedLiquidityFlows.ts;
    if (age < 45_000) return cachedLiquidityFlows.data;
    if (age < 180_000) {
      if (!inflightLiquidityPromise) {
        inflightLiquidityPromise = refreshLiquidityFlows()
          .then((data) => {
            cachedLiquidityFlows = { ts: Date.now(), data };
            return data;
          })
          .finally(() => {
            inflightLiquidityPromise = null;
          });
      }
      return cachedLiquidityFlows.data;
    }
  }

  if (!inflightLiquidityPromise) {
    inflightLiquidityPromise = refreshLiquidityFlows()
      .then((data) => {
        cachedLiquidityFlows = { ts: Date.now(), data };
        return data;
      })
      .finally(() => {
        inflightLiquidityPromise = null;
      });
  }
  return inflightLiquidityPromise;
}

export async function getLiveMacroSnapshot(force = false): Promise<LiveMacroResponse> {
  const [rawGauges, calendarData, marketSnap, liquidityFlows] = await Promise.all([
    getRawVolatilityGauges(force),
    fetchLiveEconomicCalendar(force),
    getLiveMarketSnapshot(false).catch(() => null),
    getLiveLiquidityFlows(force).catch(() => undefined),
  ]);

  const goldInst = marketSnap?.instruments.find((i) => i.symbol === 'XAUUSD');
  const oilInst = marketSnap?.instruments.find((i) => i.symbol === 'USOIL');

  const goldPrice = goldInst?.price ?? 0;
  const oilPrice = oilInst?.price ?? 0;
  const goldAtr1H = goldInst?.atr14;
  const oilAtr1H = oilInst?.atr14;

  const volatilityGauges: LiveVolatilityGauge[] = [];

  // 1. CBOE Gold Volatility Index (^GVZ)
  if (rawGauges.GVZ) {
    const val = roundTo(rawGauges.GVZ.price, 2);
    const prev = roundTo(rawGauges.GVZ.prevClose, 2);
    const chg = roundTo(val - prev, 2);
    const chgPct = prev > 0 ? roundTo((chg / prev) * 100, 2) : 0;
    const dailyPct = roundTo(val / Math.sqrt(252), 2);
    const dailyUsd = goldPrice > 0 ? roundTo((goldPrice * (val / 100)) / Math.sqrt(252), 2) : undefined;

    const regime: LiveVolatilityGauge['regime'] =
      val >= 28 ? 'EXTREME' : val >= 20 ? 'ELEVATED' : val >= 14 ? 'NORMAL' : 'CALM';

    volatilityGauges.push({
      symbol: 'GVZ',
      yahooTicker: '^GVZ',
      titleAr: 'مؤشر تذبذب الذهب المؤسساتي (CBOE GVZ)',
      titleEn: 'CBOE Gold Implied Volatility Index (^GVZ)',
      value: val,
      prevClose: prev,
      change: chg,
      changePct: chgPct,
      high24h: roundTo(rawGauges.GVZ.high24h, 2),
      low24h: roundTo(rawGauges.GVZ.low24h, 2),
      unit: '%',
      regime,
      regimeAr:
        regime === 'EXTREME'
          ? 'تذبذب عنيف جداً'
          : regime === 'ELEVATED'
          ? 'تذبذب مؤسساتي مرتفع'
          : regime === 'NORMAL'
          ? 'تذبذب طبيعي متزن'
          : 'هدوء سعري',
      regimeEn:
        regime === 'EXTREME'
          ? 'EXTREME VOLATILITY'
          : regime === 'ELEVATED'
          ? 'ELEVATED IMPLIED VOL'
          : regime === 'NORMAL'
          ? 'NORMAL REGIME'
          : 'LOW VOLATILITY',
      impliedDailyMovePct: dailyPct,
      impliedDailyMoveUsd: dailyUsd,
      realizedAtr1H: goldAtr1H,
      noteAr: dailyUsd
        ? `النطاق اليومي المتوقع للذهب (1σ): ±$${dailyUsd} (±${dailyPct}%) · ATR(1H): $${goldAtr1H ?? '—'}`
        : `التذبذب الضمني السنوي لعقود خيارات الذهب في بورصة CBOE`,
      noteEn: dailyUsd
        ? `1σ Implied Daily Gold Range: ±$${dailyUsd} (±${dailyPct}%) · Live 1H ATR: $${goldAtr1H ?? '—'}`
        : `Real-time CBOE 30-day implied volatility on Gold options`,
    });
  }

  // 2. CBOE Crude Oil Volatility Index (^OVX)
  if (rawGauges.OVX) {
    const val = roundTo(rawGauges.OVX.price, 2);
    const prev = roundTo(rawGauges.OVX.prevClose, 2);
    const chg = roundTo(val - prev, 2);
    const chgPct = prev > 0 ? roundTo((chg / prev) * 100, 2) : 0;
    const dailyPct = roundTo(val / Math.sqrt(252), 2);
    const dailyUsd = oilPrice > 0 ? roundTo((oilPrice * (val / 100)) / Math.sqrt(252), 2) : undefined;

    const regime: LiveVolatilityGauge['regime'] =
      val >= 52 ? 'EXTREME' : val >= 36 ? 'ELEVATED' : val >= 25 ? 'NORMAL' : 'CALM';

    volatilityGauges.push({
      symbol: 'OVX',
      yahooTicker: '^OVX',
      titleAr: 'مؤشر تذبذب البترول المؤسساتي (CBOE OVX)',
      titleEn: 'CBOE Crude Oil Volatility Index (^OVX)',
      value: val,
      prevClose: prev,
      change: chg,
      changePct: chgPct,
      high24h: roundTo(rawGauges.OVX.high24h, 2),
      low24h: roundTo(rawGauges.OVX.low24h, 2),
      unit: '%',
      regime,
      regimeAr:
        regime === 'EXTREME'
          ? 'تذبذب طاقة عنيف'
          : regime === 'ELEVATED'
          ? 'تذبذب مرتفع'
          : regime === 'NORMAL'
          ? 'تذبذب معتدل'
          : 'هدوء نسبي',
      regimeEn:
        regime === 'EXTREME'
          ? 'EXTREME ENERGY VOL'
          : regime === 'ELEVATED'
          ? 'ELEVATED IMPLIED VOL'
          : regime === 'NORMAL'
          ? 'NORMAL REGIME'
          : 'CALM REGIME',
      impliedDailyMovePct: dailyPct,
      impliedDailyMoveUsd: dailyUsd,
      realizedAtr1H: oilAtr1H,
      noteAr: dailyUsd
        ? `النطاق اليومي المتوقع للبترول (1σ): ±$${dailyUsd} (±${dailyPct}%) · ATR(1H): $${oilAtr1H ?? '—'}`
        : `التذبذب الضمني الحقيقي لعقود خيارات النفط الخام في بورصة CBOE`,
      noteEn: dailyUsd
        ? `1σ Implied Daily WTI Range: ±$${dailyUsd} (±${dailyPct}%) · Live 1H ATR: $${oilAtr1H ?? '—'}`
        : `Real-time CBOE implied volatility on WTI Crude Oil options`,
    });
  }

  // 3. CBOE S&P 500 Volatility Index (^VIX)
  if (rawGauges.VIX) {
    const val = roundTo(rawGauges.VIX.price, 2);
    const prev = roundTo(rawGauges.VIX.prevClose, 2);
    const chg = roundTo(val - prev, 2);
    const chgPct = prev > 0 ? roundTo((chg / prev) * 100, 2) : 0;

    const regime: LiveVolatilityGauge['regime'] =
      val >= 28 ? 'EXTREME' : val >= 20 ? 'ELEVATED' : val >= 14 ? 'NORMAL' : 'CALM';

    volatilityGauges.push({
      symbol: 'VIX',
      yahooTicker: '^VIX',
      titleAr: 'مؤشر الخوف والسيولة المؤسساتي (CBOE VIX)',
      titleEn: 'CBOE Market Volatility & Fear Gauge (^VIX)',
      value: val,
      prevClose: prev,
      change: chg,
      changePct: chgPct,
      high24h: roundTo(rawGauges.VIX.high24h, 2),
      low24h: roundTo(rawGauges.VIX.low24h, 2),
      unit: 'pts',
      regime,
      regimeAr:
        regime === 'EXTREME'
          ? 'ذعر سيولة (Risk-Off)'
          : regime === 'ELEVATED'
          ? 'حذر مؤسساتي مرتفع'
          : regime === 'NORMAL'
          ? 'شهية مخاطرة متوازنة'
          : 'استقرار مؤسساتي',
      regimeEn:
        regime === 'EXTREME'
          ? 'RISK-OFF STRESS'
          : regime === 'ELEVATED'
          ? 'ELEVATED CAUTION'
          : regime === 'NORMAL'
          ? 'BALANCED FLOW'
          : 'CALM LIQUIDITY',
      noteAr:
        val >= 20
          ? 'ارتفاع VIX فوق 20 يزيد تدفقات الملاذ الآمن نحو الذهب ويوسع ذيول الشموع'
          : 'استقرار VIX يدعم احترام المستويات الفنية ومناطق الـ FVG بدقة عالية',
      noteEn:
        val >= 20
          ? 'VIX > 20 signals institutional hedging demand & wider intraday stop sweeps'
          : 'Sub-20 VIX favors clean technical structure & high-probability FVG reactions',
    });
  }

  // 4. US 10-Year Treasury Yield (^TNX)
  if (rawGauges.US10Y) {
    const val = roundTo(rawGauges.US10Y.price, 3);
    const prev = roundTo(rawGauges.US10Y.prevClose, 3);
    const chg = roundTo(val - prev, 3);
    const chgPct = prev > 0 ? roundTo((chg / prev) * 100, 2) : 0;
    const bps = Math.round(chg * 100);

    const regime: LiveVolatilityGauge['regime'] =
      Math.abs(bps) >= 10 ? 'EXTREME' : Math.abs(bps) >= 5 ? 'ELEVATED' : 'NORMAL';

    volatilityGauges.push({
      symbol: 'US10Y',
      yahooTicker: '^TNX',
      titleAr: 'عائد السندات الأمريكية 10 سنوات (US10Y)',
      titleEn: 'U.S. 10-Year Treasury Yield (^TNX)',
      value: val,
      prevClose: prev,
      change: chg,
      changePct: chgPct,
      high24h: roundTo(rawGauges.US10Y.high24h, 3),
      low24h: roundTo(rawGauges.US10Y.low24h, 3),
      unit: '%',
      regime,
      regimeAr:
        chg > 0.015
          ? `صاعد (${bps > 0 ? '+' : ''}${bps} نقطة أساس) · ضغط بيعي على الذهب`
          : chg < -0.015
          ? `هابط (${bps} نقطة أساس) · داعم لصعود الذهب`
          : 'مستقر خلال الجلسة',
      regimeEn:
        chg > 0.015
          ? `RISING (+${bps} bps) · Headwind for Gold`
          : chg < -0.015
          ? `FALLING (${bps} bps) · Tailwind for Gold`
          : 'STABLE YIELD REGIME',
      noteAr: `الارتباط العكسي المؤسساتي مع الذهب: تحرك اليوم ${bps >= 0 ? '+' : ''}${bps} bps من الإغلاق السابق (${prev}%)`,
      noteEn: `Primary inverse macro driver for XAU/USD: ${bps >= 0 ? '+' : ''}${bps} bps vs prior close (${prev}%)`,
    });
  }

  // Evaluate Real-Time Institutional Trading Window Guard
  const nowMs = Date.now();
  const blackoutEvent = calendarData.events.find(
    (e) =>
      e.impact === 'HIGH' &&
      e.timestampMs - nowMs <= 30 * 60 * 1000 &&
      e.timestampMs - nowMs >= -15 * 60 * 1000
  );
  const cautionEvent = calendarData.events.find(
    (e) =>
      e.impact === 'HIGH' &&
      e.timestampMs - nowMs > 30 * 60 * 1000 &&
      e.timestampMs - nowMs <= 120 * 60 * 1000
  );
  const extremeVol = volatilityGauges.some((g) => g.regime === 'EXTREME');

  let tradingWindowStatus: LiveMacroResponse['tradingWindowStatus'] = 'CLEAR';
  let tradingWindowAr =
    'نافذة التداول صافية حالياً — لا توجد أخبار عالية التأثير خلال الـ 120 دقيقة القادمة';
  let tradingWindowEn =
    'Trading Window Clear — No Tier-1 macro releases within the next 120 minutes';

  if (blackoutEvent) {
    tradingWindowStatus = 'BLACKOUT';
    tradingWindowAr = `حظر تداول لحظي (Blackout): خبر عالي التأثير (${blackoutEvent.titleAr}) يصدر الآن/خلال دقائق — انتظر هدوء السيولة`;
    tradingWindowEn = `ACTIVE NEWS BLACKOUT: High-impact catalyst (${blackoutEvent.titleEn}) within [-30m, +15m] release window`;
  } else if (cautionEvent || extremeVol) {
    tradingWindowStatus = 'CAUTION';
    tradingWindowAr = cautionEvent
      ? `حذر مؤسساتي: حدث عالي التأثير يقترب (${cautionEvent.titleAr}) — التزم بتقليص المخاطرة`
      : 'حذر تذبذب مرتفع: مؤشرات التذبذب الضمني في بورصة CBOE مرتفعة — التزم بـ ATR الكامل في وقف الخسارة';
    tradingWindowEn = cautionEvent
      ? `Pre-Release Caution: Tier-1 catalyst (${cautionEvent.titleEn}) approaching within 2 hours`
      : 'Elevated Volatility Regime: CBOE implied volatility is high — enforce full ATR-calibrated stops';
  }

  return {
    isLive: volatilityGauges.length > 0 || calendarData.events.length > 0,
    updatedAtIso: new Date(nowMs).toISOString(),
    calendarSource: calendarData.source,
    volatilitySource: 'CBOE Real-Time Volatility Indices (^GVZ · ^OVX · ^VIX · ^TNX)',
    tradingWindowStatus,
    tradingWindowAr,
    tradingWindowEn,
    volatilityGauges,
    events: calendarData.events,
    liquidityFlows,
  };
}
