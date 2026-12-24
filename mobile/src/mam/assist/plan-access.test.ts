// Ported from mentalbridge/features/support-plan-access/plan-access.test.ts (planAccessFrom); keep in sync.
import { planAccessFrom } from './plan-access'

describe('planAccessFrom', () => {
  it('reads paid, FREE and expired only from complete owner facts', () => {
    expect(
      planAccessFrom({
        source: 'PAID',
        packageCode: 'PLUS',
        entitlementState: 'ACTIVE',
        supportPlanEnabled: true,
      }),
    ).toBe('paid')
    expect(
      planAccessFrom({
        source: 'DEMO',
        packageCode: 'PREMIUM',
        entitlementState: 'ACTIVE',
        supportPlanEnabled: true,
      }),
    ).toBe('paid')
    expect(
      planAccessFrom({
        source: 'DEFAULT_FREE',
        packageCode: 'FREE',
        entitlementState: 'DEFAULT_FREE',
        supportPlanEnabled: false,
      }),
    ).toBe('free')
    expect(
      planAccessFrom({
        source: 'DEFAULT_FREE',
        packageCode: 'FREE',
        entitlementState: 'EXPIRED',
        supportPlanEnabled: false,
      }),
    ).toBe('expired')
  })

  it.each([
    {
      entitlementState: 'ACTIVE',
      supportPlanEnabled: true,
      packageCode: 'PLUS',
    },
    {
      entitlementState: 'ACTIVE',
      supportPlanEnabled: false,
      source: 'PAID',
      packageCode: 'PLUS',
    },
    {
      entitlementState: 'ACTIVE',
      supportPlanEnabled: true,
      source: 'PAID',
      packageCode: 'FREE',
    },
    {
      entitlementState: 'EXPIRED',
      supportPlanEnabled: false,
      source: 'PAID',
      packageCode: 'PLUS',
    },
    { entitlementState: 'DEFAULT_FREE', supportPlanEnabled: false },
    {
      entitlementState: 'DEFAULT_FREE',
      supportPlanEnabled: false,
      source: 'DEFAULT_FREE',
      packageCode: 'PREMIUM',
    },
  ])('rejects incomplete or contradictory access facts: %j', (facts) => {
    expect(planAccessFrom(facts)).toBe('unavailable')
  })

  it('treats missing, outdated or contradictory facts as unavailable, never FREE', () => {
    expect(planAccessFrom(null)).toBe('unavailable')
    expect(planAccessFrom('FREE')).toBe('unavailable')
    expect(
      planAccessFrom({ source: 'DEFAULT_FREE', packageCode: 'FREE' }),
    ).toBe('unavailable')
  })
})
