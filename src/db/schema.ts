import { relations } from 'drizzle-orm';
import {
  date,
  integer,
  jsonb,
  pgTable,
  real,
  serial,
  text,
  timestamp,
  uuid,
  varchar,
  vector,
} from 'drizzle-orm/pg-core';

export interface PricingTier {
  tier: string;
  price_monthly: number | string;
  notes?: string;
}

export interface TargetDemographics {
  primary_segment: string;
  company_size?: string;
  age_range?: string;
  regions?: string[];
  decision_makers?: string[];
}

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull(),
  displayName: text('display_name'),
  photoUrl: text('photo_url'),
  subscriptionTier: varchar('subscription_tier', { length: 16 })
    .notNull()
    .default('free'), // 'free' | 'pro'
  subscriptionPlan: varchar('subscription_plan', { length: 16 }), // 'monthly' | 'annual' | null
  subscriptionUpdatedAt: timestamp('subscription_updated_at'),
  freeReportsUsed: integer('free_reports_used').notNull().default(0),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const companiesAndProducts = pgTable('companies_and_products', {
  id: uuid('id').defaultRandom().primaryKey(),
  name: varchar('name', { length: 255 }).notNull().unique(),
  tagline: text('tagline').notNull(),
  keywords: text('keywords').array().notNull(),
  keywordsEmbedding: vector('keywords_embedding', { dimensions: 768 }),
  descriptionEmbedding: vector('description_embedding', { dimensions: 768 }),
  categoryTags: text('category_tags').array().notNull(),
  businessModel: varchar('business_model', { length: 64 }).notNull(),
  pricingTiers: jsonb('pricing_tiers').$type<PricingTier[]>().notNull(),
  fundingStage: varchar('funding_stage', { length: 64 }).notNull(),
  estimatedRevenueArr: varchar('estimated_revenue_arr', { length: 128 }),
  status: varchar('status', { length: 32 }).notNull(), // 'Active' | 'Acquired' | 'Shutdown'
  marketOrigin: varchar('market_origin', { length: 16 })
    .notNull()
    .default('global'), // 'iranian' | 'global'
  failureReason: text('failure_reason'),
});

export const userSentimentSignals = pgTable('user_sentiment_signals', {
  id: uuid('id').defaultRandom().primaryKey(),
  companyId: uuid('company_id').references(() => companiesAndProducts.id, {
    onDelete: 'set null',
  }),
  sourcePlatform: varchar('source_platform', { length: 64 }).notNull(),
  painPointSummary: text('pain_point_summary').notNull(),
  sentimentEmbedding: vector('sentiment_embedding', { dimensions: 768 }),
  painCategory: varchar('pain_category', { length: 64 }).notNull(),
  rawQuote: text('raw_quote').notNull(),
  engagementScore: integer('engagement_score').notNull().default(0),
  dateRecorded: date('date_recorded').notNull(),
});

export const marketTrends = pgTable('market_trends', {
  id: uuid('id').defaultRandom().primaryKey(),
  nicheName: varchar('niche_name', { length: 255 }).notNull().unique(),
  trendEmbedding: vector('trend_embedding', { dimensions: 768 }),
  monthlySearchVolume: integer('monthly_search_volume').notNull(),
  yoyGrowthRate: real('yoy_growth_rate').notNull(),
  avgCacUsd: real('avg_cac_usd').notNull(),
  targetDemographics: jsonb('target_demographics')
    .$type<TargetDemographics>()
    .notNull(),
});

export const techCostBenchmarks = pgTable('tech_cost_benchmarks', {
  id: uuid('id').defaultRandom().primaryKey(),
  capabilityTag: varchar('capability_tag', { length: 128 }).notNull().unique(),
  componentName: varchar('component_name', { length: 255 }).notNull(),
  complexityTier: integer('complexity_tier').notNull(),
  baseSetupHours: integer('base_setup_hours').notNull(),
  baseMonthlyCostUsd: real('base_monthly_cost_usd').notNull(),
  costPer1kUsersUsd: real('cost_per_1k_users_usd').notNull(),
  complianceNotes: text('compliance_notes'),
});

export const techStackSponsors = pgTable('tech_stack_sponsors', {
  id: uuid('id').defaultRandom().primaryKey(),
  sponsorName: varchar('sponsor_name', { length: 128 }).notNull().unique(),
  headline: text('headline').notNull(),
  headlineFa: text('headline_fa').notNull(),
  description: text('description').notNull(),
  descriptionFa: text('description_fa').notNull(),
  offerBadge: varchar('offer_badge', { length: 128 }).notNull(),
  offerBadgeFa: varchar('offer_badge_fa', { length: 128 }).notNull(),
  destinationUrl: text('destination_url').notNull(),
  capabilityTags: text('capability_tags').array().notNull(),
  adNetworkLabel: varchar('ad_network_label', { length: 64 })
    .notNull()
    .default('Sponsored Partner'),
  priority: integer('priority').notNull().default(10),
  clickCount: integer('click_count').notNull().default(0),
});

export const validationReports = pgTable('validation_reports', {
  id: uuid('id').defaultRandom().primaryKey(),
  userUid: text('user_uid')
    .references(() => users.uid, { onDelete: 'cascade' })
    .notNull(),
  title: varchar('title', { length: 255 }).notNull(),
  rawBrief: text('raw_brief').notNull(),
  language: varchar('language', { length: 8 }).notNull().default('fa'),
  analysisMode: varchar('analysis_mode', { length: 16 })
    .notNull()
    .default('standard'), // 'standard' | 'extra'
  extractedIntent: jsonb('extracted_intent')
    .$type<Record<string, unknown>>()
    .notNull(),
  retrievalSummary: jsonb('retrieval_summary')
    .$type<Record<string, unknown>>()
    .notNull(),
  costEstimate: jsonb('cost_estimate')
    .$type<Record<string, unknown>>()
    .notNull(),
  matchedSponsors: jsonb('matched_sponsors')
    .$type<Array<Record<string, unknown>>>()
    .notNull(),
  finalReport: jsonb('final_report')
    .$type<Record<string, unknown>>()
    .notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const usersRelations = relations(users, ({ many }) => ({
  reports: many(validationReports),
}));

export const validationReportsRelations = relations(
  validationReports,
  ({ one }) => ({
    author: one(users, {
      fields: [validationReports.userUid],
      references: [users.uid],
    }),
  })
);

export const companiesRelations = relations(
  companiesAndProducts,
  ({ many }) => ({
    sentimentSignals: many(userSentimentSignals),
  })
);

export const sentimentSignalsRelations = relations(
  userSentimentSignals,
  ({ one }) => ({
    company: one(companiesAndProducts, {
      fields: [userSentimentSignals.companyId],
      references: [companiesAndProducts.id],
    }),
  })
);
