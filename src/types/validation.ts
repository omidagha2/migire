export type Language = 'fa' | 'en';
export type AnalysisMode = 'standard' | 'extra';
export type SubscriptionTier = 'free' | 'pro';
export type SubscriptionPlan = 'monthly' | 'annual' | null;

export interface SimilarityMatch {
  id: string;
  name: string;
  similarity: number;
  marketOrigin?: 'iranian' | 'global' | string;
}

export interface SimilarityCheckResponse {
  brief: string;
  matches: SimilarityMatch[];
}

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string | null;
  photoUrl: string | null;
  subscriptionTier: SubscriptionTier;
  subscriptionPlan: SubscriptionPlan;
  subscriptionUpdatedAt: string | null;
  freeReportsUsed: number;
  freeReportsRemaining: number | null;
}

export interface ExtractedIntent {
  core_problem: string;
  target_audience: string;
  business_model:
    | 'B2B'
    | 'B2C'
    | 'B2B2C'
    | 'Marketplace'
    | 'Hardware/IoT'
    | 'Other';
  category_tags: string[];
  seo_keywords: string[];
  required_tech_capabilities: string[];
  semantic_search_queries: string[];
  persian_search_queries?: string[];
  english_search_queries?: string[];
  target_market_scope?: 'persian' | 'global' | 'both';
}

export interface RetrievedCompany {
  id: string;
  name: string;
  tagline: string;
  keywords: string[];
  categoryTags: string[];
  businessModel: string;
  pricingTiers: Array<{ tier: string; price_monthly: number | string; notes?: string }>;
  fundingStage: string;
  estimatedRevenueArr: string | null;
  status: 'Active' | 'Acquired' | 'Shutdown' | string;
  marketOrigin?: 'iranian' | 'global' | string;
  failureReason: string | null;
  similarity: number;
  sourceUrl?: string | null;
  sourcePlatform?: string | null;
}

export interface RetrievedSentiment {
  id: string;
  companyId: string | null;
  companyName: string | null;
  sourcePlatform: string;
  painPointSummary: string;
  painCategory: string;
  rawQuote: string;
  engagementScore: number;
  dateRecorded: string;
  similarity: number;
  matchType: 'linked_company' | 'semantic';
}

export interface RetrievedTrend {
  id: string;
  nicheName: string;
  monthlySearchVolume: number;
  yoyGrowthRate: number;
  avgCacUsd: number;
  targetDemographics: Record<string, unknown>;
  similarity: number;
}

export interface RetrievalSummary {
  retrievalSource?: 'database' | 'live_crawl';
  crawlQueriesUsed?: string[];
  dataSparsity: 'rich' | 'sparse' | 'none';
  topSimilarity: number;
  persianMatchCount?: number;
  globalMatchCount?: number;
  companies: RetrievedCompany[];
  sentiments: RetrievedSentiment[];
  trends: RetrievedTrend[];
}

export interface MatchedCostComponent {
  capabilityTag: string;
  componentName: string;
  complexityTier: number;
  baseSetupHours: number;
  baseMonthlyCostUsd: number;
  costPer1kUsersUsd: number;
  complianceNotes: string | null;
  complianceMonthlyUsd: number;
}

export interface OpexTierRow {
  activeUsers: 100 | 1000 | 10000;
  infrastructureUsd: number;
  variableApiUsd: number;
  complianceUsd: number;
  totalMonthlyUsd: number;
}

export interface ExtraUnitEconomics {
  avgCacUsd: number;
  assumedMonthlyArpuUsd: number;
  grossMarginPct: number;
  monthlyContributionPerUserUsd: number;
  cacPaybackMonths: number;
  breakEvenUsers: number;
  monthlyBurnAt1kUsersUsd: number;
}

export interface CostEstimate {
  matchedComponents: MatchedCostComponent[];
  unmatchedCapabilities: string[];
  avgComplexityTier: number;
  mvpHours: { low: number; mid: number; high: number };
  mvpWeeks: { low: number; mid: number; high: number };
  mvpDevCostUsd: { low: number; mid: number; high: number };
  complianceMonthlyAddonUsd: number;
  opexTiers: OpexTierRow[];
  extraUnitEconomics?: ExtraUnitEconomics;
}

export interface MatchedSponsor {
  id: string;
  sponsorName: string;
  headline: string;
  headlineFa: string;
  description: string;
  descriptionFa: string;
  offerBadge: string;
  offerBadgeFa: string;
  destinationUrl: string;
  capabilityTags: string[];
  matchedCapabilities: string[];
  adNetworkLabel: string;
}

export interface FinalReportContent {
  report_title: string;
  executive_verdict: {
    market_demand_score: number;
    competitive_saturation_score: number;
    technical_complexity_score: number;
    blunt_summary: string;
    viability_verdict: string;
    business_model_assessment: string;
    data_sparsity_note: string | null;
  };
  competitive_landscape: {
    players: Array<{
      name: string;
      description?: string;
      status: string;
      business_model: string;
      funding_stage: string;
      pricing_summary: string;
      traction_or_failure: string;
      overlap_analysis: string;
    }>;
    market_holes_wedge: Array<{
      title: string;
      recurring_complaint: string;
      competitor_gap: string;
      opportunity_angle: string;
    }>;
  };
  target_persona_and_demand: {
    buyer_persona: string;
    purchase_triggers: string[];
    demand_evidence_summary: string;
    verbatim_quotes: Array<{
      quote: string;
      source_platform: string;
      pain_category: string;
      engagement_score: number;
      company_or_context: string;
    }>;
  };
  technical_blueprint: {
    architecture_summary: string;
    recommended_stack: Array<{
      layer: string;
      recommendation: string;
      rationale: string;
    }>;
    technical_limits_and_risks: string[];
    mvp_timeline_commentary: string;
  };
  validation_experiments: Array<{
    title: string;
    duration_days: number;
    estimated_budget_usd: string;
    target_channel: string;
    value_prop_angle: string;
    execution_steps: string[];
    pass_fail_threshold: string;
  }>;
  extra_analysis?: {
    unit_economics_commentary: string;
    gtm_90_day_playbook: Array<{
      phase: string;
      focus: string;
      tactics: string[];
      kpi_target: string;
    }>;
    positioning_matrix: Array<{
      competitor: string;
      their_weakness: string;
      your_winning_wedge: string;
    }>;
    premortem_risks: Array<{
      risk_area: string;
      severity: string;
      failure_scenario: string;
      concrete_mitigation: string;
    }>;
    investor_objections: Array<{
      tough_question: string;
      grounded_rebuttal: string;
    }>;
  };
}

export interface ReportLockedCounts {
  triggers: number;
  quotes: number;
  stackRows: number;
  techLimits: number;
  sponsors: number;
  positioningRows: number;
  premortemRisks: number;
  investorObjections: number;
}

export interface SavedValidationReport {
  id: string;
  userUid: string;
  title: string;
  rawBrief: string;
  language: Language;
  analysisMode: AnalysisMode;
  extractedIntent: ExtractedIntent;
  retrievalSummary: RetrievalSummary;
  costEstimate: CostEstimate;
  matchedSponsors: MatchedSponsor[];
  finalReport: FinalReportContent;
  createdAt: string;
  isPreviewLocked?: boolean;
  lockedCounts?: ReportLockedCounts;
}

export interface ReportHistoryItem {
  id: string;
  title: string;
  rawBrief: string;
  language: Language;
  analysisMode: AnalysisMode;
  demandScore: number | null;
  createdAt: string;
}

export type ExplorerTableName =
  | 'companies'
  | 'sentiments'
  | 'trends'
  | 'benchmarks'
  | 'sponsors'
  | 'reports';

export interface DatabaseExplorerCounts {
  companies: number;
  iranianCompanies: number;
  globalCompanies: number;
  sentiments: number;
  trends: number;
  benchmarks: number;
  sponsors: number;
  reports: number;
}

export interface DatabaseExplorerResponse {
  table: ExplorerTableName;
  counts: DatabaseExplorerCounts;
  rows: Array<Record<string, any>>;
}
