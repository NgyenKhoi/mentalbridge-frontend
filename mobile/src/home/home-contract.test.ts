import { homeNextStepSchema } from './home-contract'
import {
  activePlanHome,
  firstUseHome,
  freeGuideHome,
  latestScreening,
  pausedPlanHome,
  priorityPlanHome,
} from './home-test-fixtures'

describe('Home next-step contract', () => {
  it.each(['INITIAL_CHECK', 'REASSESSMENT'] as const)(
    'accepts the current staging journey with the latest %s screening',
    (purpose) => {
      const home = activePlanHome()
      home.journey.latestScreening = { ...latestScreening, purpose }
      expect(homeNextStepSchema.parse(home)).toEqual(home)
    },
  )

  it('accepts an explicit empty latest screening from staging', () => {
    const home = {
      ...firstUseHome,
      journey: { ...firstUseHome.journey, latestScreening: null },
    }
    expect(homeNextStepSchema.parse(home)).toEqual(home)
  })

  it.each([
    { ...latestScreening, episodeId: 'invalid' },
    { ...latestScreening, purpose: 'UNSUPPORTED' },
    { ...latestScreening, completedAt: 'invalid' },
    { ...latestScreening, supportEvaluationId: undefined },
    { ...latestScreening, rawAnswers: [1, 2] },
  ])('rejects malformed or private latest-screening fields', (screening) => {
    const home = activePlanHome()
    expect(
      homeNextStepSchema.safeParse({
        ...home,
        journey: { ...home.journey, latestScreening: screening },
      }).success,
    ).toBe(false)
  })

  it.each([firstUseHome, freeGuideHome, activePlanHome(), pausedPlanHome])(
    'accepts an authoritative Home state',
    (home) => expect(homeNextStepSchema.parse(home)).toEqual(home),
  )

  it.each(['REVIEW_SAFETY_SUPPORT', 'FIND_SPECIALIST'] as const)(
    'accepts an owner plan alongside priority journey action %s',
    (nextAction) => {
      const home = priorityPlanHome(nextAction)
      expect(homeNextStepSchema.parse(home)).toEqual(home)
    },
  )

  it('rejects invented fields and inconsistent plan context', () => {
    expect(() =>
      homeNextStepSchema.parse({ ...firstUseHome, recommendationScore: 91 }),
    ).toThrow()
    expect(() =>
      homeNextStepSchema.parse({
        ...activePlanHome(),
        journey: {
          ...activePlanHome().journey,
          currentSupportPlanId: '80000000-0000-4000-8000-000000000101',
        },
      }),
    ).toThrow()
  })

  it('rejects client-inconsistent occurrence and progress states', () => {
    expect(() =>
      homeNextStepSchema.parse({
        ...activePlanHome(),
        plan: { ...activePlanHome().plan, nextOccurrence: null },
      }),
    ).toThrow()
    expect(() =>
      homeNextStepSchema.parse({
        ...activePlanHome(),
        plan: {
          ...activePlanHome().plan,
          today: { total: 1, completed: 2 },
        },
      }),
    ).toThrow()
  })
})
