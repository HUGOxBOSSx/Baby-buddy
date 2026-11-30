import { describe, expect, it } from 'vitest';
import {
  AD_QUIET_HOURS_LOCAL,
  ALWAYS_FREE_SURFACES,
  PRO_BENEFIT_DETAILS_MX,
  PRO_PRICING_MXN,
  canAccessSurface,
  createDefaultEntitlement,
  formatMxnPrice,
  isAdBannerAllowed,
  isWithinAdQuietHours,
  normalizeProCode,
  parseEntitlement,
  verifyAdminProCode,
  type AppSurface,
} from '../compliance/monetization';

describe('monetization & ethical ad-window policy', () => {
  it('defines fixed quiet hours from 22:00 to 06:00 local time', () => {
    expect(AD_QUIET_HOURS_LOCAL).toEqual({ startHour: 22, endHour: 6 });

    for (let hour = 0; hour < 24; hour += 1) {
      const expectedQuiet = hour >= 22 || hour < 6;
      expect(isWithinAdQuietHours(hour)).toBe(expectedQuiet);
    }

    expect(isWithinAdQuietHours(Number.NaN)).toBe(true);
  });

  it('evaluates isAdBannerAllowed across all 24 hours for free vs pro and safety surfaces', () => {
    for (let hour = 0; hour < 24; hour += 1) {
      const expectedDaytimeFree = hour >= 6 && hour < 22;

      expect(
        isAdBannerAllowed({ plan: 'free', surface: 'daily_log', localHour: hour }),
      ).toBe(expectedDaytimeFree);

      expect(
        isAdBannerAllowed({ plan: 'pro', surface: 'daily_log', localHour: hour }),
      ).toBe(false);

      expect(
        isAdBannerAllowed({ plan: 'free', surface: 'emergency_911', localHour: hour }),
      ).toBe(false);

      expect(
        isAdBannerAllowed({ plan: 'free', surface: 'child_screen', localHour: hour }),
      ).toBe(false);
    }
  });

  it('never restricts ALWAYS_FREE_SURFACES including emergency_911 on any plan', () => {
    for (const surface of ALWAYS_FREE_SURFACES) {
      expect(canAccessSurface('free', surface)).toBe(true);
      expect(canAccessSurface('pro', surface)).toBe(true);
    }
    expect(canAccessSurface('free', 'emergency_911')).toBe(true);
  });

  it('gates only Pro surfaces for free plan while allowing them on pro plan', () => {
    const proOnly: readonly AppSurface[] = ['guides_advanced', 'family_cloud_sync'];
    for (const surface of proOnly) {
      expect(canAccessSurface('free', surface)).toBe(false);
      expect(canAccessSurface('pro', surface)).toBe(true);
    }
  });

  it('defines $49 MXN monthly and discounted annual Pro pricing', () => {
    expect(PRO_PRICING_MXN.monthly.priceMxn).toBe(49);
    expect(PRO_PRICING_MXN.annual.priceMxn).toBe(388);
    expect(PRO_PRICING_MXN.annual.equivalentMonthlyMxn).toBe(32);
    expect(PRO_PRICING_MXN.annual.savingsPercent).toBeGreaterThan(30);
    expect(formatMxnPrice(PRO_PRICING_MXN.monthly.priceMxn)).toBe('$49 MXN');
    expect(formatMxnPrice(PRO_PRICING_MXN.annual.priceMxn)).toBe('$388 MXN');
  });

  it('keeps Pro benefit detail identifiers unique and complete', () => {
    const ids = PRO_BENEFIT_DETAILS_MX.map((benefit) => benefit.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids).toHaveLength(5);
    for (const benefit of PRO_BENEFIT_DETAILS_MX) {
      expect(benefit.titleMx.length).toBeGreaterThan(8);
      expect(benefit.summaryMx.length).toBeGreaterThan(12);
      expect(benefit.exampleMx.length).toBeGreaterThan(20);
    }
  });

  it('creates and parses EntitlementState safely', () => {
    const def = createDefaultEntitlement('2026-11-29T00:00:00.000Z');
    expect(def.plan).toBe('free');
    expect(def.billingCycle).toBeNull();
    expect(parseEntitlement(null).plan).toBe('free');
    expect(parseEntitlement('not-json').plan).toBe('free');

    const parsedPro = parseEntitlement(
      JSON.stringify({
        plan: 'pro',
        billingCycle: 'annual',
        source: 'beta_preview',
        updatedAtIso: '2026-11-29T12:00:00.000Z',
      }),
    );
    expect(parsedPro.plan).toBe('pro');
    expect(parsedPro.billingCycle).toBe('annual');
    expect(parsedPro.source).toBe('beta_preview');

    const parsedAdmin = parseEntitlement(
      JSON.stringify({
        plan: 'pro',
        billingCycle: 'annual',
        source: 'admin_code',
        updatedAtIso: '2026-11-29T12:00:00.000Z',
      }),
    );
    expect(parsedAdmin.source).toBe('admin_code');
  });

  it('verifies admin/guest Pro invitation codes cleanly', () => {
    expect(normalizeProCode(' bbmx-familia-pro ')).toBe('BBMXFAMILIAPRO');
    expect(verifyAdminProCode('BBMX-FAMILIA-PRO')).toBe(true);
    expect(verifyAdminProCode('bbmx familia pro')).toBe(true);
    expect(verifyAdminProCode('INVALIDO')).toBe(false);
    expect(verifyAdminProCode('')).toBe(false);
    expect(verifyAdminProCode('MI-CODIGO-2026', 'mi codigo 2026')).toBe(true);
  });
});
