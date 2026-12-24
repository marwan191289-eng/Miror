import express from 'express';
import { GoogleGenAI } from '@google/genai';
import {
  getCachedMarketResponseSync,
  getLiveAssetCandles,
  getLiveMarketSnapshot,
  subscribeMarketUpdates,
} from './liveMarketService.ts';
import { getLiveMacroSnapshot } from './liveMacroService.ts';
import type { AppLanguage, AssetType, LiveMarketResponse, TimeframeType } from '../src/types/market.ts';

function getAiClient(): GoogleGenAI | null {
  if (!process.env.GEMINI_API_KEY) return null;
  try {
    return new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  } catch (err) {
    console.error('Failed to initialize GoogleGenAI client:', err);
    return null;
  }
}

export function createApiApp(): express.Express {
  const app = express();
  app.use(express.json());

  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      hasApiKey: !!process.env.GEMINI_API_KEY,
      runtime: process.env.VERCEL ? 'vercel-serverless' : 'node-server',
      timestamp: new Date().toISOString(),
    });
  });

  app.get('/api/live-market', async (req, res) => {
    try {
      const force = req.query.force === '1';
      const snapshot = await getLiveMarketSnapshot(force);
      res.setHeader('Cache-Control', 'no-store');
      return res.json(snapshot);
    } catch (error) {
      console.error('Error in /api/live-market:', error);
      return res.status(502).json({
        error: 'Unable to fetch live market snapshot',
        message: (error as Error).message,
      });
    }
  });

  const sseClients = new Set<express.Response>();
  let ssePumpTimer: NodeJS.Timeout | null = null;
  let sseKeepaliveTimer: NodeJS.Timeout | null = null;
  let lastBroadcastUpdatedIso = '';

  function ensureSsePump() {
    if (!ssePumpTimer) {
      ssePumpTimer = setInterval(() => {
        if (sseClients.size === 0) return;
        getLiveMarketSnapshot(false).catch(() => {});
      }, 3_000);
    }
    if (!sseKeepaliveTimer) {
      sseKeepaliveTimer = setInterval(() => {
        for (const client of sseClients) {
          try {
            client.write(': keepalive\n\n');
          } catch {
            sseClients.delete(client);
          }
        }
      }, 15_000);
    }
  }

  function stopSsePumpIfIdle() {
    if (sseClients.size > 0) return;
    if (ssePumpTimer) {
      clearInterval(ssePumpTimer);
      ssePumpTimer = null;
    }
    if (sseKeepaliveTimer) {
      clearInterval(sseKeepaliveTimer);
      sseKeepaliveTimer = null;
    }
  }

  if (!process.env.VERCEL) {
    subscribeMarketUpdates((snapshot: LiveMarketResponse) => {
      if (sseClients.size === 0) return;
      if (snapshot.updatedAtIso === lastBroadcastUpdatedIso) return;
      lastBroadcastUpdatedIso = snapshot.updatedAtIso;
      const payload = `data: ${JSON.stringify(snapshot)}\n\n`;
      for (const client of sseClients) {
        try {
          client.write(payload);
        } catch {
          sseClients.delete(client);
        }
      }
      stopSsePumpIfIdle();
    });
  }

  app.get('/api/live-stream', async (req, res) => {
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();

    // On Vercel serverless functions, emit a single clean SSE burst and close gracefully
    // so the execution never hits a function timeout; EventSource automatically reconnects.
    if (process.env.VERCEL) {
      try {
        const snapshot = getCachedMarketResponseSync() || (await getLiveMarketSnapshot(false));
        res.write(`retry: 5000\n\ndata: ${JSON.stringify(snapshot)}\n\n`);
      } catch {
        res.write('retry: 5000\n\n');
      }
      return res.end();
    }

    sseClients.add(res);
    ensureSsePump();

    const cached = getCachedMarketResponseSync();
    if (cached) {
      res.write(`data: ${JSON.stringify(cached)}\n\n`);
    } else {
      try {
        const fresh = await getLiveMarketSnapshot(false);
        res.write(`data: ${JSON.stringify(fresh)}\n\n`);
      } catch {
        // client stays subscribed for next update
      }
    }

    req.on('close', () => {
      sseClients.delete(res);
      stopSsePumpIfIdle();
    });
  });

  app.get('/api/live-macro', async (req, res) => {
    try {
      const force = req.query.force === '1';
      const macro = await getLiveMacroSnapshot(force);
      res.setHeader('Cache-Control', 'no-store');
      return res.json(macro);
    } catch (error) {
      console.error('Error in /api/live-macro:', error);
      return res.status(502).json({
        error: 'Unable to fetch live macro calendar & volatility snapshot',
        message: (error as Error).message,
      });
    }
  });

  app.get('/api/live-candles', async (req, res) => {
    try {
      const rawAsset = String(req.query.asset || 'XAUUSD').toUpperCase();
      const asset: AssetType =
        rawAsset === 'USOIL' || rawAsset === 'BTCUSD' || rawAsset === 'ETHUSD'
          ? (rawAsset as AssetType)
          : 'XAUUSD';
      const rawTf = String(req.query.timeframe || '1H');
      const timeframe: TimeframeType =
        rawTf === '5m' || rawTf === '15m' || rawTf === '1H' || rawTf === '4H' || rawTf === '1D'
          ? rawTf
          : '1H';

      const payload = await getLiveAssetCandles(asset, timeframe);
      if (!payload) {
        return res.status(502).json({ error: 'Unable to fetch live market candles' });
      }
      res.setHeader('Cache-Control', 'no-store');
      return res.json(payload);
    } catch (error) {
      console.error('Error in /api/live-candles:', error);
      return res.status(502).json({
        error: 'Unable to fetch live market candles',
        message: (error as Error).message,
      });
    }
  });

  // Quantitative Trade & Risk Discipline Auditor - Review Trade against the 7 Layers & Risk Rules (Bilingual AR / EN)
  app.post('/api/sara-audit', async (req, res) => {
    try {
      const {
        asset,
        direction,
        timeframe,
        price,
        stopLoss,
        takeProfit,
        layers,
        levelStrength,
        riskManagement,
        notes,
        lang: rawLang,
      } = req.body;

      const lang: AppLanguage = rawLang === 'en' ? 'en' : 'ar';
      const isEn = lang === 'en';

      const layersList = [
        {
          id: 1,
          name: isEn ? 'Trend (EMA Alignment)' : 'Trend (الاتجاه - EMA)',
          checked: !!layers?.trend,
          detail: layers?.trendDetail,
        },
        {
          id: 2,
          name: isEn ? 'Momentum (Institutional L3 Gemini < 80)' : 'Momentum (L3 Gemini المؤسساتي < 80)',
          checked: !!layers?.momentum,
          detail: layers?.momentumDetail,
        },
        {
          id: 3,
          name: isEn ? 'Volume (Institutional RVOL vs Retail)' : 'Volume (الوقود المؤسساتي RVOL)',
          checked: !!layers?.volume,
          detail: layers?.volumeDetail,
        },
        {
          id: 4,
          name: isEn ? 'Volatility (Dynamic ATR SL & TP)' : 'Volatility (ATR لحساب SL & TP ديناميكياً)',
          checked: !!layers?.volatility,
          detail: layers?.volatilityDetail,
        },
        {
          id: 5,
          name: isEn ? 'TTM Squeeze (Volatility Compression)' : 'Squeeze (انضغاط السوق وتحفز الانفجار)',
          checked: !!layers?.squeeze,
          detail: layers?.squeezeDetail,
        },
        {
          id: 6,
          name: isEn ? 'Multi-Timeframe (15m / 1H / 4H Alignment)' : 'Multi-Timeframe (تطابق 15m / 1H / 4H)',
          checked: !!layers?.multiTimeframe,
          detail: layers?.multiTimeframeDetail,
        },
        {
          id: 7,
          name: isEn ? 'Smart Money (Order Blocks, Pivot & FVG)' : 'Smart Money & FVG/OB (أوردر بلوك وFVG)',
          checked: !!layers?.smartMoney,
          detail: layers?.smartMoneyDetail,
        },
      ];

      const completedCount = layersList.filter((l) => l.checked).length;
      const requiredScore = 6;
      const isProhibitedRisk = !!riskManagement?.isProhibitedRisk;
      const isApproved = completedCount >= requiredScore && !isProhibitedRisk;

      const heuristicFeedback = isEn
        ? {
            approved: isApproved,
            score: completedCount,
            total: 7,
            verdictTitle: isProhibitedRisk
              ? `Rejected: Capital Risk Violation (${riskManagement?.riskPercentage}% exceeds 2% max)`
              : isApproved
              ? `Approved (${completedCount}/7 Layers & Disciplined Risk)`
              : `No Trade — Stand Aside (${completedCount}/7 Only — Minimum ${requiredScore}+ Required)`,
            summary: isProhibitedRisk
              ? `Strict Risk Alert: Risking ${riskManagement?.riskPercentage}% violates the core 2% institutional cap. Reduce position size before executing.`
              : isApproved
              ? `Your ${direction} setup on ${asset} satisfies the Market Mirror 7-Layer quantitative checklist with controlled ${riskManagement?.riskPercentage || 1}% portfolio risk.`
              : `Strict Warning: Entering on an isolated S/R level with fewer than 6 layers is low-probability exposure. Stand aside until full confluence aligns.`,
            layersAudit: layersList.map((layer) => ({
              ...layer,
              evaluation: layer.checked
                ? 'Verified'
                : `Missing: ${layer.name} is required to filter out low-probability noise.`,
            })),
            brickAnalysis: levelStrength
              ? `Structural Strength Score: ${levelStrength.score}/100 (${levelStrength.score >= 70 ? 'High-Confluence Order Cluster' : 'Low-Confluence Thin Level'}).`
              : null,
            recommendation: isApproved
              ? 'Execute with strict limit/market discipline and keep your ATR/FVG Stop-Loss fixed without emotional widening.'
              : 'Remain flat until BOS/CHoCH structure, institutional RVOL, and linear regression / FVG confluence align.',
            mentorAdvice: isApproved
              ? 'Execute with strict adherence to your pre-calculated lot size and fixed invalidation stop.'
              : 'Capital preservation first — wait for 6/7+ confluence before committing margin.',
          }
        : {
            approved: isApproved,
            score: completedCount,
            total: 7,
            verdictTitle: isProhibitedRisk
              ? `مرفوضة بسبب إدارة رأس المال (المخاطرة ${riskManagement?.riskPercentage}% تجاوزت 2%)`
              : isApproved
              ? `الصفقة معتمدة كمياً ومستوفية للشروط (${completedCount}/7 طبقات ومخاطرة منضبطة)`
              : `لا توجد صفقة صالحة الآن (${completedCount}/7 فقط - مطلوب ${requiredScore}+)`,
            summary: isProhibitedRisk
              ? `تحذير مخاطرة صارم: المخاطرة بأكثر من 2% (${riskManagement?.riskPercentage}%) تخالف قواعد حماية رأس المال المؤسساتية. خفّض حجم العقد فوراً.`
              : isApproved
              ? `الصفقة على ${
                  asset === 'XAUUSD'
                    ? 'الذهب'
                    : asset === 'USOIL'
                    ? 'البترول'
                    : asset === 'BTCUSD'
                    ? 'البيتكوين'
                    : 'الإيثيريوم'
                } التزمت بنظام مرآة السوق والطبقات السبع وتسلسل السيولة مع مخاطرة منضبطة (${riskManagement?.riskPercentage || 1}%).`
              : `تنبيه كمي صارم: الدخول على مستوى منفرد قبل استيفاء 6 طبقات على الأقل يعرض الحساب لتذبذب السوق العشوائي.`,
            layersAudit: layersList.map((layer) => ({
              ...layer,
              evaluation: layer.checked
                ? 'مستوفى بنجاح'
                : `مفقود! ${layer.name} شرط حاسم لتصفية إشارات الضوضاء.`,
            })),
            brickAnalysis: levelStrength
              ? `تقييم قوة التكتل السعري: ${levelStrength.score}/100 (${levelStrength.score >= 70 ? 'منطقة سيولة وأوامر قوية' : 'مستوى هش ضعيف الزخم'}).`
              : null,
            recommendation: isApproved
              ? 'نفّذ الصفقة بالانضباط المحدد مع إبقاء وقف الخسارة المبني على ATR/FVG ثابتاً دون توسيع عاطفي.'
              : 'انتظر اكتمال التوافق الكمي: كسر الهيكل (BOS/CHoCH)، فجوة القيمة العادلة FVG، وزخم السيولة المؤسساتية RVOL.',
            mentorAdvice: isApproved
              ? 'التزم بحجم اللوت المحسوب ووقف الخسارة الثابت دون تدخل عاطفي.'
              : 'حماية رأس المال أولاً — انتظر اكتمال 6 طبقات على الأقل قبل المخاطرة بالرصيد.',
          };

      const aiClient = getAiClient();
      if (!aiClient) {
        return res.status(503).json({
          error: isEn
            ? 'Quantitative AI audit service is not configured on the server.'
            : 'خدمة التدقيق الكمي غير مهيأة حالياً على الخادم.',
        });
      }

      const entryNum = Number(price);
      const slNum = Number(stopLoss);
      const tpNum = Number(takeProfit);
      const slDist = Number.isFinite(entryNum) && Number.isFinite(slNum) ? Math.abs(entryNum - slNum) : 0;
      const tpDist = Number.isFinite(entryNum) && Number.isFinite(tpNum) ? Math.abs(tpNum - entryNum) : 0;
      const computedRR = slDist > 0 ? Math.round((tpDist / slDist) * 100) / 100 : 0;
      const riskPctNum = Number(riskManagement?.riskPercentage ?? 1);

      const verdictDirectiveEn = isProhibitedRisk
        ? `MANDATORY VERDICT: REJECTED — Portfolio risk (${riskPctNum}%) exceeds the strict 2.0% ceiling.`
        : isApproved
        ? `MANDATORY VERDICT: APPROVED — ${completedCount}/7 quantitative layers passed (${requiredScore}+ required) and risk ${riskPctNum}% <= 2.0%. You MUST validate and support executing this trade cleanly. Do NOT say rejected or incomplete.`
        : `MANDATORY VERDICT: REJECTED / STAND ASIDE — Only ${completedCount}/7 layers passed (minimum ${requiredScore}/7 required). Explain which missing layers need confirmation.`;

      const verdictDirectiveAr = isProhibitedRisk
        ? `القرار الإلزامي الحتمي: مرفوضة — نسبة المخاطرة (${riskPctNum}%) تتجاوز الحد المؤسساتي الصارم 2.0%.`
        : isApproved
        ? `القرار الإلزامي الحتمي: معتمدة للتنفيذ — اكتملت ${completedCount} من أصل 7 طبقات كمية (الحد الأدنى ${requiredScore}/7 متحقق) مع مخاطرة منضبطة (${riskPctNum}%). يجب أن يكون تحليلك وتوصيتك ونصيحتك مؤيدة للتنفيذ المنضبط ولا تذكر الرفض نهائياً.`
        : `القرار الإلزامي الحتمي: تريث / غير معتمدة — تحقق ${completedCount} من أصل 7 طبقات فقط (المطلوب ${requiredScore} طبقات على الأقل). وضّح الطبقات الناقصة التي يجب انتظارها.`;

      const systemInstruction = isEn
        ? 'You are a strict, crystal-clear quantitative risk auditor for the Market Mirror 7-Layer System. Always follow the MANDATORY VERDICT exactly, use fluent institutional English, and never contradict the score or approval state.'
        : 'أنت مدقق كمي صارم لإدارة المخاطر لمنظومة مرآة السوق والطبقات السبع. التزم تماماً بالقرار الإلزامي الحتمي دون أي تناقض، واكتب بعربية فصحى واضحة ومباشرة خالية من الأخطاء الإملائية أو المصطلحات المشوهة.';

      const prompt = isEn
        ? `
${verdictDirectiveEn}

Trade Submission:
- Asset: ${asset} | Direction: ${direction} | Timeframe: ${timeframe}
- Entry: ${price} | Stop-Loss: ${stopLoss} | Take-Profit: ${takeProfit} | Computed R:R: 1:${computedRR || 'N/A'}
- Portfolio Risk: ${riskPctNum}% (Prohibited Risk Flag: ${isProhibitedRisk})
- Layers Passed: ${completedCount} / 7 (Minimum Required: ${requiredScore})
${layersList.map((l) => `- ${l.name}: ${l.checked ? 'PASS' : 'FAIL'} (${l.detail || 'No extra detail'})`).join('\n')}
- Level Strength: ${JSON.stringify(levelStrength || {})}
- Trader Notes: ${notes || 'None'}

Write summary, recommendation, mentorAdvice, and optional brickAnalysis strictly consistent with the MANDATORY VERDICT above.
`
        : `
${verdictDirectiveAr}

تفاصيل الصفقة المقدمة للتدقيق:
- الأصل: ${asset} | الاتجاه: ${direction} | الإطار الزمني: ${timeframe}
- سعر الدخول: ${price} | وقف الخسارة: ${stopLoss} | جني الأرباح: ${takeProfit} | نسبة العائد للمخاطرة: 1:${computedRR || 'غير محدد'}
- نسبة المخاطرة: ${riskPctNum}% (تجاوز الحد: ${isProhibitedRisk ? 'نعم' : 'لا'})
- الطبقات المحققة: ${completedCount} من 7 (الحد المطلوب: ${requiredScore} طبقات على الأقل)
${layersList.map((l) => `- ${l.name}: ${l.checked ? 'مكتمل' : 'غير مكتمل'} (${l.detail || 'لا توجد ملاحظات إضافية'})`).join('\n')}
- قوة المستوى الهيكلي: ${JSON.stringify(levelStrength || {})}
- ملاحظات المتداول: ${notes || 'لا يوجد'}

اكتب summary و recommendation و mentorAdvice و brickAnalysis بما يتطابق 100% مع القرار الإلزامي الحتمي أعلاه.
`;

      let lastGeminiError: unknown = null;
      for (let attempt = 0; attempt < 2; attempt++) {
        try {
          const interaction = await aiClient.interactions.create({
            model: 'gemini-3.5-flash-lite',
            input: prompt,
            system_instruction: systemInstruction,
            store: false,
            response_format: {
              type: 'text',
              mime_type: 'application/json',
              schema: {
                type: 'object',
                properties: {
                  summary: {
                    type: 'string',
                    description: 'Concise quantitative verdict summary consistent with MANDATORY VERDICT.',
                  },
                  recommendation: {
                    type: 'string',
                    description: 'Actionable execution or wait instruction consistent with MANDATORY VERDICT.',
                  },
                  mentorAdvice: {
                    type: 'string',
                    description: 'Risk discipline note for the trader.',
                  },
                  brickAnalysis: {
                    type: 'string',
                    description: 'Structural support/resistance & liquidity strength commentary.',
                  },
                },
                required: ['summary', 'recommendation', 'mentorAdvice'],
              },
            },
          });

          const rawText = interaction.output_text?.trim();
          if (rawText) {
            const parsed = JSON.parse(rawText) as {
              summary?: string;
              recommendation?: string;
              mentorAdvice?: string;
              brickAnalysis?: string;
            };

            const contradictionRe = isApproved
              ? /(رفض الصفقة|مرفوضة|تم رفض|لم تكتمل|توقفت عند|تأجيل الدخول|الانتظار وعدم|rejected|not approved|stand aside|do not enter)/i
              : /(معتمدة|نفّذ الصفقة|موافقة|approved|execute immediately)/i;

            const safeSummary =
              parsed.summary && !contradictionRe.test(parsed.summary)
                ? parsed.summary
                : heuristicFeedback.summary;
            const safeRecommendation =
              parsed.recommendation && !contradictionRe.test(parsed.recommendation)
                ? parsed.recommendation
                : heuristicFeedback.recommendation;
            const safeMentorAdvice =
              parsed.mentorAdvice && !contradictionRe.test(parsed.mentorAdvice)
                ? parsed.mentorAdvice
                : heuristicFeedback.mentorAdvice;
            const safeBrick =
              parsed.brickAnalysis && parsed.brickAnalysis.trim().length > 4
                ? parsed.brickAnalysis
                : heuristicFeedback.brickAnalysis;

            return res.json({
              ...heuristicFeedback,
              summary: safeSummary,
              recommendation: safeRecommendation,
              mentorAdvice: safeMentorAdvice,
              brickAnalysis: safeBrick,
              approved: isApproved,
              score: completedCount,
              total: 7,
              isAIGenerated: true,
            });
          }
          lastGeminiError = new Error('Empty response returned from model');
        } catch (geminiErr: any) {
          lastGeminiError = geminiErr;
          const status = Number(geminiErr?.status ?? geminiErr?.code ?? 0);
          const retryable = status === 429 || status >= 500 || status === 0;
          if (attempt === 0 && retryable) {
            await new Promise((r) => setTimeout(r, 450));
            continue;
          }
          break;
        }
      }

      const errMsg =
        lastGeminiError instanceof Error ? lastGeminiError.message : String(lastGeminiError);
      const errStatusRaw = Number((lastGeminiError as any)?.status ?? (lastGeminiError as any)?.code ?? 502);
      const errStatus = errStatusRaw >= 400 && errStatusRaw < 600 ? errStatusRaw : 502;
      console.error('Gemini API audit error:', lastGeminiError);
      return res.status(errStatus).json({
        error: isEn ? `AI audit request failed: ${errMsg}` : `تعذر إتمام التدقيق عبر المحرك الذكي: ${errMsg}`,
        message: errMsg,
      });
    } catch (error) {
      console.error('Error in sara-audit route:', error);
      return res.status(500).json({
        error: 'Failed to process trade audit',
        message: (error as Error).message,
      });
    }
  });

  return app;
}
