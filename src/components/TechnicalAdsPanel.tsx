import { Card, Chip, Separator } from '@heroui/react';
import { motion } from 'motion/react';
import { ArrowUpRight, Layers } from 'lucide-react';
import { UI_COPY } from '../lib/i18n.ts';
import type { Language, MatchedSponsor } from '../types/validation.ts';

interface TechnicalAdsPanelProps {
  language: Language;
  sponsors: MatchedSponsor[];
  onTrackClick: (sponsorId: string) => void;
}

const CARD_THEMES = [
  {
    border: 'border-sky-300/80 hover:border-blue-600/80 dark:border-sky-500/25 dark:hover:border-sky-400/70',
    tagColor: 'accent' as const,
  },
  {
    border: 'border-amber-300/80 hover:border-amber-500/80 dark:border-amber-500/25 dark:hover:border-amber-400/70',
    tagColor: 'warning' as const,
  },
  {
    border: 'border-rose-300/80 hover:border-rose-500/80 dark:border-rose-500/25 dark:hover:border-rose-400/70',
    tagColor: 'danger' as const,
  },
];

export function TechnicalAdsPanel({
  language,
  sponsors,
  onTrackClick,
}: TechnicalAdsPanelProps) {
  const t = UI_COPY[language];

  if (sponsors.length === 0) return null;

  return (
    <div className="no-print mt-7">
      <div className="flex flex-wrap items-baseline justify-between gap-2 pb-3">
        <div>
          <h4 className="flex items-center gap-2 text-sm font-bold text-slate-950 dark:text-slate-50">
            <Layers className="h-4 w-4 text-blue-600 dark:text-sky-400" />
            <span>{t.adsHeaderLabel}</span>
          </h4>
          <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
            {t.adsSubtext}
          </p>
        </div>
        <span className="font-mono text-[11px] font-semibold text-blue-700 dark:text-sky-400">
          {t.stackToolPick}
        </span>
      </div>

      <div className="mt-2 grid grid-cols-1 gap-4 md:grid-cols-3">
        {sponsors.map((sp, idx) => {
          const headline = language === 'fa' ? sp.headlineFa : sp.headline;
          const description =
            language === 'fa' ? sp.descriptionFa : sp.description;
          const offer = language === 'fa' ? sp.offerBadgeFa : sp.offerBadge;
          const theme = CARD_THEMES[idx % CARD_THEMES.length];

          return (
            <motion.a
              key={sp.id}
              href={sp.destinationUrl}
              target="_blank"
              rel="noopener noreferrer sponsored"
              onClick={() => onTrackClick(sp.id)}
              initial={{ opacity: 0, y: 10 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.15 }}
              whileHover={{ y: -3 }}
              transition={{
                duration: 0.28,
                delay: idx * 0.05,
                ease: [0.16, 1, 0.3, 1],
              }}
              className="group block h-full"
            >
              <Card
                className={`card-creative flex h-full flex-col justify-between border bg-white p-4 transition-all dark:bg-slate-900 ${theme.border}`}
              >
                <Card.Content className="flex flex-1 flex-col justify-between p-0">
                  <div>
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-bold text-slate-950 dark:text-slate-50">
                        {sp.sponsorName}
                      </span>
                      <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-slate-500 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-blue-700 dark:text-slate-400 dark:group-hover:text-sky-400" />
                    </div>

                    {sp.matchedCapabilities.length > 0 && (
                      <div className="mt-2">
                        <Chip size="sm" color={theme.tagColor} variant="soft">
                          <Chip.Label className="max-w-[220px] truncate font-mono text-[10px]">
                            {t.matchedFor} {sp.matchedCapabilities.join(' · ')}
                          </Chip.Label>
                        </Chip>
                      </div>
                    )}

                    <p className="mt-2.5 text-sm font-bold leading-snug text-slate-950 dark:text-slate-50">
                      {headline}
                    </p>
                    <p className="mt-1.5 text-xs leading-relaxed text-slate-700 dark:text-slate-300">
                      {description}
                    </p>
                  </div>

                  <div>
                    <Separator className="my-3" />
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="truncate font-medium text-slate-800 dark:text-slate-200">
                        {offer}
                      </span>
                      <span className="shrink-0 font-bold text-blue-700 transition-colors group-hover:text-blue-800 dark:text-sky-400 dark:group-hover:text-sky-300">
                        {t.visitSponsor}
                      </span>
                    </div>
                  </div>
                </Card.Content>
              </Card>
            </motion.a>
          );
        })}
      </div>
    </div>
  );
}
