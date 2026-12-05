import { and, desc, eq, ilike, or, sql, type SQL } from 'drizzle-orm';
import { db } from './index.ts';
import {
  companiesAndProducts,
  marketTrends,
  techCostBenchmarks,
  techStackSponsors,
  userSentimentSignals,
  validationReports,
} from './schema.ts';
import type {
  DatabaseExplorerCounts,
  DatabaseExplorerResponse,
  ExplorerTableName,
} from '../types/validation.ts';

export async function fetchDatabaseExplorerCounts(
  userUid: string
): Promise<DatabaseExplorerCounts> {
  const [
    companyCounts,
    sentimentCount,
    trendCount,
    benchmarkCount,
    sponsorCount,
    reportCount,
  ] = await Promise.all([
    db
      .select({
        marketOrigin: companiesAndProducts.marketOrigin,
        total: sql<number>`count(*)::int`,
      })
      .from(companiesAndProducts)
      .groupBy(companiesAndProducts.marketOrigin),
    db
      .select({ total: sql<number>`count(*)::int` })
      .from(userSentimentSignals),
    db.select({ total: sql<number>`count(*)::int` }).from(marketTrends),
    db.select({ total: sql<number>`count(*)::int` }).from(techCostBenchmarks),
    db.select({ total: sql<number>`count(*)::int` }).from(techStackSponsors),
    db
      .select({ total: sql<number>`count(*)::int` })
      .from(validationReports)
      .where(eq(validationReports.userUid, userUid)),
  ]);

  let iranianCompanies = 0;
  let globalCompanies = 0;
  for (const row of companyCounts) {
    if (row.marketOrigin === 'iranian') {
      iranianCompanies += row.total ?? 0;
    } else {
      globalCompanies += row.total ?? 0;
    }
  }

  return {
    companies: iranianCompanies + globalCompanies,
    iranianCompanies,
    globalCompanies,
    sentiments: sentimentCount[0]?.total ?? 0,
    trends: trendCount[0]?.total ?? 0,
    benchmarks: benchmarkCount[0]?.total ?? 0,
    sponsors: sponsorCount[0]?.total ?? 0,
    reports: reportCount[0]?.total ?? 0,
  };
}

export async function fetchDatabaseExplorerData(params: {
  table: ExplorerTableName;
  search?: string;
  origin?: 'all' | 'iranian' | 'global';
  userUid: string;
}): Promise<DatabaseExplorerResponse> {
  const { table, userUid } = params;
  const search = (params.search ?? '').trim();
  const origin = params.origin ?? 'all';
  const likePattern = `%${search}%`;

  const counts = await fetchDatabaseExplorerCounts(userUid);

  if (table === 'companies') {
    const conditions: SQL[] = [];
    if (origin === 'iranian') {
      conditions.push(eq(companiesAndProducts.marketOrigin, 'iranian'));
    } else if (origin === 'global') {
      conditions.push(eq(companiesAndProducts.marketOrigin, 'global'));
    }
    if (search) {
      const searchCond = or(
        ilike(companiesAndProducts.name, likePattern),
        ilike(companiesAndProducts.tagline, likePattern),
        ilike(companiesAndProducts.businessModel, likePattern),
        ilike(companiesAndProducts.fundingStage, likePattern)
      );
      if (searchCond) conditions.push(searchCond);
    }

    const rows = await db
      .select({
        id: companiesAndProducts.id,
        name: companiesAndProducts.name,
        tagline: companiesAndProducts.tagline,
        marketOrigin: companiesAndProducts.marketOrigin,
        status: companiesAndProducts.status,
        businessModel: companiesAndProducts.businessModel,
        fundingStage: companiesAndProducts.fundingStage,
        estimatedRevenueArr: companiesAndProducts.estimatedRevenueArr,
        keywords: companiesAndProducts.keywords,
        failureReason: companiesAndProducts.failureReason,
      })
      .from(companiesAndProducts)
      .where(conditions.length > 0 ? and(...conditions) : undefined)
      .orderBy(companiesAndProducts.marketOrigin, companiesAndProducts.name)
      .limit(200);

    return {
      table,
      counts,
      rows,
    };
  }

  if (table === 'sentiments') {
    const searchCond = search
      ? or(
          ilike(userSentimentSignals.painCategory, likePattern),
          ilike(userSentimentSignals.painPointSummary, likePattern),
          ilike(userSentimentSignals.rawQuote, likePattern),
          ilike(userSentimentSignals.sourcePlatform, likePattern),
          ilike(companiesAndProducts.name, likePattern)
        )
      : undefined;

    const rows = await db
      .select({
        id: userSentimentSignals.id,
        companyName: companiesAndProducts.name,
        sourcePlatform: userSentimentSignals.sourcePlatform,
        painCategory: userSentimentSignals.painCategory,
        painPointSummary: userSentimentSignals.painPointSummary,
        rawQuote: userSentimentSignals.rawQuote,
        engagementScore: userSentimentSignals.engagementScore,
        dateRecorded: userSentimentSignals.dateRecorded,
      })
      .from(userSentimentSignals)
      .leftJoin(
        companiesAndProducts,
        eq(userSentimentSignals.companyId, companiesAndProducts.id)
      )
      .where(searchCond)
      .orderBy(desc(userSentimentSignals.engagementScore))
      .limit(200);

    return {
      table,
      counts,
      rows,
    };
  }

  if (table === 'trends') {
    const searchCond = search
      ? ilike(marketTrends.nicheName, likePattern)
      : undefined;

    const rows = await db
      .select({
        id: marketTrends.id,
        nicheName: marketTrends.nicheName,
        monthlySearchVolume: marketTrends.monthlySearchVolume,
        yoyGrowthRate: marketTrends.yoyGrowthRate,
        avgCacUsd: marketTrends.avgCacUsd,
        targetDemographics: marketTrends.targetDemographics,
      })
      .from(marketTrends)
      .where(searchCond)
      .orderBy(desc(marketTrends.monthlySearchVolume))
      .limit(100);

    return {
      table,
      counts,
      rows,
    };
  }

  if (table === 'benchmarks') {
    const searchCond = search
      ? or(
          ilike(techCostBenchmarks.capabilityTag, likePattern),
          ilike(techCostBenchmarks.componentName, likePattern)
        )
      : undefined;

    const rows = await db
      .select({
        id: techCostBenchmarks.id,
        capabilityTag: techCostBenchmarks.capabilityTag,
        componentName: techCostBenchmarks.componentName,
        complexityTier: techCostBenchmarks.complexityTier,
        baseSetupHours: techCostBenchmarks.baseSetupHours,
        baseMonthlyCostUsd: techCostBenchmarks.baseMonthlyCostUsd,
        costPer1kUsersUsd: techCostBenchmarks.costPer1kUsersUsd,
        complianceNotes: techCostBenchmarks.complianceNotes,
      })
      .from(techCostBenchmarks)
      .where(searchCond)
      .orderBy(techCostBenchmarks.complexityTier, techCostBenchmarks.componentName)
      .limit(100);

    return {
      table,
      counts,
      rows,
    };
  }

  if (table === 'sponsors') {
    const searchCond = search
      ? or(
          ilike(techStackSponsors.sponsorName, likePattern),
          ilike(techStackSponsors.headline, likePattern),
          ilike(techStackSponsors.headlineFa, likePattern)
        )
      : undefined;

    const rows = await db
      .select({
        id: techStackSponsors.id,
        sponsorName: techStackSponsors.sponsorName,
        headline: techStackSponsors.headline,
        headlineFa: techStackSponsors.headlineFa,
        offerBadge: techStackSponsors.offerBadge,
        capabilityTags: techStackSponsors.capabilityTags,
        priority: techStackSponsors.priority,
        clickCount: techStackSponsors.clickCount,
      })
      .from(techStackSponsors)
      .where(searchCond)
      .orderBy(desc(techStackSponsors.priority))
      .limit(100);

    return {
      table,
      counts,
      rows,
    };
  }

  // 'reports' — scoped strictly to the authenticated user's UID
  const reportCond = search
    ? and(
        eq(validationReports.userUid, userUid),
        or(
          ilike(validationReports.title, likePattern),
          ilike(validationReports.rawBrief, likePattern)
        )
      )
    : eq(validationReports.userUid, userUid);

  const rows = await db
    .select({
      id: validationReports.id,
      title: validationReports.title,
      language: validationReports.language,
      analysisMode: validationReports.analysisMode,
      rawBrief: validationReports.rawBrief,
      createdAt: validationReports.createdAt,
    })
    .from(validationReports)
    .where(reportCond)
    .orderBy(desc(validationReports.createdAt))
    .limit(100);

  return {
    table: 'reports',
    counts,
    rows,
  };
}
