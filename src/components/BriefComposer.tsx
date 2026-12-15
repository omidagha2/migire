import {
  Alert,
  Button,
  Card,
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
import { Check, Lock, Sparkles } from 'lucide-react';
import { UI_COPY } from '../lib/i18n.ts';
import type { Language, SubscriptionTier } from '../types/validation.ts';

export type StepState = 'pending' | 'running' | 'done';

interface BriefComposerProps {
  language: Language;
  brief: string;
  onBriefChange: (value: string) => void;
  subscriptionTier: SubscriptionTier;
  freeReportsRemaining: number | null;
  isAuthenticated: boolean;
  signingIn: boolean;
  runningAnalysis: boolean;
  stepStates: Record<1 | 2 | 3 | 4, StepState>;
  error: string | null;
  onRunAnalysis: () => void;
  onOpenSubscription: () => void;
  onSignIn: () => void;
}

const EASE_OUT_EXPO: [number, number, number, number] = [0.16, 1, 0.3, 1];

export function BriefComposer({
  language,
  brief,
  onBriefChange,
  subscriptionTier,
  freeReportsRemaining,
  isAuthenticated,
  signingIn,
  runningAnalysis,
  stepStates,
  error,
  onRunAnalysis,
  onOpenSubscription,
  onSignIn,
}: BriefComposerProps) {
  const t = UI_COPY[language];
  const trimmedLen = brief.trim().length;
  const isReady = trimmedLen >= 20;
  const isFreeExhausted =
    subscriptionTier !== 'pro' &&
    freeReportsRemaining !== null &&
    freeReportsRemaining <= 0;

  const { scrollY } = useScroll();
  const titleScale = useTransform(scrollY, [0, 150], [1, 0.72]);
  const scrimOpacity = useTransform(scrollY, [25, 110], [0, 1]);
  const taglineOpacity = useTransform(scrollY, [0, 90], [1, 0]);
  const taglineY = useTransform(scrollY, [0, 90], [0, -10]);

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
                disabled={runningAnalysis}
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
                          onPress={onRunAnalysis}
                        >
                          {t.retry}
                        </Button>
                      </Alert.Content>
                    </Alert>
                  </motion.div>
                )}
              </AnimatePresence>

              <Separator className="my-5" />

              <div className="flex flex-col items-center gap-3.5">
                {subscriptionTier !== 'pro' && (
                  <p
                    className={`text-center text-xs leading-relaxed ${
                      isFreeExhausted
                        ? 'font-semibold text-amber-700 dark:text-amber-300'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    {isFreeExhausted ? t.freeCreditUsed : t.freeCreditAvailable}
                  </p>
                )}

                <div className="flex flex-wrap items-center justify-center gap-3">
                  {isFreeExhausted ? (
                    <Button
                      size="lg"
                      variant="primary"
                      isDisabled={runningAnalysis}
                      onPress={isReady ? onRunAnalysis : onOpenSubscription}
                      className="bg-blue-600 px-9 font-semibold text-white hover:bg-blue-700"
                    >
                      <Lock className="h-4 w-4 shrink-0" />
                      <span>{t.upgradeToPro}</span>
                    </Button>
                  ) : (
                    <Button
                      size="lg"
                      variant="primary"
                      isDisabled={!isReady || runningAnalysis}
                      onPress={onRunAnalysis}
                      className="bg-blue-600 px-9 font-semibold text-white hover:bg-blue-700"
                    >
                      {runningAnalysis ? (
                        <Spinner size="sm" color="current" />
                      ) : (
                        <Sparkles className="h-4 w-4 shrink-0" />
                      )}
                      <span>
                        {runningAnalysis ? t.runningButton : t.submitButton}
                      </span>
                    </Button>
                  )}
                </div>

                {!isReady && !isFreeExhausted && (
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {t.charMinimumHint}
                  </p>
                )}
              </div>
            </Card.Content>
          </Card>

          {/* Live 4-Step Pipeline Rail */}
          <AnimatePresence>
            {runningAnalysis && (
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
