/**
 * Deterministic monetization and ethical ad-window policy for Baby Buddy MX.
 * Enforces always-free safety surfaces (including 911), Pro tier gating,
 * and fixed local quiet hours (22:00-06:00 h) for free-tier banner ads.
 */

export type PlanTier = 'free' | 'pro';

export type AppSurface =
  | 'daily_log'
  | 'guides_basic'
  | 'guides_advanced'
  | 'clothing'
  | 'health_journal'
  | 'emergency_911'
  | 'family_cloud_sync'
  | 'child_screen';

export interface AdBannerPolicyInput {
  readonly plan: PlanTier;
  readonly surface: AppSurface;
  readonly localHour: number;
}

export const AD_QUIET_HOURS_LOCAL = {
  startHour: 22,
  endHour: 6,
} as const;

export const ALWAYS_FREE_SURFACES: readonly AppSurface[] = [
  'daily_log',
  'guides_basic',
  'clothing',
  'health_journal',
  'emergency_911',
] as const;

export const PRO_ONLY_SURFACES: readonly AppSurface[] = [
  'guides_advanced',
  'family_cloud_sync',
] as const;

/**
 * Returns true when the given local hour (0-23) falls inside the fixed
 * quiet window (22:00 inclusive through 05:59, i.e., before 06:00).
 * Non-finite values fail safe to true so ads are suppressed.
 */
export function isWithinAdQuietHours(localHour: number): boolean {
  if (!Number.isFinite(localHour)) {
    return true;
  }
  const normalizedHour = Math.floor(((localHour % 24) + 24) % 24);
  return (
    normalizedHour >= AD_QUIET_HOURS_LOCAL.startHour ||
    normalizedHour < AD_QUIET_HOURS_LOCAL.endHour
  );
}

/**
 * Determines whether a discreet free-tier banner ad may be shown.
 * Never allows ads on Pro, on 911/triage, on child-facing screens,
 * or during fixed local quiet hours (22:00-06:00 h).
 */
export function isAdBannerAllowed(input: AdBannerPolicyInput): boolean {
  if (input.plan === 'pro') {
    return false;
  }
  if (input.surface === 'emergency_911' || input.surface === 'child_screen') {
    return false;
  }
  return !isWithinAdQuietHours(input.localHour);
}

/**
 * Determines whether a user on the given plan can access a product surface.
 * Always-free surfaces (especially emergency_911) are never restricted.
 */
export function canAccessSurface(plan: PlanTier, surface: AppSurface): boolean {
  if (ALWAYS_FREE_SURFACES.includes(surface)) {
    return true;
  }
  if (plan === 'pro') {
    return true;
  }
  return !PRO_ONLY_SURFACES.includes(surface);
}

export type BillingCycle = 'monthly' | 'annual';

export type EntitlementSource =
  | 'default_free'
  | 'beta_preview'
  | 'admin_code'
  | 'google_play'
  | 'household_pro';

export interface ProPlanOption {
  readonly cycle: BillingCycle;
  readonly productId: string;
  readonly priceMxn: number;
  readonly equivalentMonthlyMxn: number;
  readonly savingsPercent: number;
  readonly labelMx: string;
  readonly badgeMx?: string;
}

export const PRO_PRICING_MXN: Readonly<Record<BillingCycle, ProPlanOption>> = {
  monthly: {
    cycle: 'monthly',
    productId: 'bbmx_pro_monthly',
    priceMxn: 49,
    equivalentMonthlyMxn: 49,
    savingsPercent: 0,
    labelMx: 'Mensual',
  },
  annual: {
    cycle: 'annual',
    productId: 'bbmx_pro_annual',
    priceMxn: 388,
    equivalentMonthlyMxn: 32,
    savingsPercent: 34,
    labelMx: 'Anual',
    badgeMx: 'Ahorra 34%',
  },
};

export type ProBenefitId =
  | 'family_sync'
  | 'shared_timers'
  | 'advanced_guides'
  | 'no_ads'
  | 'cloud_backup';

export interface ProBenefitDetailMx {
  readonly id: ProBenefitId;
  readonly titleMx: string;
  readonly summaryMx: string;
  readonly exampleMx: string;
}

export const PRO_BENEFIT_DETAILS_MX: readonly ProBenefitDetailMx[] = [
  {
    id: 'family_sync',
    titleMx: 'Familia conectada en tiempo real',
    summaryMx: 'Familia en tiempo real entre mamá, papá y cuidadores.',
    exampleMx:
      'Mamá inicia una toma → Papá ve el cronómetro y el registro al instante.',
  },
  {
    id: 'shared_timers',
    titleMx: 'Cronómetros y alertas compartidas',
    summaryMx:
      'Cronómetros compartidos y alertas aunque la app esté cerrada.',
    exampleMx:
      'Una siesta activa en un dispositivo aparece también en los demás.',
  },
  {
    id: 'advanced_guides',
    titleMx: 'Guías avanzadas, paso a paso',
    summaryMx: 'Guías avanzadas paso a paso por etapa y rutinas prácticas.',
    exampleMx:
      'De una respuesta breve a pasos claros, ejemplos y rutinas por edad.',
  },
  {
    id: 'no_ads',
    titleMx: 'Experiencia sin anuncios',
    summaryMx: 'Sin anuncios en ningún horario ni pantalla.',
    exampleMx:
      'Más espacio para lo importante: tu bebé, tus registros y tu familia.',
  },
  {
    id: 'cloud_backup',
    titleMx: 'Respaldo seguro en la nube',
    summaryMx: 'Respaldo automático seguro en la nube.',
    exampleMx:
      'Tus perfiles y registros protegidos para recuperarlos cuando los necesites.',
  },
] as const;

export const PRO_BENEFITS_MX: readonly string[] =
  PRO_BENEFIT_DETAILS_MX.map((benefit) => benefit.summaryMx);

export interface EntitlementState {
  readonly plan: PlanTier;
  readonly billingCycle: BillingCycle | null;
  readonly source: EntitlementSource;
  readonly updatedAtIso: string;
}

export function createDefaultEntitlement(
  nowIso: string = new Date(0).toISOString(),
): EntitlementState {
  return {
    plan: 'free',
    billingCycle: null,
    source: 'default_free',
    updatedAtIso: nowIso,
  };
}

export function parseEntitlement(raw: string | null): EntitlementState {
  if (!raw) return createDefaultEntitlement();
  try {
    const obj = JSON.parse(raw) as Record<string, unknown> | null;
    if (!obj || typeof obj !== 'object') return createDefaultEntitlement();
    const plan: PlanTier = obj.plan === 'pro' ? 'pro' : 'free';
    const billingCycle: BillingCycle | null =
      obj.billingCycle === 'monthly' || obj.billingCycle === 'annual'
        ? obj.billingCycle
        : null;
    const source: EntitlementSource =
      obj.source === 'beta_preview' ||
      obj.source === 'admin_code' ||
      obj.source === 'google_play' ||
      obj.source === 'household_pro' ||
      obj.source === 'default_free'
        ? obj.source
        : plan === 'pro'
          ? 'beta_preview'
          : 'default_free';
    const updatedAtIso =
      typeof obj.updatedAtIso === 'string' && obj.updatedAtIso.trim()
        ? obj.updatedAtIso
        : new Date(0).toISOString();
    return {
      plan,
      billingCycle: plan === 'pro' ? (billingCycle ?? 'annual') : null,
      source,
      updatedAtIso,
    };
  } catch {
    return createDefaultEntitlement();
  }
}

export function formatMxnPrice(amount: number): string {
  if (!Number.isFinite(amount) || amount < 0) {
    return '$0 MXN';
  }
  return `$${Math.round(amount)} MXN`;
}

export function normalizeProCode(raw: string): string {
  return raw.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
}

function fnv1aHash32(input: string, seed: number): number {
  let hash = seed >>> 0;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619) >>> 0;
  }
  return hash;
}

const ADMIN_PRO_HASH_A = 4168821370;
const ADMIN_PRO_HASH_B = 312940869;

/**
 * Verifies an admin/guest invitation code to unlock Pro without billing.
 * Checks the normalized code against non-plaintext hashes or an optional
 * runtime override configured via environment variables.
 */
export function verifyAdminProCode(
  rawInput: string,
  extraCode?: string | null,
): boolean {
  const normalized = normalizeProCode(rawInput);
  if (!normalized) return false;

  if (
    fnv1aHash32(normalized, 0x811c9dc5) === ADMIN_PRO_HASH_A &&
    fnv1aHash32(`${normalized}:v1`, 0x9e3779b9) === ADMIN_PRO_HASH_B
  ) {
    return true;
  }

  if (extraCode) {
    const normalizedExtra = normalizeProCode(extraCode);
    if (normalizedExtra && normalized === normalizedExtra) {
      return true;
    }
  }

  return false;
}
