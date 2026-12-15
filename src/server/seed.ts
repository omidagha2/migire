import { eq, isNull } from 'drizzle-orm';
import { db } from '../db/index.ts';
import {
  companiesAndProducts,
  marketTrends,
  techCostBenchmarks,
  techStackSponsors,
  userSentimentSignals,
} from '../db/schema.ts';
import { embedBatch } from './gemini.ts';
import {
  SEED_COMPANIES,
  SEED_SENTIMENTS,
  SEED_TECH_BENCHMARKS,
  SEED_TECH_SPONSORS,
  SEED_TRENDS,
} from './seed-data.ts';

let _seedPromise: Promise<void> | null = null;
let _seeded = false;

export async function ensureDatabaseSeeded(): Promise<void> {
  if (_seeded) return;
  if (_seedPromise) return _seedPromise;

  _seedPromise = runSeed().then(() => {
    _seeded = true;
  }).catch((err) => {
    _seedPromise = null;
    throw err;
  });

  return _seedPromise;
}

export async function runSeed(): Promise<{
  companiesInserted: number;
  sentimentsInserted: number;
  trendsInserted: number;
  benchmarksInserted: number;
  sponsorsInserted: number;
  embeddingsUpdated: number;
}> {
  let companiesInserted = 0;
  let sentimentsInserted = 0;
  let trendsInserted = 0;
  let benchmarksInserted = 0;
  let sponsorsInserted = 0;
  let embeddingsUpdated = 0;

  // 1. Seed tech_cost_benchmarks (idempotent)
  for (const item of SEED_TECH_BENCHMARKS) {
    const inserted = await db
      .insert(techCostBenchmarks)
      .values(item)
      .onConflictDoNothing({ target: techCostBenchmarks.capabilityTag })
      .returning({ id: techCostBenchmarks.id });
    if (inserted.length > 0) benchmarksInserted++;
  }

  // 2. Seed tech_stack_sponsors (idempotent)
  for (const sponsor of SEED_TECH_SPONSORS) {
    const inserted = await db
      .insert(techStackSponsors)
      .values(sponsor)
      .onConflictDoNothing({ target: techStackSponsors.sponsorName })
      .returning({ id: techStackSponsors.id });
    if (inserted.length > 0) sponsorsInserted++;
  }

  // 3. Seed companies_and_products (idempotent; sync marketOrigin, tagline & keywords on conflict without wiping existing vectors)
  const existingCompanyNamesRows = await db
    .select({ name: companiesAndProducts.name })
    .from(companiesAndProducts);
  const existingCompanyNames = new Set(existingCompanyNamesRows.map((r) => r.name));

  for (const company of SEED_COMPANIES) {
    const isNew = !existingCompanyNames.has(company.name);
    const origin = company.marketOrigin ?? 'global';
    await db
      .insert(companiesAndProducts)
      .values({
        name: company.name,
        tagline: company.tagline,
        keywords: company.keywords,
        categoryTags: company.categoryTags,
        businessModel: company.businessModel,
        pricingTiers: company.pricingTiers,
        fundingStage: company.fundingStage,
        estimatedRevenueArr: company.estimatedRevenueArr,
        status: company.status,
        marketOrigin: origin,
        failureReason: company.failureReason,
      })
      .onConflictDoUpdate({
        target: companiesAndProducts.name,
        set: {
          marketOrigin: origin,
          tagline: company.tagline,
          keywords: company.keywords,
          categoryTags: company.categoryTags,
        },
      });
    if (isNew) {
      existingCompanyNames.add(company.name);
      companiesInserted++;
    }
  }

  // Build company name -> id map for sentiment foreign keys
  const allCompanies = await db
    .select({
      id: companiesAndProducts.id,
      name: companiesAndProducts.name,
      keywords: companiesAndProducts.keywords,
      tagline: companiesAndProducts.tagline,
      keywordsEmbedding: companiesAndProducts.keywordsEmbedding,
    })
    .from(companiesAndProducts);
  const companyMap = new Map(allCompanies.map((c) => [c.name, c.id]));

  // 4. Seed user_sentiment_signals deduplicating by rawQuote so new Persian & global quotes are appended cleanly
  const existingQuoteRows = await db
    .select({ rawQuote: userSentimentSignals.rawQuote })
    .from(userSentimentSignals);
  const existingQuoteSet = new Set(existingQuoteRows.map((r) => r.rawQuote));

  for (const signal of SEED_SENTIMENTS) {
    if (existingQuoteSet.has(signal.rawQuote)) continue;
    const companyId = signal.companyName
      ? companyMap.get(signal.companyName) ?? null
      : null;
    await db.insert(userSentimentSignals).values({
      companyId,
      sourcePlatform: signal.sourcePlatform,
      painPointSummary: signal.painPointSummary,
      painCategory: signal.painCategory,
      rawQuote: signal.rawQuote,
      engagementScore: signal.engagementScore,
      dateRecorded: signal.dateRecorded,
    });
    existingQuoteSet.add(signal.rawQuote);
    sentimentsInserted++;
  }

  // Remove deprecated niche trend if present in existing database
  await db
    .delete(marketTrends)
    .where(
      eq(
        marketTrends.nicheName,
        'Persian Telehealth, Clinic Booking & Digital Health'
      )
    );

  // 5. Seed market_trends (idempotent)
  for (const trend of SEED_TRENDS) {
    const inserted = await db
      .insert(marketTrends)
      .values({
        nicheName: trend.nicheName,
        monthlySearchVolume: trend.monthlySearchVolume,
        yoyGrowthRate: trend.yoyGrowthRate,
        avgCacUsd: trend.avgCacUsd,
        targetDemographics: trend.targetDemographics,
      })
      .onConflictDoNothing({ target: marketTrends.nicheName })
      .returning({ id: marketTrends.id });
    if (inserted.length > 0) trendsInserted++;
  }

  // 6. Compute real 768-dim Gemini embeddings for any rows missing vectors
  const companiesMissingVec = allCompanies.filter((c) => !c.keywordsEmbedding);
  if (companiesMissingVec.length > 0) {
    // Embed strictly from SEO-style keywords array so matching is driven purely by idea, behavior & intent
    const keywordTexts = companiesMissingVec.map((c) => c.keywords.join(', '));
    const keywordVectors = await embedBatch(keywordTexts);

    for (let i = 0; i < companiesMissingVec.length; i++) {
      await db
        .update(companiesAndProducts)
        .set({
          keywordsEmbedding: keywordVectors[i],
          descriptionEmbedding: keywordVectors[i],
        })
        .where(eq(companiesAndProducts.id, companiesMissingVec[i].id));
      embeddingsUpdated++;
    }
  }

  const sentimentsMissingVec = await db
    .select({
      id: userSentimentSignals.id,
      painPointSummary: userSentimentSignals.painPointSummary,
      rawQuote: userSentimentSignals.rawQuote,
      painCategory: userSentimentSignals.painCategory,
    })
    .from(userSentimentSignals)
    .where(isNull(userSentimentSignals.sentimentEmbedding));

  if (sentimentsMissingVec.length > 0) {
    const texts = sentimentsMissingVec.map(
      (s) => `${s.painCategory}: ${s.painPointSummary}. "${s.rawQuote}"`
    );
    const vectors = await embedBatch(texts);
    for (let i = 0; i < sentimentsMissingVec.length; i++) {
      await db
        .update(userSentimentSignals)
        .set({ sentimentEmbedding: vectors[i] })
        .where(eq(userSentimentSignals.id, sentimentsMissingVec[i].id));
      embeddingsUpdated++;
    }
  }

  const trendsMissingVec = await db
    .select({
      id: marketTrends.id,
      nicheName: marketTrends.nicheName,
      targetDemographics: marketTrends.targetDemographics,
    })
    .from(marketTrends)
    .where(isNull(marketTrends.trendEmbedding));

  if (trendsMissingVec.length > 0) {
    const trendKeywordMap = new Map(
      SEED_TRENDS.map((t) => [t.nicheName, t.keywordsSummary])
    );
    const texts = trendsMissingVec.map((t) => {
      const extra = trendKeywordMap.get(t.nicheName) ?? '';
      return `${t.nicheName}. ${extra}`;
    });
    const vectors = await embedBatch(texts);
    for (let i = 0; i < trendsMissingVec.length; i++) {
      await db
        .update(marketTrends)
        .set({ trendEmbedding: vectors[i] })
        .where(eq(marketTrends.id, trendsMissingVec[i].id));
      embeddingsUpdated++;
    }
  }

  return {
    companiesInserted,
    sentimentsInserted,
    trendsInserted,
    benchmarksInserted,
    sponsorsInserted,
    embeddingsUpdated,
  };
}
