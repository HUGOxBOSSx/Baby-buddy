'use client';

import { useEffect, useId, useRef, useState } from 'react';
import {
  PRO_BENEFITS_MX,
  PRO_PRICING_MXN,
  formatMxnPrice,
  type BillingCycle,
} from '@baby-buddy/core';
import { SparklesIcon } from '@/components/Icons';
import { MascotAvatar } from '@/components/MascotAvatar';
import { useAppState } from '@/components/ThemeProvider';

export function ProPaywallModal() {
  const {
    paywallVisible,
    paywallContextMx,
    closePaywall,
    activateProPreview,
    redeemAdminProCode,
  } = useAppState();
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const titleId = useId();
  const [selectedCycle, setSelectedCycle] = useState<BillingCycle>('annual');
  const [showAdminCode, setShowAdminCode] = useState(false);
  const [adminCodeInput, setAdminCodeInput] = useState('');
  const [adminFeedback, setAdminFeedback] = useState<{
    readonly ok: boolean;
    readonly text: string;
  } | null>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (paywallVisible && !dialog.open) {
      dialog.showModal();
    } else if (!paywallVisible && dialog.open) {
      dialog.close();
    }
  }, [paywallVisible]);

  const options = [PRO_PRICING_MXN.annual, PRO_PRICING_MXN.monthly] as const;

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      onClose={() => {
        if (paywallVisible) closePaywall();
      }}
      className="w-[calc(100%-1.5rem)] max-w-lg rounded-3xl border border-border-interactive bg-bg-card p-0 text-ink-primary shadow-2xl"
    >
      <div className="max-h-[90vh] overflow-y-auto p-5 space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <MascotAvatar variant="home" size="sm" />
            <div className="min-w-0">
              <h2 id={titleId} className="text-lg font-extrabold text-ink-primary">
                Baby Buddy MX Pro
              </h2>
              <p className="text-xs text-ink-secondary">
                {paywallContextMx ??
                  'Todo para acompañar a tu bebé en familia y sin anuncios.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={closePaywall}
            aria-label="Cerrar ventana de Plan Pro"
            className="inline-flex min-h-12 min-w-12 shrink-0 items-center justify-center rounded-xl border border-border-interactive bg-bg-elevated px-3 text-sm font-bold text-ink-primary hover:bg-brand-surface"
          >
            ✕
          </button>
        </div>

        <div
          role="radiogroup"
          aria-label="Ciclo de facturación del Plan Pro"
          className="space-y-2"
        >
          {options.map((option) => {
            const selected = selectedCycle === option.cycle;
            return (
              <button
                key={option.cycle}
                type="button"
                role="radio"
                aria-checked={selected}
                onClick={() => setSelectedCycle(option.cycle)}
                className={`flex min-h-12 w-full items-center justify-between gap-3 rounded-2xl border p-3.5 text-left ${
                  selected
                    ? 'border-brand-primary bg-brand-surface'
                    : 'border-border-interactive bg-bg-elevated'
                }`}
              >
                <span className="min-w-0 flex-1 space-y-0.5">
                  <span className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-bold text-ink-primary">
                      Plan {option.labelMx}
                    </span>
                    {option.badgeMx ? (
                      <span className="rounded-full bg-brand-primary px-2 py-0.5 text-[10px] font-bold text-brand-on">
                        {option.badgeMx}
                      </span>
                    ) : null}
                  </span>
                  <span className="block text-xs text-ink-secondary">
                    {option.cycle === 'annual'
                      ? `Equivalente a ${formatMxnPrice(option.equivalentMonthlyMxn)}/mes`
                      : 'Cancela cuando quieras'}
                  </span>
                </span>
                <span className="shrink-0 text-right">
                  <span className="block text-base font-extrabold text-brand-text">
                    {formatMxnPrice(option.priceMxn)}
                  </span>
                  <span className="block text-[10px] text-ink-muted">
                    {option.cycle === 'annual' ? 'al año' : 'al mes'}
                  </span>
                </span>
              </button>
            );
          })}
        </div>

        <div className="rounded-2xl border border-border-interactive bg-bg-elevated p-3.5 space-y-2">
          <p className="flex items-center gap-1.5 text-xs font-bold uppercase text-brand-text">
            <SparklesIcon className="h-4 w-4" />
            Incluye en Plan Pro
          </p>
          {PRO_BENEFITS_MX.map((benefit) => (
            <p key={benefit} className="flex items-start gap-2 text-xs leading-5 text-ink-primary">
              <span aria-hidden="true" className="font-bold text-brand-text">
                ✓
              </span>
              <span>{benefit}</span>
            </p>
          ))}
        </div>

        <div className="rounded-xl border border-border-interactive bg-bg-primary px-3 py-2.5">
          <p className="text-[11px] leading-4 text-ink-secondary">
            Siempre gratis: Registro diario, ¿Es normal?, Ropa y Clima, Salud y
            Urgencias 911. La activación actual es una prueba beta local; no se
            realiza ningún cobro.
          </p>
        </div>

        <div className="space-y-2">
          <button
            type="button"
            onClick={() => {
              setShowAdminCode((previous) => !previous);
              setAdminFeedback(null);
            }}
            className="mx-auto block min-h-10 px-2 text-xs font-semibold text-brand-text underline"
          >
            {showAdminCode
              ? 'Ocultar código de invitado / admin'
              : '¿Tienes un código de invitado / admin?'}
          </button>
          {showAdminCode ? (
            <div className="space-y-2">
              <div className="flex flex-wrap gap-2">
                <input
                  type="text"
                  value={adminCodeInput}
                  onChange={(event) => setAdminCodeInput(event.target.value)}
                  placeholder="Ej. BBMX-FAMILIA-PRO"
                  autoCapitalize="characters"
                  autoCorrect="off"
                  aria-label="Código de invitado o administrador"
                  className="min-h-12 min-w-[180px] flex-1 rounded-xl border border-border-interactive bg-bg-elevated px-3 py-2 text-xs uppercase text-ink-primary"
                />
                <button
                  type="button"
                  onClick={() => {
                    const result = redeemAdminProCode(adminCodeInput);
                    setAdminFeedback({ ok: result.ok, text: result.messageMx });
                    if (result.ok) {
                      setAdminCodeInput('');
                      setShowAdminCode(false);
                    }
                  }}
                  className="inline-flex min-h-12 items-center justify-center rounded-xl bg-brand-primary px-4 py-2 text-xs font-bold text-brand-on"
                >
                  Canjear
                </button>
              </div>
              {adminFeedback ? (
                <p
                  role="status"
                  className={`text-xs font-semibold ${
                    adminFeedback.ok ? 'text-brand-text' : 'text-alert-text'
                  }`}
                >
                  {adminFeedback.text}
                </p>
              ) : null}
            </div>
          ) : null}
        </div>

        <div className="space-y-2 pt-1">
          <button
            type="button"
            onClick={() => activateProPreview(selectedCycle)}
            className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl bg-brand-primary px-4 py-3 text-sm font-extrabold text-brand-on hover:opacity-90"
          >
            <SparklesIcon className="h-4 w-4" />
            Activar Plan Pro ·{' '}
            {formatMxnPrice(PRO_PRICING_MXN[selectedCycle].priceMxn)} (prueba beta)
          </button>
          <button
            type="button"
            onClick={closePaywall}
            className="inline-flex min-h-12 w-full items-center justify-center rounded-2xl border border-border-interactive bg-bg-elevated px-4 py-2.5 text-xs font-bold text-ink-secondary hover:bg-bg-primary"
          >
            Seguir con plan gratuito
          </button>
        </div>
      </div>
    </dialog>
  );
}
