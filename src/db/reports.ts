import { and, desc, eq, sql } from 'drizzle-orm';
import { db } from './index.ts';
import { techStackSponsors, validationReports } from './schema.ts';
import type {
  AnalysisMode,
  CostEstimate,
  ExtractedIntent,
  FinalReportContent,
  Language,
  MatchedSponsor,
  ReportHistoryItem,
  RetrievalSummary,
  SavedValidationReport,
} from '../types/validation.ts';

function toSavedReport(
  row: typeof validationReports.$inferSelect
): SavedValidationReport {
  return {
    id: row.id,
    userUid: row.userUid,
    title: row.title,
    rawBrief: row.rawBrief,
    language: (row.language === 'en' ? 'en' : 'fa') as Language,
    analysisMode: (row.analysisMode === 'extra'
      ? 'extra'
      : 'standard') as AnalysisMode,
    extractedIntent: row.extractedIntent as unknown as ExtractedIntent,
    retrievalSummary: row.retrievalSummary as unknown as RetrievalSummary,
    costEstimate: row.costEstimate as unknown as CostEstimate,
    matchedSponsors: row.matchedSponsors as unknown as MatchedSponsor[],
    finalReport: row.finalReport as unknown as FinalReportContent,
    createdAt: row.createdAt.toISOString(),
  };
}

export async function saveValidationReport(params: {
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
}): Promise<SavedValidationReport> {
  try {
    const inserted = await db
      .insert(validationReports)
      .values({
        userUid: params.userUid,
        title: params.title.slice(0, 250),
        rawBrief: params.rawBrief,
        language: params.language,
        analysisMode: params.analysisMode,
        extractedIntent: params.extractedIntent as unknown as Record<string, unknown>,
        retrievalSummary: params.retrievalSummary as unknown as Record<string, unknown>,
        costEstimate: params.costEstimate as unknown as Record<string, unknown>,
        matchedSponsors: params.matchedSponsors as unknown as Array<
          Record<string, unknown>
        >,
        finalReport: params.finalReport as unknown as Record<string, unknown>,
      })
      .returning();

    return toSavedReport(inserted[0]);
  } catch (error) {
    console.error('Database query failed in saveValidationReport:', error);
    throw new Error('Failed to save validation report.', { cause: error });
  }
}

export async function listUserReports(
  userUid: string
): Promise<ReportHistoryItem[]> {
  try {
    const rows = await db
      .select({
        id: validationReports.id,
        title: validationReports.title,
        rawBrief: validationReports.rawBrief,
        language: validationReports.language,
        analysisMode: validationReports.analysisMode,
        finalReport: validationReports.finalReport,
        createdAt: validationReports.createdAt,
      })
      .from(validationReports)
      .where(eq(validationReports.userUid, userUid))
      .orderBy(desc(validationReports.createdAt))
      .limit(50);

    return rows.map((row) => {
      const reportObj = row.finalReport as unknown as Partial<FinalReportContent>;
      return {
        id: row.id,
        title: row.title,
        rawBrief: row.rawBrief,
        language: (row.language === 'en' ? 'en' : 'fa') as Language,
        analysisMode: (row.analysisMode === 'extra'
          ? 'extra'
          : 'standard') as AnalysisMode,
        demandScore: reportObj?.executive_verdict?.market_demand_score ?? null,
        createdAt: row.createdAt.toISOString(),
      };
    });
  } catch (error) {
    console.error('Database query failed in listUserReports:', error);
    throw new Error('Failed to load saved validation reports.', { cause: error });
  }
}

export async function getUserReportById(
  userUid: string,
  reportId: string
): Promise<SavedValidationReport | null> {
  try {
    const rows = await db
      .select()
      .from(validationReports)
      .where(
        and(
          eq(validationReports.id, reportId),
          eq(validationReports.userUid, userUid)
        )
      )
      .limit(1);

    return rows[0] ? toSavedReport(rows[0]) : null;
  } catch (error) {
    console.error('Database query failed in getUserReportById:', error);
    throw new Error('Failed to fetch report details.', { cause: error });
  }
}

export async function deleteUserReport(
  userUid: string,
  reportId: string
): Promise<boolean> {
  try {
    const deleted = await db
      .delete(validationReports)
      .where(
        and(
          eq(validationReports.id, reportId),
          eq(validationReports.userUid, userUid)
        )
      )
      .returning({ id: validationReports.id });

    return deleted.length > 0;
  } catch (error) {
    console.error('Database query failed in deleteUserReport:', error);
    throw new Error('Failed to delete report.', { cause: error });
  }
}

export async function incrementSponsorClick(sponsorId: string): Promise<void> {
  try {
    await db
      .update(techStackSponsors)
      .set({
        clickCount: sql`${techStackSponsors.clickCount} + 1`,
      })
      .where(eq(techStackSponsors.id, sponsorId));
  } catch (error) {
    console.error('Database query failed in incrementSponsorClick:', error);
  }
}
