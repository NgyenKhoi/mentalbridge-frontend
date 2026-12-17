import { describe, expect, it } from 'vitest'
import { emptyForm, formFromEntry, validateForm } from './model'

const base = {
  ...emptyForm(),
  name: 'Cơ sở',
  phone: '0240000000',
  address: 'Địa chỉ',
  provinceCode: '01',
  sourceName: 'Nguồn',
  sourceReference: 'https://example.org',
}

describe('validateForm', () => {
  it('turns coordinates into a location and an empty pair into null', () => {
    const set = validateForm(
      { ...base, latitude: '10,5', longitude: '-20' },
      null,
    )
    expect(set.input?.location).toEqual({ latitude: 10.5, longitude: -20 })
    expect(validateForm(base, null).input?.location).toBeNull()
  })

  it('rejects text, half a pair and out-of-range values', () => {
    expect(
      validateForm({ ...base, latitude: 'abc', longitude: '1' }, null).errors,
    ).toHaveProperty('latitude')
    expect(
      validateForm({ ...base, latitude: '', longitude: '1' }, null).errors,
    ).toHaveProperty('latitude')
    expect(
      validateForm({ ...base, latitude: '91', longitude: '1' }, null).errors,
    ).toHaveProperty('latitude')
    expect(
      validateForm({ ...base, latitude: '1', longitude: '-181' }, null).errors,
    ).toHaveProperty('longitude')
  })

  it('lets a hotline skip the address and rejects a future retrieval date', () => {
    expect(
      validateForm({ ...base, type: 'HOTLINE', address: '' }, null).input
        ?.address,
    ).toBeNull()
    expect(
      validateForm({ ...base, sourceRetrievedDate: '2999-01-01' }, null).errors,
    ).toHaveProperty('sourceRetrievedDate')
  })

  it('keeps coverage the form cannot express instead of rewriting it', () => {
    const coverage = [
      {
        level: 'DISTRICT' as const,
        provinceCode: '01',
        provinceName: 'Hà Nội',
        districtCode: '001',
        districtName: 'Ba Đình',
      },
    ]
    const { values, lockedCoverage } = formFromEntry({
      directoryEntryId: 'x',
      recordVersion: 1,
      name: 'A',
      type: 'FACILITY',
      phone: '1',
      address: 'a',
      coverage,
      active: true,
      reviewState: 'UNREVIEWED',
      sourceName: 's',
      sourceReference: 'https://example.org',
      sourceRetrievedAt: '2026-12-10T00:00:00Z',
      reviewedBy: null,
      reviewedAt: null,
      verifiedBy: null,
      verifiedAt: null,
      createdAt: '2026-12-10T00:00:00Z',
      updatedAt: '2026-12-10T00:00:00Z',
    })
    expect(lockedCoverage).toEqual(coverage)
    expect(validateForm(values, lockedCoverage).input?.coverage).toEqual(
      coverage,
    )
  })
})
