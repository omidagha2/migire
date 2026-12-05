import { useState } from 'react';
import {
  Alert,
  Button,
  Card,
  Chip,
  Modal,
  Separator,
  Tabs,
} from '@heroui/react';
import { Check, Lock, Sparkles } from 'lucide-react';
import { UI_COPY } from '../lib/i18n.ts';
import type {
  Language,
  SubscriptionPlan,
  SubscriptionTier,
} from '../types/validation.ts';

interface SubscriptionModalProps {
  open: boolean;
  onClose: () => void;
  language: Language;
  currentTier: SubscriptionTier;
  currentPlan: SubscriptionPlan;
  onUpdateSubscription: (
    tier: SubscriptionTier,
    plan?: SubscriptionPlan
  ) => Promise<void>;
}

export function SubscriptionModal({
  open,
  onClose,
  language,
  currentTier,
  currentPlan,
  onUpdateSubscription,
}: SubscriptionModalProps) {
  const t = UI_COPY[language];
  const [billingCycle, setBillingCycle] = useState<'monthly' | 'annual'>(
    currentPlan === 'annual' ? 'annual' : 'monthly'
  );
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const proPrice = billingCycle === 'annual' ? 23 : 29;

  const handleSelect = async (tier: SubscriptionTier) => {
    setSubmitting(true);
    setError(null);
    try {
      await onUpdateSubscription(tier, tier === 'pro' ? billingCycle : null);
      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to update subscription'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal.Root
      isOpen={open}
      onOpenChange={(isOpen) => {
        if (!isOpen) onClose();
      }}
    >
      <Modal.Backdrop variant="blur" isDismissable>
        <Modal.Container size="lg" placement="center" scroll="inside">
          <Modal.Dialog className="border border-sky-200/80 bg-white dark:border-sky-500/30 dark:bg-slate-900">
            <Modal.CloseTrigger />
            <Modal.Header className="border-b border-slate-200/80 pb-4 dark:border-slate-800">
              <Modal.Icon className="bg-blue-600/15 text-blue-700 dark:bg-sky-500/20 dark:text-sky-300">
                <Sparkles className="h-5 w-5" />
              </Modal.Icon>
              <Modal.Heading className="text-xl font-bold text-slate-950 dark:text-slate-50">
                {t.modalTitle}
              </Modal.Heading>
              <p className="mt-1 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                {t.modalSubtitle}
              </p>
            </Modal.Header>

            <Modal.Body className="space-y-5 py-5">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <Tabs
                  selectedKey={billingCycle}
                  onSelectionChange={(key) =>
                    setBillingCycle(key === 'annual' ? 'annual' : 'monthly')
                  }
                  variant="secondary"
                >
                  <Tabs.ListContainer>
                    <Tabs.List>
                      <Tabs.Tab id="monthly">
                        {t.billingMonthly}
                        <Tabs.Indicator />
                      </Tabs.Tab>
                      <Tabs.Tab id="annual">
                        {t.billingAnnual}
                        <Tabs.Indicator />
                      </Tabs.Tab>
                    </Tabs.List>
                  </Tabs.ListContainer>
                </Tabs>

                <Chip
                  size="sm"
                  color={currentTier === 'pro' ? 'success' : 'default'}
                  variant="soft"
                >
                  <Chip.Label>
                    {currentTier === 'pro' ? t.planPro : t.planFree}
                  </Chip.Label>
                </Chip>
              </div>

              {error && (
                <Alert status="danger">
                  <Alert.Indicator />
                  <Alert.Content>
                    <Alert.Description>{error}</Alert.Description>
                  </Alert.Content>
                </Alert>
              )}

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                {/* Free Tier Card */}
                <Card
                  variant="secondary"
                  className="flex flex-col justify-between border border-slate-200 dark:border-slate-800"
                >
                  <Card.Header className="flex flex-row items-baseline justify-between gap-2">
                    <Card.Title className="text-base font-bold">
                      {t.freePlanName}
                    </Card.Title>
                    <span className="font-mono text-xl font-bold text-slate-900 tabular-nums dark:text-slate-100">
                      $0
                    </span>
                  </Card.Header>
                  <Card.Content>
                    <ul className="space-y-2.5 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                      {t.freeFeatures.map((feat, idx) => (
                        <li key={idx} className="flex items-start gap-2">
                          <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-cyan-600 dark:text-cyan-400" />
                          <span>{feat}</span>
                        </li>
                      ))}
                    </ul>
                  </Card.Content>
                  <Card.Footer className="pt-4">
                    <Button
                      fullWidth
                      variant="outline"
                      isDisabled={submitting || currentTier === 'free'}
                      onPress={() => handleSelect('free')}
                    >
                      {currentTier === 'free'
                        ? t.currentPlan
                        : submitting
                        ? t.updatingPlan
                        : t.switchToFree}
                    </Button>
                  </Card.Footer>
                </Card>

                {/* Pro Tier Card */}
                <Card className="flex flex-col justify-between border-2 border-blue-600/80 bg-white dark:border-sky-400/70 dark:bg-slate-950">
                  <Card.Header className="flex flex-row items-baseline justify-between gap-2">
                    <Card.Title className="flex items-center gap-1.5 text-base font-bold text-slate-950 dark:text-slate-50">
                      <Lock className="h-4 w-4 text-blue-600 dark:text-sky-400" />
                      <span>{t.proPlanName}</span>
                    </Card.Title>
                    <div className="font-mono text-xl font-bold text-blue-700 tabular-nums dark:text-sky-400">
                      ${proPrice}
                      <span className="ms-1 font-sans text-xs font-normal text-slate-500 dark:text-slate-400">
                        {t.perMonth}
                      </span>
                    </div>
                  </Card.Header>
                  <Card.Content>
                    <ul className="space-y-2.5 text-xs leading-relaxed text-slate-700 dark:text-slate-200">
                      {t.proFeatures.map((feat, idx) => (
                        <li key={idx} className="flex items-start gap-2">
                          <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                          <span>{feat}</span>
                        </li>
                      ))}
                    </ul>
                  </Card.Content>
                  <Card.Footer className="pt-4">
                    <Button
                      fullWidth
                      variant="primary"
                      isDisabled={
                        submitting ||
                        (currentTier === 'pro' && currentPlan === billingCycle)
                      }
                      onPress={() => handleSelect('pro')}
                      className="bg-blue-600 font-semibold text-white hover:bg-blue-700"
                    >
                      {currentTier === 'pro' && currentPlan === billingCycle
                        ? t.currentPlan
                        : submitting
                        ? t.updatingPlan
                        : t.activatePro}
                    </Button>
                  </Card.Footer>
                </Card>
              </div>

              <Separator />
              <p className="text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                {t.billingNote}
              </p>
            </Modal.Body>
          </Modal.Dialog>
        </Modal.Container>
      </Modal.Backdrop>
    </Modal.Root>
  );
}
