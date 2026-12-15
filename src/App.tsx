import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, Skeleton } from '@heroui/react';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import { AuthProvider, useAuth } from './context/AuthContext.tsx';
import { UI_COPY } from './lib/i18n.ts';
import { BriefComposer, type StepState } from './components/BriefComposer.tsx';
import { DatabaseExplorerModal } from './components/DatabaseExplorerModal.tsx';
import { FloatingPanels } from './components/FloatingPanels.tsx';
import { PaintSplotchBackground } from './components/PaintSplotchBackground.tsx';
import { ReportView } from './components/ReportView.tsx';
import { SubscriptionModal } from './components/SubscriptionModal.tsx';
import type {
  Language,
  ReportHistoryItem,
  SavedValidationReport,
  SubscriptionPlan,
  SubscriptionTier,
} from './types/validation.ts';

const INITIAL_STEPS: Record<1 | 2 | 3 | 4, StepState> = {
  1: 'pending',
  2: 'pending',
  3: 'pending',
  4: 'pending',
};

const EASE_OUT_EXPO: [number, number, number, number] = [0.16, 1, 0.3, 1];

function WorkspaceApp() {
  const {
    firebaseUser,
    profile,
    loading: authLoading,
    signingIn,
    authError,
    signInWithGoogle,
    signOut,
    authFetch,
    refreshProfile,
    updateSubscription,
  } = useAuth();

  const [language, setLanguage] = useState<Language>(() => {
    const saved = window.localStorage.getItem('migireh_lang');
    return saved === 'en' ? 'en' : 'fa';
  });

  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    const saved = window.localStorage.getItem('migireh_theme');
    return saved === 'dark' ? 'dark' : 'light';
  });

  const [subscriptionModalOpen, setSubscriptionModalOpen] = useState(false);
  const [dbExplorerOpen, setDbExplorerOpen] = useState(false);
  const [pendingAnalysisBrief, setPendingAnalysisBrief] = useState<
    string | null
  >(null);
  const bottomLeftClicksRef = useRef(0);
  const bottomLeftTimerRef = useRef<number | null>(null);

  const [history, setHistory] = useState<ReportHistoryItem[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [activeReport, setActiveReport] = useState<SavedValidationReport | null>(
    null
  );
  const [reportLoading, setReportLoading] = useState(false);

  const [brief, setBrief] = useState('');
  const [runningAnalysis, setRunningAnalysis] = useState(false);
  const [stepStates, setStepStates] =
    useState<Record<1 | 2 | 3 | 4, StepState>>(INITIAL_STEPS);
  const [pipelineError, setPipelineError] = useState<string | null>(null);

  const t = UI_COPY[language];
  const subscriptionTier: SubscriptionTier = profile?.subscriptionTier ?? 'free';
  const subscriptionPlan: SubscriptionPlan = profile?.subscriptionPlan ?? null;
  const freeReportsRemaining: number | null =
    profile?.freeReportsRemaining !== undefined
      ? profile.freeReportsRemaining
      : subscriptionTier === 'pro'
      ? null
      : 1;

  useEffect(() => {
    document.documentElement.lang = language;
    document.documentElement.dir = language === 'fa' ? 'rtl' : 'ltr';
    document.title =
      language === 'fa'
        ? 'میگیره؟ — اعتبارسنجی هوشمند استارتاپ و بازار'
        : 'میگیره؟ — AI Startup & Market Validation Assistant';
    window.localStorage.setItem('migireh_lang', language);
  }, [language]);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    document.documentElement.setAttribute('data-theme', theme);
    document.documentElement.setAttribute('data-vibrant-palette', 'true');
    window.localStorage.setItem('migireh_theme', theme);
  }, [theme]);

  const fetchHistory = useCallback(async () => {
    if (!firebaseUser) {
      setHistory([]);
      setActiveReport(null);
      return;
    }
    setHistoryLoading(true);
    try {
      const res = await authFetch('/api/reports');
      if (res.ok) {
        const data = (await res.json()) as { reports: ReportHistoryItem[] };
        setHistory(data.reports ?? []);
      }
    } catch (err) {
      console.error('Failed to fetch report history:', err);
    } finally {
      setHistoryLoading(false);
    }
  }, [firebaseUser, authFetch]);

  useEffect(() => {
    fetchHistory();
  }, [fetchHistory]);

  const handleSelectReport = useCallback(
    async (id: string) => {
      setReportLoading(true);
      setPipelineError(null);
      try {
        const res = await authFetch(`/api/reports/${id}`);
        if (!res.ok) {
          throw new Error('Failed to load report');
        }
        const data = (await res.json()) as { report: SavedValidationReport };
        setActiveReport(data.report);
      } catch (err) {
        console.error('Failed to load report:', err);
      } finally {
        setReportLoading(false);
      }
    },
    [authFetch]
  );

  const handleDeleteReport = useCallback(
    async (id: string) => {
      const prev = history;
      setHistory((items) => items.filter((item) => item.id !== id));
      if (activeReport?.id === id) {
        setActiveReport(null);
      }
      try {
        const res = await authFetch(`/api/reports/${id}`, {
          method: 'DELETE',
        });
        if (!res.ok) {
          setHistory(prev);
        }
      } catch {
        setHistory(prev);
      }
    },
    [history, activeReport, authFetch]
  );

  const handleTrackSponsorClick = useCallback(
    (sponsorId: string) => {
      if (!firebaseUser) return;
      authFetch(`/api/sponsors/${sponsorId}/click`, {
        method: 'POST',
      }).catch(() => {});
    },
    [firebaseUser, authFetch]
  );

  const runAnalysis = useCallback(
    async (overrideBrief?: string, bypassTierCheck = false) => {
      const targetBrief = (overrideBrief ?? brief).trim();
      if (targetBrief.length < 20) return;

      if (
        !bypassTierCheck &&
        subscriptionTier !== 'pro' &&
        freeReportsRemaining !== null &&
        freeReportsRemaining <= 0
      ) {
        setPendingAnalysisBrief(targetBrief);
        setSubscriptionModalOpen(true);
        return;
      }

      setRunningAnalysis(true);
      setPipelineError(null);
      setActiveReport(null);
      setStepStates({ 1: 'running', 2: 'pending', 3: 'pending', 4: 'pending' });

      try {
        const res = await authFetch('/api/validate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            brief: targetBrief,
            language,
          }),
        });

        if (!res.ok) {
          const data = await res.json().catch(() => ({}));
          if (
            res.status === 403 &&
            (data.code === 'FREE_LIMIT_REACHED' || data.code === 'PRO_REQUIRED')
          ) {
            setPendingAnalysisBrief(targetBrief);
            setSubscriptionModalOpen(true);
            setPipelineError(data.error || null);
            await refreshProfile().catch(() => {});
            return;
          }
          throw new Error(data.error || 'Analysis failed');
        }

        if (!res.body) {
          throw new Error('Streaming response unavailable');
        }

        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';
        let receivedComplete = false;

        while (true) {
          const { value, done } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });

          const blocks = buffer.split(/\r?\n\r?\n/);
          buffer = blocks.pop() ?? '';

          for (const block of blocks) {
            const lines = block.split(/\r?\n/);
            let eventName = 'message';
            let dataStr = '';
            for (const line of lines) {
              if (line.startsWith('event:')) {
                eventName = line.slice(6).trim();
              } else if (line.startsWith('data:')) {
                dataStr += line.slice(5).trim();
              }
            }
            if (!dataStr) continue;

            const payload = JSON.parse(dataStr);

            if (eventName === 'step') {
              const stepNum = payload.step as 1 | 2 | 3 | 4;
              const status = payload.status as 'running' | 'done';
              setStepStates((prev) => ({ ...prev, [stepNum]: status }));
            } else if (eventName === 'complete') {
              receivedComplete = true;
              const saved = payload.report as SavedValidationReport;
              setActiveReport(saved);
              setHistory((prev) => [
                {
                  id: saved.id,
                  title: saved.title,
                  rawBrief: saved.rawBrief,
                  language: saved.language,
                  analysisMode: saved.analysisMode,
                  demandScore:
                    saved.finalReport.executive_verdict.market_demand_score,
                  createdAt: saved.createdAt,
                },
                ...prev.filter((item) => item.id !== saved.id),
              ]);
              refreshProfile().catch(() => {});
            } else if (eventName === 'pipeline_error') {
              throw new Error(
                payload.error || 'Pipeline error during analysis'
              );
            }
          }
        }

        if (!receivedComplete) {
          throw new Error(
            language === 'fa'
              ? 'ارتباط با سرور پیش از پایان گزارش قطع شد. لطفاً دوباره تلاش کنید.'
              : 'Connection closed before the report completed. Please retry.'
          );
        }
      } catch (err) {
        setPipelineError(
          err instanceof Error ? err.message : 'Analysis failed'
        );
      } finally {
        setRunningAnalysis(false);
      }
    },
    [
      brief,
      subscriptionTier,
      freeReportsRemaining,
      authFetch,
      language,
      refreshProfile,
    ]
  );

  const handleRerunExtra = useCallback(
    (rawBrief: string) => {
      setBrief(rawBrief);
      runAnalysis(rawBrief);
    },
    [runAnalysis]
  );

  const handleUpdateSubscription = useCallback(
    async (tier: SubscriptionTier, plan?: SubscriptionPlan) => {
      await updateSubscription(tier, plan);
      if (tier === 'pro' && pendingAnalysisBrief) {
        const queuedBrief = pendingAnalysisBrief;
        setPendingAnalysisBrief(null);
        await runAnalysis(queuedBrief, true);
        return;
      }
      if (activeReport) {
        await handleSelectReport(activeReport.id);
      }
    },
    [
      updateSubscription,
      pendingAnalysisBrief,
      runAnalysis,
      activeReport,
      handleSelectReport,
    ]
  );

  const handleBottomLeftTrigger = useCallback(() => {
    bottomLeftClicksRef.current += 1;
    if (bottomLeftTimerRef.current !== null) {
      window.clearTimeout(bottomLeftTimerRef.current);
    }
    if (bottomLeftClicksRef.current >= 3) {
      bottomLeftClicksRef.current = 0;
      bottomLeftTimerRef.current = null;
      setDbExplorerOpen(true);
      return;
    }
    bottomLeftTimerRef.current = window.setTimeout(() => {
      bottomLeftClicksRef.current = 0;
      bottomLeftTimerRef.current = null;
    }, 2500);
  }, []);

  const viewKey = reportLoading
    ? 'loading'
    : activeReport
    ? `report-${activeReport.id}`
    : 'composer';

  const userName =
    profile?.displayName || profile?.email || firebaseUser?.email || 'U';
  const userEmail = profile?.email || firebaseUser?.email || '';

  return (
    <MotionConfig reducedMotion="user">
      <div className="relative flex min-h-screen flex-col text-slate-900 dark:text-slate-100">
        <PaintSplotchBackground />

        <FloatingPanels
          language={language}
          onChangeLanguage={setLanguage}
          theme={theme}
          onChangeTheme={setTheme}
          reports={history}
          historyLoading={historyLoading}
          activeReportId={activeReport?.id ?? null}
          isAuthenticated={Boolean(firebaseUser)}
          authLoading={authLoading}
          signingIn={signingIn}
          userName={userName}
          userEmail={userEmail}
          subscriptionTier={subscriptionTier}
          onSignIn={signInWithGoogle}
          onSignOut={signOut}
          onOpenSubscription={() => {
            setPendingAnalysisBrief(null);
            setSubscriptionModalOpen(true);
          }}
          onSelectReport={handleSelectReport}
          onNewValidation={() => {
            setActiveReport(null);
            setPipelineError(null);
          }}
          onDeleteReport={handleDeleteReport}
        />

        <main className="flex-1 px-4 pt-4 pb-12 sm:px-10 sm:pt-6">
          {authError && (
            <Alert status="danger" className="mx-auto mb-6 max-w-4xl">
              <Alert.Indicator />
              <Alert.Content>
                <Alert.Description className="text-xs">
                  {authError}
                </Alert.Description>
              </Alert.Content>
            </Alert>
          )}

          <AnimatePresence mode="wait">
            <motion.div
              key={viewKey}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.24, ease: EASE_OUT_EXPO }}
            >
              {reportLoading ? (
                <div className="mx-auto max-w-5xl space-y-5 py-6">
                  <Skeleton className="h-9 w-2/3 rounded-xl" />
                  <Skeleton className="h-24 w-full rounded-xl" />
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                    <Skeleton className="h-32 rounded-xl" />
                    <Skeleton className="h-32 rounded-xl" />
                    <Skeleton className="h-32 rounded-xl" />
                  </div>
                  <Skeleton className="h-64 w-full rounded-xl" />
                </div>
              ) : activeReport ? (
                <ReportView
                  report={activeReport}
                  language={language}
                  subscriptionTier={subscriptionTier}
                  onBackToWorkspace={() => {
                    setActiveReport(null);
                    setPipelineError(null);
                  }}
                  onTrackSponsorClick={handleTrackSponsorClick}
                  onOpenSubscription={() => setSubscriptionModalOpen(true)}
                  onRerunExtra={handleRerunExtra}
                />
              ) : (
                <BriefComposer
                  language={language}
                  brief={brief}
                  onBriefChange={setBrief}
                  subscriptionTier={subscriptionTier}
                  freeReportsRemaining={freeReportsRemaining}
                  isAuthenticated={Boolean(firebaseUser)}
                  signingIn={signingIn}
                  runningAnalysis={runningAnalysis}
                  stepStates={stepStates}
                  error={pipelineError}
                  onRunAnalysis={() => runAnalysis()}
                  onOpenSubscription={() => {
                    setPendingAnalysisBrief(null);
                    setSubscriptionModalOpen(true);
                  }}
                  onSignIn={signInWithGoogle}
                />
              )}
            </motion.div>
          </AnimatePresence>
        </main>

        <SubscriptionModal
          open={subscriptionModalOpen}
          onClose={() => {
            setSubscriptionModalOpen(false);
            setPendingAnalysisBrief(null);
          }}
          language={language}
          currentTier={subscriptionTier}
          currentPlan={subscriptionPlan}
          onUpdateSubscription={handleUpdateSubscription}
        />

        <DatabaseExplorerModal
          open={dbExplorerOpen}
          onClose={() => setDbExplorerOpen(false)}
          language={language}
          isAuthenticated={Boolean(firebaseUser)}
          signingIn={signingIn}
          onSignIn={signInWithGoogle}
          authFetch={authFetch}
        />

        {!activeReport && !reportLoading && (
          <button
            type="button"
            aria-label={t.dbExplorerTitle}
            onClick={handleBottomLeftTrigger}
            className="no-print fixed bottom-0 left-0 z-40 h-20 w-20 cursor-default bg-transparent focus:outline-none"
          />
        )}
      </div>
    </MotionConfig>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <WorkspaceApp />
    </AuthProvider>
  );
}
