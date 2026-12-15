import { type ReactNode, useState } from 'react';
import {
  Accordion,
  Alert,
  Button,
  Card,
  Chip,
  Meter,
  Separator,
  Table,
  Tabs,
} from '@heroui/react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Lock,
  Printer,
  Sparkles,
} from 'lucide-react';
import { formatReportAsMarkdown, UI_COPY } from '../lib/i18n.ts';
import type {
  Language,
  SavedValidationReport,
  SubscriptionTier,
} from '../types/validation.ts';
import {
  CompetitorLandscapeChart,
  PainCategoryChart,
  ViabilityRadarChart,
} from './DataVisualizations.tsx';
import { TechnicalAdsPanel } from './TechnicalAdsPanel.tsx';

interface ReportViewProps {
  report: SavedValidationReport;
  language: Language;
  subscriptionTier: SubscriptionTier;
  onBackToWorkspace: () => void;
  onTrackSponsorClick: (sponsorId: string) => void;
  onOpenSubscription: () => void;
  onRerunExtra: (rawBrief: string) => void;
}

const EASE_OUT_EXPO: [number, number, number, number] = [0.16, 1, 0.3, 1];

const OPAQUE_TABLE_WRAPPER =
  'card-creative overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900';

const OPAQUE_TABLE_CLASSES =
  '[&_thead]:bg-slate-100 dark:[&_thead]:bg-slate-800 [&_th]:bg-slate-100 [&_th]:text-slate-800 dark:[&_th]:bg-slate-800 dark:[&_th]:text-slate-200 [&_td]:bg-white [&_td]:text-slate-900 dark:[&_td]:bg-slate-900 dark:[&_td]:text-slate-100 [&_tr]:border-b [&_tr]:border-slate-100 dark:[&_tr]:border-slate-800';

function getStatusColor(status: string): 'danger' | 'warning' | 'success' {
  const lower = status.toLowerCase();
  if (
    lower.includes('shutdown') ||
    lower.includes('dead') ||
    lower.includes('تعطیل')
  ) {
    return 'danger';
  }
  if (lower.includes('acquired') || lower.includes('خریداری')) {
    return 'warning';
  }
  return 'success';
}

function getSeverityMeta(severity: string): {
  pct: number;
  color: 'danger' | 'warning' | 'success';
} {
  const s = severity.toLowerCase();
  if (
    s.includes('critical') ||
    s.includes('بحرانی') ||
    s.includes('high') ||
    s.includes('بالا')
  ) {
    return { pct: 90, color: 'danger' };
  }
  if (s.includes('medium') || s.includes('متوسط')) {
    return { pct: 55, color: 'warning' };
  }
  return { pct: 30, color: 'success' };
}

function formatUsd(amount: number): string {
  return `$${amount.toLocaleString('en-US', {
    minimumFractionDigits: amount < 100 && !Number.isInteger(amount) ? 2 : 0,
    maximumFractionDigits: 2,
  })}`;
}

interface LockedBlurOverlayProps {
  language: Language;
  lockedCount?: number;
  onUnlock: () => void;
  children: ReactNode;
}

function LockedBlurOverlay({
  language,
  lockedCount,
  onUnlock,
  children,
}: LockedBlurOverlayProps) {
  const t = UI_COPY[language];
  return (
    <div className="relative mt-5 overflow-hidden rounded-2xl border border-sky-200/80 bg-white/75 dark:border-sky-500/25 dark:bg-slate-900/75">
      <div
        aria-hidden="true"
        className="pointer-events-none select-none opacity-65 blur-[6px]"
      >
        {children}
      </div>

      <div className="absolute inset-0 flex items-center justify-center bg-gradient-to-b from-white/35 via-white/80 to-white/95 p-5 dark:from-slate-950/35 dark:via-slate-950/80 dark:to-slate-950/95">
        <div className="no-print flex max-w-md flex-col items-center rounded-2xl border border-sky-300/85 bg-white/95 px-6 py-5 text-center shadow-sm backdrop-blur-md dark:border-sky-500/35 dark:bg-slate-900/95">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-600/12 text-blue-700 dark:bg-sky-500/20 dark:text-sky-300">
            <Lock className="h-5 w-5" />
          </span>
          <h4 className="mt-3 text-sm font-extrabold text-slate-950 dark:text-slate-50">
            {t.unlockSectionTitle}
          </h4>
          {typeof lockedCount === 'number' && lockedCount > 0 && (
            <p className="mt-1 font-mono text-xs font-semibold text-blue-700 tabular-nums dark:text-sky-400">
              +{lockedCount} {t.lockedMoreItems}
            </p>
          )}
          <p className="mt-1.5 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
            {t.unlockSectionDesc}
          </p>
          <Button
            size="md"
            variant="primary"
            onPress={onUnlock}
            className="mt-4 bg-blue-600 px-6 font-semibold text-white hover:bg-blue-700"
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span>{t.unlockWithProBtn}</span>
          </Button>
        </div>
      </div>
    </div>
  );
}

export function ReportView({
  report,
  language,
  subscriptionTier,
  onBackToWorkspace,
  onTrackSponsorClick,
  onOpenSubscription,
  onRerunExtra,
}: ReportViewProps) {
  const t = UI_COPY[language];
  const [copied, setCopied] = useState(false);
  const [showEvidence, setShowEvidence] = useState(false);
  const [activeNavSection, setActiveNavSection] = useState('sec-1');

  const r = report.finalReport;
  const c = report.costEstimate;
  const ret = report.retrievalSummary;
  const intent = report.extractedIntent;
  const isLocked = Boolean(report.isPreviewLocked) || subscriptionTier !== 'pro';
  const counts = report.lockedCounts;

  const formattedDate = new Intl.DateTimeFormat(
    language === 'fa' ? 'fa-IR' : 'en-US',
    {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    }
  ).format(new Date(report.createdAt));

  const handleCopyMarkdown = async () => {
    try {
      const md = formatReportAsMarkdown(report, language);
      await navigator.clipboard.writeText(md);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard may be restricted in some preview frames
    }
  };

  const scrollToSection = (id: string) => {
    setActiveNavSection(id);
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const BackIcon = language === 'fa' ? ArrowRight : ArrowLeft;

  const navSections = [
    { id: 'sec-1', label: t.navVerdict, locked: false },
    { id: 'sec-2', label: t.navLandscape, locked: false },
    { id: 'sec-3', label: t.navDemand, locked: isLocked },
    { id: 'sec-4', label: t.navTechCost, locked: isLocked },
    { id: 'sec-6', label: t.navExtra, locked: isLocked },
  ];

  return (
    <article className="mx-auto w-full max-w-5xl pt-16 pb-24 xl:pt-6">
      {/* Top Report Breadcrumb + HeroUI Tabs Section Jumper */}
      <div className="no-print mb-6 flex flex-wrap items-center justify-between gap-3">
        <Button
          size="sm"
          variant="outline"
          onPress={onBackToWorkspace}
          className="bg-white/90 dark:bg-slate-900/90"
        >
          <BackIcon className="h-3.5 w-3.5" />
          <span>{t.backToWorkspace}</span>
        </Button>

        <Tabs
          selectedKey={activeNavSection}
          onSelectionChange={(key) => scrollToSection(String(key))}
          variant="secondary"
        >
          <Tabs.ListContainer>
            <Tabs.List aria-label="Report sections" className="flex-wrap">
              {navSections.map((sec) => (
                <Tabs.Tab
                  key={sec.id}
                  id={sec.id}
                  className="text-[11px] whitespace-nowrap"
                >
                  <span className="inline-flex items-center gap-1">
                    {sec.label}
                    {sec.locked && (
                      <Lock className="h-2.5 w-2.5 opacity-70" />
                    )}
                  </span>
                  <Tabs.Indicator />
                </Tabs.Tab>
              ))}
            </Tabs.List>
          </Tabs.ListContainer>
        </Tabs>
      </div>

      {/* Report Title Header Card */}
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.42, ease: EASE_OUT_EXPO }}
      >
        <Card className="card-creative overflow-hidden border border-sky-300/80 bg-white p-0 dark:border-sky-500/25 dark:bg-slate-900">
          <Card.Content className="p-6 sm:p-8">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              <Chip
                size="sm"
                color={report.analysisMode === 'extra' ? 'accent' : 'default'}
                variant="soft"
              >
                <Chip.Label>
                  {report.analysisMode === 'extra' ? t.modeExtra : t.modeStandard}
                </Chip.Label>
              </Chip>
              <span aria-hidden="true">·</span>
              <span>{formattedDate}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono">{intent.business_model}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono font-semibold text-blue-700 tabular-nums dark:text-sky-400">
                {ret.companies.length}{' '}
                {language === 'fa' ? 'پروژه مشابه' : 'matched projects'}
              </span>
            </div>

            <h1 className="mt-3 text-2xl font-extrabold tracking-tight text-slate-950 sm:text-3xl dark:text-slate-50">
              {r.report_title}
            </h1>

            <p className="mt-3 max-w-3xl text-sm leading-relaxed text-slate-600 dark:text-slate-300">
              {report.rawBrief}
            </p>

            <Separator className="my-5" />

            <div className="no-print flex flex-wrap items-center gap-2.5">
              <Button size="sm" variant="outline" onPress={handleCopyMarkdown}>
                {copied ? (
                  <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
                <span>{copied ? t.copied : t.copyMarkdown}</span>
              </Button>

              <Button
                size="sm"
                variant="outline"
                onPress={() => window.print()}
              >
                <Printer className="h-3.5 w-3.5" />
                <span>{t.printPdf}</span>
              </Button>

              <Button
                size="sm"
                variant="secondary"
                onPress={() => setShowEvidence((v) => !v)}
              >
                <span>{t.evidenceDrawer}</span>
                {showEvidence ? (
                  <ChevronUp className="h-3.5 w-3.5" />
                ) : (
                  <ChevronDown className="h-3.5 w-3.5" />
                )}
              </Button>
            </div>

            <AnimatePresence>
              {showEvidence && (
                <motion.div
                  initial={{ opacity: 0, y: -6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.22, ease: EASE_OUT_EXPO }}
                  className="no-print mt-5 space-y-5 border-t border-slate-200/80 pt-5 text-xs dark:border-slate-800"
                >
                  <div>
                    <p className="font-bold text-slate-800 dark:text-slate-200">
                      {t.extractedKeywords}
                    </p>
                    <p
                      dir="auto"
                      className="mt-1.5 leading-relaxed font-medium text-blue-700 dark:text-sky-300"
                    >
                      {intent.seo_keywords.join(' · ')}
                    </p>
                    {ret.crawlQueriesUsed && ret.crawlQueriesUsed.length > 0 && (
                      <p className="mt-1.5 text-slate-600 dark:text-slate-400">
                        <span className="font-semibold">
                          {language === 'fa' ? 'کوئری‌های خزش زنده:' : 'Live crawl queries:'}
                        </span>{' '}
                        {ret.crawlQueriesUsed.join(' · ')}
                      </p>
                    )}
                  </div>

                  {ret.companies.length > 0 && (
                    <div>
                      <p className="font-bold text-slate-800 dark:text-slate-200">
                        {t.matchedProjectsSim}
                      </p>
                      <div className="mt-2 grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                        {ret.companies.map((comp) => (
                          <div
                            key={comp.id}
                            className="flex items-center justify-between gap-2 border-b border-slate-200/70 py-1 dark:border-slate-800"
                          >
                            <span className="truncate text-slate-800 dark:text-slate-200">
                              {comp.sourceUrl ? (
                                <a
                                  href={comp.sourceUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="underline decoration-slate-300 underline-offset-2 hover:text-blue-700 dark:hover:text-sky-300"
                                >
                                  {comp.name}
                                </a>
                              ) : (
                                comp.name
                              )}{' '}
                              <span className="text-slate-500">
                                ({comp.sourcePlatform || comp.businessModel})
                              </span>
                            </span>
                            <span className="font-mono font-semibold text-blue-700 tabular-nums dark:text-sky-400">
                              {(comp.similarity * 100).toFixed(1)}%
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {!isLocked && (
                    <div>
                      <p className="font-bold text-slate-800 dark:text-slate-200">
                        {t.matchedBenchmarks}
                      </p>
                      <div className="mt-2 space-y-1">
                        {c.matchedComponents.map((comp) => (
                          <div
                            key={comp.capabilityTag}
                            className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200/70 py-1 dark:border-slate-800"
                          >
                            <span className="text-slate-700 dark:text-slate-300">
                              {comp.componentName}{' '}
                              <span className="font-mono text-slate-400">
                                ({comp.capabilityTag})
                              </span>
                            </span>
                            <span className="font-mono text-slate-600 tabular-nums dark:text-slate-400">
                              {comp.baseSetupHours}h ·{' '}
                              {formatUsd(comp.baseMonthlyCostUsd)}/mo · +
                              {formatUsd(comp.costPer1kUsersUsd)}/1k
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </motion.div>
              )}
            </AnimatePresence>
          </Card.Content>
        </Card>
      </motion.div>

      {/* Sparse-Data Warning Banner */}
      {(ret.dataSparsity !== 'rich' ||
        r.executive_verdict.data_sparsity_note) && (
        <Alert status="warning" className="mt-6">
          <Alert.Indicator />
          <Alert.Content>
            <Alert.Description className="text-xs leading-relaxed">
              {r.executive_verdict.data_sparsity_note ||
                (language === 'fa'
                  ? 'پوشش داده‌های بازار برای این حوزه در دیتابیس محدود است؛ بخش‌هایی که داده مستقیم ندارند با صراحت مشخص شده‌اند.'
                  : 'Database coverage for this specific niche is limited; unmatched sections are explicitly noted rather than hallucinated.')}
            </Alert.Description>
          </Alert.Content>
        </Alert>
      )}

      <div className="mt-10 space-y-12">
        {/* SECTION 1: Unified Executive Verdict & Viability Triangle */}
        <motion.section
          id="sec-1"
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45, delay: 0.05, ease: EASE_OUT_EXPO }}
          className="scroll-mt-20"
        >
          <h2 className="text-lg font-extrabold tracking-tight text-slate-950 sm:text-xl dark:text-slate-50">
            {t.section1}
          </h2>

          <Card className="card-creative mt-5 border border-sky-300/80 bg-white p-6 dark:border-sky-500/25 dark:bg-slate-900">
            <div className="grid grid-cols-1 items-center gap-6 lg:grid-cols-12">
              <div className="lg:col-span-5">
                <ViabilityRadarChart
                  embedded
                  language={language}
                  demand={r.executive_verdict.market_demand_score}
                  saturation={r.executive_verdict.competitive_saturation_score}
                  complexity={r.executive_verdict.technical_complexity_score}
                />
              </div>

              <div className="rounded-xl border border-sky-200/80 bg-sky-50/75 p-5 lg:col-span-7 dark:border-sky-500/20 dark:bg-sky-950/35">
                <p className="text-sm font-semibold leading-loose text-slate-950 sm:text-base dark:text-slate-50">
                  {r.executive_verdict.blunt_summary}
                </p>
              </div>
            </div>
          </Card>
        </motion.section>

        <Separator />

        {/* SECTION 2: Competitive Landscape */}
        <motion.section
          id="sec-2"
          initial={{ opacity: 0, y: 14 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.08 }}
          transition={{ duration: 0.45, ease: EASE_OUT_EXPO }}
          className="scroll-mt-20"
        >
          <h2 className="text-lg font-extrabold tracking-tight text-slate-950 sm:text-xl dark:text-slate-50">
            {t.section2}
          </h2>

          <CompetitorLandscapeChart
            language={language}
            companies={ret.companies}
          />

          <h3 className="mt-7 text-sm font-bold text-slate-900 dark:text-slate-100">
            {t.existingPlayers}
          </h3>

          {r.competitive_landscape.players.length === 0 ? (
            <Card className="mt-3 border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
              <p className="text-sm text-slate-700 dark:text-slate-300">
                {t.noPlayersMatched}
              </p>
            </Card>
          ) : (
            <div className={`mt-3 ${OPAQUE_TABLE_WRAPPER}`}>
              <Table variant="primary" className={OPAQUE_TABLE_CLASSES}>
                <Table.ScrollContainer>
                  <Table.Content aria-label={t.existingPlayers}>
                    <Table.Header>
                      <Table.Column id="project" isRowHeader>
                        {t.colProject}
                      </Table.Column>
                      <Table.Column id="description">
                        {t.colDescription}
                      </Table.Column>
                      <Table.Column id="comparison">
                        {t.colComparison}
                      </Table.Column>
                      <Table.Column id="model">{t.colModel}</Table.Column>
                      <Table.Column id="pricing">{t.colPricing}</Table.Column>
                      <Table.Column id="traction">{t.colTraction}</Table.Column>
                    </Table.Header>
                    <Table.Body>
                      {r.competitive_landscape.players.map((player, idx) => {
                        const matchedCompany = ret.companies.find(
                          (comp) =>
                            comp.name.toLowerCase() ===
                            player.name.toLowerCase()
                        );
                        const descriptionText =
                          player.description ||
                          matchedCompany?.tagline ||
                          player.funding_stage ||
                          '—';

                        const originLabel = matchedCompany?.marketOrigin
                          ? matchedCompany.marketOrigin === 'iranian'
                            ? t.originIranian
                            : t.originGlobal
                          : null;

                        return (
                          <Table.Row key={idx} id={`player-${idx}`}>
                            <Table.Cell className="align-top">
                              <div className="font-bold text-slate-950 dark:text-slate-50">
                                {player.name}
                              </div>
                              <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                                <Chip
                                  size="sm"
                                  color={getStatusColor(player.status)}
                                  variant="soft"
                                >
                                  <Chip.Label>{player.status}</Chip.Label>
                                </Chip>
                                {originLabel && (
                                  <Chip
                                    size="sm"
                                    color={
                                      matchedCompany?.marketOrigin === 'iranian'
                                        ? 'accent'
                                        : 'default'
                                    }
                                    variant="soft"
                                  >
                                    <Chip.Label>{originLabel}</Chip.Label>
                                  </Chip>
                                )}
                              </div>
                            </Table.Cell>
                            <Table.Cell className="min-w-[170px] align-top text-xs leading-relaxed text-slate-800 dark:text-slate-200">
                              {descriptionText}
                            </Table.Cell>
                            <Table.Cell className="min-w-[200px] align-top text-xs leading-relaxed text-slate-800 dark:text-slate-200">
                              {player.overlap_analysis}
                            </Table.Cell>
                            <Table.Cell className="align-top font-mono text-xs whitespace-nowrap text-slate-900 dark:text-slate-100">
                              {player.business_model}
                            </Table.Cell>
                            <Table.Cell className="align-top font-mono text-xs text-slate-900 tabular-nums dark:text-slate-100">
                              {player.pricing_summary}
                            </Table.Cell>
                            <Table.Cell className="min-w-[180px] align-top text-xs leading-relaxed text-slate-800 dark:text-slate-200">
                              {player.traction_or_failure}
                            </Table.Cell>
                          </Table.Row>
                        );
                      })}
                    </Table.Body>
                  </Table.Content>
                </Table.ScrollContainer>
              </Table>
            </div>
          )}

          <h3 className="mt-8 text-sm font-bold text-slate-900 dark:text-slate-100">
            {t.theWedge}
          </h3>
          <div className="mt-3 grid grid-cols-1 gap-4 sm:grid-cols-2">
            {r.competitive_landscape.market_holes_wedge.map((hole, idx) => (
              <Card
                key={idx}
                className="card-creative border border-sky-300/80 bg-white p-5 dark:border-sky-500/25 dark:bg-slate-900"
              >
                <h4 className="text-sm font-bold text-slate-950 dark:text-slate-50">
                  {hole.title}
                </h4>
                <dl className="mt-3 space-y-2.5 text-xs leading-relaxed">
                  <div>
                    <dt className="font-bold text-rose-700 dark:text-rose-400">
                      {t.recurringComplaint}
                    </dt>
                    <dd className="mt-0.5 text-slate-800 dark:text-slate-200">
                      {hole.recurring_complaint}
                    </dd>
                  </div>
                  <div>
                    <dt className="font-bold text-amber-700 dark:text-amber-400">
                      {t.competitorGap}
                    </dt>
                    <dd className="mt-0.5 text-slate-800 dark:text-slate-200">
                      {hole.competitor_gap}
                    </dd>
                  </div>
                  <div className="rounded-xl border border-sky-200/80 bg-sky-50/70 p-3 dark:border-sky-500/20 dark:bg-sky-950/35">
                    <dt className="font-bold text-blue-700 dark:text-sky-400">
                      {t.opportunityAngle}
                    </dt>
                    <dd className="mt-0.5 font-semibold text-slate-950 dark:text-slate-50">
                      {hole.opportunity_angle}
                    </dd>
                  </div>
                </dl>
              </Card>
            ))}
          </div>
        </motion.section>

        <Separator />

        {/* SECTION 3: Target Persona & Demand Validation */}
        <motion.section
          id="sec-3"
          initial={{ opacity: 0, y: 14 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.08 }}
          transition={{ duration: 0.45, ease: EASE_OUT_EXPO }}
          className="scroll-mt-20"
        >
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-lg font-extrabold tracking-tight text-slate-950 sm:text-xl dark:text-slate-50">
              {t.section3}
            </h2>
            {isLocked && (
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-700 dark:text-sky-400">
                <Lock className="h-3.5 w-3.5" />
                <span>{t.previewOnlyTag}</span>
              </span>
            )}
          </div>

          <div className="mt-5 grid grid-cols-1 gap-5 sm:grid-cols-2">
            <Card className="card-creative border border-rose-200/80 bg-white p-5 dark:border-rose-500/25 dark:bg-slate-900">
              <h3 className="text-xs font-bold text-rose-700 dark:text-rose-400">
                {t.buyerPersona}
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-900 dark:text-slate-100">
                {r.target_persona_and_demand.buyer_persona}
              </p>
              {!isLocked && r.target_persona_and_demand.demand_evidence_summary && (
                <p className="mt-3 text-sm leading-relaxed text-slate-700 dark:text-slate-300">
                  {r.target_persona_and_demand.demand_evidence_summary}
                </p>
              )}
              {isLocked && (
                <div
                  aria-hidden="true"
                  className="pointer-events-none mt-3 space-y-2 select-none opacity-60 blur-[5px]"
                >
                  <div className="h-3 w-11/12 rounded bg-slate-300 dark:bg-slate-700" />
                  <div className="h-3 w-4/5 rounded bg-slate-300 dark:bg-slate-700" />
                </div>
              )}
            </Card>

            <Card className="card-creative border border-sky-300/80 bg-white p-5 dark:border-sky-500/25 dark:bg-slate-900">
              <h3 className="text-xs font-bold text-blue-700 dark:text-sky-400">
                {t.purchaseTriggers}
              </h3>
              <ul className="mt-2.5 space-y-2.5 text-sm leading-relaxed text-slate-800 dark:text-slate-200">
                {(isLocked
                  ? r.target_persona_and_demand.purchase_triggers.slice(0, 1)
                  : r.target_persona_and_demand.purchase_triggers
                ).map((trigger, idx) => (
                  <li key={idx} className="flex items-start gap-2.5">
                    <span className="mt-0.5 font-mono text-xs font-bold text-blue-600 tabular-nums dark:text-sky-400">
                      0{idx + 1}.
                    </span>
                    <span>{trigger}</span>
                  </li>
                ))}
                {isLocked &&
                  Array.from({
                    length: Math.max(2, counts?.triggers ?? 2),
                  }).map((_, idx) => (
                    <li
                      key={`locked-trigger-${idx}`}
                      aria-hidden="true"
                      className="pointer-events-none flex items-center gap-2.5 select-none opacity-60 blur-[5px]"
                    >
                      <span className="font-mono text-xs font-bold text-blue-600 dark:text-sky-400">
                        0{idx + 2}.
                      </span>
                      <span className="h-3.5 w-4/5 rounded bg-slate-300 dark:bg-slate-700" />
                    </li>
                  ))}
              </ul>
            </Card>
          </div>

          {!isLocked ? (
            <>
              <PainCategoryChart
                language={language}
                sentiments={ret.sentiments}
                trends={ret.trends}
              />

              <div className="mt-7">
                <h3 className="text-xs font-bold text-slate-600 dark:text-slate-400">
                  {t.verbatimQuotes}
                </h3>
                {r.target_persona_and_demand.verbatim_quotes.length === 0 ? (
                  <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
                    {t.noQuotesFound}
                  </p>
                ) : (
                  <Card className="card-creative mt-3 divide-y divide-slate-200 border border-slate-200 bg-white p-0 dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900">
                    {r.target_persona_and_demand.verbatim_quotes.map(
                      (q, idx) => (
                        <blockquote key={idx} className="p-5">
                          <p className="text-sm leading-relaxed text-slate-800 dark:text-slate-200">
                            “{q.quote}”
                          </p>
                          <footer className="mt-2.5 flex flex-wrap items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                            <span className="font-bold text-blue-700 dark:text-sky-400">
                              {q.source_platform}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span>{q.pain_category}</span>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono tabular-nums">
                              {q.engagement_score}{' '}
                              {language === 'fa' ? 'تعامل' : 'upvotes'}
                            </span>
                            {q.company_or_context && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span>{q.company_or_context}</span>
                              </>
                            )}
                          </footer>
                        </blockquote>
                      )
                    )}
                  </Card>
                )}
              </div>
            </>
          ) : (
            <>
              {r.target_persona_and_demand.verbatim_quotes[0] && (
                <div className="mt-6">
                  <h3 className="text-xs font-bold text-slate-600 dark:text-slate-400">
                    {t.verbatimQuotes}
                  </h3>
                  <Card className="card-creative mt-3 border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
                    <p className="text-sm leading-relaxed text-slate-800 dark:text-slate-200">
                      “{r.target_persona_and_demand.verbatim_quotes[0].quote}”
                    </p>
                    <footer className="mt-2.5 flex flex-wrap items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                      <span className="font-bold text-blue-700 dark:text-sky-400">
                        {
                          r.target_persona_and_demand.verbatim_quotes[0]
                            .source_platform
                        }
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>
                        {
                          r.target_persona_and_demand.verbatim_quotes[0]
                            .pain_category
                        }
                      </span>
                    </footer>
                  </Card>
                </div>
              )}

              <LockedBlurOverlay
                language={language}
                lockedCount={(counts?.triggers ?? 0) + (counts?.quotes ?? 0)}
                onUnlock={onOpenSubscription}
              >
                <div className="space-y-4 p-6">
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    {[78, 62, 49].map((w, idx) => (
                      <div
                        key={idx}
                        className="rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-800/60"
                      >
                        <div className="h-3 w-24 rounded bg-slate-300 dark:bg-slate-600" />
                        <div
                          className="mt-3 h-2.5 rounded bg-blue-400/70 dark:bg-sky-500/50"
                          style={{ width: `${w}%` }}
                        />
                        <div className="mt-2 h-2.5 w-3/4 rounded bg-slate-200 dark:bg-slate-700" />
                      </div>
                    ))}
                  </div>
                  <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-5 dark:border-slate-800 dark:bg-slate-800/60">
                    <div className="h-3.5 w-11/12 rounded bg-slate-300 dark:bg-slate-600" />
                    <div className="h-3.5 w-9/12 rounded bg-slate-300 dark:bg-slate-600" />
                    <div className="h-3 w-40 rounded bg-blue-300/70 dark:bg-sky-500/40" />
                  </div>
                </div>
              </LockedBlurOverlay>
            </>
          )}
        </motion.section>

        <Separator />

        {/* SECTION 4: Technical Blueprint, Hidden Native Stack Recommendations & Deterministic Costing */}
        <motion.section
          id="sec-4"
          initial={{ opacity: 0, y: 14 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.08 }}
          transition={{ duration: 0.45, ease: EASE_OUT_EXPO }}
          className="scroll-mt-20"
        >
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-lg font-extrabold tracking-tight text-slate-950 sm:text-xl dark:text-slate-50">
              {t.section4}
            </h2>
            {isLocked && (
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-700 dark:text-sky-400">
                <Lock className="h-3.5 w-3.5" />
                <span>{t.previewOnlyTag}</span>
              </span>
            )}
          </div>

          <p className="mt-4 text-sm leading-relaxed text-slate-700 dark:text-slate-300">
            {r.technical_blueprint.architecture_summary}
          </p>

          <h3 className="mt-6 text-sm font-bold text-slate-900 dark:text-slate-100">
            {t.recommendedStack}
          </h3>
          <div className={`mt-2.5 ${OPAQUE_TABLE_WRAPPER}`}>
            <Table variant="primary" className={OPAQUE_TABLE_CLASSES}>
              <Table.ScrollContainer>
                <Table.Content aria-label={t.recommendedStack}>
                  <Table.Header>
                    <Table.Column id="layer" isRowHeader>
                      {t.colLayer}
                    </Table.Column>
                    <Table.Column id="recommendation">
                      {t.colRecommendation}
                    </Table.Column>
                    <Table.Column id="rationale">{t.colRationale}</Table.Column>
                  </Table.Header>
                  <Table.Body>
                    {(isLocked
                      ? r.technical_blueprint.recommended_stack.slice(0, 1)
                      : r.technical_blueprint.recommended_stack
                    ).map((item, idx) => (
                      <Table.Row key={idx} id={`stack-${idx}`}>
                        <Table.Cell className="align-top font-bold whitespace-nowrap text-slate-950 dark:text-slate-50">
                          {item.layer}
                        </Table.Cell>
                        <Table.Cell className="align-top font-mono text-xs font-semibold text-blue-700 dark:text-sky-300">
                          {item.recommendation}
                        </Table.Cell>
                        <Table.Cell className="align-top text-xs leading-relaxed text-slate-800 dark:text-slate-200">
                          {item.rationale}
                        </Table.Cell>
                      </Table.Row>
                    ))}
                  </Table.Body>
                </Table.Content>
              </Table.ScrollContainer>
            </Table>
          </div>

          {!isLocked ? (
            <>
              {/* Disguised Native Stack Tooling Recommendations */}
              <TechnicalAdsPanel
                language={language}
                sponsors={report.matchedSponsors ?? []}
                onTrackClick={onTrackSponsorClick}
              />

              {r.technical_blueprint.technical_limits_and_risks.length > 0 && (
                <div className="mt-8">
                  <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                    {t.techLimits}
                  </h3>
                  <ul className="mt-3 space-y-2.5 text-sm leading-relaxed text-slate-800 dark:text-slate-200">
                    {r.technical_blueprint.technical_limits_and_risks.map(
                      (limit, idx) => (
                        <li key={idx} className="flex items-start gap-2.5">
                          <span className="mt-0.5 font-mono text-xs font-bold text-rose-600 tabular-nums dark:text-rose-400">
                            0{idx + 1}.
                          </span>
                          <span>{limit}</span>
                        </li>
                      )
                    )}
                  </ul>
                </div>
              )}
            </>
          ) : (
            <LockedBlurOverlay
              language={language}
              lockedCount={
                (counts?.stackRows ?? 0) +
                (counts?.techLimits ?? 0) +
                (counts?.sponsors ?? 0)
              }
              onUnlock={onOpenSubscription}
            >
              <div className="space-y-4 p-6">
                <div className="space-y-2.5 rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-800/60">
                  {[0, 1, 2].map((row) => (
                    <div
                      key={row}
                      className="grid grid-cols-12 items-center gap-3 border-b border-slate-200/70 pb-2.5 last:border-b-0 last:pb-0 dark:border-slate-700/70"
                    >
                      <div className="col-span-3 h-3 rounded bg-slate-300 dark:bg-slate-600" />
                      <div className="col-span-3 h-3 rounded bg-blue-300/70 dark:bg-sky-500/40" />
                      <div className="col-span-6 h-3 rounded bg-slate-200 dark:bg-slate-700" />
                    </div>
                  ))}
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {[0, 1].map((card) => (
                    <div
                      key={card}
                      className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-800/60"
                    >
                      <div className="h-3.5 w-32 rounded bg-slate-300 dark:bg-slate-600" />
                      <div className="h-3 w-full rounded bg-slate-200 dark:bg-slate-700" />
                      <div className="h-3 w-4/5 rounded bg-slate-200 dark:bg-slate-700" />
                    </div>
                  ))}
                </div>
              </div>
            </LockedBlurOverlay>
          )}
        </motion.section>

        <Separator />

        {/* SECTION 5: Extra Analysis (Pro Subscribers Only / Preview + Blurred for Free) */}
        <motion.section
          id="sec-6"
          initial={{ opacity: 0, y: 14 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.08 }}
          transition={{ duration: 0.45, ease: EASE_OUT_EXPO }}
          className="scroll-mt-20"
        >
          {report.analysisMode === 'extra' && r.extra_analysis ? (
            <div className="space-y-8">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h2 className="text-lg font-extrabold tracking-tight text-slate-950 sm:text-xl dark:text-slate-50">
                  {t.section6}
                </h2>
                {isLocked && (
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-700 dark:text-sky-400">
                    <Lock className="h-3.5 w-3.5" />
                    <span>{t.previewOnlyTag}</span>
                  </span>
                )}
              </div>

              {r.extra_analysis.positioning_matrix.length > 0 && (
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                    {t.positioningTitle}
                  </h3>
                  <div className={`mt-2.5 ${OPAQUE_TABLE_WRAPPER}`}>
                    <Table variant="primary" className={OPAQUE_TABLE_CLASSES}>
                      <Table.ScrollContainer>
                        <Table.Content aria-label={t.positioningTitle}>
                          <Table.Header>
                            <Table.Column id="competitor" isRowHeader>
                              {t.colProject}
                            </Table.Column>
                            <Table.Column id="weakness">
                              {t.competitorGap}
                            </Table.Column>
                            <Table.Column id="wedge">
                              {t.opportunityAngle}
                            </Table.Column>
                          </Table.Header>
                          <Table.Body>
                            {(isLocked
                              ? r.extra_analysis.positioning_matrix.slice(0, 1)
                              : r.extra_analysis.positioning_matrix
                            ).map((row, idx) => (
                              <Table.Row key={idx} id={`pos-${idx}`}>
                                <Table.Cell className="align-top font-bold whitespace-nowrap text-slate-950 dark:text-slate-50">
                                  {row.competitor}
                                </Table.Cell>
                                <Table.Cell className="align-top text-xs leading-relaxed text-slate-800 dark:text-slate-200">
                                  {row.their_weakness}
                                </Table.Cell>
                                <Table.Cell className="align-top text-xs font-semibold leading-relaxed text-blue-700 dark:text-sky-300">
                                  {row.your_winning_wedge}
                                </Table.Cell>
                              </Table.Row>
                            ))}
                          </Table.Body>
                        </Table.Content>
                      </Table.ScrollContainer>
                    </Table>
                  </div>
                </div>
              )}

              {!isLocked ? (
                <>
                  <div>
                    <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                      {t.premortemTitle}
                    </h3>
                    <div className="mt-3 space-y-3">
                      {r.extra_analysis.premortem_risks.map((risk, idx) => {
                        const sev = getSeverityMeta(risk.severity);
                        return (
                          <Card
                            key={idx}
                            className="card-creative border border-rose-200/80 bg-white p-5 dark:border-rose-500/25 dark:bg-slate-900"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-3">
                              <h4 className="text-sm font-bold text-slate-950 dark:text-slate-50">
                                {risk.risk_area}
                              </h4>
                              <div className="flex items-center gap-2.5">
                                <Meter
                                  aria-label={risk.risk_area}
                                  value={sev.pct}
                                  color={sev.color}
                                  size="sm"
                                  className="w-24"
                                >
                                  <Meter.Track>
                                    <Meter.Fill />
                                  </Meter.Track>
                                </Meter>
                                <Chip
                                  size="sm"
                                  color={sev.color}
                                  variant="soft"
                                >
                                  <Chip.Label className="font-mono">
                                    {risk.severity}
                                  </Chip.Label>
                                </Chip>
                              </div>
                            </div>
                            <p className="mt-2.5 text-xs leading-relaxed text-slate-700 dark:text-slate-300">
                              {risk.failure_scenario}
                            </p>
                            <p className="mt-2 text-xs font-semibold leading-relaxed text-slate-950 dark:text-slate-100">
                              {risk.concrete_mitigation}
                            </p>
                          </Card>
                        );
                      })}
                    </div>
                  </div>

                  <div>
                    <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                      {t.objectionsTitle}
                    </h3>
                    <Accordion
                      allowsMultipleExpanded
                      variant="surface"
                      className="card-creative mt-3 rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900"
                    >
                      {r.extra_analysis.investor_objections.map((obj, idx) => (
                        <Accordion.Item key={idx} id={`obj-${idx}`}>
                          <Accordion.Heading>
                            <Accordion.Trigger className="text-start text-sm font-bold text-slate-950 dark:text-slate-50">
                              {obj.tough_question}
                              <Accordion.Indicator />
                            </Accordion.Trigger>
                          </Accordion.Heading>
                          <Accordion.Panel>
                            <Accordion.Body className="text-sm leading-relaxed text-slate-800 dark:text-slate-200">
                              {obj.grounded_rebuttal}
                            </Accordion.Body>
                          </Accordion.Panel>
                        </Accordion.Item>
                      ))}
                    </Accordion>
                  </div>
                </>
              ) : (
                <LockedBlurOverlay
                  language={language}
                  lockedCount={
                    (counts?.positioningRows ?? 0) +
                    (counts?.premortemRisks ?? 0) +
                    (counts?.investorObjections ?? 0)
                  }
                  onUnlock={onOpenSubscription}
                >
                  <div className="space-y-4 p-6">
                    <div className="space-y-3">
                      {[0, 1].map((idx) => (
                        <div
                          key={idx}
                          className="space-y-2 rounded-xl border border-rose-200/70 bg-slate-50 p-4 dark:border-rose-500/20 dark:bg-slate-800/60"
                        >
                          <div className="flex items-center justify-between gap-4">
                            <div className="h-3.5 w-44 rounded bg-slate-300 dark:bg-slate-600" />
                            <div className="h-2.5 w-20 rounded bg-rose-300/80 dark:bg-rose-500/40" />
                          </div>
                          <div className="h-3 w-11/12 rounded bg-slate-200 dark:bg-slate-700" />
                          <div className="h-3 w-3/4 rounded bg-slate-300 dark:bg-slate-600" />
                        </div>
                      ))}
                    </div>
                    <div className="space-y-2.5 rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-800/60">
                      {[0, 1, 2].map((idx) => (
                        <div
                          key={idx}
                          className="h-4 w-5/6 rounded bg-slate-300 dark:bg-slate-600"
                        />
                      ))}
                    </div>
                  </div>
                </LockedBlurOverlay>
              )}
            </div>
          ) : (
            <Card className="no-print card-creative flex flex-col justify-between gap-4 border border-sky-300/80 bg-white p-6 sm:flex-row sm:items-center dark:border-sky-500/30 dark:bg-slate-900">
              <div className="max-w-xl">
                <h3 className="flex items-center gap-2 text-sm font-bold text-slate-950 dark:text-slate-50">
                  <Lock className="h-4 w-4 text-blue-600 dark:text-sky-400" />
                  <span>{t.extraPromoTitle}</span>
                </h3>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                  {t.extraPromoDesc}
                </p>
              </div>
              <Button
                size="md"
                variant="primary"
                onPress={() =>
                  subscriptionTier === 'pro'
                    ? onRerunExtra(report.rawBrief)
                    : onOpenSubscription()
                }
                className="shrink-0 bg-blue-600 font-semibold text-white hover:bg-blue-700"
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span>
                  {subscriptionTier === 'pro'
                    ? t.extraRerunBtn
                    : t.extraUnlockBtn}
                </span>
              </Button>
            </Card>
          )}
        </motion.section>
      </div>
    </article>
  );
}
