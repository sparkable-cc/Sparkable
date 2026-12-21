import {useCallback, useEffect, useMemo, useSyncExternalStore} from 'react'

import {Storage} from '#/storage'

const DAY = 86400000
const HISTORY_WINDOW = 90 * DAY

const storage = new Storage<
  [string],
  {bannerDismissed: boolean; hidden: Record<string, number>}
>({id: 'sparkable_feed_ratings'})

// Allow the UI to be reviewed before the agreement service is connected.
export const feedRatingsPreview =
  __DEV__ || process.env.EXPO_PUBLIC_FEED_RATINGS_PREVIEW === 'true'

export function useFeedRatingsBannerDismissed(did: string) {
  const subscribe = useCallback(
    (listener: () => void) => {
      const subscription = storage.addOnValueChangedListener(
        [did, 'bannerDismissed'],
        listener,
      )
      return () => subscription.remove()
    },
    [did],
  )
  const snapshot = useCallback(
    () => storage.get([did, 'bannerDismissed']) ?? false,
    [did],
  )
  return useSyncExternalStore(subscribe, snapshot, snapshot)
}

export function dismissFeedRatingsBanner(did: string) {
  storage.set([did, 'bannerDismissed'], true)
}

export function useFeedRatingsHiddenPosts(did: string | undefined) {
  const subscribe = useCallback(
    (listener: () => void) => {
      if (!did) return () => {}
      const subscription = storage.addOnValueChangedListener(
        [did, 'hidden'],
        listener,
      )
      return () => subscription.remove()
    },
    [did],
  )
  // Storage parses JSON on each read. A string gives React a stable snapshot.
  const snapshot = useCallback(
    () => (did ? JSON.stringify(storage.get([did, 'hidden']) ?? {}) : '{}'),
    [did],
  )
  const serialized = useSyncExternalStore(subscribe, snapshot, snapshot)
  const hidden = useMemo(
    () => JSON.parse(serialized) as Record<string, number>,
    [serialized],
  )
  useEffect(() => {
    if (!did) return
    const prune = () => {
      const entries = Object.entries(storage.get([did, 'hidden']) ?? {})
      const current = entries.filter(
        ([, week]) => week + HISTORY_WINDOW > Date.now(),
      )
      if (entries.length !== current.length) {
        storage.set([did, 'hidden'], Object.fromEntries(current))
      }
    }
    prune()
    const timer = setInterval(prune, 60000)
    return () => clearInterval(timer)
  }, [did])
  return useMemo(
    () =>
      Object.keys(hidden).filter(
        uri => hidden[uri] + HISTORY_WINDOW > Date.now(),
      ),
    [hidden],
  )
}

export function hideFeedRatingsPost(did: string, uri: string) {
  const today = new Date()
  const monday =
    Math.floor(today.getTime() / DAY) * DAY -
    ((today.getUTCDay() + 6) % 7) * DAY
  const hidden = storage.get([did, 'hidden']) ?? {}
  const current = Object.fromEntries(
    Object.entries(hidden).filter(
      ([, week]) => week + HISTORY_WINDOW > Date.now(),
    ),
  )
  storage.set([did, 'hidden'], {...current, [uri]: monday})
  return () => {
    const latest = storage.get([did, 'hidden']) ?? {}
    if (!(uri in latest)) return
    delete latest[uri]
    storage.set([did, 'hidden'], latest)
  }
}
