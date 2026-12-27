import {useCallback, useEffect, useMemo, useSyncExternalStore} from 'react'

import {Storage} from '#/storage'

const DAY = 86400000
const HISTORY_WINDOW = 90 * DAY

const storage = new Storage<
  [string],
  {
    bannerDismissed: boolean
    popupSeen: boolean
    deleted: boolean
    hidden: Record<string, number>
  }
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
  const snapshot = useCallback(() => {
    const entries = did
      ? Object.entries(storage.get([did, 'hidden']) ?? {})
      : []
    const cutoff = Date.now() - HISTORY_WINDOW
    return JSON.stringify(
      entries.filter(([, week]) => week > cutoff).map(([uri]) => uri),
    )
  }, [did])
  const undo = useUndoWindow()
  const serialized = useSyncExternalStore(subscribe, snapshot, snapshot)
  const hidden = useMemo(() => JSON.parse(serialized) as string[], [serialized])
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
    () => hidden.filter(uri => !undo.has(did + '|' + uri)),
    [hidden, undo, did],
  )
}

export function hideFeedRatingsPost(did: string, uri: string) {
  const key = did + '|' + uri
  const timer = setTimeout(() => finishUndo(key), 8000)
  clearTimeout(windows.get(key))
  windows = new Map(windows).set(key, timer)
  notify()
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
}

export function unhidePost(did: string, uri: string) {
  if (!storage.get([did, 'hidden'])?.[uri]) return
  finishUndo(did + '|' + uri)
  const latest = storage.get([did, 'hidden']) ?? {}
  delete latest[uri]
  storage.set([did, 'hidden'], latest)
}

export function popupSeen(did: string) {
  return storage.get([did, 'popupSeen']) === true
}
export function markPopupSeen(did: string) {
  storage.set([did, 'popupSeen'], true)
}
export function wasDeleted(did: string) {
  return storage.get([did, 'deleted']) === true
}
export function resetDeleted(did: string) {
  storage.set([did, 'deleted'], false)
}
export function clearRatings(did: string, withdrawn = false) {
  if (
    withdrawn ||
    Object.keys(storage.get([did, 'hidden']) ?? {}).length ||
    popupSeen(did)
  ) {
    for (const key of windows.keys())
      if (key.startsWith(did + '|')) finishUndo(key)
    storage.set([did, 'hidden'], {})
    storage.set([did, 'popupSeen'], false)
    storage.set([did, 'deleted'], true)
    dismissFeedRatingsBanner(did)
  }
}

// Persist immediately. While Undo is available the feed renders a placeholder
// instead of dropping the row from moderation. A reload ends that grace period.
let windows = new Map<string, ReturnType<typeof setTimeout>>()
const listeners = new Set<() => void>()
function notify() {
  for (const listener of listeners) listener()
}
function subscribeUndo(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}
function snapshotUndo() {
  return windows
}
function useUndoWindow() {
  return useSyncExternalStore(subscribeUndo, snapshotUndo, snapshotUndo)
}
function finishUndo(key: string) {
  if (!windows.has(key)) return
  clearTimeout(windows.get(key))
  windows = new Map(windows)
  windows.delete(key)
  notify()
}
export function useCanUndo(did: string | undefined, uri: string) {
  return useUndoWindow().has(did + '|' + uri)
}
