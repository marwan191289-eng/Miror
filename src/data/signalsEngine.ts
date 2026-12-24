import { LiveMarketResponse, SignalSymbol } from '../types/market';

export interface ContractSpec {
  symbol: SignalSymbol;
  contractSize: number; // units per 1.00 Standard Lot
  decimals: number;
  pipSize: number; // standard pip/tick increment
  unitAr: string;
  unitEn: string;
  lotDescAr: string;
  lotDescEn: string;
}

export const CONTRACT_SPECS: Record<SignalSymbol, ContractSpec> = {
  XAUUSD: {
    symbol: 'XAUUSD',
    contractSize: 100,
    decimals: 2,
    pipSize: 0.1,
    unitAr: 'أونصة',
    unitEn: 'oz',
    lotDescAr: '1 لوت قياسي = 100 أونصة ذهب (حركة 1$ = 100$)',
    lotDescEn: '1 Standard Lot = 100 oz (each $1.00 move = $100)',
  },
  USOIL: {
    symbol: 'USOIL',
    contractSize: 1000,
    decimals: 2,
    pipSize: 0.01,
    unitAr: 'برميل',
    unitEn: 'bbl',
    lotDescAr: '1 لوت قياسي = 1,000 برميل نفط (حركة 1$ = 1,000$)',
    lotDescEn: '1 Standard Lot = 1,000 bbl (each $1.00 move = $1,000)',
  },
  BTCUSD: {
    symbol: 'BTCUSD',
    contractSize: 1,
    decimals: 2,
    pipSize: 1.0,
    unitAr: 'بيتكوين (BTC)',
    unitEn: 'BTC',
    lotDescAr: '1 لوت قياسي = 1.00 بيتكوين (حركة 100$ = 100$)',
    lotDescEn: '1 Standard Lot = 1.00 BTC (each $100 move = $100)',
  },
  ETHUSD: {
    symbol: 'ETHUSD',
    contractSize: 10,
    decimals: 2,
    pipSize: 0.1,
    unitAr: 'إيثيريوم (ETH)',
    unitEn: 'ETH',
    lotDescAr: '1 لوت قياسي = 10.0 إيثيريوم (حركة 1$ = 10$)',
    lotDescEn: '1 Standard Lot = 10.0 ETH (each $1.00 move = $10)',
  },
  XAGUSD: {
    symbol: 'XAGUSD',
    contractSize: 5000,
    decimals: 3,
    pipSize: 0.01,
    unitAr: 'أونصة فضة',
    unitEn: 'oz',
    lotDescAr: '1 لوت قياسي = 5,000 أونصة فضة (حركة 1$ = 5,000$)',
    lotDescEn: '1 Standard Lot = 5,000 oz (each $1.00 move = $5,000)',
  },
  UKOIL: {
    symbol: 'UKOIL',
    contractSize: 1000,
    decimals: 2,
    pipSize: 0.01,
    unitAr: 'برميل برنت',
    unitEn: 'bbl',
    lotDescAr: '1 لوت قياسي = 1,000 برميل برنت (حركة 1$ = 1,000$)',
    lotDescEn: '1 Standard Lot = 1,000 bbl (each $1.00 move = $1,000)',
  },
  DXY: {
    symbol: 'DXY',
    contractSize: 1000,
    decimals: 3,
    pipSize: 0.01,
    unitAr: 'عقد مؤشر',
    unitEn: 'idx units',
    lotDescAr: '1 لوت قياسي = 1,000 وحدة مؤشر (حركة 1.00 = 1,000$)',
    lotDescEn: '1 Standard Lot = 1,000 index units ($1,000 per 1.00 pt)',
  },
  EURUSD: {
    symbol: 'EURUSD',
    contractSize: 100000,
    decimals: 4,
    pipSize: 0.0001,
    unitAr: 'يورو',
    unitEn: 'EUR',
    lotDescAr: '1 لوت قياسي = 100,000 يورو (النقطة 0.0001 = 10$)',
    lotDescEn: '1 Standard Lot = 100,000 EUR ($10 per 0.0001 pip)',
  },
};

export async function fetchLiveMarketSnapshot(force = false): Promise<LiveMarketResponse> {
  const url = force ? '/api/live-market?force=1' : '/api/live-market';
  const res = await fetch(url, { cache: 'no-store' });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status}`);
  }
  return (await res.json()) as LiveMarketResponse;
}

export function calculateDetailedPositionSize(params: {
  symbol: SignalSymbol;
  accountBalance: number;
  riskPercent: number;
  stopDistancePrice: number;
  rewardRatio?: number;
}): {
  standardLots: number;
  exactLots: number;
  miniLots: number;
  microLots: number;
  contractUnits: number;
  targetRiskUsd: number;
  effectiveRiskUsd: number;
  effectiveRiskPct: number;
  pipsAtRisk: number;
  valuePerUnitMoveUsd: number;
  projectedRewardUsd: number;
  minLotFloorWarning: boolean;
} {
  const spec = CONTRACT_SPECS[params.symbol] || CONTRACT_SPECS.XAUUSD;
  const safeBalance = Math.max(50, params.accountBalance || 1000);
  const safeRiskPct = Math.max(0.05, Math.min(25, params.riskPercent || 1));
  const minPriceStep = Math.pow(10, -spec.decimals);
  const safeStopDist = Math.max(minPriceStep, Math.abs(params.stopDistancePrice));
  const rr = Math.max(0.5, params.rewardRatio ?? 2.0);

  const targetRiskUsd = Number(((safeBalance * safeRiskPct) / 100).toFixed(2));
  const exactLots = targetRiskUsd / (safeStopDist * spec.contractSize);

  // Broker execution step = 0.01 Standard Lot
  const flooredLots = Math.floor(exactLots * 100) / 100;
  const minLotFloorWarning = exactLots < 0.01;
  const standardLots = Number(Math.max(0.01, Math.min(200, flooredLots || 0.01)).toFixed(2));

  const miniLots = Number((standardLots * 10).toFixed(2));
  const microLots = Number((standardLots * 100).toFixed(1));
  const contractUnits = Number((standardLots * spec.contractSize).toFixed(2));

  const valuePerUnitMoveUsd = Number((standardLots * spec.contractSize * spec.pipSize).toFixed(2));
  const effectiveRiskUsd = Number((standardLots * spec.contractSize * safeStopDist).toFixed(2));
  const effectiveRiskPct = Number(((effectiveRiskUsd / safeBalance) * 100).toFixed(2));
  const pipsAtRisk = Number((safeStopDist / spec.pipSize).toFixed(1));
  const projectedRewardUsd = Number((effectiveRiskUsd * rr).toFixed(2));

  return {
    standardLots,
    exactLots: Number(exactLots.toFixed(4)),
    miniLots,
    microLots,
    contractUnits,
    targetRiskUsd,
    effectiveRiskUsd,
    effectiveRiskPct,
    pipsAtRisk,
    valuePerUnitMoveUsd,
    projectedRewardUsd,
    minLotFloorWarning,
  };
}

export function calculateSignalLotAndRisk(
  symbol: SignalSymbol,
  accountBalance: number,
  riskPct: number,
  entryPrice: number,
  stopLoss: number,
  tp1: number,
  tp2: number
): {
  lotSize: number;
  riskUsd: number;
  profitTp1Usd: number;
  profitTp2Usd: number;
  stopDistance: number;
} {
  const spec = CONTRACT_SPECS[symbol] || CONTRACT_SPECS.XAUUSD;
  const minDist = Math.pow(10, -spec.decimals);
  const stopDistance = Number(Math.max(minDist, Math.abs(entryPrice - stopLoss)).toFixed(spec.decimals));
  const detail = calculateDetailedPositionSize({
    symbol,
    accountBalance,
    riskPercent: riskPct,
    stopDistancePrice: stopDistance,
  });

  const tp1Distance = Math.abs(tp1 - entryPrice);
  const tp2Distance = Math.abs(tp2 - entryPrice);
  const actualRiskPerLotMove = detail.standardLots * spec.contractSize;
  const profitTp1Usd = Number((tp1Distance * actualRiskPerLotMove).toFixed(2));
  const profitTp2Usd = Number((tp2Distance * actualRiskPerLotMove).toFixed(2));

  return {
    lotSize: detail.standardLots,
    riskUsd: detail.effectiveRiskUsd,
    profitTp1Usd,
    profitTp2Usd,
    stopDistance,
  };
}
