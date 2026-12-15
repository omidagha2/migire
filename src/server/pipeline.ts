import { ThinkingLevel, Type } from '@google/genai';
import { cosineDistance, desc, inArray, isNotNull, sql } from 'drizzle-orm';
import { db } from '../db/index.ts';
import {
  companiesAndProducts,
  marketTrends,
  techStackSponsors,
  userSentimentSignals,
} from '../db/schema.ts';
import type {
  AnalysisMode,
  CostEstimate,
  ExtractedIntent,
  FinalReportContent,
  Language,
  MatchedSponsor,
  RetrievalSummary,
  RetrievedCompany,
  RetrievedSentiment,
  RetrievedTrend,
} from '../types/validation.ts';
import { calculateDeterministicCosts } from './cost-engine.ts';
import {
  embedText,
  FLASH_LITE_MODEL,
  generateContentWithFallback,
  REASONING_MODEL,
} from './gemini.ts';
import { liveCrawlProjectsByKeywords } from './live-crawler.ts';
import { ALLOWED_CAPABILITY_TAGS } from './seed-data.ts';

export type PipelineProgressCallback = (event: {
  step: 1 | 2 | 3 | 4;
  status: 'running' | 'done';
  meta?: Record<string, unknown>;
}) => void;

export async function extractStructuredIntent(
  rawBrief: string
): Promise<ExtractedIntent> {
  const systemInstruction = `You are Step 1 of a startup validation RAG pipeline.
Analyze the founder's startup brief (which may be written in Persian/Farsi or English) and extract a strict JSON object.
CRITICAL RULES:
1. "seo_keywords": Generate 12 to 16 BILINGUAL SEO-style keywords and short keyphrases describing the core IDEA, user BEHAVIOR, product WORKFLOW, and user INTENT:
   - Include 6 to 8 distinct lowercase ENGLISH SEO keywords (e.g., "clinic appointment", "medical scribe", "patient waitlist").
   - Include 6 to 8 distinct concise PERSIAN (Farsi) SEO keywords (e.g., "نوبت دهی پزشکی", "پرونده بالینی", "مدیریت کلینیک", "ویزیت آنلاین").
   Focus purely on what the product does and how users behave with it — do NOT restrict by business model jargon.
2. "required_tech_capabilities": Select ONLY from this exact canonical vocabulary (choose every capability realistically needed for an MVP): ${ALLOWED_CAPABILITY_TAGS.join(', ')}. Always include "auth-crud".
3. "business_model": Choose the single best match from ["B2B", "B2C", "B2B2C", "Marketplace", "Hardware/IoT", "Other"].
4. "semantic_search_queries": Generate exactly 3 distinct English search queries targeting: [0] the core problem space, [1] existing solutions/workflows, [2] user complaints & unmet needs.
5. "persian_search_queries": Generate 2 to 3 VERY SHORT Persian/Farsi search queries (strictly 1 to 2 words each, e.g. "نوبت دهی", "کلینیک", "حسابداری", "فروشگاه ساز", "باربری") suitable for searching Iranian app stores (Cafebazaar) and Iranian startup websites for this exact niche. ALWAYS populate this even if the brief was written in English.
6. "english_search_queries": Generate 2 to 3 VERY SHORT English search queries (strictly 1 to 2 words each, e.g. "clinic scribe", "invoice", "code review", "whatsapp crm") suitable for searching Hacker News Show HN, GitHub, and Google for competing niche products.
7. "target_market_scope": Determine whether the founder's startup targets the Persian/Iranian market ("persian"), the global/international market ("global"), or explicitly both ("both"). Default to "persian" whenever the brief is written in Persian/Farsi or targets Iranian users/businesses (unless it explicitly specifies targeting global/Western users); use "global" if written in English or targeting international markets without an Iran focus.`;

  const response = await generateContentWithFallback({
    model: FLASH_LITE_MODEL,
    contents: `Startup Brief:\n"""\n${rawBrief.trim()}\n"""`,
    config: {
      systemInstruction,
      thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          core_problem: { type: Type.STRING },
          target_audience: { type: Type.STRING },
          business_model: {
            type: Type.STRING,
            enum: [
              'B2B',
              'B2C',
              'B2B2C',
              'Marketplace',
              'Hardware/IoT',
              'Other',
            ],
          },
          target_market_scope: {
            type: Type.STRING,
            enum: ['persian', 'global', 'both'],
          },
          category_tags: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
          seo_keywords: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
          required_tech_capabilities: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
          semantic_search_queries: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
          persian_search_queries: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
          english_search_queries: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
        },
        required: [
          'core_problem',
          'target_audience',
          'business_model',
          'target_market_scope',
          'category_tags',
          'seo_keywords',
          'required_tech_capabilities',
          'semantic_search_queries',
          'persian_search_queries',
          'english_search_queries',
        ],
      },
    },
  });

  const rawText = (response.text ?? '{}').trim();
  const parsed = JSON.parse(rawText) as ExtractedIntent;

  const allowedSet = new Set<string>(ALLOWED_CAPABILITY_TAGS);
  const filteredCapabilities = (parsed.required_tech_capabilities ?? [])
    .map((c) => c.trim().toLowerCase())
    .filter((c) => allowedSet.has(c));
  if (!filteredCapabilities.includes('auth-crud')) {
    filteredCapabilities.unshift('auth-crud');
  }

  const hasPersianScript = /[\u0600-\u06FF]/.test(rawBrief);
  const marketScope: 'persian' | 'global' | 'both' =
    parsed.target_market_scope === 'persian' ||
    parsed.target_market_scope === 'global' ||
    parsed.target_market_scope === 'both'
      ? parsed.target_market_scope
      : hasPersianScript
      ? 'persian'
      : 'global';

  const persianQueries = (parsed.persian_search_queries ?? [])
    .map((q) => q.trim())
    .filter(Boolean)
    .slice(0, 3);

  const rawSeoKeywords = (parsed.seo_keywords ?? [])
    .map((k) => k.trim())
    .filter(Boolean);

  // Guarantee bilingual coverage: ensure Persian keywords are present alongside English SEO keywords
  const seenKw = new Set<string>();
  const bilingualKeywords: string[] = [];
  for (const kw of [...rawSeoKeywords, ...persianQueries]) {
    const norm = kw.toLowerCase();
    if (!seenKw.has(norm)) {
      seenKw.add(norm);
      bilingualKeywords.push(kw);
    }
  }

  return {
    core_problem: parsed.core_problem || 'Unspecified core problem',
    target_audience: parsed.target_audience || 'Unspecified target audience',
    business_model: parsed.business_model || 'Other',
    target_market_scope: marketScope,
    category_tags: (parsed.category_tags ?? []).slice(0, 6),
    seo_keywords: bilingualKeywords.slice(0, 18),
    required_tech_capabilities: Array.from(new Set(filteredCapabilities)),
    semantic_search_queries: (parsed.semantic_search_queries ?? []).slice(0, 3),
    persian_search_queries: persianQueries,
    english_search_queries: (parsed.english_search_queries ?? [])
      .map((q) => q.trim())
      .filter(Boolean)
      .slice(0, 3),
  };
}

export const COMPANY_SIMILARITY_FLOOR = 0.76;
export const COMPANY_RELATIVE_GAP = 0.11;
export const SENTIMENT_SIMILARITY_FLOOR = 0.71;
export const TREND_SIMILARITY_FLOOR = 0.72;

export async function findSimilarProjectsByKeywords(params: {
  seoKeywords: string[];
  coreProblem: string;
  limit?: number;
}): Promise<{
  keywordVector: number[];
  companies: RetrievedCompany[];
  topSimilarity: number;
  dataSparsity: 'rich' | 'sparse' | 'none';
  persianMatchCount: number;
  globalMatchCount: number;
}> {
  const limit = params.limit ?? 5;
  const candidateLimit = Math.max(limit * 3, 18);
  const keywordQueryText =
    params.seoKeywords.length > 0
      ? params.seoKeywords.join(', ')
      : params.coreProblem;

  const keywordVector = await embedText(keywordQueryText);

  const companySimilarityExpr = sql<number>`1 - (${cosineDistance(
    companiesAndProducts.keywordsEmbedding,
    keywordVector
  )})`;

  const rawCompanyRows = await db
    .select({
      id: companiesAndProducts.id,
      name: companiesAndProducts.name,
      tagline: companiesAndProducts.tagline,
      keywords: companiesAndProducts.keywords,
      categoryTags: companiesAndProducts.categoryTags,
      businessModel: companiesAndProducts.businessModel,
      pricingTiers: companiesAndProducts.pricingTiers,
      fundingStage: companiesAndProducts.fundingStage,
      estimatedRevenueArr: companiesAndProducts.estimatedRevenueArr,
      status: companiesAndProducts.status,
      marketOrigin: companiesAndProducts.marketOrigin,
      failureReason: companiesAndProducts.failureReason,
      similarity: companySimilarityExpr,
    })
    .from(companiesAndProducts)
    .where(isNotNull(companiesAndProducts.keywordsEmbedding))
    .orderBy(desc(companySimilarityExpr))
    .limit(candidateLimit);

  const topSimilarity =
    rawCompanyRows.length > 0
      ? Math.round(Number(rawCompanyRows[0].similarity) * 1000) / 1000
      : 0;

  const dynamicCutoff = Math.max(
    COMPANY_SIMILARITY_FLOOR,
    topSimilarity - COMPANY_RELATIVE_GAP
  );

  const allCandidates: RetrievedCompany[] = rawCompanyRows
    .filter((c) => Number(c.similarity) >= dynamicCutoff)
    .map((c) => ({
      ...c,
      marketOrigin: c.marketOrigin || 'global',
      similarity: Math.round(Number(c.similarity) * 1000) / 1000,
    }));

  // Balance Iranian & Global matches inside `limit` when strong candidates exist in both origins
  const iranianCandidates = allCandidates.filter(
    (c) => c.marketOrigin === 'iranian'
  );
  const globalCandidates = allCandidates.filter(
    (c) => c.marketOrigin !== 'iranian'
  );

  const pickedIds = new Set<string>();
  const picked: RetrievedCompany[] = [];

  if (iranianCandidates.length > 0 && globalCandidates.length > 0 && limit >= 3) {
    for (const c of iranianCandidates.slice(0, 2)) {
      if (picked.length < limit && !pickedIds.has(c.id)) {
        picked.push(c);
        pickedIds.add(c.id);
      }
    }
    for (const c of globalCandidates.slice(0, 2)) {
      if (picked.length < limit && !pickedIds.has(c.id)) {
        picked.push(c);
        pickedIds.add(c.id);
      }
    }
  }

  for (const c of allCandidates) {
    if (picked.length >= limit) break;
    if (!pickedIds.has(c.id)) {
      picked.push(c);
      pickedIds.add(c.id);
    }
  }

  const filteredCompanies = picked.sort((a, b) => b.similarity - a.similarity);

  const persianMatchCount = filteredCompanies.filter(
    (c) => c.marketOrigin === 'iranian'
  ).length;
  const globalMatchCount = filteredCompanies.filter(
    (c) => c.marketOrigin !== 'iranian'
  ).length;

  const hasStrongMatch = filteredCompanies.some((c) => c.similarity >= 0.8);
  const dataSparsity: 'rich' | 'sparse' | 'none' =
    filteredCompanies.length === 0
      ? 'none'
      : hasStrongMatch || filteredCompanies.length >= 2
      ? 'rich'
      : 'sparse';

  return {
    keywordVector,
    companies: filteredCompanies,
    topSimilarity,
    dataSparsity,
    persianMatchCount,
    globalMatchCount,
  };
}

export async function retrieveMarketIntelligence(params: {
  intent: ExtractedIntent;
  analysisMode: AnalysisMode;
}): Promise<{
  retrieval: RetrievalSummary;
  matchedSponsors: MatchedSponsor[];
}> {
  const { intent, analysisMode } = params;
  const companyLimit = analysisMode === 'extra' ? 8 : 5;
  const sentimentLimit = analysisMode === 'extra' ? 15 : 10;

  // Shared helper for macro trends + contextual stack sponsors (benchmarks, not pre-crawled projects)
  const fetchTrendsAndSponsors = async (keywordVector: number[]) => {
    const trendSimilarityExpr = sql<number>`1 - (${cosineDistance(
      marketTrends.trendEmbedding,
      keywordVector
    )})`;

    const [rawTrends, allSponsors] = await Promise.all([
      db
        .select({
          id: marketTrends.id,
          nicheName: marketTrends.nicheName,
          monthlySearchVolume: marketTrends.monthlySearchVolume,
          yoyGrowthRate: marketTrends.yoyGrowthRate,
          avgCacUsd: marketTrends.avgCacUsd,
          targetDemographics: marketTrends.targetDemographics,
          similarity: trendSimilarityExpr,
        })
        .from(marketTrends)
        .where(isNotNull(marketTrends.trendEmbedding))
        .orderBy(desc(trendSimilarityExpr))
        .limit(3),
      db
        .select()
        .from(techStackSponsors)
        .orderBy(desc(techStackSponsors.priority)),
    ]);

    const topTrendSim =
      rawTrends.length > 0 ? Number(rawTrends[0].similarity) : 0;
    const trendCutoff = Math.max(TREND_SIMILARITY_FLOOR, topTrendSim - 0.06);

    const trends: RetrievedTrend[] = rawTrends
      .filter((t) => Number(t.similarity) >= trendCutoff)
      .map((t) => ({
        ...t,
        targetDemographics: t.targetDemographics as unknown as Record<
          string,
          unknown
        >,
        similarity: Math.round(Number(t.similarity) * 1000) / 1000,
      }));

    const capSet = new Set(intent.required_tech_capabilities);
    const matchedSponsors: MatchedSponsor[] = allSponsors
      .map((sp) => {
        const matchedCapabilities = sp.capabilityTags.filter((tag) =>
          capSet.has(tag)
        );
        return {
          sponsor: sp,
          matchedCapabilities,
          score: matchedCapabilities.length * 100 + sp.priority,
        };
      })
      .sort((a, b) => b.score - a.score)
      .slice(0, 3)
      .map(({ sponsor, matchedCapabilities }) => ({
        id: sponsor.id,
        sponsorName: sponsor.sponsorName,
        headline: sponsor.headline,
        headlineFa: sponsor.headlineFa,
        description: sponsor.description,
        descriptionFa: sponsor.descriptionFa,
        offerBadge: sponsor.offerBadge,
        offerBadgeFa: sponsor.offerBadgeFa,
        destinationUrl: sponsor.destinationUrl,
        capabilityTags: sponsor.capabilityTags,
        matchedCapabilities,
        adNetworkLabel: sponsor.adNetworkLabel,
      }));

    return { trends, matchedSponsors };
  };

  try {
    // PRO SUBSCRIPTION (extra mode): On-demand real-time web crawl + lightweight LLM structuring
    if (analysisMode === 'extra') {
      const keywordQueryText =
        intent.seo_keywords.length > 0
          ? intent.seo_keywords.join(', ')
          : intent.core_problem;
      const keywordVector = await embedText(keywordQueryText);

      const [liveResult, { trends, matchedSponsors }] = await Promise.all([
        liveCrawlProjectsByKeywords({
          intent,
          keywordVector,
          maxCompanies: companyLimit,
        }),
        fetchTrendsAndSponsors(keywordVector),
      ]);

      return {
        retrieval: {
          retrievalSource: 'live_crawl',
          crawlQueriesUsed: liveResult.crawlQueriesUsed,
          dataSparsity: liveResult.dataSparsity,
          topSimilarity: liveResult.topSimilarity,
          persianMatchCount: liveResult.persianMatchCount,
          globalMatchCount: liveResult.globalMatchCount,
          companies: liveResult.companies,
          sentiments: liveResult.sentiments,
          trends,
        },
        matchedSponsors,
      };
    }

    // STANDARD MODE: Pre-seeded PostgreSQL vector search
    const complaintsQueryText =
      intent.semantic_search_queries[2] ||
      `${intent.core_problem} user complaints frustrations missing features`;

    const [projectMatch, complaintVector] = await Promise.all([
      findSimilarProjectsByKeywords({
        seoKeywords: intent.seo_keywords,
        coreProblem: intent.core_problem,
        limit: companyLimit,
      }),
      embedText(complaintsQueryText),
    ]);

    const {
      keywordVector,
      companies: filteredCompanies,
      topSimilarity,
      dataSparsity,
      persianMatchCount,
      globalMatchCount,
    } = projectMatch;

    const matchedCompanyIds = filteredCompanies.map((c) => c.id);
    const companyNameById = new Map(filteredCompanies.map((c) => [c.id, c.name]));

    // 2. Sentiment signals: first linked directly to matched companies, then strong semantic complaint matches
    const sentimentSimilarityExpr = sql<number>`1 - (${cosineDistance(
      userSentimentSignals.sentimentEmbedding,
      complaintVector
    )})`;

    let linkedSignals: RetrievedSentiment[] = [];
    if (matchedCompanyIds.length > 0) {
      const linkedRows = await db
        .select({
          id: userSentimentSignals.id,
          companyId: userSentimentSignals.companyId,
          sourcePlatform: userSentimentSignals.sourcePlatform,
          painPointSummary: userSentimentSignals.painPointSummary,
          painCategory: userSentimentSignals.painCategory,
          rawQuote: userSentimentSignals.rawQuote,
          engagementScore: userSentimentSignals.engagementScore,
          dateRecorded: userSentimentSignals.dateRecorded,
          similarity: sentimentSimilarityExpr,
        })
        .from(userSentimentSignals)
        .where(inArray(userSentimentSignals.companyId, matchedCompanyIds))
        .orderBy(desc(userSentimentSignals.engagementScore))
        .limit(sentimentLimit);

      linkedSignals = linkedRows.map((s) => ({
        ...s,
        companyName: s.companyId ? companyNameById.get(s.companyId) ?? null : null,
        similarity: Math.round(Number(s.similarity ?? 0) * 1000) / 1000,
        matchType: 'linked_company',
      }));
    }

    const semanticRows = await db
      .select({
        id: userSentimentSignals.id,
        companyId: userSentimentSignals.companyId,
        sourcePlatform: userSentimentSignals.sourcePlatform,
        painPointSummary: userSentimentSignals.painPointSummary,
        painCategory: userSentimentSignals.painCategory,
        rawQuote: userSentimentSignals.rawQuote,
        engagementScore: userSentimentSignals.engagementScore,
        dateRecorded: userSentimentSignals.dateRecorded,
        similarity: sentimentSimilarityExpr,
      })
      .from(userSentimentSignals)
      .where(isNotNull(userSentimentSignals.sentimentEmbedding))
      .orderBy(desc(sentimentSimilarityExpr))
      .limit(sentimentLimit);

    const seenSentimentIds = new Set(linkedSignals.map((s) => s.id));
    const mergedSentiments: RetrievedSentiment[] = [...linkedSignals];

    for (const row of semanticRows) {
      if (mergedSentiments.length >= sentimentLimit) break;
      if (seenSentimentIds.has(row.id)) continue;
      if (Number(row.similarity) < SENTIMENT_SIMILARITY_FLOOR) continue;
      seenSentimentIds.add(row.id);
      mergedSentiments.push({
        ...row,
        companyName: row.companyId ? companyNameById.get(row.companyId) ?? null : null,
        similarity: Math.round(Number(row.similarity) * 1000) / 1000,
        matchType: 'semantic',
      });
    }

    const { trends, matchedSponsors } = await fetchTrendsAndSponsors(keywordVector);

    return {
      retrieval: {
        retrievalSource: 'database',
        dataSparsity,
        topSimilarity,
        persianMatchCount,
        globalMatchCount,
        companies: filteredCompanies,
        sentiments: mergedSentiments,
        trends,
      },
      matchedSponsors,
    };
  } catch (error) {
    console.error('Market intelligence retrieval failed:', error);
    throw new Error('Failed to retrieve market intelligence records.', {
      cause: error,
    });
  }
}

export async function synthesizeValidationReport(params: {
  rawBrief: string;
  language: Language;
  analysisMode: AnalysisMode;
  intent: ExtractedIntent;
  retrieval: RetrievalSummary;
  costEstimate: CostEstimate;
}): Promise<FinalReportContent> {
  const { rawBrief, language, analysisMode, intent, retrieval, costEstimate } =
    params;

  const langDirective =
    language === 'fa'
      ? `Write ALL prose, titles, verdicts, insights, stack rationales, and experiments in sharp, natural, institutional Persian (Farsi). Keep proper company names (e.g., Linear, Sentry, YNAB), standard tech acronyms (PostgreSQL, pgvector, HIPAA, SOC 2, ARR, CAC, WebSockets), and USD figures clearly readable. For verbatim_quotes, keep the original retrieved quote accurate (you may include a concise Persian translation in parentheses if helpful, or keep the exact quote grounded to the source).`
      : `Write ALL prose, titles, verdicts, insights, stack rationales, and experiments in crisp, grounded, institutional English.`;

  const sourceLabel =
    retrieval.retrievalSource === 'live_crawl'
      ? 'live web crawl'
      : 'market database';

  const sparsityDirective =
    retrieval.dataSparsity === 'none'
      ? `CRITICAL DATA SPARSITY RULE: The ${sourceLabel} returned ZERO close matches for this niche (top similarity: ${retrieval.topSimilarity}). You MUST explicitly state in data_sparsity_note that live/market coverage for this specific niche returned zero direct competitors, leave competitive_landscape.players empty, and NEVER hallucinate fake competitors or fake user quotes.`
      : retrieval.dataSparsity === 'sparse'
      ? `DATA SPARSITY NOTICE: Only limited or adjacent matches were found in the ${sourceLabel} (top similarity: ${retrieval.topSimilarity}). Explicitly mention this in data_sparsity_note, analyze ONLY the retrieved records provided below without inventing extra companies, and note where primary customer discovery is needed.`
      : `Ground your competitive breakdown, post-mortems, and verbatim quotes strictly in the ${sourceLabel} records provided below. Do NOT invent unretrieved competitors or fabricated quotes.`;

  const extraDirective =
    analysisMode === 'extra'
      ? `EXTRA ANALYSIS MODE (PRO SUBSCRIBER): Populate the "extra_analysis" object thoroughly:
- "unit_economics_commentary": Interpret the exact deterministic unit economics provided (CAC=$${costEstimate.extraUnitEconomics?.avgCacUsd}, Assumed ARPU=$${costEstimate.extraUnitEconomics?.assumedMonthlyArpuUsd}/mo, Gross Margin=${costEstimate.extraUnitEconomics?.grossMarginPct}%, CAC Payback=${costEstimate.extraUnitEconomics?.cacPaybackMonths} months, Break-even=${costEstimate.extraUnitEconomics?.breakEvenUsers} paid users) without changing any numbers.
- "gtm_90_day_playbook": 3 sequential 30-day phases (Days 1–30, Days 31–60, Days 61–90) with concrete distribution tactics and measurable KPI targets.
- "positioning_matrix": Compare against up to 3 retrieved competitors showing their structural weakness and the founder's winning wedge.
- "premortem_risks": 3–4 concrete failure modes (technical limits, regulatory/compliance, distribution/CAC, retention) with severity (High/Critical/Medium) and specific mitigations.
- "investor_objections": Top 3 toughest due-diligence questions a skeptical VC or technical co-founder would ask, paired with grounded rebuttals.`
      : `STANDARD MODE: Omit "extra_analysis".`;

  const persianMatches = retrieval.persianMatchCount ?? 0;
  const globalMatches = retrieval.globalMatchCount ?? 0;
  const marketScope = intent.target_market_scope || 'global';

  const systemInstruction = `You are the senior market analyst behind "میگیره؟" (Migireh?), an objective startup & market validation assistant.
Your tone is blunt, evidence-backed, analytical, and completely free of generic AI hype or flattery.
${langDirective}
${sparsityDirective}
CRITICAL ORIGIN (PERSIAN VS. FOREIGN) PRO/CON RULE:
- Every matched company carries a "marketOrigin" field ("iranian" vs. "global"), and the founder's brief targets "${marketScope}" (retrieved counts: ${persianMatches} Iranian matches, ${globalMatches} Global matches).
- You MUST explicitly treat the presence or absence of a Persian/Iranian version vs. Foreign/Global version as a primary strategic PRO or CON across the report:
  * If targeting the Persian/Iranian market ("persian" or "both") and ZERO Iranian equivalents exist (${persianMatches} Iranian matches) while global tools exist (${globalMatches} Global matches): highlight this as a major PRO (blue-ocean localization moat due to Shaparak/Zarinpal payment rails, sanctions/FX barriers blocking Stripe/international SaaS, RTL/Shamsi UX, and local Persian support), while candidly weighing the CONs (smaller IRR willingness-to-pay, domestic B2B budgets, and validating whether demand truly exists locally).
  * If targeting the Persian/Iranian market and strong Iranian incumbents DO exist (e.g., Snapp, Divar, Digikala, Zarinpal, Taaghche, etc.): treat entrenched Iranian distribution and Shaparak trust as a major CON / competitive barrier, and identify concrete UX/niche/complaint gaps against those local players.
  * Conversely, if targeting Global ("global") and the concept already exists inside Iran ("iranian") or is saturated globally ("global"), evaluate cross-market transferability, localization gaps, and whether an absence of either a Persian or global equivalent creates an entry wedge or signals weak international/local economics.
- Ensure "executive_verdict.blunt_summary" explicitly states the Persian-vs-Foreign verdict as a decisive Pro/Con.
- Ensure EVERY entry in "competitive_landscape.players[].overlap_analysis" states the competitor's origin (${language === 'fa' ? 'ایرانی یا خارجی' : 'Iranian or Global'}) and weighs that origin explicitly as a Pro and Con compared to the founder's idea.
- Ensure "competitive_landscape.market_holes_wedge" (and "extra_analysis.positioning_matrix" when present) elevates the Persian-vs-Foreign localization gap or cross-market advantage whenever applicable.
CRITICAL COST RULE: Never invent or alter infrastructure/development math. All MVP hours (${costEstimate.mvpHours.low}–${costEstimate.mvpHours.high}h), dev budgets ($${costEstimate.mvpDevCostUsd.low.toLocaleString()}–$${costEstimate.mvpDevCostUsd.high.toLocaleString()}), and monthly OpEx tiers are already deterministically calculated from tech_cost_benchmarks and will be displayed directly in the report tables; reference them accurately in your commentary.
CRITICAL SCORING SCALE (STRICTLY 1 TO 10 INTEGERS — NEVER 0 TO 100):
- "market_demand_score" (1–10): Rate genuine buyer demand & urgency using macro search volume/YoY growth, retrieved user pain signals, and problem urgency: 1–3 = weak, speculative, or vitamin-only need; 4–6 = moderate or steady niche demand; 7–8 = strong validated willingness to pay and healthy growth; 9–10 = urgent hair-on-fire pain with massive proven demand.
- "competitive_saturation_score" (1–10): Rate true competitive saturation considering retrieved incumbents AND Persian vs. Foreign market isolation: if targeting Iran ("persian") and zero localized Persian incumbents exist even though global ones do, local competitive saturation is meaningfully lower (typically 3–6 rather than 8–10); if entrenched Iranian giants already dominate that exact workflow, local saturation is high (7–10). Scale: 1–3 = nascent/uncontested niche in target market; 4–6 = moderate competition with clear gaps; 7–8 = strong well-funded incumbents in target market; 9–10 = hyper-crowded commodity with entrenched local/global leaders.
- "technical_complexity_score" (1–10): Anchor directly to MVP hours (${costEstimate.mvpHours.mid}h mid) and avgComplexityTier (${costEstimate.avgComplexityTier}/5): 1–3 = simple CRUD (<110h); 4–6 = standard multi-module/AI SaaS (110–250h); 7–8 = complex compliance/mobile/streaming (250–380h); 9–10 = deep hardware/IoT or heavy regulated infra (>380h).
CRITICAL ANALYSIS FOCUS: Similar projects were retrieved purely by idea, behavior, and intent keywords (regardless of business model). Now perform the deep downstream analysis: for each item in competitive_landscape.players, write "description" (1 concise sentence summarizing what that project actually does) and "overlap_analysis" (concise pros and cons comparing that project—and its Iranian vs. Global origin—against the founder's idea). Also evaluate business model viability, technical limits, competitor strengths/failures, recurring user complaints, and risk/objection analysis.
Keep every field crisp, concrete, and concise (1–3 punchy sentences per prose field; 3–4 items per array) so the report reads like a high-signal executive brief.
${extraDirective}`;

  const compactCompanies = retrieval.companies.map((c) => ({
    name: c.name,
    marketOrigin: c.marketOrigin || 'global',
    tagline: c.tagline,
    status: c.status,
    businessModel: c.businessModel,
    fundingStage: c.fundingStage,
    pricingTiers: c.pricingTiers,
    estimatedRevenueArr: c.estimatedRevenueArr,
    failureReason: c.failureReason,
    similarity: c.similarity,
  }));

  const compactSentiments = retrieval.sentiments.slice(0, 10).map((s) => ({
    companyName: s.companyName,
    sourcePlatform: s.sourcePlatform,
    painCategory: s.painCategory,
    painPointSummary: s.painPointSummary,
    rawQuote: s.rawQuote,
    engagementScore: s.engagementScore,
  }));

  const promptPayload = JSON.stringify({
    founder_brief: rawBrief,
    step1_intent: {
      core_problem: intent.core_problem,
      target_audience: intent.target_audience,
      business_model: intent.business_model,
      target_market_scope: marketScope,
      required_tech_capabilities: intent.required_tech_capabilities,
    },
    step2_evidence: {
      data_sparsity: retrieval.dataSparsity,
      top_similarity: retrieval.topSimilarity,
      origin_summary: {
        persianMatchCount: persianMatches,
        globalMatchCount: globalMatches,
      },
      matched_projects: compactCompanies,
      user_sentiment_signals: compactSentiments,
      macro_market_trends: retrieval.trends.map((t) => ({
        nicheName: t.nicheName,
        monthlySearchVolume: t.monthlySearchVolume,
        yoyGrowthRate: t.yoyGrowthRate,
        avgCacUsd: t.avgCacUsd,
      })),
    },
    step3_deterministic_cost: {
      matchedComponents: costEstimate.matchedComponents.map((m) => ({
        componentName: m.componentName,
        complexityTier: m.complexityTier,
        baseSetupHours: m.baseSetupHours,
        complianceNotes: m.complianceNotes,
      })),
      mvpHours: costEstimate.mvpHours,
      mvpWeeks: costEstimate.mvpWeeks,
      mvpDevCostUsd: costEstimate.mvpDevCostUsd,
      complianceMonthlyAddonUsd: costEstimate.complianceMonthlyAddonUsd,
      opexTiers: costEstimate.opexTiers,
      extraUnitEconomics: costEstimate.extraUnitEconomics,
    },
  });

  const baseProperties: Record<string, unknown> = {
    report_title: { type: Type.STRING },
    executive_verdict: {
      type: Type.OBJECT,
      properties: {
        market_demand_score: {
          type: Type.INTEGER,
          minimum: 1,
          maximum: 10,
          description: 'Integer strictly on a 1 to 10 scale (NEVER 0-100).',
        },
        competitive_saturation_score: {
          type: Type.INTEGER,
          minimum: 1,
          maximum: 10,
          description: 'Integer strictly on a 1 to 10 scale (NEVER 0-100).',
        },
        technical_complexity_score: {
          type: Type.INTEGER,
          minimum: 1,
          maximum: 10,
          description: 'Integer strictly on a 1 to 10 scale (NEVER 0-100).',
        },
        blunt_summary: { type: Type.STRING },
        viability_verdict: { type: Type.STRING },
        business_model_assessment: { type: Type.STRING },
        data_sparsity_note: { type: Type.STRING, nullable: true },
      },
      required: [
        'market_demand_score',
        'competitive_saturation_score',
        'technical_complexity_score',
        'blunt_summary',
        'viability_verdict',
        'business_model_assessment',
      ],
    },
    competitive_landscape: {
      type: Type.OBJECT,
      properties: {
        players: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              name: { type: Type.STRING },
              description: {
                type: Type.STRING,
                description:
                  'One crisp sentence describing what this project does.',
              },
              status: { type: Type.STRING },
              business_model: { type: Type.STRING },
              funding_stage: { type: Type.STRING },
              pricing_summary: { type: Type.STRING },
              traction_or_failure: { type: Type.STRING },
              overlap_analysis: {
                type: Type.STRING,
                description:
                  'Concise pros and cons of this competitor compared to the founder idea.',
              },
            },
            required: [
              'name',
              'description',
              'status',
              'business_model',
              'funding_stage',
              'pricing_summary',
              'traction_or_failure',
              'overlap_analysis',
            ],
          },
        },
        market_holes_wedge: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              title: { type: Type.STRING },
              recurring_complaint: { type: Type.STRING },
              competitor_gap: { type: Type.STRING },
              opportunity_angle: { type: Type.STRING },
            },
            required: [
              'title',
              'recurring_complaint',
              'competitor_gap',
              'opportunity_angle',
            ],
          },
        },
      },
      required: ['players', 'market_holes_wedge'],
    },
    target_persona_and_demand: {
      type: Type.OBJECT,
      properties: {
        buyer_persona: { type: Type.STRING },
        purchase_triggers: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
        },
        demand_evidence_summary: { type: Type.STRING },
        verbatim_quotes: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              quote: { type: Type.STRING },
              source_platform: { type: Type.STRING },
              pain_category: { type: Type.STRING },
              engagement_score: { type: Type.INTEGER },
              company_or_context: { type: Type.STRING },
            },
            required: [
              'quote',
              'source_platform',
              'pain_category',
              'engagement_score',
              'company_or_context',
            ],
          },
        },
      },
      required: [
        'buyer_persona',
        'purchase_triggers',
        'demand_evidence_summary',
        'verbatim_quotes',
      ],
    },
    technical_blueprint: {
      type: Type.OBJECT,
      properties: {
        architecture_summary: { type: Type.STRING },
        recommended_stack: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              layer: { type: Type.STRING },
              recommendation: { type: Type.STRING },
              rationale: { type: Type.STRING },
            },
            required: ['layer', 'recommendation', 'rationale'],
          },
        },
        technical_limits_and_risks: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
        },
        mvp_timeline_commentary: { type: Type.STRING },
      },
      required: [
        'architecture_summary',
        'recommended_stack',
        'technical_limits_and_risks',
        'mvp_timeline_commentary',
      ],
    },
    validation_experiments: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          title: { type: Type.STRING },
          duration_days: { type: Type.INTEGER },
          estimated_budget_usd: { type: Type.STRING },
          target_channel: { type: Type.STRING },
          value_prop_angle: { type: Type.STRING },
          execution_steps: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
          pass_fail_threshold: { type: Type.STRING },
        },
        required: [
          'title',
          'duration_days',
          'estimated_budget_usd',
          'target_channel',
          'value_prop_angle',
          'execution_steps',
          'pass_fail_threshold',
        ],
      },
    },
  };

  const requiredFields = [
    'report_title',
    'executive_verdict',
    'competitive_landscape',
    'target_persona_and_demand',
    'technical_blueprint',
    'validation_experiments',
  ];

  if (analysisMode === 'extra') {
    baseProperties.extra_analysis = {
      type: Type.OBJECT,
      properties: {
        unit_economics_commentary: { type: Type.STRING },
        gtm_90_day_playbook: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              phase: { type: Type.STRING },
              focus: { type: Type.STRING },
              tactics: { type: Type.ARRAY, items: { type: Type.STRING } },
              kpi_target: { type: Type.STRING },
            },
            required: ['phase', 'focus', 'tactics', 'kpi_target'],
          },
        },
        positioning_matrix: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              competitor: { type: Type.STRING },
              their_weakness: { type: Type.STRING },
              your_winning_wedge: { type: Type.STRING },
            },
            required: ['competitor', 'their_weakness', 'your_winning_wedge'],
          },
        },
        premortem_risks: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              risk_area: { type: Type.STRING },
              severity: { type: Type.STRING },
              failure_scenario: { type: Type.STRING },
              concrete_mitigation: { type: Type.STRING },
            },
            required: [
              'risk_area',
              'severity',
              'failure_scenario',
              'concrete_mitigation',
            ],
          },
        },
        investor_objections: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              tough_question: { type: Type.STRING },
              grounded_rebuttal: { type: Type.STRING },
            },
            required: ['tough_question', 'grounded_rebuttal'],
          },
        },
      },
      required: [
        'unit_economics_commentary',
        'gtm_90_day_playbook',
        'positioning_matrix',
        'premortem_risks',
        'investor_objections',
      ],
    };
    requiredFields.push('extra_analysis');
  }

  const response = await generateContentWithFallback({
    model: REASONING_MODEL,
    contents: `Synthesize the structured validation report using ONLY this verified pipeline payload:\n${promptPayload}`,
    config: {
      systemInstruction,
      thinkingConfig: {
        thinkingLevel: ThinkingLevel.LOW,
      },
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: baseProperties as Record<string, any>,
        required: requiredFields,
      },
    },
  });

  const rawText = (response.text ?? '{}').trim();
  const report = JSON.parse(rawText) as FinalReportContent;

  // Normalize any 0-100 output safely to 1..10 and anchor technical complexity to deterministic engineering metrics
  const normalize1To10 = (v: number) => {
    if (!Number.isFinite(v)) return 5;
    const scaled = v > 10 ? Math.round(v / 10) : Math.round(v);
    return Math.max(1, Math.min(10, scaled));
  };

  const complianceBonus = costEstimate.complianceMonthlyAddonUsd > 0 ? 1 : 0;
  const deterministicComplexity = Math.max(
    1,
    Math.min(
      10,
      Math.round(
        1 +
          costEstimate.mvpHours.mid / 70 +
          Math.max(0, costEstimate.avgComplexityTier - 1) * 0.75 +
          complianceBonus
      )
    )
  );

  report.executive_verdict.market_demand_score = normalize1To10(
    report.executive_verdict.market_demand_score
  );
  report.executive_verdict.competitive_saturation_score = normalize1To10(
    report.executive_verdict.competitive_saturation_score
  );
  const llmTechScore = normalize1To10(
    report.executive_verdict.technical_complexity_score
  );
  report.executive_verdict.technical_complexity_score = Math.max(
    1,
    Math.min(
      10,
      Math.round(deterministicComplexity * 0.65 + llmTechScore * 0.35)
    )
  );

  return report;
}

export async function runValidationPipeline(params: {
  rawBrief: string;
  language: Language;
  analysisMode: AnalysisMode;
  onProgress?: PipelineProgressCallback;
}): Promise<{
  intent: ExtractedIntent;
  retrieval: RetrievalSummary;
  costEstimate: CostEstimate;
  matchedSponsors: MatchedSponsor[];
  finalReport: FinalReportContent;
}> {
  const { rawBrief, language, analysisMode, onProgress } = params;

  // Step 1: Lightweight LLM Keyword & Intent Extraction
  onProgress?.({ step: 1, status: 'running' });
  const intent = await extractStructuredIntent(rawBrief);
  onProgress?.({
    step: 1,
    status: 'done',
    meta: {
      keywordsCount: intent.seo_keywords.length,
      capabilitiesCount: intent.required_tech_capabilities.length,
    },
  });

  // Step 2: Pure Keyword-Vector Retrieval (Idea, Behavior, Intent) + Sponsors
  onProgress?.({ step: 2, status: 'running' });
  const { retrieval, matchedSponsors } = await retrieveMarketIntelligence({
    intent,
    analysisMode,
  });
  onProgress?.({
    step: 2,
    status: 'done',
    meta: {
      companiesFound: retrieval.companies.length,
      sentimentsFound: retrieval.sentiments.length,
      dataSparsity: retrieval.dataSparsity,
    },
  });

  // Step 3: Deterministic Backend Cost & Unit-Economics Engine
  onProgress?.({ step: 3, status: 'running' });
  const avgTrendCacUsd =
    retrieval.trends.length > 0 ? retrieval.trends[0].avgCacUsd : null;
  const costEstimate = await calculateDeterministicCosts({
    requiredCapabilities: intent.required_tech_capabilities,
    businessModel: intent.business_model,
    avgTrendCacUsd,
    analysisMode,
  });
  onProgress?.({
    step: 3,
    status: 'done',
    meta: {
      mvpMidHours: costEstimate.mvpHours.mid,
      mvpMidCostUsd: costEstimate.mvpDevCostUsd.mid,
    },
  });

  // Step 4: Deep Analytical Synthesis
  onProgress?.({ step: 4, status: 'running' });
  const finalReport = await synthesizeValidationReport({
    rawBrief,
    language,
    analysisMode,
    intent,
    retrieval,
    costEstimate,
  });
  onProgress?.({ step: 4, status: 'done' });

  return {
    intent,
    retrieval,
    costEstimate,
    matchedSponsors,
    finalReport,
  };
}
