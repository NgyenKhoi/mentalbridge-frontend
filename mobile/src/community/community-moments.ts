import { useInfiniteQuery } from '@tanstack/react-query'

import { isAccessLost } from '@/api/api-error'
import { runWithAccessLossClear } from '@/query/access-loss'

import type { CommunityApi } from './community-api'
import type { CommunityMedia, CommunitySummary } from './community-contract'
import { uniqueItems } from './community-ui'

// A reel (the Reels feed only lists REEL posts) with a video and no sensitive warning.
export const isMoment = (post: CommunitySummary) =>
  !post.sensitiveContentWarning &&
  post.media.some(({ type }) => type === 'VIDEO')

export const momentsOf = (posts: readonly CommunitySummary[]) =>
  posts.filter(isMoment)

export const momentVideo = (
  post: CommunitySummary,
): CommunityMedia | undefined => post.media.find(({ type }) => type === 'VIDEO')

/** The Reels feed (`GET /reels`), paged; the key sits under ['community', subject] so refresh() reloads it. */
export function useReels(api: CommunityApi, subject: string, enabled: boolean) {
  const query = useInfiniteQuery({
    queryKey: ['community', subject, 'reels'],
    enabled,
    initialPageParam: undefined as string | undefined,
    queryFn: (context) =>
      runWithAccessLossClear(context, () => api.reels(context.pageParam)),
    getNextPageParam: (page) => (page.hasMore ? page.nextCursor : undefined),
    staleTime: 0,
  })
  const posts = isAccessLost(query.error)
    ? []
    : uniqueItems(
        query.data?.pages.flatMap((page) => page.items) ?? [],
        (post) => post.postId,
      )
  return { query, moments: momentsOf(posts) }
}
