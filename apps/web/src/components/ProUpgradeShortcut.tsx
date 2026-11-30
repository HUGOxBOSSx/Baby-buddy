'use client';

import Link from 'next/link';
import { SparklesIcon } from '@/components/Icons';
import { useAppState } from '@/components/ThemeProvider';

export function ProUpgradeShortcut() {
  const { isPro } = useAppState();

  return (
    <Link
      href="/configuracion#plan-pro"
      aria-label={
        isPro
          ? 'Ver mi Plan Pro en Configuración'
          : 'Mejorar a Plan Pro en Configuración'
      }
      className={`inline-flex min-h-8 shrink-0 items-center gap-1 self-start rounded-full border px-2.5 py-1 text-[11px] font-bold leading-4 shadow-sm transition-colors ${
        isPro
          ? 'border-brand-primary bg-brand-surface text-brand-text hover:bg-bg-elevated'
          : 'border-brand-primary bg-brand-primary text-brand-on hover:opacity-90'
      }`}
    >
      <SparklesIcon className="h-3.5 w-3.5 shrink-0" />
      <span>{isPro ? 'Pro' : 'Upgrade'}</span>
    </Link>
  );
}
