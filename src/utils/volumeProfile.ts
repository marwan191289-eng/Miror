import { Candle } from '../types/market';

export interface VolumeProfileBin {
  index: number;
  priceLow: number;
  priceHigh: number;
  midPrice: number;
  buyVolume: number;
  sellVolume: number;
  totalVolume: number;
  pctOfMax: number;
  pctOfTotal: number;
  deltaPct: number;
  inValueArea: boolean;
  isPoc: boolean;
  isHvn: boolean;
  isLvn: boolean;
}

export interface VolumeProfileSummary {
  bins: VolumeProfileBin[];
  rangeLow: number;
  rangeHigh: number;
  pocPrice: number;
  pocVolumeSharePct: number;
  vahPrice: number;
  valPrice: number;
  valueAreaCoveragePct: number;
  totalVolume: number;
  totalBuyVolume: number;
  totalSellVolume: number;
  netDeltaPct: number;
  hvnPrices: number[];
  lvnPrices: number[];
  usesRealVolume: boolean;
}

export function computeVisibleVolumeProfile(
  candles: Candle[],
  numBins = 26,
  decimals = 2
): VolumeProfileSummary | null {
  if (!candles || candles.length < 2) return null;

  let rangeLow = Infinity;
  let rangeHigh = -Infinity;
  let realVolBars = 0;

  for (const c of candles) {
    if (c.low < rangeLow) rangeLow = c.low;
    if (c.high > rangeHigh) rangeHigh = c.high;
    if (c.volume > 0) realVolBars++;
  }

  if (!Number.isFinite(rangeLow) || !Number.isFinite(rangeHigh)) return null;
  const minSpan = Math.max(rangeHigh - rangeLow, (candles[candles.length - 1]?.atr14 || 1) * 0.5, 0.01);
  if (rangeHigh <= rangeLow) {
    rangeHigh = rangeLow + minSpan;
  }

  const binCount = Math.max(12, Math.min(40, numBins));
  const step = (rangeHigh - rangeLow) / binCount;

  const accBuy = new Array<number>(binCount).fill(0);
  const accSell = new Array<number>(binCount).fill(0);
  const usesRealVolume = realVolBars >= Math.max(3, Math.floor(candles.length * 0.25));

  for (const c of candles) {
    const barSpan = Math.max(0.0001, c.high - c.low);
    const volWeight = usesRealVolume && c.volume > 0 ? c.volume : barSpan * 1000;

    // Continuous order-flow delta tilt within the candle
    const bodyTilt = (c.close - c.open) / barSpan; // [-1, 1]
    const closeLocTilt = ((c.close - (c.high + c.low) / 2) / (barSpan / 2)) * 0.35;
    const rawBuyRatio = 0.5 + bodyTilt * 0.28 + closeLocTilt;
    const buyRatio = Math.max(0.14, Math.min(0.86, rawBuyRatio));
    const sellRatio = 1 - buyRatio;

    const firstBin = Math.max(0, Math.floor((c.low - rangeLow) / step));
    const lastBin = Math.min(binCount - 1, Math.floor((c.high - rangeLow) / step));

    if (firstBin === lastBin) {
      accBuy[firstBin] += volWeight * buyRatio;
      accSell[firstBin] += volWeight * sellRatio;
    } else {
      let overlapSum = 0;
      const weights: { idx: number; w: number }[] = [];
      for (let b = firstBin; b <= lastBin; b++) {
        const bLo = rangeLow + b * step;
        const bHi = bLo + step;
        const ov = Math.max(0, Math.min(c.high, bHi) - Math.max(c.low, bLo));
        // Slight emphasis near close price where settlement/acceptance volume concentrates
        const bMid = (bLo + bHi) / 2;
        const distClose = Math.abs(c.close - bMid) / barSpan;
        const closeBoost = 1 + Math.max(0, 0.45 - distClose);
        const w = ov * closeBoost;
        if (w > 0) {
          weights.push({ idx: b, w });
          overlapSum += w;
        }
      }
      if (overlapSum > 0) {
        for (const item of weights) {
          const share = item.w / overlapSum;
          accBuy[item.idx] += volWeight * share * buyRatio;
          accSell[item.idx] += volWeight * share * sellRatio;
        }
      }
    }
  }

  let totalVolume = 0;
  let totalBuyVolume = 0;
  let totalSellVolume = 0;
  let maxBinVol = 0;
  let pocIdx = 0;

  const totals = new Array<number>(binCount);
  for (let b = 0; b < binCount; b++) {
    const tv = accBuy[b] + accSell[b];
    totals[b] = tv;
    totalVolume += tv;
    totalBuyVolume += accBuy[b];
    totalSellVolume += accSell[b];
    if (tv > maxBinVol) {
      maxBinVol = tv;
      pocIdx = b;
    }
  }

  if (totalVolume <= 0 || maxBinVol <= 0) return null;

  // Classic Market Profile 70% Value Area expansion outward from POC
  const targetVaVol = totalVolume * 0.7;
  let accVaVol = totals[pocIdx];
  let vaLowIdx = pocIdx;
  let vaHighIdx = pocIdx;

  while (accVaVol < targetVaVol && (vaLowIdx > 0 || vaHighIdx < binCount - 1)) {
    const downVol = vaLowIdx > 0 ? totals[vaLowIdx - 1] : -1;
    const upVol = vaHighIdx < binCount - 1 ? totals[vaHighIdx + 1] : -1;

    if (upVol >= downVol && vaHighIdx < binCount - 1) {
      vaHighIdx++;
      accVaVol += totals[vaHighIdx];
    } else if (vaLowIdx > 0) {
      vaLowIdx--;
      accVaVol += totals[vaLowIdx];
    } else {
      break;
    }
  }

  const hvnPrices: number[] = [];
  const lvnPrices: number[] = [];

  const bins: VolumeProfileBin[] = [];
  for (let b = 0; b < binCount; b++) {
    const priceLow = Number((rangeLow + b * step).toFixed(decimals));
    const priceHigh = Number((rangeLow + (b + 1) * step).toFixed(decimals));
    const midPrice = Number(((priceLow + priceHigh) / 2).toFixed(decimals));
    const bv = accBuy[b];
    const sv = accSell[b];
    const tv = totals[b];
    const pctOfMax = Number(((tv / maxBinVol) * 100).toFixed(1));
    const pctOfTotal = Number(((tv / totalVolume) * 100).toFixed(1));
    const deltaPct = tv > 0 ? Number((((bv - sv) / tv) * 100).toFixed(1)) : 0;
    const isPoc = b === pocIdx;
    const inValueArea = b >= vaLowIdx && b <= vaHighIdx;

    const prevVol = b > 0 ? totals[b - 1] : tv;
    const nextVol = b < binCount - 1 ? totals[b + 1] : tv;
    const isHvn = !isPoc && tv >= maxBinVol * 0.58 && tv >= prevVol && tv >= nextVol;
    const isLvn =
      b > 0 &&
      b < binCount - 1 &&
      tv <= maxBinVol * 0.28 &&
      tv <= prevVol &&
      tv <= nextVol;

    if (isHvn) hvnPrices.push(midPrice);
    if (isLvn) lvnPrices.push(midPrice);

    bins.push({
      index: b,
      priceLow,
      priceHigh,
      midPrice,
      buyVolume: bv,
      sellVolume: sv,
      totalVolume: tv,
      pctOfMax,
      pctOfTotal,
      deltaPct,
      inValueArea,
      isPoc,
      isHvn,
      isLvn,
    });
  }

  const pocPrice = bins[pocIdx].midPrice;
  const pocVolumeSharePct = bins[pocIdx].pctOfTotal;
  const vahPrice = bins[vaHighIdx].priceHigh;
  const valPrice = bins[vaLowIdx].priceLow;
  const valueAreaCoveragePct = Number(((accVaVol / totalVolume) * 100).toFixed(1));
  const netDeltaPct = Number((((totalBuyVolume - totalSellVolume) / totalVolume) * 100).toFixed(1));

  return {
    bins,
    rangeLow: Number(rangeLow.toFixed(decimals)),
    rangeHigh: Number(rangeHigh.toFixed(decimals)),
    pocPrice,
    pocVolumeSharePct,
    vahPrice,
    valPrice,
    valueAreaCoveragePct,
    totalVolume,
    totalBuyVolume,
    totalSellVolume,
    netDeltaPct,
    hvnPrices,
    lvnPrices,
    usesRealVolume,
  };
}
