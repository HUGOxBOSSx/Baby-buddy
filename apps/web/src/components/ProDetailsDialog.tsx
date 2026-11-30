'use client';

import { useEffect, useId, useRef } from 'react';
import {
  PRO_BENEFIT_DETAILS_MX,
  PRO_PRICING_MXN,
  formatMxnPrice,
  type ProBenefitId,
} from '@baby-buddy/core';
import {
  BookOpenIcon,
  CloudCheckIcon,
  EyeOffIcon,
  SparklesIcon,
  TimerIcon,
  UsersIcon,
} from '@/components/Icons';
import { MascotAvatar } from '@/components/MascotAvatar';

function BenefitIcon({ id }: { readonly id: ProBenefitId }) {
  switch (id) {
    case 'family_sync':
      return <UsersIcon className="h-5 w-5" />;
    case 'shared_timers':
      return <TimerIcon className="h-5 w-5" />;
    case 'advanced_guides':
      return <BookOpenIcon className="h-5 w-5" />;
    case 'no_ads':
      return <EyeOffIcon className="h-5 w-5" />;
    case 'cloud_backup':
      return <CloudCheckIcon className="h-5 w-5" />;
  }
}

export function ProDetailsDialog({
  open,
  onClose,
  onUpgrade,
}: {
  readonly open: boolean;
  readonly onClose: () => void;
  readonly onUpgrade: () => void;
}) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
      onClose={() => {
        if (open) onClose();
      }}
      className="w-[calc(100%-1.5rem)] max-w-2xl rounded-3xl border border-border-interactive bg-bg-card p-0 text-ink-primary shadow-2xl"
    >
      <div className="max-h-[88vh] overflow-y-auto p-5 sm:p-6 space-y-5">
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <MascotAvatar variant="home" size="md" />
            <div className="min-w-0 space-y-1">
              <p className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-brand-text">
                <SparklesIcon className="h-4 w-4" />
                Baby Buddy MX Pro
              </p>
              <h2
                id={titleId}
                className="text-xl font-extrabold text-ink-primary sm:text-2xl"
              >
                Menos coordinación, más tranquilidad
              </h2>
              <p className="text-sm text-ink-secondary">
                Todo lo esencial sigue gratis. Pro suma herramientas para
                compartir el cuidado y tener más respaldo.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar detalles de Plan Pro"
            className="inline-flex min-h-12 min-w-12 shrink-0 items-center justify-center rounded-xl border border-border-interactive bg-bg-elevated px-3 text-sm font-bold text-ink-primary hover:bg-brand-surface"
          >
            ✕
          </button>
        </div>

        <section
          aria-label="Beneficios del Plan Pro"
          className="grid gap-3 sm:grid-cols-2"
        >
          {PRO_BENEFIT_DETAILS_MX.map((benefit) => (
            <article
              key={benefit.id}
              className="rounded-2xl border border-border-interactive bg-bg-elevated p-4 space-y-2.5"
            >
              <div className="flex items-start gap-3">
                <div className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-brand-primary bg-brand-surface text-brand-text">
                  <BenefitIcon id={benefit.id} />
                </div>
                <div className="min-w-0 space-y-0.5">
                  <h3 className="text-sm font-bold text-ink-primary">
                    {benefit.titleMx}
                  </h3>
                  <p className="text-xs leading-relaxed text-ink-secondary">
                    {benefit.summaryMx}
                  </p>
                </div>
              </div>
              <p className="rounded-xl border border-brand-primary bg-brand-surface px-3 py-2 text-xs font-semibold text-brand-text">
                {benefit.exampleMx}
              </p>
            </article>
          ))}
        </section>

        <section
          aria-label="Comparación entre Plan Gratuito y Plan Pro"
          className="grid gap-3 sm:grid-cols-2"
        >
          <div className="rounded-2xl border border-border-interactive bg-bg-elevated p-4 space-y-2">
            <p className="text-sm font-bold text-ink-primary">Plan Gratuito</p>
            <p className="text-xs text-ink-secondary">
              Registro diario, guías básicas, Ropa y Clima, Salud y Urgencias
              911, siempre sin costo.
            </p>
          </div>
          <div className="rounded-2xl border border-brand-primary bg-brand-surface p-4 space-y-2">
            <p className="text-sm font-bold text-brand-text">
              Plan Pro · desde{' '}
              {formatMxnPrice(PRO_PRICING_MXN.monthly.priceMxn)}/mes
            </p>
            <p className="text-xs text-ink-secondary">
              Familia conectada, cronómetros compartidos, guías avanzadas,
              respaldo en la nube y una experiencia sin anuncios.
            </p>
          </div>
        </section>

        <div className="rounded-2xl border border-brand-primary bg-bg-elevated p-4 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm font-bold text-ink-primary">
              Plan anual {formatMxnPrice(PRO_PRICING_MXN.annual.priceMxn)}
            </p>
            <span className="rounded-full bg-brand-primary px-2.5 py-1 text-[11px] font-bold text-brand-on">
              {PRO_PRICING_MXN.annual.badgeMx}
            </span>
          </div>
          <p className="text-xs text-ink-secondary">
            Equivale a{' '}
            {formatMxnPrice(PRO_PRICING_MXN.annual.equivalentMonthlyMxn)}
            /mes. La activación actual es una prueba beta local; no se realiza
            ningún cobro.
          </p>
        </div>

        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex min-h-12 items-center justify-center rounded-xl border border-border-interactive bg-bg-elevated px-4 py-2 text-sm font-semibold text-ink-primary hover:bg-bg-primary"
          >
            Seguir explorando
          </button>
          <button
            type="button"
            onClick={onUpgrade}
            className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-brand-primary px-5 py-2 text-sm font-bold text-brand-on hover:opacity-90"
          >
            <SparklesIcon className="h-4 w-4" />
            Ver planes y activar beta
          </button>
        </div>
      </div>
    </dialog>
  );
}
