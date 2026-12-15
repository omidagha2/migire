import type {
  ReportLockedCounts,
  SavedValidationReport,
} from '../types/validation.ts';

function firstSentencePreview(text: string, maxChars = 220): string {
  const trimmed = (text ?? '').trim();
  if (!trimmed) return '';
  if (trimmed.length <= maxChars) return trimmed;
  const sentenceEnd = trimmed.search(/[.!?؟]\s/);
  if (sentenceEnd > 40 && sentenceEnd < maxChars) {
    return trimmed.slice(0, sentenceEnd + 1);
  }
  return `${trimmed.slice(0, maxChars).trim()}…`;
}

/**
 * Server-side paywall redaction for Free-tier users.
 *
 * Sections 1 & 2 (Executive Verdict & Competitive Landscape) remain 100% unlocked.
 * Sections 3, 4, and 5 (Target Persona & Demand, Technical Blueprint, and Extra Analysis)
 * are locked on the server, returning ONLY the first preview answer/item per section so
 * locked content is never exposed in the browser network payload until the user upgrades.
 */
export function redactReportForFreeUser(
  report: SavedValidationReport
): SavedValidationReport {
  const r = report.finalReport;
  const triggers = r.target_persona_and_demand?.purchase_triggers ?? [];
  const quotes = r.target_persona_and_demand?.verbatim_quotes ?? [];
  const stack = r.technical_blueprint?.recommended_stack ?? [];
  const techLimits = r.technical_blueprint?.technical_limits_and_risks ?? [];
  const sponsors = report.matchedSponsors ?? [];
  const positioning = r.extra_analysis?.positioning_matrix ?? [];
  const premortem = r.extra_analysis?.premortem_risks ?? [];
  const objections = r.extra_analysis?.investor_objections ?? [];

  const lockedCounts: ReportLockedCounts = {
    triggers: Math.max(0, triggers.length - 1),
    quotes: Math.max(0, quotes.length - 1),
    stackRows: Math.max(0, stack.length - 1),
    techLimits: techLimits.length,
    sponsors: Math.max(0, sponsors.length - 1),
    positioningRows: Math.max(0, positioning.length - 1),
    premortemRisks: premortem.length,
    investorObjections: objections.length,
  };

  return {
    ...report,
    isPreviewLocked: true,
    lockedCounts,
    retrievalSummary: {
      ...report.retrievalSummary,
      // Keep Section 2 companies intact; trim Section 3 sentiments & macro trends to first preview item
      sentiments: (report.retrievalSummary.sentiments ?? []).slice(0, 1),
      trends: (report.retrievalSummary.trends ?? []).slice(0, 1),
    },
    matchedSponsors: sponsors.slice(0, 1),
    finalReport: {
      ...r,
      // Sections 1 & 2 remain fully visible
      executive_verdict: r.executive_verdict,
      competitive_landscape: r.competitive_landscape,
      // Section 3: Keep first preview answer (buyer persona, first trigger, first quote); lock the rest
      target_persona_and_demand: {
        buyer_persona: firstSentencePreview(
          r.target_persona_and_demand.buyer_persona,
          260
        ),
        demand_evidence_summary: '',
        purchase_triggers: triggers.slice(0, 1),
        verbatim_quotes: quotes.slice(0, 1),
      },
      // Section 4: Keep brief first preview + first recommended stack row; lock remaining stack & risks
      technical_blueprint: {
        architecture_summary: firstSentencePreview(
          r.technical_blueprint.architecture_summary,
          220
        ),
        recommended_stack: stack.slice(0, 1),
        technical_limits_and_risks: [],
        mvp_timeline_commentary: '',
      },
      // Section 5 experiments: keep only first experiment title preview
      validation_experiments: (r.validation_experiments ?? []).slice(0, 1),
      // Section 5 Extra Analysis: keep only first positioning matrix row; lock risks, objections, GTM & unit econ
      extra_analysis: r.extra_analysis
        ? {
            unit_economics_commentary: '',
            gtm_90_day_playbook: [],
            positioning_matrix: positioning.slice(0, 1),
            premortem_risks: [],
            investor_objections: [],
          }
        : undefined,
    },
  };
}
