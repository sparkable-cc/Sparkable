import {useCallback, useEffect, useRef} from 'react'
import {type AtUriString} from '@atproto/syntax'
import {useMutation, useQuery, useQueryClient} from '@tanstack/react-query'

import {isNetworkError} from '#/lib/strings/errors'
import {logger} from '#/logger'
import {STALE} from '#/state/queries'
import {createQueryKey} from '#/state/queries/util'
import {useAppviewClient, useSession} from '#/state/session'
import {SPARKABLE_FEED_DID} from '#/env'
import {app, cc} from '#/lexicons'
import {
  clearRatings,
  feedRatingsPreview,
  hideFeedRatingsPost,
  markPopupSeen,
  resetDeleted,
  unhidePost,
} from './storage'

/**
 * Version of the agreement text, which lives in `AgreementCopy` (Controls.tsx).
 * Change it with the text: the feed service keeps it with each agreement, as
 * the record of what someone agreed to.
 */
export const FEED_RATINGS_EXPLAINER = '2026-12-a'

/** Whether this build can save agreement and ratings to a feed service. */
export const feedRatingsConnected = Boolean(SPARKABLE_FEED_DID)

const EVENT = 'cc.sparkable.feed.defs#'

type Interaction =
  | {kind: 'consent'}
  | {kind: 'withdraw'}
  | {kind: 'notHelpful'; post: string}
  | {kind: 'clear'; post: string}
  | {kind: 'seen'; post: string}

const useFeedRatingsAgreementQueryKeyRoot = 'feed-ratings-agreement'

function agreementKey(did: string | undefined) {
  return createQueryKey(useFeedRatingsAgreementQueryKeyRoot, {did})
}

/**
 * Whether the signed-in reader agreed. The feed service is the only record of
 * agreement, so this is never persisted.
 */
export function useFeedRatingsAgreementQuery() {
  const client = useAppviewClient()
  const {currentAccount} = useSession()
  const did = currentAccount?.did
  return useQuery({
    queryKey: agreementKey(did),
    queryFn: async () => {
      const result = await client.call(
        cc.sparkable.feed.getAgreement,
        {},
        {service: `${SPARKABLE_FEED_DID!}#bsky_fg`},
      )
      const agreed =
        result.agreed && result.explainer === FEED_RATINGS_EXPLAINER
      if (did && !agreed) clearRatings(did)
      return agreed
    },
    staleTime: STALE.MINUTES.FIVE,
    enabled: feedRatingsPreview && feedRatingsConnected && Boolean(did),
  })
}

/**
 * Sends agreement, withdrawal and ratings to the feed service in one batch.
 * The service applies consent first and withdrawal last within a batch.
 */
export function useFeedRatingsMutation() {
  const client = useAppviewClient()
  const queryClient = useQueryClient()
  const {currentAccount} = useSession()
  const did = currentAccount?.did
  return useMutation({
    mutationFn: async (interactions: Interaction[]) => {
      if (!did || !feedRatingsPreview || !feedRatingsConnected)
        throw new Error('Feed ratings unavailable')
      if (
        !interactions.some(
          i => i.kind === 'consent' || i.kind === 'withdraw',
        ) &&
        !queryClient.getQueryData<boolean>(agreementKey(did))
      )
        throw new Error('Agreement required')
      await client.call(
        app.bsky.feed.sendInteractions,
        {
          interactions: interactions.map(i => {
            if (i.kind === 'consent') {
              return {
                event: `${EVENT}consent`,
                feedContext: FEED_RATINGS_EXPLAINER,
              }
            }
            if (i.kind === 'withdraw') return {event: `${EVENT}withdraw`}
            if (i.kind === 'seen')
              return {
                event: 'app.bsky.feed.defs#interactionSeen',
                item: i.post as AtUriString,
              }
            return {event: `${EVENT}${i.kind}`, item: i.post as AtUriString}
          }),
        },
        {service: `${SPARKABLE_FEED_DID!}#bsky_fg`},
      )
    },
    onSuccess(_, interactions) {
      if (interactions.some(i => i.kind === 'withdraw')) {
        if (did) clearRatings(did, true)
        queryClient.setQueryData<boolean>(agreementKey(did), false)
        return
      } else if (interactions.some(i => i.kind === 'consent')) {
        if (did) resetDeleted(did)
        queryClient.setQueryData<boolean>(agreementKey(did), true)
      }
      if (did && queryClient.getQueryData<boolean>(agreementKey(did))) {
        for (const i of interactions) {
          if (i.kind === 'notHelpful') {
            markPopupSeen(did)
            hideFeedRatingsPost(did, i.post)
          } else if (i.kind === 'clear') unhidePost(did, i.post)
        }
      }
    },
    onError(error) {
      if (!isNetworkError(error)) {
        logger.error('Failed to send feed ratings')
      }
    },
  })
}

// Only the Sparkable generator gets this queue. Never forward the generic
// interaction payload (request IDs, feed context or tap events).
export function useSeenRatings(active: boolean) {
  const {currentAccount} = useSession()
  const did = currentAccount?.did
  const {data: agreed} = useFeedRatingsAgreementQuery()
  const {mutate} = useFeedRatingsMutation()
  const cache = useQueryClient()
  const queue = useRef(new Set<string>())
  useEffect(() => {
    if (!feedRatingsPreview || !active || !agreed || !did) return
    const batch = queue.current
    const flush = () => {
      if (!batch.size) return
      if (cache.getQueryData<boolean>(agreementKey(did))) {
        mutate(Array.from(batch, post => ({kind: 'seen' as const, post})))
      }
      batch.clear()
    }
    const timer = setInterval(flush, 5000)
    return () => {
      clearInterval(timer)
      batch.clear()
    }
  }, [active, agreed, did, cache, mutate])
  return useCallback(
    (post: string) => {
      if (active && agreed && queue.current.size < 500) queue.current.add(post)
    },
    [active, agreed],
  )
}
