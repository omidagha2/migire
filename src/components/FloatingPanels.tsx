import { useMemo, useState } from 'react';
import {
  Avatar,
  Button,
  Chip,
  Drawer,
  SearchField,
  Separator,
  Skeleton,
  Spinner,
  Tabs,
  Tooltip,
} from '@heroui/react';
import { motion } from 'motion/react';
import {
  Lock,
  LogOut,
  Moon,
  NotebookText,
  Plus,
  Sparkles,
  Sun,
  Trash2,
  User,
} from 'lucide-react';
import { UI_COPY } from '../lib/i18n.ts';
import type {
  Language,
  ReportHistoryItem,
  SubscriptionTier,
} from '../types/validation.ts';

interface FloatingPanelsProps {
  language: Language;
  onChangeLanguage: (lang: Language) => void;
  theme: 'light' | 'dark';
  onChangeTheme: (theme: 'light' | 'dark') => void;
  reports: ReportHistoryItem[];
  historyLoading: boolean;
  activeReportId: string | null;
  isAuthenticated: boolean;
  authLoading: boolean;
  signingIn: boolean;
  userName: string;
  userEmail: string;
  subscriptionTier: SubscriptionTier;
  onSignIn: () => void;
  onSignOut: () => void;
  onOpenSubscription: () => void;
  onSelectReport: (id: string) => void;
  onNewValidation: () => void;
  onDeleteReport: (id: string) => void;
}

export function FloatingPanels({
  language,
  onChangeLanguage,
  theme,
  onChangeTheme,
  reports,
  historyLoading,
  activeReportId,
  isAuthenticated,
  authLoading,
  signingIn,
  userName,
  userEmail,
  subscriptionTier,
  onSignIn,
  onSignOut,
  onOpenSubscription,
  onSelectReport,
  onNewValidation,
  onDeleteReport,
}: FloatingPanelsProps) {
  const t = UI_COPY[language];
  const [historyOpen, setHistoryOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const [query, setQuery] = useState('');

  const filteredReports = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return reports;
    return reports.filter(
      (r) =>
        r.title.toLowerCase().includes(q) ||
        r.rawBrief.toLowerCase().includes(q)
    );
  }, [reports, query]);

  const formatDate = (iso: string) => {
    try {
      return new Intl.DateTimeFormat(language === 'fa' ? 'fa-IR' : 'en-US', {
        month: 'short',
        day: 'numeric',
      }).format(new Date(iso));
    } catch {
      return '';
    }
  };

  const initials =
    userName
      .split(/[\s@]+/)
      .slice(0, 2)
      .map((s) => s[0]?.toUpperCase() || '')
      .join('')
      .slice(0, 2) || 'U';

  return (
    <>
      {/* TOP-LEFT FLOATING BUTTON: Notepad Icon -> Saved Results Drawer (always physical left) */}
      <div className="no-print fixed top-4 left-4 z-40 sm:top-6 sm:left-6">
        <Tooltip delay={250}>
          <Tooltip.Trigger>
            <Button
              isIconOnly
              size="lg"
              variant="secondary"
              aria-label={t.savedReports}
              onPress={() => setHistoryOpen(true)}
              className="relative h-12 w-12 rounded-2xl border-2 border-blue-300 bg-white/95 text-blue-700 shadow-lg shadow-blue-600/15 backdrop-blur-md transition-transform hover:scale-105 dark:border-sky-400/40 dark:bg-slate-900/95 dark:text-sky-300"
            >
              <NotebookText className="h-5 w-5" />
              {isAuthenticated && reports.length > 0 && (
                <span className="absolute -top-1.5 -right-1.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-blue-600 px-1 font-mono text-[10px] font-bold text-white shadow-xs dark:bg-sky-400 dark:text-slate-950">
                  {reports.length > 99 ? '99+' : reports.length}
                </span>
              )}
            </Button>
          </Tooltip.Trigger>
          <Tooltip.Content>
            <span>{t.savedReports}</span>
          </Tooltip.Content>
        </Tooltip>
      </div>

      {/* TOP-RIGHT FLOATING BUTTON: Human Icon -> Account, Language & Theme Drawer (always physical right) */}
      <div className="no-print fixed top-4 right-4 z-40 sm:top-6 sm:right-6">
        <Tooltip delay={250}>
          <Tooltip.Trigger>
            <Button
              isIconOnly
              size="lg"
              variant="secondary"
              aria-label={
                language === 'fa'
                  ? 'حساب کاربری و تنظیمات'
                  : 'Account & Settings'
              }
              onPress={() => setAccountOpen(true)}
              className="relative h-12 w-12 rounded-2xl border-2 border-rose-300 bg-white/95 text-rose-600 shadow-lg shadow-rose-500/15 backdrop-blur-md transition-transform hover:scale-105 dark:border-rose-400/40 dark:bg-slate-900/95 dark:text-rose-300"
            >
              <User className="h-5 w-5" />
              {isAuthenticated && subscriptionTier === 'pro' && (
                <span className="absolute -top-1 -right-1 h-3 w-3 rounded-full border-2 border-white bg-amber-400 dark:border-slate-900" />
              )}
            </Button>
          </Tooltip.Trigger>
          <Tooltip.Content>
            <span>
              {language === 'fa'
                ? 'حساب کاربری، زبان و تم'
                : 'Account, Language & Theme'}
            </span>
          </Tooltip.Content>
        </Tooltip>
      </div>

      {/* LEFT DRAWER: Past Saved Validation Results (always opens on physical left) */}
      <Drawer.Root isOpen={historyOpen} onOpenChange={setHistoryOpen}>
        <Drawer.Backdrop variant="blur" isDismissable>
          <Drawer.Content placement="left">
            <Drawer.Dialog className="w-[330px] max-w-[90vw] bg-[#fffef9] p-0 dark:bg-slate-950">
              <Drawer.CloseTrigger className="end-3 top-3" />
              <Drawer.Header className="border-b border-slate-200/80 px-5 py-4 dark:border-slate-800">
                <Drawer.Heading className="flex items-center gap-2 text-base font-bold text-slate-950 dark:text-slate-50">
                  <NotebookText className="h-4 w-4 text-blue-600 dark:text-sky-400" />
                  <span>{t.savedReports}</span>
                </Drawer.Heading>
              </Drawer.Header>

              <Drawer.Body className="flex flex-1 flex-col gap-3 overflow-hidden p-4">
                <Button
                  fullWidth
                  variant="primary"
                  onPress={() => {
                    onNewValidation();
                    setHistoryOpen(false);
                  }}
                  className="bg-blue-600 font-semibold text-white hover:bg-blue-700"
                >
                  <Plus className="h-4 w-4 shrink-0" />
                  <span>{t.newValidation}</span>
                </Button>

                <SearchField value={query} onChange={setQuery} fullWidth>
                  <SearchField.Group className="border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
                    <SearchField.SearchIcon />
                    <SearchField.Input placeholder={t.searchHistory} />
                    <SearchField.ClearButton />
                  </SearchField.Group>
                </SearchField>

                <div className="flex-1 overflow-y-auto pt-1">
                  {historyLoading ? (
                    <div className="space-y-2">
                      {[1, 2, 3, 4].map((i) => (
                        <Skeleton key={i} className="h-14 w-full rounded-xl" />
                      ))}
                    </div>
                  ) : !isAuthenticated ? (
                    <p className="px-2 py-4 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                      {t.noReportsYet}
                    </p>
                  ) : filteredReports.length === 0 ? (
                    <p className="px-2 py-4 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                      {reports.length === 0
                        ? t.noReportsYet
                        : t.noMatchingReports}
                    </p>
                  ) : (
                    <ul className="space-y-1.5">
                      {filteredReports.map((item) => {
                        const isActive = item.id === activeReportId;
                        return (
                          <li key={item.id} className="group relative">
                            {isActive && (
                              <motion.div
                                layoutId="drawer-active-report"
                                transition={{
                                  type: 'spring',
                                  stiffness: 420,
                                  damping: 32,
                                }}
                                className="pointer-events-none absolute inset-0 rounded-xl bg-sky-100/80 ring-1 ring-sky-400 dark:bg-sky-950/60 dark:ring-sky-400/50"
                              />
                            )}
                            <button
                              type="button"
                              onClick={() => {
                                onSelectReport(item.id);
                                setHistoryOpen(false);
                              }}
                              className={`relative z-10 w-full rounded-xl px-3 py-2.5 text-start transition-colors ${
                                isActive
                                  ? 'text-slate-950 dark:text-slate-50'
                                  : 'text-slate-700 hover:bg-amber-50/70 dark:text-slate-300 dark:hover:bg-slate-800/60'
                              }`}
                            >
                              <div className="pe-7 text-xs font-semibold leading-snug line-clamp-2">
                                {item.title}
                              </div>
                              <div className="mt-1.5 flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                                <span>{formatDate(item.createdAt)}</span>
                                {item.demandScore !== null && (
                                  <>
                                    <span aria-hidden="true">·</span>
                                    <span className="font-mono font-semibold text-blue-700 tabular-nums dark:text-sky-400">
                                      {item.demandScore}/10
                                    </span>
                                  </>
                                )}
                                {item.analysisMode === 'extra' && (
                                  <>
                                    <span aria-hidden="true">·</span>
                                    <span className="font-semibold text-rose-600 dark:text-rose-400">
                                      Extra
                                    </span>
                                  </>
                                )}
                              </div>
                            </button>

                            <Button
                              isIconOnly
                              size="sm"
                              variant="ghost"
                              aria-label={t.deleteReport}
                              onPress={() => onDeleteReport(item.id)}
                              className="absolute end-1.5 top-2 z-20 h-7 w-7 min-w-7 text-slate-400 opacity-0 transition-opacity hover:text-rose-600 focus:opacity-100 group-hover:opacity-100 dark:hover:text-rose-400"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>
              </Drawer.Body>
            </Drawer.Dialog>
          </Drawer.Content>
        </Drawer.Backdrop>
      </Drawer.Root>

      {/* RIGHT DRAWER: Account, Language & Theme Settings (always opens on physical right) */}
      <Drawer.Root isOpen={accountOpen} onOpenChange={setAccountOpen}>
        <Drawer.Backdrop variant="blur" isDismissable>
          <Drawer.Content placement="right">
            <Drawer.Dialog className="w-[330px] max-w-[90vw] bg-[#fffef9] p-0 dark:bg-slate-950">
              <Drawer.CloseTrigger className="end-3 top-3" />
              <Drawer.Header className="border-b border-slate-200/80 px-5 py-4 dark:border-slate-800">
                <Drawer.Heading className="flex items-center gap-2 text-base font-bold text-slate-950 dark:text-slate-50">
                  <User className="h-4 w-4 text-rose-600 dark:text-rose-400" />
                  <span>
                    {language === 'fa'
                      ? 'حساب کاربری و تنظیمات'
                      : 'Account & Settings'}
                  </span>
                </Drawer.Heading>
              </Drawer.Header>

              <Drawer.Body className="space-y-6 p-5">
                {/* Account Block */}
                <div className="space-y-4">
                  <div className="text-xs font-bold text-slate-500 dark:text-slate-400">
                    {language === 'fa' ? 'حساب کاربری' : 'Account'}
                  </div>

                  {authLoading ? (
                    <Skeleton className="h-16 w-full rounded-xl" />
                  ) : isAuthenticated ? (
                    <div className="space-y-3 rounded-2xl border border-slate-200/80 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/70">
                      <div className="flex items-center gap-3">
                        <Avatar size="md" color="accent" variant="soft">
                          <Avatar.Fallback>{initials}</Avatar.Fallback>
                        </Avatar>
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-sm font-bold text-slate-950 dark:text-slate-50">
                            {userName}
                          </div>
                          {userEmail && userEmail !== userName && (
                            <div className="truncate text-xs text-slate-500 dark:text-slate-400">
                              {userEmail}
                            </div>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-2 pt-1">
                        <Chip
                          size="sm"
                          color={
                            subscriptionTier === 'pro' ? 'warning' : 'default'
                          }
                          variant="soft"
                        >
                          <Chip.Label>
                            {subscriptionTier === 'pro'
                              ? t.planPro
                              : t.planFree}
                          </Chip.Label>
                        </Chip>
                      </div>

                      <div className="grid grid-cols-1 gap-2 pt-1">
                        <Button
                          fullWidth
                          size="sm"
                          variant={
                            subscriptionTier === 'pro' ? 'outline' : 'primary'
                          }
                          onPress={() => {
                            setAccountOpen(false);
                            onOpenSubscription();
                          }}
                          className={
                            subscriptionTier === 'pro'
                              ? ''
                              : 'bg-blue-600 font-semibold text-white hover:bg-blue-700'
                          }
                        >
                          {subscriptionTier === 'pro' ? (
                            <Sparkles className="h-3.5 w-3.5 text-blue-600 dark:text-sky-400" />
                          ) : (
                            <Lock className="h-3.5 w-3.5" />
                          )}
                          <span>
                            {subscriptionTier === 'pro'
                              ? t.managePlan
                              : t.upgradeToPro}
                          </span>
                        </Button>

                        <Button
                          fullWidth
                          size="sm"
                          variant="danger-soft"
                          onPress={() => {
                            setAccountOpen(false);
                            onSignOut();
                          }}
                        >
                          <LogOut className="h-3.5 w-3.5" />
                          <span>{t.signOut}</span>
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-3 rounded-2xl border border-slate-200/80 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/70">
                      <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                        {t.authGateBody}
                      </p>
                      <Button
                        fullWidth
                        variant="primary"
                        isDisabled={signingIn}
                        onPress={() => {
                          setAccountOpen(false);
                          onSignIn();
                        }}
                        className="bg-blue-600 font-semibold text-white hover:bg-blue-700"
                      >
                        {signingIn && <Spinner size="sm" color="current" />}
                        <span>
                          {signingIn ? t.signingIn : t.signInWithGoogle}
                        </span>
                      </Button>
                    </div>
                  )}
                </div>

                <Separator />

                {/* Language Selector */}
                <div className="space-y-2.5">
                  <div className="text-xs font-bold text-slate-500 dark:text-slate-400">
                    {language === 'fa' ? 'زبان رابط کاربری' : 'Language'}
                  </div>
                  <Tabs
                    selectedKey={language}
                    onSelectionChange={(key) =>
                      onChangeLanguage(key === 'en' ? 'en' : 'fa')
                    }
                    variant="secondary"
                  >
                    <Tabs.ListContainer>
                      <Tabs.List aria-label="Language selector" className="w-full">
                        <Tabs.Tab id="fa" className="flex-1">
                          فارسی (RTL)
                          <Tabs.Indicator />
                        </Tabs.Tab>
                        <Tabs.Tab id="en" className="flex-1">
                          English (LTR)
                          <Tabs.Indicator />
                        </Tabs.Tab>
                      </Tabs.List>
                    </Tabs.ListContainer>
                  </Tabs>
                </div>

                <Separator />

                {/* Theme Selector */}
                <div className="space-y-2.5">
                  <div className="text-xs font-bold text-slate-500 dark:text-slate-400">
                    {language === 'fa' ? 'حالت نمایش' : 'Theme'}
                  </div>
                  <Tabs
                    selectedKey={theme}
                    onSelectionChange={(key) =>
                      onChangeTheme(key === 'dark' ? 'dark' : 'light')
                    }
                    variant="secondary"
                  >
                    <Tabs.ListContainer>
                      <Tabs.List aria-label="Theme selector" className="w-full">
                        <Tabs.Tab id="light" className="flex-1">
                          <span className="inline-flex items-center gap-1.5">
                            <Sun className="h-3.5 w-3.5 text-amber-500" />
                            <span>{t.lightMode}</span>
                          </span>
                          <Tabs.Indicator />
                        </Tabs.Tab>
                        <Tabs.Tab id="dark" className="flex-1">
                          <span className="inline-flex items-center gap-1.5">
                            <Moon className="h-3.5 w-3.5 text-sky-400" />
                            <span>{t.darkMode}</span>
                          </span>
                          <Tabs.Indicator />
                        </Tabs.Tab>
                      </Tabs.List>
                    </Tabs.ListContainer>
                  </Tabs>
                </div>
              </Drawer.Body>
            </Drawer.Dialog>
          </Drawer.Content>
        </Drawer.Backdrop>
      </Drawer.Root>
    </>
  );
}
