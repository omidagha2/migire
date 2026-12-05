import { useEffect, useRef } from 'react';
import {
  Alert,
  Button,
  Card,
  Chip,
  Meter,
  ProgressBar,
  Separator,
  Spinner,
  TextArea,
} from '@heroui/react';
import {
  AnimatePresence,
  motion,
  useScroll,
  useTransform,
} from 'motion/react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Lock,
  Sparkles,
} from 'lucide-react';
import { UI_COPY } from '../lib/i18n.ts';
import type {
  Language,
  SimilarityCheckResponse,
  SubscriptionTier,
} from '../types/validation.ts';
import {
  AnimatedNumber,
  SimilaritySpectrumRuler,
} from './DataVisualizations.tsx';

export type StepState = 'pending' | 'running' | 'done';

interface BriefComposerProps {
  language: Language;
  brief: string;
  onBriefChange: (value: string) => void;
  subscriptionTier: SubscriptionTier;
  isAuthenticated: boolean;
  signingIn: boolean;
  checkingSimilarity: boolean;
  similarityResult: SimilarityCheckResponse | null;
  runningAdvanced: boolean;
  stepStates: Record<1 | 2 | 3 | 4, StepState>;
  error: string | null;
  onCheckSimilarity: () => void;
  onRunAdvancedAnalysis: () => void;
  onSignIn: () => void;
}

const EASE_OUT_EXPO: [number, number, number, number] = [0.16, 1, 0.3, 1];

function SimilarityRing({ pct }: { pct: number }) {
  const r = 14;
  const c = 2 * Math.PI * r;
  const clamped = Math.max(0, Math.min(100, pct));
  const strokeDashoffset = c - (clamped / 100) * c;

  return (
    <svg viewBox="0 0 36 36" className="h-9 w-9 -rotate-90 shrink-0">
      <circle
        cx="18"
        cy="18"
        r={r}
        fill="none"
        strokeWidth="3.5"
        className="stroke-slate-200 dark:stroke-slate-800"
      />
      <motion.circle
        cx="18"
        cy="18"
        r={r}
        fill="none"
        strokeWidth="3.5"
        strokeLinecap="round"
        className="stroke-blue-600 dark:stroke-sky-400"
        strokeDasharray={c}
        initial={{ strokeDashoffset: c }}
        animate={{ strokeDashoffset }}
        transition={{ duration: 0.75, ease: EASE_OUT_EXPO }}
      />
    </svg>
  );
}

export function BriefComposer({
  language,
  brief,
  onBriefChange,
  subscriptionTier,
  isAuthenticated,
  signingIn,
  checkingSimilarity,
  similarityResult,
  runningAdvanced,
  stepStates,
  error,
  onCheckSimilarity,
  onRunAdvancedAnalysis,
  onSignIn,
}: BriefComposerProps) {
  const t = UI_COPY[language];
  const trimmedLen = brief.trim().length;
  const isReady = trimmedLen >= 20;
  const busy = checkingSimilarity || runningAdvanced;
  const resultPanelRef = useRef<HTMLDivElement | null>(null);

  const { scrollY } = useScroll();
  const titleScale = useTransform(scrollY, [0, 150], [1, 0.72]);
  const scrimOpacity = useTransform(scrollY, [25, 110], [0, 1]);
  const taglineOpacity = useTransform(scrollY, [0, 90], [1, 0]);
  const taglineY = useTransform(scrollY, [0, 90], [0, -10]);

  useEffect(() => {
    if (similarityResult && resultPanelRef.current) {
      resultPanelRef.current.scrollIntoView({
        behavior: 'smooth',
        block: 'nearest',
      });
    }
  }, [similarityResult]);

  const DirectionalArrow = language === 'fa' ? ArrowLeft : ArrowRight;

  const completedSteps = ([1, 2, 3, 4] as const).filter(
    (s) => stepStates[s] === 'done'
  ).length;
  const activeStep = ([1, 2, 3, 4] as const).find(
    (s) => stepStates[s] === 'running'
  );
  const progressRatio = Math.min(
    1,
    (completedSteps + (activeStep ? 0.45 : 0)) / 4
  );

  const detailDensity = Math.min(100, Math.round((trimmedLen / 280) * 100));

  return (
    <div className="mx-auto w-full max-w-4xl pb-24">
      {/* Floating Panel-less Title that Shrinks as You Scroll Down */}
      <div className="pt-14 sm:pt-3">
        <motion.p
          style={{ opacity: taglineOpacity, y: taglineY }}
          className="floating-hero-halo mx-auto max-w-3xl px-14 text-center text-sm font-bold text-black sm:px-20 sm:text-base dark:text-slate-50"
        >
          {t.heroEyebrow}
        </motion.p>

        <div className="pointer-events-none sticky top-3 z-30 mx-auto max-w-3xl px-14 text-center sm:top-4 sm:px-20">
          <motion.div
            style={{ scale: titleScale, transformOrigin: 'top center' }}
            className="relative inline-flex flex-col items-center px-6 py-2"
          >
            <motion.div
              aria-hidden="true"
              style={{ opacity: scrimOpacity }}
              className="pointer-events-none absolute inset-0 -z-10 rounded-2xl bg-[#fffef9]/92 shadow-sm backdrop-blur-md dark:bg-[#0a101f]/92"
            />
            <h1 className="floating-hero-halo text-4xl font-black tracking-tight text-blue-600 sm:text-5xl sm:leading-[1.15] dark:text-sky-400">
              {t.heroTitle}
            </h1>
          </motion.div>
        </div>

        <motion.p
          style={{ opacity: taglineOpacity, y: taglineY }}
          className="floating-hero-halo mx-auto mt-2 max-w-2xl px-4 text-center text-sm font-medium leading-relaxed text-slate-800 sm:text-base dark:text-slate-200"
        >
          {t.heroLead}
        </motion.p>
      </div>

      {/* Auth Gate or Brief Composer Studio */}
      {!isAuthenticated ? (
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, delay: 0.1, ease: EASE_OUT_EXPO }}
          className="mt-7"
        >
          <Card className="card-creative border border-rose-300/80 bg-white p-6 sm:p-8 dark:border-rose-500/30 dark:bg-slate-900">
            <Card.Header className="p-0">
              <Card.Title className="text-lg font-bold text-slate-950 dark:text-slate-50">
                {t.authGateTitle}
              </Card.Title>
              <Card.Description className="mt-1.5 max-w-xl text-sm leading-relaxed text-slate-700 dark:text-slate-300">
                {t.authGateBody}
              </Card.Description>
            </Card.Header>
            <Card.Footer className="p-0 pt-5">
              <Button
                size="lg"
                variant="primary"
                isDisabled={signingIn}
                onPress={onSignIn}
                className="bg-blue-600 font-semibold text-white hover:bg-blue-700"
              >
                {signingIn && <Spinner size="sm" color="current" />}
                <span>{signingIn ? t.signingIn : t.signInWithGoogle}</span>
              </Button>
            </Card.Footer>
          </Card>
        </motion.div>
      ) : (
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.42, delay: 0.08, ease: EASE_OUT_EXPO }}
          className="mt-7 space-y-6"
        >
          {/* Idea Studio Card */}
          <Card className="card-creative border border-sky-300/85 bg-white p-6 sm:p-8 dark:border-sky-500/30 dark:bg-slate-900">
            <Card.Content className="p-0">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-4">
                <label
                  htmlFor="startup-brief-input"
                  className="text-sm font-bold text-slate-950 dark:text-slate-50"
                >
                  {t.briefLabel}
                </label>

                <div className="flex items-center gap-3">
                  <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400">
                    <span>{t.briefDetailMeter}</span>
                    <Meter
                      aria-label={t.briefDetailMeter}
                      value={detailDensity}
                      color={
                        detailDensity >= 75
                          ? 'success'
                          : detailDensity >= 35
                          ? 'accent'
                          : 'warning'
                      }
                      size="sm"
                      className="w-24"
                    >
                      <Meter.Track>
                        <Meter.Fill />
                      </Meter.Track>
                    </Meter>
                  </div>
                  <span className="font-mono text-xs font-semibold text-blue-700 tabular-nums dark:text-sky-400">
                    {trimmedLen} / 6000
                  </span>
                </div>
              </div>

              <TextArea
                id="startup-brief-input"
                rows={6}
                fullWidth
                variant="secondary"
                disabled={busy}
                value={brief}
                onChange={(e) => onBriefChange(e.target.value)}
                placeholder={t.briefPlaceholder}
                className="min-h-[155px] text-sm leading-relaxed sm:text-base"
              />

              <AnimatePresence>
                {error && (
                  <motion.div
                    initial={{ opacity: 0, y: -6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    transition={{ duration: 0.2 }}
                    className="mt-5"
                  >
                    <Alert status="danger">
                      <Alert.Indicator />
                      <Alert.Content className="flex flex-1 flex-wrap items-center justify-between gap-3">
                        <Alert.Description>{error}</Alert.Description>
                        <Button
                          size="sm"
                          variant="danger-soft"
                          onPress={
                            runningAdvanced
                              ? onRunAdvancedAnalysis
                              : onCheckSimilarity
                          }
                        >
                          {t.retry}
                        </Button>
                      </Alert.Content>
                    </Alert>
                  </motion.div>
                )}
              </AnimatePresence>

              <Separator className="my-5" />

              <div className="flex justify-center">
                <Button
                  size="lg"
                  variant="primary"
                  isDisabled={!isReady || busy}
                  onPress={onCheckSimilarity}
                  className="bg-blue-600 px-9 font-semibold text-white hover:bg-blue-700"
                >
                  {checkingSimilarity ? (
                    <Spinner size="sm" color="current" />
                  ) : (
                    <Sparkles className="h-4 w-4 shrink-0" />
                  )}
                  <span>
                    {checkingSimilarity ? t.checkingSimilarity : t.submitButton}
                  </span>
                </Button>
              </div>
            </Card.Content>
          </Card>

          {/* Single-Panel Similarity Response (Free + Pro) */}
          <AnimatePresence mode="wait">
            {similarityResult && !runningAdvanced && (
              <motion.div
                key={similarityResult.brief}
                ref={resultPanelRef}
                initial={{ opacity: 0, y: 18 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.42, ease: EASE_OUT_EXPO }}
              >
                <Card className="card-creative border border-amber-300/85 bg-white/95 p-6 sm:p-8 dark:border-amber-400/30 dark:bg-slate-900/95">
                  <Card.Content className="p-0">
                    <div className="flex items-baseline justify-between gap-4 border-b border-slate-200/80 pb-4 dark:border-slate-800">
                      <h2 className="text-lg font-bold text-slate-950 dark:text-slate-50">
                        {t.similarityPanelTitle}
                      </h2>
                      <Chip size="sm" color="accent" variant="soft">
                        <Chip.Label className="font-mono tabular-nums">
                          {similarityResult.matches.length}{' '}
                          {language === 'fa' ? 'مورد' : 'matches'}
                        </Chip.Label>
                      </Chip>
                    </div>

                    {similarityResult.matches.length === 0 ? (
                      <p className="py-6 text-sm text-slate-600 dark:text-slate-400">
                        {t.noSimilarProjects}
                      </p>
                    ) : (
                      <div className="mt-5">
                        <SimilaritySpectrumRuler
                          language={language}
                          matches={similarityResult.matches}
                        />

                        <div className="divide-y divide-slate-100 dark:divide-slate-800">
                          <div className="flex items-center justify-between py-2 text-xs font-semibold text-slate-500 dark:text-slate-400">
                            <span>{t.similarityColName}</span>
                            <span>{t.similarityColScore}</span>
                          </div>
                          {similarityResult.matches.map((match, idx) => {
                            const pct = Math.round(match.similarity * 100);
                            return (
                              <motion.div
                                key={match.id}
                                initial={{ opacity: 0, y: 8 }}
                                animate={{ opacity: 1, y: 0 }}
                                transition={{
                                  duration: 0.35,
                                  delay: idx * 0.07,
                                  ease: EASE_OUT_EXPO,
                                }}
                                className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between"
                              >
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="text-base font-bold text-slate-950 dark:text-slate-50">
                                    {match.name}
                                  </span>
                                  {match.marketOrigin && (
                                    <Chip
                                      size="sm"
                                      color={
                                        match.marketOrigin === 'iranian'
                                          ? 'accent'
                                          : 'default'
                                      }
                                      variant="soft"
                                    >
                                      <Chip.Label>
                                        {match.marketOrigin === 'iranian'
                                          ? t.originIranian
                                          : t.originGlobal}
                                      </Chip.Label>
                                    </Chip>
                                  )}
                                </div>

                                <div className="flex items-center gap-3.5 shrink-0">
                                  <Meter
                                    aria-label={match.name}
                                    value={Math.max(5, pct)}
                                    color="accent"
                                    size="sm"
                                    className="w-40 sm:w-52"
                                  >
                                    <Meter.Track>
                                      <Meter.Fill />
                                    </Meter.Track>
                                  </Meter>

                                  <SimilarityRing pct={pct} />

                                  <span className="w-12 text-end text-base font-bold text-blue-700 dark:text-sky-400">
                                    <AnimatedNumber value={pct} suffix="%" />
                                  </span>
                                </div>
                              </motion.div>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    <Separator className="my-5" />
                    <div className="flex flex-col justify-between gap-4 rounded-xl border border-sky-200/80 bg-sky-50/70 p-4 sm:flex-row sm:items-center dark:border-sky-500/25 dark:bg-sky-950/30">
                      <p className="max-w-lg text-xs leading-relaxed text-slate-700 dark:text-slate-300">
                        {t.advancedAnalysisSubtext}
                      </p>

                      <Button
                        size="md"
                        variant="primary"
                        onPress={onRunAdvancedAnalysis}
                        className="shrink-0 bg-rose-600 font-semibold text-white hover:bg-rose-700"
                      >
                        {subscriptionTier !== 'pro' && (
                          <Lock className="h-3.5 w-3.5 text-amber-200" />
                        )}
                        <span>{t.advancedAnalysisButton}</span>
                        <DirectionalArrow className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </Card.Content>
                </Card>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Live 4-Step Pipeline Rail */}
          <AnimatePresence>
            {runningAdvanced && (
              <motion.div
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.35, ease: EASE_OUT_EXPO }}
              >
                <Card className="card-creative border border-blue-300/80 bg-white/95 p-6 dark:border-sky-500/30 dark:bg-slate-900/95">
                  <div className="flex items-baseline justify-between gap-2">
                    <p className="text-xs font-bold text-slate-950 dark:text-slate-50">
                      {t.pipelineTitle}
                    </p>
                    <span className="font-mono text-xs font-bold text-blue-700 tabular-nums dark:text-sky-400">
                      {Math.round(progressRatio * 100)}%
                    </span>
                  </div>

                  <ProgressBar
                    aria-label={t.pipelineTitle}
                    value={Math.max(8, Math.round(progressRatio * 100))}
                    color="accent"
                    size="md"
                    className="mt-3"
                  >
                    <ProgressBar.Track>
                      <ProgressBar.Fill />
                    </ProgressBar.Track>
                  </ProgressBar>

                  <ol className="mt-5 space-y-3">
                    {([1, 2, 3, 4] as const).map((stepNum) => {
                      const state = stepStates[stepNum];
                      return (
                        <motion.li
                          key={stepNum}
                          initial={{ opacity: 0.6 }}
                          animate={{ opacity: state === 'pending' ? 0.55 : 1 }}
                          transition={{ duration: 0.25 }}
                          className="flex items-center gap-3 text-xs"
                        >
                          <span className="flex h-5 w-5 shrink-0 items-center justify-center">
                            {state === 'done' ? (
                              <motion.span
                                initial={{ scale: 0.5 }}
                                animate={{ scale: 1 }}
                                transition={{ duration: 0.2 }}
                              >
                                <Check className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                              </motion.span>
                            ) : state === 'running' ? (
                              <Spinner size="sm" color="accent" />
                            ) : (
                              <span className="h-2 w-2 rounded-full bg-slate-300 dark:bg-slate-700" />
                            )}
                          </span>
                          <span
                            className={
                              state === 'running'
                                ? 'font-bold text-slate-950 dark:text-slate-50'
                                : state === 'done'
                                ? 'font-medium text-slate-700 dark:text-slate-300'
                                : 'text-slate-400 dark:text-slate-500'
                            }
                          >
                            {t.steps[stepNum]}
                          </span>
                        </motion.li>
                      );
                    })}
                  </ol>
                </Card>
              </motion.div>
            )}
          </AnimatePresence>
        </motion.div>
      )}
    </div>
  );
}
