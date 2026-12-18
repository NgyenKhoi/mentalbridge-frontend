import { createAnonymousClaimApi } from './anonymous-claim-api'

describe('anonymous claim API', () => {
  it('sends the session id and token and validates the claim response', async () => {
    const client = {
      post: jest.fn().mockResolvedValue({
        data: {
          status: 'CLAIMED',
          profileExists: true,
          assessments: [{ assessmentId: '20000000-0000-4000-8000-000000000721', instrument: 'GAD7' }],
          screeningEpisode: null,
        },
      }),
    }

    await expect(
      createAnonymousClaimApi(client as never).claim(
        '10000000-0000-4000-8000-000000000721',
        'a'.repeat(43),
      ),
    ).resolves.toMatchObject({ status: 'CLAIMED' })
    expect(client.post).toHaveBeenCalledWith(
      '/api/v1/screening-episodes/anonymous-session-claims',
      { sessionId: '10000000-0000-4000-8000-000000000721' },
      { headers: { 'X-Anonymous-Session-Token': 'a'.repeat(43) } },
    )
  })
})
