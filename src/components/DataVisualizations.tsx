import { useEffect, useState } from 'react';
import { Card, Chip, ProgressBar, Separator } from '@heroui/react';
import { animate, motion } from 'motion/react';
import { UI_COPY } from '../lib/i18n.ts';
import type {
  Language,
  RetrievedCompany,
  RetrievedSentiment,
  RetrievedTrend,
  SimilarityMatch,
} from '../types/validation.ts';

const EASE_OUT_EXPO: [number, number, number, number] = [0.16, 1, 0.3, 1];

export function AnimatedNumber({
  value,
  decimals = 0,
  prefix = '',
  suffix = '',
}: {
  value: number;
  decimals?: number;
  prefix?: string;
  suffix?: string;
}) {
  const [display, setDisplay] = useState(value);

  useEffect(() => {
    const controls = animate(0, value, {
      duration: 0.75,
      ease: EASE_OUT_EXPO,
      onUpdate: (latest) => setDisplay(latest),
    });
    return () => controls.stop();
  }, [value]);

  const formatted =
    decimals > 0
      ? display.toFixed(decimals)
      : Math.round(display).toLocaleString('en-US');

  return (
    <span className="font-mono tabular-nums">
      {prefix}
      {formatted}
      {suffix}
    </span>
  );
}

/**
 * 0. Similarity Spectrum Ruler for Single-Panel Match View (Project Name + Similarity % only)
 */
export function SimilaritySpectrumRuler({
  language,
  matches,
}: {
  language: Language;
  matches: SimilarityMatch[];
}) {
  const t = UI_COPY[language];
  if (matches.length === 0) return null;

  const markerColors = [
    'bg-blue-600 dark:bg-sky-400',
    'bg-sky-500 dark:bg-cyan-400',
    'bg-rose-500 dark:bg-rose-400',
    'bg-amber-400 dark:bg-amber-400',
    'bg-emerald-500 dark:bg-emerald-400',
  ];

  return (
    <div className="mb-5 rounded-2xl border border-sky-200/80 bg-sky-50/70 p-4 dark:border-sky-500/25 dark:bg-sky-950/25">
      <div className="flex items-center justify-between gap-2 text-xs font-semibold text-blue-950 dark:text-sky-100">
        <span>{t.chartSimilarityRuler}</span>
        <span className="font-mono text-[11px] text-blue-700 tabular-nums dark:text-sky-300">
          0% — 100%
        </span>
      </div>

      <div dir="ltr" className="relative mt-4 pb-6">
        <div className="h-3 w-full overflow-hidden rounded-full bg-gradient-to-r from-amber-300/75 via-sky-400/75 to-blue-600/80 dark:from-amber-500/40 dark:via-sky-700/60 dark:to-blue-500/75" />
        {[0, 25, 50, 75, 100].map((tick) => (
          <div
            key={tick}
            style={{ left: `${tick}%` }}
            className="absolute top-4 -translate-x-1/2 font-mono text-[9px] font-medium text-slate-500 tabular-nums dark:text-slate-400"
          >
            {tick}%
          </div>
        ))}

        {matches.map((m, idx) => {
          const pct = Math.max(4, Math.min(98, Math.round(m.similarity * 100)));
          const dotColor = markerColors[idx % markerColors.length];
          return (
            <motion.div
              key={m.id}
              initial={{ opacity: 0, scale: 0 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ delay: 0.14 + idx * 0.08, duration: 0.35 }}
              style={{ left: `${pct}%` }}
              title={`${m.name}: ${pct}%`}
              className="group absolute -top-1 -translate-x-1/2"
            >
              <div
                className={`h-5 w-5 rounded-full border-2 border-white shadow-md dark:border-slate-950 ${dotColor}`}
              />
              <div className="pointer-events-none absolute bottom-6 left-1/2 hidden -translate-x-1/2 rounded-lg bg-slate-950 px-2.5 py-1 text-[10px] font-semibold whitespace-nowrap text-white shadow-lg group-hover:block dark:bg-white dark:text-slate-950">
                {m.name} · {pct}%
              </div>
            </motion.div>
          );
        })}
      </div>
    </div>
  );
}

type AxisKind = 'demand' | 'headroom' | 'buildability';

function getAxisScoreMeta(
  val: number,
  kind: AxisKind,
  language: Language
): {
  levelLabel: string;
  textFill: string;
  dotFill: string;
} {
  if (val >= 7) {
    const levelLabel =
      kind === 'demand'
        ? language === 'fa'
          ? 'بالا'
          : 'High'
        : kind === 'headroom'
        ? language === 'fa'
          ? 'مناسب'
          : 'Open'
        : language === 'fa'
        ? 'ساده'
        : 'Simple';
    return {
      levelLabel,
      textFill: 'fill-emerald-700 dark:fill-emerald-400',
      dotFill: 'fill-emerald-500 dark:fill-emerald-400',
    };
  }
  if (val >= 4) {
    return {
      levelLabel: language === 'fa' ? 'متوسط' : 'Moderate',
      textFill: 'fill-amber-700 dark:fill-amber-400',
      dotFill: 'fill-amber-500 dark:fill-amber-400',
    };
  }
  const levelLabel =
    kind === 'demand'
      ? language === 'fa'
        ? 'ضعیف'
        : 'Low'
      : kind === 'headroom'
      ? language === 'fa'
        ? 'فشرده'
        : 'Crowded'
      : language === 'fa'
      ? 'پیچیده'
      : 'Complex';
  return {
    levelLabel,
    textFill: 'fill-rose-700 dark:fill-rose-400',
    dotFill: 'fill-rose-500 dark:fill-rose-400',
  };
}

/**
 * 2. Viability Tri-Axis Spider Radar with Dynamic Colored Vertex Levels
 */
export function ViabilityRadarChart({
  language,
  demand,
  saturation,
  complexity,
  embedded = false,
}: {
  language: Language;
  demand: number;
  saturation: number;
  complexity: number;
  embedded?: boolean;
}) {
  const t = UI_COPY[language];
  const [hoveredAxis, setHoveredAxis] = useState<number | null>(null);

  const demandScore = Math.max(1, Math.min(10, demand));
  const headroomScore = Math.max(1, Math.min(10, 11 - saturation));
  const buildabilityScore = Math.max(1, Math.min(10, 11 - complexity));

  const demandMeta = getAxisScoreMeta(demandScore, 'demand', language);
  const headroomMeta = getAxisScoreMeta(headroomScore, 'headroom', language);
  const buildabilityMeta = getAxisScoreMeta(
    buildabilityScore,
    'buildability',
    language
  );

  const axes = [
    {
      label: t.chartDemandAxis,
      value: demandScore,
      raw: `${demandScore}/10`,
      ...demandMeta,
    },
    {
      label: t.chartHeadroomAxis,
      value: headroomScore,
      raw: `${headroomScore}/10`,
      ...headroomMeta,
    },
    {
      label: t.chartBuildabilityAxis,
      value: buildabilityScore,
      raw: `${buildabilityScore}/10`,
      ...buildabilityMeta,
    },
  ];

  const cx = 170;
  const cy = 116;
  const maxR = 60;
  const angles = [-Math.PI / 2, Math.PI / 6, (5 * Math.PI) / 6];

  const getPoint = (angle: number, scale: number) => ({
    x: cx + Math.cos(angle) * maxR * scale,
    y: cy + Math.sin(angle) * maxR * scale,
  });

  const rings = [0.25, 0.5, 0.75, 1];
  const dataPoints = axes.map((a, i) => getPoint(angles[i], a.value / 10));
  const polygonPath =
    dataPoints
      .map(
        (p, idx) =>
          `${idx === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`
      )
      .join(' ') + ' Z';

  const svgContent = (
    <div>
      <div className="mb-1 flex items-center justify-between gap-2">
        <span className="text-xs font-bold text-slate-900 dark:text-slate-100">
          {t.chartViabilityShape}
        </span>
        {hoveredAxis !== null && (
          <Chip size="sm" color="accent" variant="soft">
            <Chip.Label className="font-mono tabular-nums">
              {axes[hoveredAxis].label}: {axes[hoveredAxis].levelLabel} (
              {axes[hoveredAxis].raw})
            </Chip.Label>
          </Chip>
        )}
      </div>

      <svg
        viewBox="0 0 340 232"
        className="mx-auto h-56 w-full max-w-[340px]"
        role="img"
        aria-label={t.chartViabilityShape}
      >
        <defs>
          <linearGradient
            id="radar-brainy-grad"
            x1="0%"
            y1="0%"
            x2="100%"
            y2="100%"
          >
            <stop offset="0%" stopColor="#2563eb" stopOpacity="0.42" />
            <stop offset="50%" stopColor="#38bdf8" stopOpacity="0.32" />
            <stop offset="100%" stopColor="#facc15" stopOpacity="0.40" />
          </linearGradient>
        </defs>

        {rings.map((ring) => {
          const pts = angles
            .map((a) => {
              const p = getPoint(a, ring);
              return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
            })
            .join(' ');
          return (
            <polygon
              key={ring}
              points={pts}
              fill="none"
              className="stroke-sky-200/90 dark:stroke-sky-500/20"
              strokeWidth="1"
            />
          );
        })}

        {angles.map((angle, i) => {
          const outer = getPoint(angle, 1);
          return (
            <line
              key={i}
              x1={cx}
              y1={cy}
              x2={outer.x}
              y2={outer.y}
              className="stroke-sky-200 dark:stroke-sky-500/25"
              strokeWidth="1"
              strokeDasharray="3 3"
            />
          );
        })}

        <motion.path
          d={polygonPath}
          initial={{ opacity: 0, scale: 0.35 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.75, ease: EASE_OUT_EXPO }}
          style={{ transformOrigin: `${cx}px ${cy}px` }}
          fill="url(#radar-brainy-grad)"
          className="stroke-blue-600 dark:stroke-sky-400"
          strokeWidth="2.4"
        />

        {dataPoints.map((pt, idx) => (
          <motion.circle
            key={idx}
            cx={pt.x}
            cy={pt.y}
            r={hoveredAxis === idx ? 6.5 : 5}
            initial={{ opacity: 0, scale: 0 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ delay: 0.25 + idx * 0.08, duration: 0.35 }}
            onMouseEnter={() => setHoveredAxis(idx)}
            onMouseLeave={() => setHoveredAxis(null)}
            className={`cursor-pointer stroke-white dark:stroke-slate-950 ${axes[idx].dotFill}`}
            strokeWidth="2"
          />
        ))}

        {/* Top Vertex: Market Demand */}
        <text
          x={cx}
          y={20}
          textAnchor="middle"
          className={`text-[11px] font-bold ${axes[0].textFill}`}
        >
          <tspan x={cx} dy="0">
            {axes[0].label}
          </tspan>
          <tspan x={cx} dy="14" className="text-[10px] font-semibold">
            {axes[0].levelLabel} ({axes[0].raw})
          </tspan>
        </text>

        {/* Bottom-Right Vertex: Competitive Space */}
        <text
          x={cx + 84}
          y={192}
          textAnchor="middle"
          className={`text-[11px] font-bold ${axes[1].textFill}`}
        >
          <tspan x={cx + 84} dy="0">
            {axes[1].label}
          </tspan>
          <tspan x={cx + 84} dy="14" className="text-[10px] font-semibold">
            {axes[1].levelLabel} ({axes[1].raw})
          </tspan>
        </text>

        {/* Bottom-Left Vertex: Buildability */}
        <text
          x={cx - 84}
          y={192}
          textAnchor="middle"
          className={`text-[11px] font-bold ${axes[2].textFill}`}
        >
          <tspan x={cx - 84} dy="0">
            {axes[2].label}
          </tspan>
          <tspan x={cx - 84} dy="14" className="text-[10px] font-semibold">
            {axes[2].levelLabel} ({axes[2].raw})
          </tspan>
        </text>
      </svg>
    </div>
  );

  if (embedded) {
    return svgContent;
  }

  return (
    <Card className="card-creative h-full border border-sky-200/85 bg-white dark:border-sky-500/25 dark:bg-slate-900">
      <Card.Content className="pt-4">{svgContent}</Card.Content>
    </Card>
  );
}

/**
 * 3. Competitor Landscape Suite: Vector Similarity Bars + Status Split Donut + Detail Inspector
 */
export function CompetitorLandscapeChart({
  language,
  companies,
}: {
  language: Language;
  companies: RetrievedCompany[];
}) {
  const t = UI_COPY[language];
  const [hoveredId, setHoveredId] = useState<string | null>(null);

  if (companies.length === 0) return null;

  const activeCompany =
    companies.find((c) => c.id === hoveredId) ?? companies[0];

  let activeCount = 0;
  let acquiredCount = 0;
  let shutdownCount = 0;
  for (const c of companies) {
    const s = c.status.toLowerCase();
    if (s.includes('shutdown')) shutdownCount++;
    else if (s.includes('acquired')) acquiredCount++;
    else activeCount++;
  }

  const total = Math.max(1, companies.length);
  const donutR = 32;
  const donutC = 2 * Math.PI * donutR;
  const segs = [
    {
      label: 'Active',
      count: activeCount,
      color: 'stroke-emerald-500 dark:stroke-emerald-400',
      dot: 'bg-emerald-500 dark:bg-emerald-400',
    },
    {
      label: 'Acquired',
      count: acquiredCount,
      color: 'stroke-amber-500 dark:stroke-amber-400',
      dot: 'bg-amber-500 dark:bg-amber-400',
    },
    {
      label: 'Shutdown',
      count: shutdownCount,
      color: 'stroke-rose-500 dark:stroke-rose-400',
      dot: 'bg-rose-500 dark:bg-rose-400',
    },
  ];

  let cumulativeOffset = 0;

  return (
    <div className="mt-5 grid grid-cols-1 gap-5 lg:grid-cols-12">
      <Card className="card-creative border border-cyan-200/80 bg-white lg:col-span-8 dark:border-cyan-500/25 dark:bg-slate-900">
        <Card.Header className="flex flex-row flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3 dark:border-slate-800">
          <Card.Title className="text-xs font-bold text-slate-950 dark:text-slate-50">
            {t.chartCompetitorSim}
          </Card.Title>
          <span className="font-mono text-[11px] font-medium text-cyan-700 tabular-nums dark:text-cyan-400">
            pgvector cosine similarity
          </span>
        </Card.Header>

        <Card.Content className="grid grid-cols-1 gap-5 pt-4 md:grid-cols-12">
          <div className="space-y-2.5 md:col-span-7">
            {companies.map((comp, idx) => {
              const pct = Math.round(comp.similarity * 1000) / 10;
              const lower = comp.status.toLowerCase();
              const barColor: 'danger' | 'warning' | 'accent' =
                lower.includes('shutdown')
                  ? 'danger'
                  : lower.includes('acquired')
                  ? 'warning'
                  : 'accent';
              const isSelected = activeCompany?.id === comp.id;

              const originLabel =
                comp.marketOrigin === 'iranian'
                  ? t.originIranian
                  : t.originGlobal;

              return (
                <div
                  key={comp.id}
                  onMouseEnter={() => setHoveredId(comp.id)}
                  className={`cursor-default rounded-xl px-3 py-2.5 transition-all ${
                    isSelected
                      ? 'bg-sky-50/90 ring-1 ring-sky-400 dark:bg-sky-950/50 dark:ring-sky-400/40'
                      : 'hover:bg-slate-50 dark:hover:bg-slate-800/50'
                  }`}
                >
                  <div className="flex items-baseline justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2 truncate">
                      <span className="font-bold text-slate-950 dark:text-slate-50">
                        {comp.name}
                      </span>
                      {comp.marketOrigin && (
                        <Chip
                          size="sm"
                          color={
                            comp.marketOrigin === 'iranian'
                              ? 'accent'
                              : 'default'
                          }
                          variant="soft"
                        >
                          <Chip.Label className="text-[10px]">
                            {originLabel}
                          </Chip.Label>
                        </Chip>
                      )}
                      <span className="text-[11px] text-slate-500 dark:text-slate-400">
                        {comp.status} · {comp.businessModel}
                      </span>
                    </div>
                    <span className="font-mono text-xs font-bold text-blue-700 tabular-nums dark:text-sky-400">
                      {pct.toFixed(1)}%
                    </span>
                  </div>
                  <ProgressBar
                    aria-label={comp.name}
                    value={Math.max(6, Math.min(100, pct))}
                    color={barColor}
                    size="sm"
                    className="mt-2"
                  >
                    <ProgressBar.Track>
                      <ProgressBar.Fill />
                    </ProgressBar.Track>
                  </ProgressBar>
                  {idx === -1 && null}
                </div>
              );
            })}
          </div>

          {activeCompany && (
            <div className="flex flex-col justify-between rounded-xl border border-sky-200/80 bg-slate-50/90 p-4 text-xs md:col-span-5 dark:border-sky-500/25 dark:bg-slate-950/80">
              <div>
                <div className="flex items-baseline justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-sm font-bold text-slate-950 dark:text-slate-50">
                      {activeCompany.name}
                    </span>
                    {activeCompany.marketOrigin && (
                      <Chip
                        size="sm"
                        color={
                          activeCompany.marketOrigin === 'iranian'
                            ? 'accent'
                            : 'default'
                        }
                        variant="soft"
                      >
                        <Chip.Label className="text-[10px]">
                          {activeCompany.marketOrigin === 'iranian'
                            ? t.originIranian
                            : t.originGlobal}
                        </Chip.Label>
                      </Chip>
                    )}
                  </div>
                  <Chip size="sm" color="accent" variant="soft">
                    <Chip.Label className="font-mono tabular-nums">
                      {(activeCompany.similarity * 100).toFixed(1)}%
                    </Chip.Label>
                  </Chip>
                </div>
                <p className="mt-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                  {activeCompany.status} · {activeCompany.fundingStage}
                  {activeCompany.estimatedRevenueArr
                    ? ` · ${activeCompany.estimatedRevenueArr}`
                    : ''}
                </p>
                <p className="mt-2.5 leading-relaxed text-slate-700 dark:text-slate-300">
                  {activeCompany.tagline}
                </p>
                {activeCompany.failureReason && (
                  <p className="mt-2.5 rounded-lg bg-rose-50/90 p-2.5 leading-relaxed text-rose-700 dark:bg-rose-950/50 dark:text-rose-300">
                    {activeCompany.failureReason}
                  </p>
                )}
              </div>
              {activeCompany.keywords.length > 0 && (
                <div className="mt-3 border-t border-slate-200 pt-2.5 font-mono text-[11px] leading-relaxed text-slate-500 dark:border-slate-800 dark:text-slate-400">
                  {activeCompany.keywords.slice(0, 6).join(' · ')}
                </div>
              )}
            </div>
          )}
        </Card.Content>
      </Card>

      <Card className="card-creative border border-emerald-200/80 bg-white lg:col-span-4 dark:border-emerald-500/25 dark:bg-slate-900">
        <Card.Header className="pb-1">
          <Card.Title className="text-xs font-bold text-slate-950 dark:text-slate-50">
            {t.chartStatusBreakdown}
          </Card.Title>
        </Card.Header>

        <Card.Content className="flex flex-1 flex-col justify-between">
          <div className="my-4 flex items-center justify-center">
            <div className="relative flex h-32 w-32 items-center justify-center">
              <svg viewBox="0 0 88 88" className="h-32 w-32 -rotate-90">
                <circle
                  cx="44"
                  cy="44"
                  r={donutR}
                  fill="none"
                  strokeWidth="10"
                  className="stroke-slate-100 dark:stroke-slate-800"
                />
                {segs.map((seg) => {
                  if (seg.count === 0) return null;
                  const arcLen = (seg.count / total) * donutC;
                  const dashArray = `${arcLen} ${donutC - arcLen}`;
                  const dashOffset = -cumulativeOffset;
                  cumulativeOffset += arcLen;
                  return (
                    <motion.circle
                      key={seg.label}
                      cx="44"
                      cy="44"
                      r={donutR}
                      fill="none"
                      strokeWidth="10"
                      className={seg.color}
                      strokeDasharray={dashArray}
                      strokeDashoffset={dashOffset}
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      transition={{ duration: 0.6 }}
                    />
                  );
                })}
              </svg>
              <div className="absolute text-center">
                <div className="font-mono text-xl font-bold text-slate-950 tabular-nums dark:text-slate-50">
                  {companies.length}
                </div>
                <div className="text-[10px] text-slate-500 dark:text-slate-400">
                  {language === 'fa' ? 'پروژه' : 'projects'}
                </div>
              </div>
            </div>
          </div>

          <div className="space-y-2 border-t border-slate-100 pt-3 text-xs dark:border-slate-800">
            {segs.map((seg) => (
              <div
                key={seg.label}
                className="flex items-center justify-between gap-2"
              >
                <span className="flex items-center gap-2 text-slate-700 dark:text-slate-300">
                  <span className={`h-2.5 w-2.5 rounded-xs ${seg.dot}`} />
                  <span>{seg.label}</span>
                </span>
                <span className="font-mono font-semibold text-slate-950 tabular-nums dark:text-slate-50">
                  {seg.count} ({Math.round((seg.count / total) * 100)}%)
                </span>
              </div>
            ))}
          </div>
        </Card.Content>
      </Card>
    </div>
  );
}

/**
 * 4. Pain Category Donut + Weighted Engagement Bars + Macro Trends Chart (Report Section 3)
 */
export function PainCategoryChart({
  language,
  sentiments,
  trends: rawTrends,
}: {
  language: Language;
  sentiments: RetrievedSentiment[];
  trends: RetrievedTrend[];
}) {
  const t = UI_COPY[language];
  const trends = rawTrends.filter(
    (tr) =>
      tr.nicheName !== 'Persian Telehealth, Clinic Booking & Digital Health'
  );

  const grouped = new Map<string, { count: number; engagement: number }>();
  for (const s of sentiments) {
    const key = s.painCategory || 'General Friction';
    const curr = grouped.get(key) ?? { count: 0, engagement: 0 };
    grouped.set(key, {
      count: curr.count + 1,
      engagement: curr.engagement + (s.engagementScore || 10),
    });
  }

  const categories = Array.from(grouped.entries())
    .map(([name, val]) => ({ name, ...val }))
    .sort((a, b) => b.engagement - a.engagement)
    .slice(0, 5);

  if (categories.length === 0 && trends.length === 0) return null;

  const totalEngagement = Math.max(
    1,
    categories.reduce((acc, c) => acc + c.engagement, 0)
  );
  const maxEngagement = Math.max(1, ...categories.map((c) => c.engagement));

  const palette = [
    { stroke: 'stroke-rose-500 dark:stroke-rose-400', bg: 'bg-rose-500 dark:bg-rose-400' },
    { stroke: 'stroke-blue-600 dark:stroke-sky-400', bg: 'bg-blue-600 dark:bg-sky-400' },
    { stroke: 'stroke-sky-500 dark:stroke-cyan-400', bg: 'bg-sky-500 dark:bg-cyan-400' },
    { stroke: 'stroke-amber-400 dark:stroke-amber-400', bg: 'bg-amber-400 dark:bg-amber-400' },
    { stroke: 'stroke-emerald-500 dark:stroke-emerald-400', bg: 'bg-emerald-500 dark:bg-emerald-400' },
  ];

  const donutR = 28;
  const donutC = 2 * Math.PI * donutR;
  let offset = 0;

  return (
    <div className="mt-6 grid grid-cols-1 gap-5 lg:grid-cols-2">
      {categories.length > 0 && (
        <Card className="card-creative border border-rose-200/80 bg-white dark:border-rose-500/25 dark:bg-slate-900">
          <Card.Header className="pb-1">
            <Card.Title className="text-xs font-bold text-slate-950 dark:text-slate-50">
              {t.chartPainBreakdown}
            </Card.Title>
          </Card.Header>

          <Card.Content className="flex flex-col gap-5 pt-3 sm:flex-row sm:items-center">
            <div className="relative flex h-28 w-28 shrink-0 items-center justify-center self-center">
              <svg viewBox="0 0 76 76" className="h-28 w-28 -rotate-90">
                <circle
                  cx="38"
                  cy="38"
                  r={donutR}
                  fill="none"
                  strokeWidth="9"
                  className="stroke-slate-100 dark:stroke-slate-800"
                />
                {categories.map((cat, idx) => {
                  const arc = (cat.engagement / totalEngagement) * donutC;
                  const segOffset = -offset;
                  offset += arc;
                  return (
                    <circle
                      key={cat.name}
                      cx="38"
                      cy="38"
                      r={donutR}
                      fill="none"
                      strokeWidth="9"
                      className={palette[idx % palette.length].stroke}
                      strokeDasharray={`${arc} ${donutC - arc}`}
                      strokeDashoffset={segOffset}
                    />
                  );
                })}
              </svg>
              <div className="absolute text-center">
                <div className="font-mono text-sm font-bold text-slate-950 tabular-nums dark:text-slate-50">
                  {sentiments.length}
                </div>
                <div className="text-[9px] text-slate-500">signals</div>
              </div>
            </div>

            <div className="flex-1 space-y-3">
              {categories.map((cat, idx) => {
                const ratio = cat.engagement / maxEngagement;
                const share = Math.round((cat.engagement / totalEngagement) * 100);
                return (
                  <div key={cat.name}>
                    <div className="flex items-baseline justify-between gap-2 text-xs">
                      <span className="flex items-center gap-1.5 truncate font-medium text-slate-800 dark:text-slate-200">
                        <span
                          className={`h-2 w-2 shrink-0 rounded-xs ${
                            palette[idx % palette.length].bg
                          }`}
                        />
                        <span className="truncate">{cat.name}</span>
                      </span>
                      <span className="font-mono text-[11px] text-slate-600 tabular-nums dark:text-slate-400">
                        {share}% ({cat.count})
                      </span>
                    </div>
                    <div className="mt-1 h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                      <motion.div
                        className={`h-full origin-left rounded-full ${
                          palette[idx % palette.length].bg
                        }`}
                        initial={{ scaleX: 0 }}
                        animate={{ scaleX: Math.max(0.06, ratio) }}
                        transition={{
                          duration: 0.65,
                          delay: idx * 0.06,
                          ease: EASE_OUT_EXPO,
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </Card.Content>
        </Card>
      )}

      {trends.length > 0 && (
        <Card className="card-creative border border-amber-200/80 bg-white dark:border-amber-500/25 dark:bg-slate-900">
          <Card.Header className="pb-1">
            <Card.Title className="text-xs font-bold text-slate-950 dark:text-slate-50">
              {t.macroTrends}
            </Card.Title>
          </Card.Header>
          <Card.Content className="space-y-4 pt-3">
            {trends.map((trend, idx) => {
              const maxGrowth = Math.max(
                10,
                ...trends.map((tr) => tr.yoyGrowthRate)
              );
              const maxSearch = Math.max(
                1000,
                ...trends.map((tr) => tr.monthlySearchVolume)
              );
              const growthRatio = trend.yoyGrowthRate / maxGrowth;
              const searchRatio = trend.monthlySearchVolume / maxSearch;
              return (
                <div
                  key={trend.id}
                  className="rounded-xl border border-slate-200/70 bg-slate-50 p-3.5 dark:border-slate-800 dark:bg-slate-950"
                >
                  <div className="flex flex-wrap items-baseline justify-between gap-2 text-xs">
                    <span className="font-bold text-slate-900 dark:text-slate-100">
                      {trend.nicheName}
                    </span>
                    <Chip size="sm" color="success" variant="soft">
                      <Chip.Label className="font-mono tabular-nums">
                        +{trend.yoyGrowthRate}% YoY · ${Math.round(trend.avgCacUsd)} CAC
                      </Chip.Label>
                    </Chip>
                  </div>
                  <div className="mt-2.5 grid grid-cols-2 gap-3">
                    <div>
                      <div className="flex justify-between text-[10px] text-slate-600 dark:text-slate-400">
                        <span>{t.yoyGrowth}</span>
                        <span className="font-mono tabular-nums">
                          +{trend.yoyGrowthRate}%
                        </span>
                      </div>
                      <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                        <motion.div
                          className="h-full origin-left rounded-full bg-emerald-500 dark:bg-emerald-400"
                          initial={{ scaleX: 0 }}
                          animate={{ scaleX: Math.max(0.08, growthRatio) }}
                          transition={{
                            duration: 0.7,
                            delay: idx * 0.08,
                            ease: EASE_OUT_EXPO,
                          }}
                        />
                      </div>
                    </div>
                    <div>
                      <div className="flex justify-between text-[10px] text-slate-600 dark:text-slate-400">
                        <span>{t.monthlySearches}</span>
                        <span className="font-mono tabular-nums">
                          {(trend.monthlySearchVolume / 1000).toFixed(0)}k
                        </span>
                      </div>
                      <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                        <motion.div
                          className="h-full origin-left rounded-full bg-blue-600 dark:bg-sky-400"
                          initial={{ scaleX: 0 }}
                          animate={{ scaleX: Math.max(0.08, searchRatio) }}
                          transition={{
                            duration: 0.7,
                            delay: 0.1 + idx * 0.08,
                            ease: EASE_OUT_EXPO,
                          }}
                        />
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </Card.Content>
        </Card>
      )}
    </div>
  );
}
