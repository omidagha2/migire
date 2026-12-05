import { inArray } from 'drizzle-orm';
import { db } from '../db/index.ts';
import { techCostBenchmarks } from '../db/schema.ts';
import type {
  AnalysisMode,
  CostEstimate,
  ExtraUnitEconomics,
  MatchedCostComponent,
  OpexTierRow,
} from '../types/validation.ts';

function parseComplianceMonthlyAddon(notes: string | null): number {
  if (!notes) return 0;
  const match = notes.match(/\+\$?([\d,]+)\s*\/\s*mo/i);
  if (!match) return 0;
  const parsed = Number(match[1].replace(/,/g, ''));
  return Number.isFinite(parsed) ? parsed : 0;
}

const DEFAULT_ARPU_BY_MODEL: Record<string, number> = {
  B2B: 79,
  B2B2C: 49,
  Marketplace: 29,
  'Hardware/IoT': 35,
  B2C: 15,
  Other: 25,
};

const DEFAULT_CAC_BY_MODEL: Record<string, number> = {
  B2B: 420,
  B2B2C: 185,
  Marketplace: 95,
  'Hardware/IoT': 140,
  B2C: 48,
  Other: 120,
};

export async function calculateDeterministicCosts(params: {
  requiredCapabilities: string[];
  businessModel: string;
  avgTrendCacUsd: number | null;
  analysisMode: AnalysisMode;
}): Promise<CostEstimate> {
  const normalizedTags = Array.from(
    new Set(
      params.requiredCapabilities
        .map((c) => c.trim().toLowerCase())
        .filter((c) => c.length > 0)
    )
  );

  if (!normalizedTags.includes('auth-crud')) {
    normalizedTags.unshift('auth-crud');
  }

  let rows: Array<typeof techCostBenchmarks.$inferSelect>;
  try {
    rows = await db
      .select()
      .from(techCostBenchmarks)
      .where(inArray(techCostBenchmarks.capabilityTag, normalizedTags));
  } catch (error) {
    console.error('Database query failed in calculateDeterministicCosts:', error);
    throw new Error('Failed to load technical cost benchmarks.', {
      cause: error,
    });
  }

  const matchedByTag = new Map(rows.map((r) => [r.capabilityTag, r]));
  const unmatchedCapabilities = normalizedTags.filter(
    (tag) => !matchedByTag.has(tag)
  );

  const matchedComponents: MatchedCostComponent[] = rows
    .sort((a, b) => b.complexityTier - a.complexityTier)
    .map((r) => ({
      capabilityTag: r.capabilityTag,
      componentName: r.componentName,
      complexityTier: r.complexityTier,
      baseSetupHours: r.baseSetupHours,
      baseMonthlyCostUsd: r.baseMonthlyCostUsd,
      costPer1kUsersUsd: r.costPer1kUsersUsd,
      complianceNotes: r.complianceNotes ?? null,
      complianceMonthlyUsd: parseComplianceMonthlyAddon(r.complianceNotes),
    }));

  const rawHours = matchedComponents.reduce(
    (acc, c) => acc + c.baseSetupHours,
    0
  );
  // Add deterministic 15% systems integration & QA multiplier when > 3 components
  const integrationMultiplier = matchedComponents.length > 3 ? 1.15 : 1.0;
  const midHours = Math.max(40, Math.round(rawHours * integrationMultiplier));
  const lowHours = Math.round(midHours * 0.8);
  const highHours = Math.round(midHours * 1.35);

  const mvpHours = { low: lowHours, mid: midHours, high: highHours };
  const mvpWeeks = {
    low: Math.max(2, Math.ceil(lowHours / 40)),
    mid: Math.max(3, Math.ceil(midHours / 40)),
    high: Math.max(4, Math.ceil(highHours / 40)),
  };

  // Transparent deterministic engineering rate bands: $55/hr (lean), $85/hr (mid), $125/hr (senior agency)
  const mvpDevCostUsd = {
    low: Math.round(lowHours * 55),
    mid: Math.round(midHours * 85),
    high: Math.round(highHours * 125),
  };

  const baseInfraMonthly = matchedComponents.reduce(
    (acc, c) => acc + c.baseMonthlyCostUsd,
    0
  );
  const variablePer1k = matchedComponents.reduce(
    (acc, c) => acc + c.costPer1kUsersUsd,
    0
  );
  const complianceMonthlyAddonUsd = matchedComponents.reduce(
    (acc, c) => acc + c.complianceMonthlyUsd,
    0
  );

  const userTiers: Array<100 | 1000 | 10000> = [100, 1000, 10000];
  const opexTiers: OpexTierRow[] = userTiers.map((activeUsers) => {
    // Infrastructure scales mildly with horizontal replicas at 10k users
    const infraScaleFactor =
      activeUsers === 10000 ? 1.65 : activeUsers === 1000 ? 1.15 : 1.0;
    const infrastructureUsd =
      Math.round(baseInfraMonthly * infraScaleFactor * 100) / 100;
    const variableApiUsd =
      Math.round((activeUsers / 1000) * variablePer1k * 100) / 100;
    const complianceUsd = Math.round(complianceMonthlyAddonUsd * 100) / 100;
    const totalMonthlyUsd =
      Math.round((infrastructureUsd + variableApiUsd + complianceUsd) * 100) /
      100;

    return {
      activeUsers,
      infrastructureUsd,
      variableApiUsd,
      complianceUsd,
      totalMonthlyUsd,
    };
  });

  const avgComplexityTier =
    matchedComponents.length > 0
      ? Math.round(
          (matchedComponents.reduce((acc, c) => acc + c.complexityTier, 0) /
            matchedComponents.length) *
            10
        ) / 10
      : 1;

  let extraUnitEconomics: ExtraUnitEconomics | undefined;
  if (params.analysisMode === 'extra') {
    const avgCacUsd =
      params.avgTrendCacUsd && params.avgTrendCacUsd > 0
        ? Math.round(params.avgTrendCacUsd)
        : DEFAULT_CAC_BY_MODEL[params.businessModel] ?? 120;
    const assumedMonthlyArpuUsd =
      DEFAULT_ARPU_BY_MODEL[params.businessModel] ?? 25;
    const variableCostPerUser = variablePer1k / 1000;
    const paymentProcessingPerUser = assumedMonthlyArpuUsd * 0.029 + 0.3;
    const monthlyContributionPerUserUsd = Math.max(
      1,
      Math.round(
        (assumedMonthlyArpuUsd -
          variableCostPerUser -
          paymentProcessingPerUser) *
          100
      ) / 100
    );
    const grossMarginPct = Math.max(
      10,
      Math.min(
        97,
        Math.round(
          (monthlyContributionPerUserUsd / assumedMonthlyArpuUsd) * 1000
        ) / 10
      )
    );
    const cacPaybackMonths =
      Math.round((avgCacUsd / monthlyContributionPerUserUsd) * 10) / 10;
    const fixedMonthlyBase = baseInfraMonthly + complianceMonthlyAddonUsd;
    const breakEvenUsers = Math.max(
      1,
      Math.ceil(fixedMonthlyBase / monthlyContributionPerUserUsd)
    );
    const tier1k = opexTiers.find((t) => t.activeUsers === 1000);
    const monthlyBurnAt1kUsersUsd = tier1k?.totalMonthlyUsd ?? fixedMonthlyBase;

    extraUnitEconomics = {
      avgCacUsd,
      assumedMonthlyArpuUsd,
      grossMarginPct,
      monthlyContributionPerUserUsd,
      cacPaybackMonths,
      breakEvenUsers,
      monthlyBurnAt1kUsersUsd,
    };
  }

  return {
    matchedComponents,
    unmatchedCapabilities,
    avgComplexityTier,
    mvpHours,
    mvpWeeks,
    mvpDevCostUsd,
    complianceMonthlyAddonUsd,
    opexTiers,
    extraUnitEconomics,
  };
}
