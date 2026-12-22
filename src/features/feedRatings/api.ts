import {type AtUriString} from '@atproto/syntax'
import {useMutation, useQuery, useQueryClient} from '@tanstack/react-query'

import {isNetworkError} from '#/lib/strings/errors'
import {logger} from '#/logger'
import {STALE} from '#/state/queries'
import {createQueryKey} from '#/state/queries/util'
import {useAppviewClient, useSession} from '#/state/session'
import {SPARKABLE_FEED_DID} from '#/env'
import {app, cc} from '#/lexicons'

/**
 * Version of the agreement explainer shown in the app. Bump it when the
 * explainer changes materially: readers who agreed to an older version are
 * asked again.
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

const useFeedRatingsAgreementQueryKeyRoot = 'feed-ratings-agreement'

function agreementKey(did: string | undefined) {
  return createQueryKey(useFeedRatingsAgreementQueryKeyRoot, {did})
}

/**
 * Whether the signed-in reader agreed to the current explainer. The feed
 * service is the only record of agreement, so this is never persisted.
 */
export function useFeedRatingsAgreementQuery() {
  const client = useAppviewClient()
  const {currentAccount} = useSession()
  const did = currentAccount?.did
  return useQuery({
    queryKey: agreementKey(did),
    queryFn: async () => {
      const res = await client.call(
        cc.sparkable.feed.getAgreement,
        {},
        {service: `${SPARKABLE_FEED_DID!}#bsky_fg`},
      )
      return res.agreed && res.explainer === FEED_RATINGS_EXPLAINER
    },
    staleTime: STALE.MINUTES.FIVE,
    enabled: feedRatingsConnected && Boolean(did),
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
            return {event: `${EVENT}${i.kind}`, item: i.post as AtUriString}
          }),
        },
        {service: `${SPARKABLE_FEED_DID!}#bsky_fg`},
      )
    },
    onSuccess(_, interactions) {
      if (interactions.some(i => i.kind === 'withdraw')) {
        queryClient.setQueryData(agreementKey(did), false)
      } else if (interactions.some(i => i.kind === 'consent')) {
        queryClient.setQueryData(agreementKey(did), true)
      }
    },
    onError(error) {
      if (!isNetworkError(error)) {
        logger.error('Failed to send feed ratings', {safeMessage: error})
      }
    },
  })
}
