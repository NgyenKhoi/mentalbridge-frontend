import { describe, expect, it } from 'vitest'

import { landingCopyEn } from './en'
import { landingCopyVi } from './vi'

function leaves(value: unknown, path = ''): [string, string][] {
  if (typeof value === 'string') return [[path, value]]
  return Object.entries(value as object).flatMap(([key, child]) =>
    leaves(child, `${path}.${key}`),
  )
}

describe('landing copy', () => {
  it('has the same entries, including list lengths, in both languages', () => {
    expect(leaves(landingCopyEn).map(([path]) => path)).toEqual(
      leaves(landingCopyVi).map(([path]) => path),
    )
  })

  it('leaves no Vietnamese text in English apart from proper names', () => {
    const untranslated = leaves(landingCopyEn).filter(([, text]) =>
      /[^\x20-\x7e\n…©→🔥·—]/u.test(
        text.replace(/Mầm|Vũ Hữu Nguyên Khôi/g, ''),
      ),
    )

    expect(untranslated).toEqual([])
  })
})
