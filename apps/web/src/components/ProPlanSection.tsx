'use client';

import { useState } from 'react';
import {
  PRO_PRICING_MXN,
  formatMxnPrice,
} from '@baby-buddy/core';
import { SparklesIcon } from '@/components/Icons';
import { ProDetailsDialog } from '@/components/ProDetailsDialog';
import { useAppState } from '@/components/ThemeProvider';

export function ProPlanSection() {
  const { entitlement, isPro, openPaywall, revertToFreePlan } = useAppState();
  const [detailsOpen, setDetailsOpen] = useState(false);

  const planLabel = isPro
    ? entitlement.source === 'admin_code'
      ? 'Plan Pro (Invitado)'
      : 'Plan Pro (beta)'
    : 'Plan Gratuito';

  return (
    <>
      <section
        id="plan-pro"
        aria-labelledby="plan-pro-title"
        className="scroll-mt-24 rounded-2xl border border-border-subtle bg-bg-card p-5 space-y-4 shadow-sm"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 space-y-1">
            <h2
              id="plan-pro-title"
              className="flex items-center gap-2 text-base font-bold text-ink-primary"
            >
              <SparklesIcon className="h-5 w-5 text-brand-text" />
              Tu plan actual
            </h2>
            <p className="text-xs text-ink-secondary">
              {isPro
                ? 'Tienes acceso a las mejoras de Pro en modo de prueba beta.'
                : 'Lo esencial siempre es gratis. Pro agrega tranquilidad para toda la familia.'}
            </p>
          </div>
          <span
            className={`rounded-full border px-3 py-1 text-[11px] font-bold ${
              isPro
                ? 'border-brand-primary bg-brand-primary text-brand-on'
                : 'border-border-interactive bg-bg-elevated text-ink-secondary'
            }`}
          >
            {planLabel}
          </span>
        </div>

        <div className="grid gap-2 sm:grid-cols-2">
          <div className="rounded-xl border border-border-interactive bg-bg-elevated p-3">
            <p className="text-[11px] font-bold uppercase text-ink-secondary">
              Plan Pro mensual
            </p>
            <p className="text-lg font-extrabold text-brand-text">
              {formatMxnPrice(PRO_PRICING_MXN.monthly.priceMxn)}
              <span className="text-xs font-semibold text-ink-secondary"> /mes</span>
            </p>
          </div>
          <div className="rounded-xl border border-brand-primary bg-brand-surface p-3">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[11px] font-bold uppercase text-brand-text">
                Plan Pro anual
              </p>
              <span className="rounded-full bg-brand-primary px-2 py-0.5 text-[10px] font-bold text-brand-on">
                {PRO_PRICING_MXN.annual.badgeMx}
              </span>
            </div>
            <p className="text-lg font-extrabold text-brand-text">
              {formatMxnPrice(PRO_PRICING_MXN.annual.priceMxn)}
              <span className="text-xs font-semibold text-ink-secondary">
                {' '}
                /año · {formatMxnPrice(PRO_PRICING_MXN.annual.equivalentMonthlyMxn)}
                /mes
              </span>
            </p>
          </div>
        </div>

        <div className="flex flex-col gap-2 sm:flex-row">
          {isPro ? (
            <button
              type="button"
              onClick={revertToFreePlan}
              className="inline-flex min-h-12 flex-1 items-center justify-center rounded-xl border border-border-interactive bg-bg-elevated px-4 py-2 text-xs font-semibold text-ink-secondary hover:bg-bg-primary"
            >
              Cambiar a Plan Gratuito (prueba)
            </button>
          ) : (
            <button
              type="button"
              onClick={() =>
                openPaywall(
                  'Desbloquea Familia en tiempo real, guías avanzadas y quita anuncios.',
                )
              }
              className="inline-flex min-h-12 flex-1 items-center justify-center gap-2 rounded-xl bg-brand-primary px-4 py-2 text-xs font-bold text-brand-on hover:opacity-90"
            >
              <SparklesIcon className="h-4 w-4" />
              Mejorar a Plan Pro ·{' '}
              {formatMxnPrice(PRO_PRICING_MXN.monthly.priceMxn)}/mes
            </button>
          )}
          <button
            type="button"
            onClick={() => setDetailsOpen(true)}
            className="inline-flex min-h-12 items-center justify-center rounded-xl border border-brand-primary bg-brand-surface px-4 py-2 text-xs font-bold text-brand-text hover:bg-bg-elevated"
          >
            Saber más
          </button>
        </div>

        <p className="rounded-xl border border-border-interactive bg-bg-elevated px-3 py-2 text-[11px] leading-4 text-ink-secondary">
          La activación actual es una prueba beta local, sin cobro. Registro
          diario, ¿Es normal?, Ropa y Clima, Salud y Urgencias 911 permanecen
          siempre gratis.
        </p>
      </section>

      <ProDetailsDialog
        open={detailsOpen}
        onClose={() => setDetailsOpen(false)}
        onUpgrade={() => {
          setDetailsOpen(false);
          openPaywall(
            'Elige el plan que prefieras y activa todas las mejoras de Pro.',
          );
        }}
      />
    </>
  );
}
