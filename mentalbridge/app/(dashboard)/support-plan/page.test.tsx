import { cleanup, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { ComponentProps } from 'react'
import type SupportPlanWorkspace from '@/features/support-plan/workspace/SupportPlanWorkspace'
vi.mock('@/features/support-plan/workspace/SupportPlanWorkspace', () => ({
  default: (props: ComponentProps<typeof SupportPlanWorkspace>) => (
    <pre data-testid="workspace">{JSON.stringify(props)}</pre>
  ),
}))
import SupportPlanPage from './page'
const fields = {
  occurrenceId: '30000000-0000-4000-8000-000000000642',
  actionId: '20000000-0000-4000-8000-000000000642',
  localDate: '2026-10-14',
}
async function rawPropsFor(query: Record<string, string | string[]>) {
  render(
    await SupportPlanPage({
      params: Promise.resolve({}),
      searchParams: Promise.resolve(query),
    }),
  )
  return JSON.parse(screen.getByTestId('workspace').textContent ?? '{}')
}
// Every path hands Mầm on; the route cases below look at the rest.
async function propsFor(query: Record<string, string | string[]>) {
  const { mamEnabled, askTasks, ...rest } = await rawPropsFor(query)
  void askTasks // covered by its own test
  expect(mamEnabled).toBe(true)
  return rest
}
describe('SupportPlan return route discrimination', () => {
  it('passes Journal origin separately and never as an Emotion origin', async () => {
    expect(
      await propsFor({
        source: 'journal',
        ...fields,
        journalId: '70000000-0000-4000-8000-000000000642',
      }),
    ).toEqual({
      returnOrigin: {
        source: 'journal',
        kind: 'journal',
        ...fields,
        journalId: '70000000-0000-4000-8000-000000000642',
      },
    })
  })
  it('passes a Resource return as its own origin', async () => {
    expect(await propsFor({ source: 'resource', ...fields })).toEqual({
      returnOrigin: { kind: 'resource', ...fields },
    })
  })
  it.each([
    { source: ['journal', 'journal'], ...fields },
    {
      source: 'journal',
      ...fields,
      occurrenceId: [fields.occurrenceId, fields.occurrenceId],
    },
    {
      source: 'journal',
      ...fields,
      journalId: [
        '70000000-0000-4000-8000-000000000642',
        '70000000-0000-4000-8000-000000000642',
      ],
    },
    { source: 'unknown', ...fields },
    { ...fields, journalId: '70000000-0000-4000-8000-000000000642' },
    {
      source: 'resource',
      ...fields,
      journalId: '70000000-0000-4000-8000-000000000642',
    },
    { source: ['resource', 'resource'], ...fields },
    { ...fields, occurrenceId: 'not-a-uuid' },
  ])(
    'shows recovery instead of rerouting an invalid origin %j',
    async (query) => {
      expect(await propsFor(query)).toEqual({ invalidOrigin: true })
    },
  )
  it('preserves the existing Emotion route without a discriminator', async () => {
    expect(await propsFor(fields)).toEqual({
      returnOrigin: { kind: 'emotion', ...fields },
    })
  })
  it('opens plainly without return parameters', async () => {
    expect(await propsFor({})).toEqual({})
  })
  it.each([
    ['tasks', true],
    ['book', false],
  ])('?mam=%s sets askTasks to %s', async (mam, expected) => {
    expect((await rawPropsFor({ mam })).askTasks).toBe(expected)
  })
  it('reopens the plan review for the exact return token', async () => {
    expect(await propsFor({ review: 'open' })).toEqual({ openReview: true })
  })
  it('passes the look-back prefer hint only with the open review', async () => {
    expect(
      await propsFor({
        review: 'open',
        prefer: 'LOWER_WORKLOAD',
      }),
    ).toEqual({
      openReview: true,
      preferKind: 'LOWER_WORKLOAD',
    })
    cleanup()
    expect(await propsFor({ prefer: 'DIFFERENT_TIME' })).toEqual({})
  })
  it('ignores a prefer value that is not a Care option kind it may reorder', async () => {
    for (const prefer of ['KEEP_CURRENT', 'lower_workload', 'x']) {
      cleanup()
      expect(await propsFor({ review: 'open', prefer })).toEqual({
        openReview: true,
      })
    }
  })
  it('ignores any other review value', async () => {
    expect(await propsFor({ review: 'yes' })).toEqual({})
  })
  it.each<Record<string, string>>([
    {},
    { review: 'open' },
    fields,
    { source: 'resource', ...fields },
    { source: 'journal', ...fields },
    { source: 'unknown', ...fields },
  ])('turns Mầm on for every workspace path %j', async (query) => {
    expect((await rawPropsFor(query)).mamEnabled).toBe(true)
  })
})
