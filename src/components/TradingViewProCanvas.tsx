import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CandlestickSeries,
  ColorType,
  CrosshairMode,
  HistogramSeries,
  IChartApi,
  IPriceLine,
  ISeriesApi,
  ISeriesMarkersPluginApi,
  LineSeries,
  LineStyle,
  SeriesMarker,
  Time,
  UTCTimestamp,
  createChart,
  createSeriesMarkers,
} from 'lightweight-charts';
import { Maximize2, ZoomIn, ZoomOut } from 'lucide-react';
import {
  AssetType,
  AutomatedVerdict,
  Candle,
  ChartStructureMap,
  MirrorDrawingLine,
  SupportResistanceZone,
  TimeframeType,
} from '../types/market';
import { ForwardSimResult, SimMode, SimPaperTrade } from '../utils/priceSimulator';
import { VolumeProfileSummary } from '../utils/volumeProfile';
import { useLanguage } from '../i18n/LanguageContext';

interface MomentumSeriesPack {
  rsi: number[];
  rsiSignal: number[];
  macd: number[];
  macdSignal: number[];
  macdHist: number[];
  rsiDivergence: 'BULLISH' | 'BEARISH' | 'NONE';
  macdCross: 'BULL_CROSS' | 'BEAR_CROSS' | 'NONE';
}

interface TradingViewProCanvasProps {
  asset: AssetType;
  timeframe: TimeframeType;
  decimals: number;
  candles: Candle[];
  realCandleCount: number;
  simMode: SimMode;
  simulationPack: ForwardSimResult | null;
  simPaperTrade: SimPaperTrade | null;
  verdict: AutomatedVerdict;
  zones: SupportResistanceZone[];
  structureMap: ChartStructureMap | null;
  mirrorLines: MirrorDrawingLine[];
  volumeProfile: VolumeProfileSummary | null;
  momentumSeries: MomentumSeriesPack;
  showEma: boolean;
  showTradeLevels: boolean;
  showZones: boolean;
  showFibonacci: boolean;
  showVolumeProfile: boolean;
  showRsi: boolean;
  showMacd: boolean;
  showStructureEvents: boolean;
  showMirrorLines: boolean;
  showProjectedPaths: boolean;
  onSelectCandle?: (candle: Candle, idx: number) => void;
}

function getTfSeconds(tf: TimeframeType): number {
  if (tf === '5m') return 300;
  if (tf === '15m') return 900;
  if (tf === '1H') return 3600;
  if (tf === '4H') return 14400;
  return 86400;
}

export const TradingViewProCanvas: React.FC<TradingViewProCanvasProps> = ({
  asset,
  timeframe,
  decimals,
  candles,
  realCandleCount,
  simMode,
  simulationPack,
  simPaperTrade,
  verdict,
  zones,
  structureMap,
  mirrorLines,
  volumeProfile,
  momentumSeries,
  showEma,
  showTradeLevels,
  showZones,
  showFibonacci,
  showVolumeProfile,
  showRsi,
  showMacd,
  showStructureEvents,
  showMirrorLines,
  showProjectedPaths,
  onSelectCandle,
}) => {
  const { t } = useLanguage();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const candleSeriesRef = useRef<ISeriesApi<'Candlestick'> | null>(null);
  const volumeSeriesRef = useRef<ISeriesApi<'Histogram'> | null>(null);
  const ema20SeriesRef = useRef<ISeriesApi<'Line'> | null>(null);
  const ema50SeriesRef = useRef<ISeriesApi<'Line'> | null>(null);
  const p50SeriesRef = useRef<ISeriesApi<'Line'> | null>(null);
  const p90SeriesRef = useRef<ISeriesApi<'Line'> | null>(null);
  const p10SeriesRef = useRef<ISeriesApi<'Line'> | null>(null);
  const rsiSeriesRef = useRef<ISeriesApi<'Line'> | null>(null);
  const rsiSigSeriesRef = useRef<ISeriesApi<'Line'> | null>(null);
  const macdHistSeriesRef = useRef<ISeriesApi<'Histogram'> | null>(null);
  const macdLineSeriesRef = useRef<ISeriesApi<'Line'> | null>(null);
  const macdSigSeriesRef = useRef<ISeriesApi<'Line'> | null>(null);
  const markersPluginRef = useRef<ISeriesMarkersPluginApi<Time> | null>(null);
  const priceLinesRef = useRef<IPriceLine[]>([]);
  const prevAssetTfRef = useRef<string>('');

  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  // Deduplicate timestamps strictly ascending for Lightweight Charts v5
  const alignedBars = useMemo(() => {
    const tfSec = getTfSeconds(timeframe);
    const out: { candle: Candle; time: UTCTimestamp; origIdx: number }[] = [];
    let lastTs = 0;
    for (let i = 0; i < candles.length; i++) {
      const c = candles[i];
      let ts = Math.floor((c.timestamp || Date.now()) / 1000);
      if (ts <= lastTs) {
        ts = lastTs + tfSec;
      }
      lastTs = ts;
      out.push({ candle: c, time: ts as UTCTimestamp, origIdx: i });
    }
    return out;
  }, [candles, timeframe]);

  const timeToIndexMap = useMemo(() => {
    const m = new Map<number, number>();
    alignedBars.forEach((b) => m.set(Number(b.time), b.origIdx));
    return m;
  }, [alignedBars]);

  const inspectedIdx =
    hoveredIdx !== null && hoveredIdx >= 0 && hoveredIdx < candles.length
      ? hoveredIdx
      : Math.max(0, candles.length - 1);
  const hudCandle = candles[inspectedIdx];
  const hudRsi = momentumSeries.rsi[inspectedIdx] ?? hudCandle?.rsi1978 ?? 50;
  const hudMacd = momentumSeries.macd[inspectedIdx] ?? hudCandle?.macdLine ?? 0;
  const hudMacdSig = momentumSeries.macdSignal[inspectedIdx] ?? hudCandle?.macdSignal ?? 0;
  const hudMacdHist = momentumSeries.macdHist[inspectedIdx] ?? hudCandle?.macdHist ?? 0;

  const totalHeightPx = 430 + (showRsi ? 115 : 0) + (showMacd ? 120 : 0);

  // Build / rebuild chart layout cleanly when oscillator pane configuration toggles
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const chart = createChart(el, {
      width: el.clientWidth || 800,
      height: totalHeightPx,
      layout: {
        background: { type: ColorType.Solid, color: '#090D16' },
        textColor: '#94A3B8',
        fontFamily: "'JetBrains Mono', monospace",
        fontSize: 11,
        panes: {
          separatorColor: 'rgba(148, 163, 184, 0.16)',
          separatorHoverColor: 'rgba(245, 158, 11, 0.45)',
          enableResize: true,
        },
      },
      grid: {
        vertLines: { color: 'rgba(148, 163, 184, 0.06)' },
        horzLines: { color: 'rgba(148, 163, 184, 0.06)' },
      },
      crosshair: {
        mode: CrosshairMode.Normal,
        vertLine: {
          color: 'rgba(148, 163, 184, 0.45)',
          width: 1,
          style: LineStyle.Dashed,
          labelBackgroundColor: '#1E293B',
        },
        horzLine: {
          color: 'rgba(148, 163, 184, 0.45)',
          width: 1,
          style: LineStyle.Dashed,
          labelBackgroundColor: '#1E293B',
        },
      },
      rightPriceScale: {
        borderColor: 'rgba(148, 163, 184, 0.16)',
        scaleMargins: { top: 0.08, bottom: 0.2 },
      },
      timeScale: {
        borderColor: 'rgba(148, 163, 184, 0.16)',
        timeVisible: true,
        secondsVisible: false,
        rightOffset: 6,
        barSpacing: 9,
      },
      handleScroll: { mouseWheel: true, pressedMouseMove: true, horzTouchDrag: true, vertTouchDrag: false },
      handleScale: { axisPressedMouseMove: true, mouseWheel: true, pinch: true },
    });

    const candleSeries = chart.addSeries(CandlestickSeries, {
      upColor: '#10B981',
      downColor: '#F43F5E',
      borderUpColor: '#10B981',
      borderDownColor: '#F43F5E',
      wickUpColor: '#10B981',
      wickDownColor: '#F43F5E',
      priceFormat: {
        type: 'price',
        precision: decimals,
        minMove: Math.pow(10, -decimals),
      },
    });

    const volumeSeries = chart.addSeries(HistogramSeries, {
      priceFormat: { type: 'volume' },
      priceScaleId: 'vol',
    });
    chart.priceScale('vol').applyOptions({
      scaleMargins: { top: 0.82, bottom: 0 },
    });

    const ema20Series = chart.addSeries(LineSeries, {
      color: '#38BDF8',
      lineWidth: 2,
      priceLineVisible: false,
      lastValueVisible: false,
      crosshairMarkerVisible: false,
    });
    const ema50Series = chart.addSeries(LineSeries, {
      color: '#A78BFA',
      lineWidth: 2,
      priceLineVisible: false,
      lastValueVisible: false,
      crosshairMarkerVisible: false,
    });

    const p90Series = chart.addSeries(LineSeries, {
      color: 'rgba(16, 185, 129, 0.75)',
      lineWidth: 1,
      lineStyle: LineStyle.Dashed,
      priceLineVisible: false,
      lastValueVisible: false,
      crosshairMarkerVisible: false,
    });
    const p50Series = chart.addSeries(LineSeries, {
      color: '#22D3EE',
      lineWidth: 2,
      lineStyle: LineStyle.Dashed,
      priceLineVisible: false,
      lastValueVisible: true,
      crosshairMarkerVisible: false,
    });
    const p10Series = chart.addSeries(LineSeries, {
      color: 'rgba(244, 63, 94, 0.75)',
      lineWidth: 1,
      lineStyle: LineStyle.Dashed,
      priceLineVisible: false,
      lastValueVisible: false,
      crosshairMarkerVisible: false,
    });

    const markersPlugin = createSeriesMarkers(candleSeries, []);

    let nextPane = 1;
    let rsiSeries: ISeriesApi<'Line'> | null = null;
    let rsiSigSeries: ISeriesApi<'Line'> | null = null;
    if (showRsi) {
      const rsiPane = nextPane++;
      rsiSeries = chart.addSeries(
        LineSeries,
        {
          color: '#22D3EE',
          lineWidth: 2,
          priceLineVisible: false,
          lastValueVisible: true,
        },
        rsiPane
      );
      rsiSigSeries = chart.addSeries(
        LineSeries,
        {
          color: '#F59E0B',
          lineWidth: 1,
          lineStyle: LineStyle.Dotted,
          priceLineVisible: false,
          lastValueVisible: false,
        },
        rsiPane
      );
      rsiSeries.createPriceLine({
        price: 70,
        color: 'rgba(244, 63, 94, 0.5)',
        lineWidth: 1,
        lineStyle: LineStyle.Dashed,
        axisLabelVisible: true,
        title: '70',
      });
      rsiSeries.createPriceLine({
        price: 50,
        color: 'rgba(148, 163, 184, 0.25)',
        lineWidth: 1,
        lineStyle: LineStyle.Dotted,
        axisLabelVisible: false,
        title: '',
      });
      rsiSeries.createPriceLine({
        price: 30,
        color: 'rgba(16, 185, 129, 0.5)',
        lineWidth: 1,
        lineStyle: LineStyle.Dashed,
        axisLabelVisible: true,
        title: '30',
      });
    }

    let macdHistSeries: ISeriesApi<'Histogram'> | null = null;
    let macdLineSeries: ISeriesApi<'Line'> | null = null;
    let macdSigSeries: ISeriesApi<'Line'> | null = null;
    if (showMacd) {
      const macdPane = nextPane++;
      macdHistSeries = chart.addSeries(
        HistogramSeries,
        {
          priceLineVisible: false,
          lastValueVisible: false,
        },
        macdPane
      );
      macdLineSeries = chart.addSeries(
        LineSeries,
        {
          color: '#38BDF8',
          lineWidth: 2,
          priceLineVisible: false,
          lastValueVisible: true,
        },
        macdPane
      );
      macdSigSeries = chart.addSeries(
        LineSeries,
        {
          color: '#F59E0B',
          lineWidth: 1,
          priceLineVisible: false,
          lastValueVisible: false,
        },
        macdPane
      );
    }

    // Balance pane heights nicely
    try {
      const panes = chart.panes();
      if (panes.length === 1) {
        panes[0].setStretchFactor(1);
      } else if (panes.length === 2) {
        panes[0].setStretchFactor(0.74);
        panes[1].setStretchFactor(0.26);
      } else if (panes.length >= 3) {
        panes[0].setStretchFactor(0.62);
        panes[1].setStretchFactor(0.19);
        panes[2].setStretchFactor(0.19);
      }
    } catch {
      // Ignore if stretch factor unavailable
    }

    chartRef.current = chart;
    candleSeriesRef.current = candleSeries;
    volumeSeriesRef.current = volumeSeries;
    ema20SeriesRef.current = ema20Series;
    ema50SeriesRef.current = ema50Series;
    p50SeriesRef.current = p50Series;
    p90SeriesRef.current = p90Series;
    p10SeriesRef.current = p10Series;
    rsiSeriesRef.current = rsiSeries;
    rsiSigSeriesRef.current = rsiSigSeries;
    macdHistSeriesRef.current = macdHistSeries;
    macdLineSeriesRef.current = macdLineSeries;
    macdSigSeriesRef.current = macdSigSeries;
    markersPluginRef.current = markersPlugin;
    priceLinesRef.current = [];
    prevAssetTfRef.current = '';

    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        if (entry.contentRect.width > 0) {
          chart.applyOptions({ width: Math.floor(entry.contentRect.width) });
        }
      }
    });
    ro.observe(el);

    return () => {
      ro.disconnect();
      chart.remove();
      chartRef.current = null;
      candleSeriesRef.current = null;
      volumeSeriesRef.current = null;
      ema20SeriesRef.current = null;
      ema50SeriesRef.current = null;
      p50SeriesRef.current = null;
      p90SeriesRef.current = null;
      p10SeriesRef.current = null;
      rsiSeriesRef.current = null;
      rsiSigSeriesRef.current = null;
      macdHistSeriesRef.current = null;
      macdLineSeriesRef.current = null;
      macdSigSeriesRef.current = null;
      markersPluginRef.current = null;
      priceLinesRef.current = [];
    };
  }, [showRsi, showMacd, decimals, totalHeightPx]);

  // Crosshair subscription bound cleanly to current index map
  useEffect(() => {
    const chart = chartRef.current;
    if (!chart) return;
    const handler = (param: { time?: Time }) => {
      if (!param.time) {
        setHoveredIdx(null);
        return;
      }
      const idx = timeToIndexMap.get(Number(param.time));
      setHoveredIdx(idx !== undefined ? idx : null);
    };
    const clickHandler = (param: { time?: Time }) => {
      if (!param.time || !onSelectCandle) return;
      const idx = timeToIndexMap.get(Number(param.time));
      if (idx !== undefined && candles[idx]) {
        onSelectCandle(candles[idx], idx);
      }
    };
    chart.subscribeCrosshairMove(handler);
    chart.subscribeClick(clickHandler);
    return () => {
      chart.unsubscribeCrosshairMove(handler);
      chart.unsubscribeClick(clickHandler);
    };
  }, [timeToIndexMap, candles, onSelectCandle, showRsi, showMacd]);

  // Sync OHLCV + Overlays + Oscillators + Price Lines
  useEffect(() => {
    const chart = chartRef.current;
    const cSeries = candleSeriesRef.current;
    const vSeries = volumeSeriesRef.current;
    const e20Series = ema20SeriesRef.current;
    const e50Series = ema50SeriesRef.current;
    const p50Series = p50SeriesRef.current;
    const p90Series = p90SeriesRef.current;
    const p10Series = p10SeriesRef.current;
    const rSeries = rsiSeriesRef.current;
    const rSigSeries = rsiSigSeriesRef.current;
    const mHistSeries = macdHistSeriesRef.current;
    const mLineSeries = macdLineSeriesRef.current;
    const mSigSeries = macdSigSeriesRef.current;
    const markersPlugin = markersPluginRef.current;

    if (!chart || !cSeries || !vSeries || alignedBars.length === 0) return;

    cSeries.applyOptions({
      priceFormat: {
        type: 'price',
        precision: decimals,
        minMove: Math.pow(10, -decimals),
      },
    });

    cSeries.setData(
      alignedBars.map(({ candle, time, origIdx }) => {
        const isSim = simMode === 'SCENARIO' && origIdx >= realCandleCount;
        const isUp = candle.close >= candle.open;
        return {
          time,
          open: candle.open,
          high: candle.high,
          low: candle.low,
          close: candle.close,
          color: isSim ? (isUp ? 'rgba(34, 211, 238, 0.55)' : 'rgba(244, 63, 94, 0.5)') : undefined,
          borderColor: isSim ? '#22D3EE' : undefined,
          wickColor: isSim ? '#22D3EE' : undefined,
        };
      })
    );

    vSeries.setData(
      alignedBars.map(({ candle, time, origIdx }) => {
        const isSim = simMode === 'SCENARIO' && origIdx >= realCandleCount;
        return {
          time,
          value: Math.max(1, candle.volume),
          color: isSim
            ? 'rgba(34, 211, 238, 0.35)'
            : candle.isInstitutionalVolume
            ? 'rgba(245, 158, 11, 0.65)'
            : candle.close >= candle.open
            ? 'rgba(16, 185, 129, 0.25)'
            : 'rgba(244, 63, 94, 0.25)',
        };
      })
    );

    if (e20Series && e50Series) {
      if (showEma) {
        e20Series.setData(alignedBars.map(({ candle, time }) => ({ time, value: candle.ema20 })));
        e50Series.setData(alignedBars.map(({ candle, time }) => ({ time, value: candle.ema50 })));
      } else {
        e20Series.setData([]);
        e50Series.setData([]);
      }
    }

    // Scenario Forward Fan Bands (P10 / P50 / P90) anchored to future bars
    if (p50Series && p90Series && p10Series) {
      if (
        simMode === 'SCENARIO' &&
        simulationPack &&
        simulationPack.p50Path.length > 0 &&
        realCandleCount > 0 &&
        realCandleCount < alignedBars.length
      ) {
        const anchorIdx = realCandleCount - 1;
        const anchorBar = alignedBars[anchorIdx];
        const futureBars = alignedBars.slice(realCandleCount);
        const p50Pts = [
          { time: anchorBar.time, value: anchorBar.candle.close },
          ...futureBars.map((b, k) => ({
            time: b.time,
            value: simulationPack.p50Path[k] ?? b.candle.close,
          })),
        ];
        const p90Pts = [
          { time: anchorBar.time, value: anchorBar.candle.close },
          ...futureBars.map((b, k) => ({
            time: b.time,
            value: simulationPack.p90Path[k] ?? b.candle.high,
          })),
        ];
        const p10Pts = [
          { time: anchorBar.time, value: anchorBar.candle.close },
          ...futureBars.map((b, k) => ({
            time: b.time,
            value: simulationPack.p10Path[k] ?? b.candle.low,
          })),
        ];
        p50Series.setData(p50Pts);
        p90Series.setData(p90Pts);
        p10Series.setData(p10Pts);
      } else if (
        simMode === 'LIVE' &&
        showProjectedPaths &&
        structureMap &&
        structureMap.pricePaths.length > 0 &&
        alignedBars.length >= 2
      ) {
        const tfSec = getTfSeconds(timeframe);
        const lastBar = alignedBars[alignedBars.length - 1];
        const primary = structureMap.pricePaths[0];
        if (primary && primary.waypoints.length >= 2) {
          p50Series.setData(
            primary.waypoints.map((wp, wi) => ({
              time: (Number(lastBar.time) + wi * tfSec * 2) as UTCTimestamp,
              value: wp,
            }))
          );
          p90Series.setData([]);
          p10Series.setData([]);
        }
      } else {
        p50Series.setData([]);
        p90Series.setData([]);
        p10Series.setData([]);
      }
    }

    // BOS / CHoCH Markers on candles
    if (markersPlugin) {
      if (showStructureEvents) {
        const markers: SeriesMarker<Time>[] = [];
        alignedBars.forEach(({ candle, time }) => {
          if (candle.structureEvent) {
            const isBull = candle.close >= candle.open;
            markers.push({
              time,
              position: isBull ? 'belowBar' : 'aboveBar',
              color: candle.structureEvent === 'BOS' ? '#10B981' : '#F59E0B',
              shape: isBull ? 'arrowUp' : 'arrowDown',
              text: candle.structureEvent,
            });
          }
        });
        markersPlugin.setMarkers(markers);
      } else {
        markersPlugin.setMarkers([]);
      }
    }

    // Sync RSI(14) + Signal(9)
    if (rSeries && rSigSeries && momentumSeries.rsi.length > 0) {
      rSeries.setData(
        alignedBars.map(({ time, origIdx }) => ({
          time,
          value: momentumSeries.rsi[origIdx] ?? 50,
        }))
      );
      rSigSeries.setData(
        alignedBars.map(({ time, origIdx }) => ({
          time,
          value: momentumSeries.rsiSignal[origIdx] ?? 50,
        }))
      );
    }

    // Sync MACD(12,26,9)
    if (mHistSeries && mLineSeries && mSigSeries && momentumSeries.macd.length > 0) {
      mHistSeries.setData(
        alignedBars.map(({ time, origIdx }) => {
          const val = momentumSeries.macdHist[origIdx] ?? 0;
          const prev = origIdx > 0 ? momentumSeries.macdHist[origIdx - 1] ?? 0 : 0;
          const isPos = val >= 0;
          const expanding = isPos ? val >= prev : val <= prev;
          return {
            time,
            value: val,
            color: isPos
              ? expanding
                ? 'rgba(16, 185, 129, 0.85)'
                : 'rgba(16, 185, 129, 0.35)'
              : expanding
              ? 'rgba(244, 63, 94, 0.85)'
              : 'rgba(244, 63, 94, 0.35)',
          };
        })
      );
      mLineSeries.setData(
        alignedBars.map(({ time, origIdx }) => ({
          time,
          value: momentumSeries.macd[origIdx] ?? 0,
        }))
      );
      mSigSeries.setData(
        alignedBars.map(({ time, origIdx }) => ({
          time,
          value: momentumSeries.macdSignal[origIdx] ?? 0,
        }))
      );
    }

    // Rebuild non-overlapping horizontal Price Lines cleanly
    priceLinesRef.current.forEach((pl) => {
      try {
        cSeries.removePriceLine(pl);
      } catch {
        // ignore stale price line
      }
    });
    priceLinesRef.current = [];

    const addLine = (
      price: number,
      color: string,
      title: string,
      lineStyle: LineStyle = LineStyle.Dashed,
      lineWidth: 1 | 2 = 1
    ) => {
      if (!Number.isFinite(price) || price <= 0) return;
      priceLinesRef.current.push(
        cSeries.createPriceLine({
          price,
          color,
          lineWidth,
          lineStyle,
          axisLabelVisible: true,
          title,
        })
      );
    };

    // Trade Entry / SL / TP1 / TP2
    if (showTradeLevels && simMode !== 'REPLAY' && verdict.entryPrice > 0) {
      if (verdict.signal !== 'NO_TRADE') {
        addLine(verdict.entryPrice, '#38BDF8', 'ENTRY', LineStyle.Solid, 1);
      }
      addLine(verdict.stopLoss, '#F43F5E', 'SL', LineStyle.Dashed, 1);
      addLine(verdict.takeProfit, '#10B981', 'TP1', LineStyle.Dashed, 1);
      if (verdict.takeProfit2) {
        addLine(verdict.takeProfit2, '#34D399', 'TP2', LineStyle.Dotted, 1);
      }
    }

    // Replay paper trade levels
    if (simMode === 'REPLAY' && simPaperTrade) {
      addLine(simPaperTrade.entryPrice, '#22D3EE', 'SIM ENTRY', LineStyle.Solid, 2);
      addLine(simPaperTrade.stopLoss, '#F43F5E', 'SIM SL', LineStyle.Dashed, 2);
      addLine(simPaperTrade.takeProfit1, '#10B981', 'SIM TP1', LineStyle.Dashed, 2);
    }

    // VPVR Point of Control + Value Area
    if (showVolumeProfile && volumeProfile) {
      addLine(volumeProfile.pocPrice, '#F59E0B', 'POC', LineStyle.Solid, 1);
      addLine(volumeProfile.vahPrice, 'rgba(56, 189, 248, 0.7)', 'VAH', LineStyle.Dotted, 1);
      addLine(volumeProfile.valPrice, 'rgba(56, 189, 248, 0.7)', 'VAL', LineStyle.Dotted, 1);
    }

    // Major Fibonacci 0.618 Golden Pocket & 0.500 Equilibrium
    if (showFibonacci && structureMap?.fibonacci) {
      const golden = structureMap.fibonacci.levels.find((l) => l.ratio === 0.618);
      if (golden) {
        addLine(golden.price, 'rgba(245, 158, 11, 0.55)', 'Fib 0.618', LineStyle.Dotted, 1);
      }
    }

    // Active Support / Resistance Brick Zones
    if (showZones && zones.length > 0) {
      zones.slice(0, 4).forEach((z) => {
        const mid = (z.priceLow + z.priceHigh) / 2;
        addLine(
          mid,
          z.type === 'SUPPORT' ? 'rgba(16, 185, 129, 0.6)' : 'rgba(244, 63, 94, 0.6)',
          z.type === 'SUPPORT' ? 'SUP' : 'RES',
          LineStyle.LargeDashed,
          1
        );
      });
    }

    // Saved User Mirror Lines
    if (showMirrorLines && mirrorLines.length > 0) {
      mirrorLines
        .filter((m) => m.isActive && m.asset === asset)
        .forEach((m) => addLine(m.price, m.color || '#F59E0B', m.label.slice(0, 14), LineStyle.Dashed, 1));
    }

    // Fit content nicely when asset/timeframe changes (zoom slightly into most recent 75 bars so candles look crisp)
    const assetTfKey = `${asset}_${timeframe}_${simMode}_${showRsi}_${showMacd}`;
    if (prevAssetTfRef.current !== assetTfKey) {
      prevAssetTfRef.current = assetTfKey;
      const total = alignedBars.length;
      if (total > 75 && simMode === 'LIVE') {
        chart.timeScale().setVisibleLogicalRange({ from: total - 75, to: total + 4 });
      } else {
        chart.timeScale().fitContent();
      }
    }
  }, [
    alignedBars,
    asset,
    timeframe,
    decimals,
    simMode,
    realCandleCount,
    simulationPack,
    simPaperTrade,
    verdict,
    zones,
    structureMap,
    mirrorLines,
    volumeProfile,
    momentumSeries,
    showEma,
    showTradeLevels,
    showZones,
    showFibonacci,
    showVolumeProfile,
    showStructureEvents,
    showMirrorLines,
    showProjectedPaths,
    showRsi,
    showMacd,
  ]);

  const handleFitReset = () => {
    const chart = chartRef.current;
    if (!chart) return;
    const total = alignedBars.length;
    if (total > 75 && simMode === 'LIVE') {
      chart.timeScale().setVisibleLogicalRange({ from: total - 75, to: total + 4 });
    } else {
      chart.timeScale().fitContent();
    }
  };

  const handleZoomStep = (factor: number) => {
    const chart = chartRef.current;
    if (!chart) return;
    const range = chart.timeScale().getVisibleLogicalRange();
    if (!range) return;
    const span = range.to - range.from;
    const center = (range.from + range.to) / 2;
    const nextHalf = Math.max(8, Math.min(200, (span * factor) / 2));
    chart.timeScale().setVisibleLogicalRange({ from: center - nextHalf, to: center + nextHalf });
  };

  return (
    <div className="space-y-2">
      {/* Top Interactive OHLCV + Indicator Telemetry HUD Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 bg-[#0B111C] border border-slate-800/90 rounded-lg text-[11px]">
        {hudCandle ? (
          <div dir="ltr" className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono tabular-nums">
            <span className="text-amber-300 font-bold">{hudCandle.time}</span>
            <span className="text-slate-400">
              O <b className="text-slate-100">{hudCandle.open.toFixed(decimals)}</b>
            </span>
            <span className="text-slate-400">
              H <b className="text-emerald-400">{hudCandle.high.toFixed(decimals)}</b>
            </span>
            <span className="text-slate-400">
              L <b className="text-rose-400">{hudCandle.low.toFixed(decimals)}</b>
            </span>
            <span className="text-slate-400">
              C{' '}
              <b className={hudCandle.close >= hudCandle.open ? 'text-emerald-400' : 'text-rose-400'}>
                {hudCandle.close.toFixed(decimals)}
              </b>
            </span>
            <span className="text-slate-500">|</span>
            <span className="text-cyan-300">
              EMA20 <b>{hudCandle.ema20.toFixed(decimals)}</b>
            </span>
            <span className="text-violet-300">
              EMA50 <b>{hudCandle.ema50.toFixed(decimals)}</b>
            </span>
            <span className={hudRsi >= 70 ? 'text-rose-400 font-bold' : hudRsi <= 30 ? 'text-emerald-400 font-bold' : 'text-sky-300'}>
              RSI(14) <b>{hudRsi.toFixed(1)}</b>
            </span>
            <span className={hudMacdHist >= 0 ? 'text-emerald-400' : 'text-rose-400'}>
              MACD <b>{hudMacd.toFixed(decimals >= 3 ? 4 : 2)}</b> / Sig {hudMacdSig.toFixed(decimals >= 3 ? 4 : 2)}
            </span>
            {hudCandle.rvol !== undefined && (
              <span className={hudCandle.isInstitutionalVolume ? 'text-amber-300 font-bold' : 'text-slate-400'}>
                RVOL {hudCandle.rvol.toFixed(2)}x
              </span>
            )}
          </div>
        ) : (
          <span className="text-slate-400">{t('جاري تحميل بيانات الشارت...', 'Loading OHLCV feed...')}</span>
        )}

        {/* Crisp Zoom & Reset Controls */}
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => handleZoomStep(0.75)}
            className="p-1.5 rounded bg-[#0F1623] hover:bg-slate-800 border border-slate-800 text-slate-300 hover:text-white cursor-pointer"
            title={t('تكبير الشارت', 'Zoom In')}
          >
            <ZoomIn className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => handleZoomStep(1.33)}
            className="p-1.5 rounded bg-[#0F1623] hover:bg-slate-800 border border-slate-800 text-slate-300 hover:text-white cursor-pointer"
            title={t('تصغير الشارت', 'Zoom Out')}
          >
            <ZoomOut className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={handleFitReset}
            className="px-2 py-1 rounded bg-[#0F1623] hover:bg-slate-800 border border-slate-800 text-slate-300 hover:text-amber-300 font-semibold cursor-pointer inline-flex items-center gap-1 whitespace-nowrap"
            title={t('إعادة ضبط العرض', 'Reset Chart View')}
          >
            <Maximize2 className="w-3 h-3" />
            <span>{t('ضبط', 'Fit')}</span>
          </button>
        </div>
      </div>

      {/* TradingView Lightweight-Charts v5 Hardware-Accelerated Multi-Pane Canvas */}
      <div
        dir="ltr"
        ref={containerRef}
        className="w-full rounded-xl overflow-hidden border border-slate-800/90 bg-[#090D16]"
        style={{ minHeight: `${totalHeightPx}px` }}
      />

      {/* Compact Institutional Legend & Interactive VPVR Summary */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400 px-1">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <span>
            {t('اسحب للتحريك · عجلة الفأرة للتكبير والتصغير', 'Drag to pan · Scroll wheel to zoom')}
          </span>
          {momentumSeries.rsiDivergence !== 'NONE' && (
            <span
              className={`font-bold ${
                momentumSeries.rsiDivergence === 'BULLISH' ? 'text-emerald-400' : 'text-rose-400'
              }`}
            >
              {momentumSeries.rsiDivergence === 'BULLISH'
                ? t('· دايفرجنس RSI إيجابي', '· Bullish RSI Divergence')
                : t('· دايفرجنس RSI سلبي', '· Bearish RSI Divergence')}
            </span>
          )}
          {momentumSeries.macdCross !== 'NONE' && (
            <span
              className={`font-bold ${
                momentumSeries.macdCross === 'BULL_CROSS' ? 'text-emerald-400' : 'text-rose-400'
              }`}
            >
              {momentumSeries.macdCross === 'BULL_CROSS'
                ? t('· تقاطع MACD صاعد', '· MACD Bull Cross')
                : t('· تقاطع MACD هابط', '· MACD Bear Cross')}
            </span>
          )}
        </div>

        {showVolumeProfile && volumeProfile && (
          <div dir="ltr" className="flex flex-wrap items-center gap-3 font-mono tabular-nums">
            <span className="text-amber-400 font-bold">
              POC {volumeProfile.pocPrice.toFixed(decimals)}
            </span>
            <span className="text-sky-300">
              VA {volumeProfile.valPrice.toFixed(decimals)}–{volumeProfile.vahPrice.toFixed(decimals)}
            </span>
            <span className={volumeProfile.netDeltaPct >= 0 ? 'text-emerald-400 font-bold' : 'text-rose-400 font-bold'}>
              Δ {volumeProfile.netDeltaPct >= 0 ? `+${volumeProfile.netDeltaPct}%` : `${volumeProfile.netDeltaPct}%`}
            </span>
          </div>
        )}
      </div>
    </div>
  );
};
