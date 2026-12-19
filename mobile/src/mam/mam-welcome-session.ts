// Once per account and app session, on the first FULL route reached (MB-894, MB-895): the web keeps the flag in
// sessionStorage, mobile in memory (an app start is a new session).
const played = new Set<string>()

export const welcomePlayed = (accountId: string) => played.has(accountId)

export const markWelcomePlayed = (accountId: string | null) => {
  if (accountId) played.add(accountId)
}

/** Tests only: each one starts a fresh app session. */
export const resetMamWelcomeSession = () => played.clear()
