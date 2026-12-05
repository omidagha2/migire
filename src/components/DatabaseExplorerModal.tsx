import { useCallback, useEffect, useState } from 'react';
import {
  Alert,
  Button,
  Chip,
  Modal,
  SearchField,
  Spinner,
  Table,
  Tabs,
} from '@heroui/react';
import { Database, RefreshCw } from 'lucide-react';
import { UI_COPY } from '../lib/i18n.ts';
import type {
  DatabaseExplorerCounts,
  DatabaseExplorerResponse,
  ExplorerTableName,
  Language,
} from '../types/validation.ts';

interface DatabaseExplorerModalProps {
  open: boolean;
  onClose: () => void;
  language: Language;
  isAuthenticated: boolean;
  signingIn: boolean;
  onSignIn: () => void;
  authFetch: (input: string, init?: RequestInit) => Promise<Response>;
}

const TABLE_CELL_CLASSES =
  '[&_thead]:bg-slate-100 dark:[&_thead]:bg-slate-800 [&_th]:bg-slate-100 [&_th]:text-slate-800 dark:[&_th]:bg-slate-800 dark:[&_th]:text-slate-200 [&_td]:bg-white [&_td]:text-slate-900 dark:[&_td]:bg-slate-900 dark:[&_td]:text-slate-100 [&_tr]:border-b [&_tr]:border-slate-100 dark:[&_tr]:border-slate-800';

export function DatabaseExplorerModal({
  open,
  onClose,
  language,
  isAuthenticated,
  signingIn,
  onSignIn,
  authFetch,
}: DatabaseExplorerModalProps) {
  const t = UI_COPY[language];
  const [activeTable, setActiveTable] = useState<ExplorerTableName>('companies');
  const [originFilter, setOriginFilter] = useState<'all' | 'iranian' | 'global'>(
    'all'
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [counts, setCounts] = useState<DatabaseExplorerCounts | null>(null);
  const [rows, setRows] = useState<Array<Record<string, any>>>([]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedQuery(searchQuery);
    }, 220);
    return () => window.clearTimeout(timer);
  }, [searchQuery]);

  const loadTable = useCallback(async () => {
    if (!open || !isAuthenticated) return;
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams({
        table: activeTable,
        origin: originFilter,
        q: debouncedQuery,
      });
      const res = await authFetch(`/api/db-explorer?${qs.toString()}`);
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'Failed to load database table');
      }
      const typed = data as DatabaseExplorerResponse;
      setCounts(typed.counts);
      setRows(typed.rows ?? []);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Failed to load database table'
      );
    } finally {
      setLoading(false);
    }
  }, [open, isAuthenticated, activeTable, originFilter, debouncedQuery, authFetch]);

  useEffect(() => {
    loadTable();
  }, [loadTable]);

  const tabs: Array<{ id: ExplorerTableName; label: string; count?: number }> = [
    { id: 'companies', label: t.dbTabCompanies, count: counts?.companies },
    { id: 'sentiments', label: t.dbTabSentiments, count: counts?.sentiments },
    { id: 'trends', label: t.dbTabTrends, count: counts?.trends },
    { id: 'benchmarks', label: t.dbTabBenchmarks, count: counts?.benchmarks },
    { id: 'sponsors', label: t.dbTabSponsors, count: counts?.sponsors },
    { id: 'reports', label: t.dbTabReports, count: counts?.reports },
  ];

  return (
    <Modal.Root
      isOpen={open}
      onOpenChange={(isOpen) => {
        if (!isOpen) onClose();
      }}
    >
      <Modal.Backdrop variant="blur" isDismissable>
        <Modal.Container size="cover" placement="center" scroll="inside">
          <Modal.Dialog className="border border-sky-200/80 bg-white dark:border-sky-500/30 dark:bg-slate-900">
            <Modal.CloseTrigger />
            <Modal.Header className="border-b border-slate-200/80 pb-4 dark:border-slate-800">
              <Modal.Icon className="bg-blue-600/15 text-blue-700 dark:bg-sky-500/20 dark:text-sky-300">
                <Database className="h-5 w-5" />
              </Modal.Icon>
              <Modal.Heading className="text-xl font-bold text-slate-950 dark:text-slate-50">
                {t.dbExplorerTitle}
              </Modal.Heading>
              <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                {t.dbExplorerSubtitle}
              </p>
            </Modal.Header>

            <Modal.Body className="space-y-4 py-4">
              {!isAuthenticated ? (
                <div className="flex flex-col items-start gap-4 rounded-2xl border border-sky-200/80 bg-sky-50/70 p-6 dark:border-sky-500/25 dark:bg-sky-950/30">
                  <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
                    {t.dbExplorerSignInNote}
                  </p>
                  <Button
                    size="md"
                    variant="primary"
                    isDisabled={signingIn}
                    onPress={onSignIn}
                    className="bg-blue-600 font-semibold text-white hover:bg-blue-700"
                  >
                    {signingIn && <Spinner size="sm" color="current" />}
                    <span>{signingIn ? t.signingIn : t.signInWithGoogle}</span>
                  </Button>
                </div>
              ) : (
                <>
                  {/* Table Switcher Tabs */}
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <Tabs
                      selectedKey={activeTable}
                      onSelectionChange={(key) => {
                        setActiveTable(String(key) as ExplorerTableName);
                        setSearchQuery('');
                      }}
                      variant="secondary"
                    >
                      <Tabs.ListContainer>
                        <Tabs.List
                          aria-label={t.dbExplorerTitle}
                          className="flex-wrap"
                        >
                          {tabs.map((tab) => (
                            <Tabs.Tab
                              key={tab.id}
                              id={tab.id}
                              className="text-xs whitespace-nowrap"
                            >
                              <span>
                                {tab.label}
                                {typeof tab.count === 'number'
                                  ? ` (${tab.count})`
                                  : ''}
                              </span>
                              <Tabs.Indicator />
                            </Tabs.Tab>
                          ))}
                        </Tabs.List>
                      </Tabs.ListContainer>
                    </Tabs>

                    <Button
                      size="sm"
                      variant="outline"
                      isDisabled={loading}
                      onPress={loadTable}
                    >
                      <RefreshCw
                        className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`}
                      />
                      <span>{t.dbRefresh}</span>
                    </Button>
                  </div>

                  {/* Search + Origin Filter Bar */}
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <SearchField
                      aria-label={t.dbSearchPlaceholder}
                      value={searchQuery}
                      onChange={setSearchQuery}
                      className="min-w-[220px] flex-1 sm:max-w-sm"
                    >
                      <SearchField.Group>
                        <SearchField.SearchIcon />
                        <SearchField.Input
                          placeholder={t.dbSearchPlaceholder}
                          className="text-xs"
                        />
                        <SearchField.ClearButton />
                      </SearchField.Group>
                    </SearchField>

                    {activeTable === 'companies' && (
                      <Tabs
                        selectedKey={originFilter}
                        onSelectionChange={(key) =>
                          setOriginFilter(
                            String(key) as 'all' | 'iranian' | 'global'
                          )
                        }
                        variant="secondary"
                      >
                        <Tabs.ListContainer>
                          <Tabs.List aria-label="Origin filter">
                            <Tabs.Tab id="all" className="text-xs">
                              {t.dbFilterAll}
                              {counts ? ` (${counts.companies})` : ''}
                              <Tabs.Indicator />
                            </Tabs.Tab>
                            <Tabs.Tab id="iranian" className="text-xs">
                              {t.originIranian}
                              {counts ? ` (${counts.iranianCompanies})` : ''}
                              <Tabs.Indicator />
                            </Tabs.Tab>
                            <Tabs.Tab id="global" className="text-xs">
                              {t.originGlobal}
                              {counts ? ` (${counts.globalCompanies})` : ''}
                              <Tabs.Indicator />
                            </Tabs.Tab>
                          </Tabs.List>
                        </Tabs.ListContainer>
                      </Tabs>
                    )}
                  </div>

                  {error && (
                    <Alert status="danger">
                      <Alert.Indicator />
                      <Alert.Content>
                        <Alert.Description className="text-xs">
                          {error}
                        </Alert.Description>
                      </Alert.Content>
                    </Alert>
                  )}

                  {/* Data Table */}
                  {loading ? (
                    <div className="flex items-center justify-center py-14">
                      <Spinner size="lg" color="accent" />
                    </div>
                  ) : rows.length === 0 ? (
                    <div className="rounded-xl border border-slate-200 bg-slate-50 p-8 text-center text-xs text-slate-600 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-400">
                      {t.dbNoRows}
                    </div>
                  ) : (
                    <div className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
                      <Table variant="primary" className={TABLE_CELL_CLASSES}>
                        <Table.ScrollContainer>
                          {activeTable === 'companies' && (
                            <Table.Content aria-label={t.dbTabCompanies}>
                              <Table.Header>
                                <Table.Column id="name" isRowHeader>
                                  {t.colProject}
                                </Table.Column>
                                <Table.Column id="origin">
                                  {language === 'fa' ? 'منشأ' : 'Origin'}
                                </Table.Column>
                                <Table.Column id="status">
                                  {language === 'fa' ? 'وضعیت' : 'Status'}
                                </Table.Column>
                                <Table.Column id="model">
                                  {t.colModel}
                                </Table.Column>
                                <Table.Column id="stage">
                                  {language === 'fa' ? 'مرحله / درآمد' : 'Stage / ARR'}
                                </Table.Column>
                                <Table.Column id="tagline">
                                  {t.colDescription}
                                </Table.Column>
                              </Table.Header>
                              <Table.Body>
                                {rows.map((row) => (
                                  <Table.Row key={row.id} id={row.id}>
                                    <Table.Cell className="align-top font-bold whitespace-nowrap text-slate-950 dark:text-slate-50">
                                      {row.name}
                                    </Table.Cell>
                                    <Table.Cell className="align-top whitespace-nowrap">
                                      <Chip
                                        size="sm"
                                        color={
                                          row.marketOrigin === 'iranian'
                                            ? 'accent'
                                            : 'default'
                                        }
                                        variant="soft"
                                      >
                                        <Chip.Label>
                                          {row.marketOrigin === 'iranian'
                                            ? t.originIranian
                                            : t.originGlobal}
                                        </Chip.Label>
                                      </Chip>
                                    </Table.Cell>
                                    <Table.Cell className="align-top text-xs whitespace-nowrap">
                                      <Chip
                                        size="sm"
                                        color={
                                          String(row.status)
                                            .toLowerCase()
                                            .includes('shutdown')
                                            ? 'danger'
                                            : String(row.status)
                                                .toLowerCase()
                                                .includes('acquired')
                                            ? 'warning'
                                            : 'success'
                                        }
                                        variant="soft"
                                      >
                                        <Chip.Label>{row.status}</Chip.Label>
                                      </Chip>
                                    </Table.Cell>
                                    <Table.Cell className="align-top font-mono text-xs whitespace-nowrap">
                                      {row.businessModel}
                                    </Table.Cell>
                                    <Table.Cell className="align-top text-xs whitespace-nowrap">
                                      <div>{row.fundingStage}</div>
                                      {row.estimatedRevenueArr && (
                                        <div className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                                          {row.estimatedRevenueArr}
                                        </div>
                                      )}
                                    </Table.Cell>
                                    <Table.Cell className="min-w-[240px] align-top text-xs leading-relaxed">
                                      <p>{row.tagline}</p>
                                      {row.failureReason && (
                                        <p className="mt-1 text-[11px] text-rose-700 dark:text-rose-400">
                                          {row.failureReason}
                                        </p>
                                      )}
                                    </Table.Cell>
                                  </Table.Row>
                                ))}
                              </Table.Body>
                            </Table.Content>
                          )}

                          {activeTable === 'sentiments' && (
                            <Table.Content aria-label={t.dbTabSentiments}>
                              <Table.Header>
                                <Table.Column id="company" isRowHeader>
                                  {t.colProject}
                                </Table.Column>
                                <Table.Column id="platform">
                                  {language === 'fa' ? 'منبع' : 'Source'}
                                </Table.Column>
                                <Table.Column id="category">
                                  {language === 'fa' ? 'دسته' : 'Category'}
                                </Table.Column>
                                <Table.Column id="score">
                                  {language === 'fa' ? 'تعامل' : 'Score'}
                                </Table.Column>
                                <Table.Column id="quote">
                                  {language === 'fa' ? 'نقل‌قول و خلاصه' : 'Quote & Summary'}
                                </Table.Column>
                              </Table.Header>
                              <Table.Body>
                                {rows.map((row) => (
                                  <Table.Row key={row.id} id={row.id}>
                                    <Table.Cell className="align-top font-bold whitespace-nowrap">
                                      {row.companyName || 'General'}
                                    </Table.Cell>
                                    <Table.Cell className="align-top font-mono text-xs whitespace-nowrap">
                                      {row.sourcePlatform}
                                    </Table.Cell>
                                    <Table.Cell className="align-top text-xs whitespace-nowrap">
                                      <Chip size="sm" variant="soft">
                                        <Chip.Label>
                                          {row.painCategory}
                                        </Chip.Label>
                                      </Chip>
                                    </Table.Cell>
                                    <Table.Cell className="align-top font-mono text-xs tabular-nums">
                                      {row.engagementScore}
                                    </Table.Cell>
                                    <Table.Cell className="min-w-[260px] align-top text-xs leading-relaxed">
                                      <p className="font-semibold">
                                        {row.painPointSummary}
                                      </p>
                                      <p className="mt-1 text-slate-600 dark:text-slate-400">
                                        “{row.rawQuote}”
                                      </p>
                                    </Table.Cell>
                                  </Table.Row>
                                ))}
                              </Table.Body>
                            </Table.Content>
                          )}

                          {activeTable === 'trends' && (
                            <Table.Content aria-label={t.dbTabTrends}>
                              <Table.Header>
                                <Table.Column id="niche" isRowHeader>
                                  {language === 'fa' ? 'حوزه بازار' : 'Niche'}
                                </Table.Column>
                                <Table.Column id="volume">
                                  {t.monthlySearches}
                                </Table.Column>
                                <Table.Column id="growth">
                                  {t.yoyGrowth}
                                </Table.Column>
                                <Table.Column id="cac">{t.avgCac}</Table.Column>
                              </Table.Header>
                              <Table.Body>
                                {rows.map((row) => (
                                  <Table.Row key={row.id} id={row.id}>
                                    <Table.Cell className="align-top font-bold">
                                      {row.nicheName}
                                    </Table.Cell>
                                    <Table.Cell className="align-top font-mono text-xs tabular-nums">
                                      {Number(
                                        row.monthlySearchVolume
                                      ).toLocaleString()}
                                    </Table.Cell>
                                    <Table.Cell className="align-top font-mono text-xs text-emerald-700 tabular-nums dark:text-emerald-400">
                                      +{row.yoyGrowthRate}%
                                    </Table.Cell>
                                    <Table.Cell className="align-top font-mono text-xs tabular-nums">
                                      ${Math.round(Number(row.avgCacUsd))}
                                    </Table.Cell>
                                  </Table.Row>
                                ))}
                              </Table.Body>
                            </Table.Content>
                          )}

                          {activeTable === 'benchmarks' && (
                            <Table.Content aria-label={t.dbTabBenchmarks}>
                              <Table.Header>
                                <Table.Column id="tag" isRowHeader>
                                  Tag
                                </Table.Column>
                                <Table.Column id="name">Component</Table.Column>
                                <Table.Column id="tier">Tier</Table.Column>
                                <Table.Column id="hours">Hours</Table.Column>
                                <Table.Column id="cost">Base $/mo</Table.Column>
                              </Table.Header>
                              <Table.Body>
                                {rows.map((row) => (
                                  <Table.Row key={row.id} id={row.id}>
                                    <Table.Cell className="align-top font-mono text-xs">
                                      {row.capabilityTag}
                                    </Table.Cell>
                                    <Table.Cell className="align-top font-semibold text-xs">
                                      {row.componentName}
                                    </Table.Cell>
                                    <Table.Cell className="align-top font-mono text-xs tabular-nums">
                                      {row.complexityTier}/5
                                    </Table.Cell>
                                    <Table.Cell className="align-top font-mono text-xs tabular-nums">
                                      {row.baseSetupHours}h
                                    </Table.Cell>
                                    <Table.Cell className="align-top font-mono text-xs tabular-nums">
                                      ${row.baseMonthlyCostUsd}
                                    </Table.Cell>
                                  </Table.Row>
                                ))}
                              </Table.Body>
                            </Table.Content>
                          )}

                          {activeTable === 'sponsors' && (
                            <Table.Content aria-label={t.dbTabSponsors}>
                              <Table.Header>
                                <Table.Column id="sponsor" isRowHeader>
                                  Tool / Partner
                                </Table.Column>
                                <Table.Column id="headline">
                                  Headline
                                </Table.Column>
                                <Table.Column id="tags">
                                  Capabilities
                                </Table.Column>
                                <Table.Column id="clicks">Clicks</Table.Column>
                              </Table.Header>
                              <Table.Body>
                                {rows.map((row) => (
                                  <Table.Row key={row.id} id={row.id}>
                                    <Table.Cell className="align-top font-bold whitespace-nowrap">
                                      {row.sponsorName}
                                    </Table.Cell>
                                    <Table.Cell className="align-top text-xs">
                                      {language === 'fa'
                                        ? row.headlineFa
                                        : row.headline}
                                    </Table.Cell>
                                    <Table.Cell className="align-top font-mono text-[11px]">
                                      {Array.isArray(row.capabilityTags)
                                        ? row.capabilityTags.join(', ')
                                        : ''}
                                    </Table.Cell>
                                    <Table.Cell className="align-top font-mono text-xs tabular-nums">
                                      {row.clickCount}
                                    </Table.Cell>
                                  </Table.Row>
                                ))}
                              </Table.Body>
                            </Table.Content>
                          )}

                          {activeTable === 'reports' && (
                            <Table.Content aria-label={t.dbTabReports}>
                              <Table.Header>
                                <Table.Column id="title" isRowHeader>
                                  {language === 'fa' ? 'عنوان' : 'Title'}
                                </Table.Column>
                                <Table.Column id="lang">
                                  {language === 'fa' ? 'زبان' : 'Lang'}
                                </Table.Column>
                                <Table.Column id="brief">
                                  {language === 'fa' ? 'خلاصه ایده' : 'Brief'}
                                </Table.Column>
                                <Table.Column id="date">
                                  {language === 'fa' ? 'تاریخ' : 'Created'}
                                </Table.Column>
                              </Table.Header>
                              <Table.Body>
                                {rows.map((row) => (
                                  <Table.Row key={row.id} id={row.id}>
                                    <Table.Cell className="align-top font-bold">
                                      {row.title}
                                    </Table.Cell>
                                    <Table.Cell className="align-top font-mono text-xs uppercase">
                                      {row.language}
                                    </Table.Cell>
                                    <Table.Cell className="max-w-md align-top text-xs leading-relaxed">
                                      {row.rawBrief}
                                    </Table.Cell>
                                    <Table.Cell className="align-top font-mono text-xs whitespace-nowrap">
                                      {row.createdAt
                                        ? new Date(
                                            row.createdAt
                                          ).toLocaleDateString(
                                            language === 'fa'
                                              ? 'fa-IR'
                                              : 'en-US'
                                          )
                                        : ''}
                                    </Table.Cell>
                                  </Table.Row>
                                ))}
                              </Table.Body>
                            </Table.Content>
                          )}
                        </Table.ScrollContainer>
                      </Table>
                    </div>
                  )}
                </>
              )}
            </Modal.Body>

            <Modal.Footer className="border-t border-slate-200/80 pt-3 dark:border-slate-800">
              <Button size="sm" variant="outline" onPress={onClose}>
                {t.dbClose}
              </Button>
            </Modal.Footer>
          </Modal.Dialog>
        </Modal.Container>
      </Modal.Backdrop>
    </Modal.Root>
  );
}
