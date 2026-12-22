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

type Agreement = {
  agreed: boolean
  /** UTC day (YYYY-MM-DD) of the agreement, if the service sent one. */
  day?: string
}

function agreementKey(did: string | undefined) {
  return createQueryKey(useFeedRatingsAgreementQueryKeyRoot, {did})
}

function today() {
  return new Date().toISOString().slice(0, 10)
}

/**
 * Whether the signed-in reader agreed to the current explainer. The feed
 * service is the only record of agreement, so this is never persisted.
 */
export function useFeedRatingsAgreementQuery() {
  const query = useAgreementQuery()
  return {...query, data: query.data?.agreed}
}

/** The UTC day (YYYY-MM-DD) the reader agreed, when known. */
export function useFeedRatingsAgreedDay() {
  const {data} = useAgreementQuery()
  return data?.agreed ? data.day : undefined
}

function useAgreementQuery() {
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
      const agreed = res.agreed && res.explainer === FEED_RATINGS_EXPLAINER
      return {agreed, day: agreed ? res.day : undefined} satisfies Agreement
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
        queryClient.setQueryData<Agreement>(agreementKey(did), {agreed: false})
      } else if (interactions.some(i => i.kind === 'consent')) {
        queryClient.setQueryData<Agreement>(agreementKey(did), {
          agreed: true,
          day: today(),
        })
      }
    },
    onError(error) {
      if (!isNetworkError(error)) {
        logger.error('Failed to send feed ratings', {safeMessage: error})
      }
    },
  })
}
