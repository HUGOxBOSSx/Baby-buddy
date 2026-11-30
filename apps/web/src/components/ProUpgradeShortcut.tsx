'use client';

import Link from 'next/link';
import { SparklesIcon } from '@/components/Icons';
import { useAppState } from '@/components/ThemeProvider';

export function ProUpgradeShortcut() {
  const { isPro } = useAppState();

  return (
    <div className="flex justify-end">
      <Link
        href="/configuracion#plan-pro"
        aria-label={
          isPro
            ? 'Ver mi Plan Pro en Configuración'
            : 'Mejorar a Plan Pro en Configuración'
        }
        className={`inline-flex min-h-12 items-center gap-1.5 rounded-full border px-3.5 py-2 text-xs font-bold shadow-sm transition-colors ${
          isPro
            ? 'border-brand-primary bg-brand-surface text-brand-text hover:bg-bg-elevated'
            : 'border-brand-primary bg-brand-primary text-brand-on hover:opacity-90'
        }`}
      >
        <SparklesIcon className="h-4 w-4 shrink-0" />
        <span>{isPro ? 'Pro activo' : 'Upgrade a Pro'}</span>
      </Link>
    </div>
  );
}
