import {type ReactNode} from 'react'
import {afterEach, beforeEach, expect, it, jest} from '@jest/globals'
import {QueryClient, QueryClientProvider} from '@tanstack/react-query'
import {act, renderHook, waitFor} from '@testing-library/react-native'

import {app, cc} from '#/lexicons'
import {
  FEED_RATINGS_EXPLAINER,
  useFeedRatingsAgreementQuery,
  useFeedRatingsMutation,
  useSeenRatings,
} from './api'

const mockCall = jest.fn((..._args: unknown[]) =>
  Promise.resolve({agreed: true, explainer: FEED_RATINGS_EXPLAINER}),
)
const mockClear = jest.fn()
const mockHide = jest.fn()
const mockUndo = jest.fn()
jest.mock('#/state/session', () => ({
  useSession: () => ({currentAccount: {did: 'reader'}}),
  useAppviewClient: () => ({call: mockCall}),
}))
jest.mock('#/env', () => ({SPARKABLE_FEED_DID: 'did:web:ratings.test'}))
jest.mock('#/state/queries', () => ({STALE: {MINUTES: {FIVE: 300000}}}))
jest.mock('#/state/queries/util', () => ({
  createQueryKey: (root: string, key: unknown) => [root, key],
}))
jest.mock('#/logger', () => ({logger: {error: jest.fn()}}))
jest.mock('#/lib/strings/errors', () => ({isNetworkError: () => false}))
jest.mock('./storage', () => ({
  feedRatingsPreview: true,
  clearRatings: (...args: unknown[]) => mockClear(...args),
  resetDeleted: jest.fn(),
  hideFeedRatingsPost: (...args: unknown[]) => mockHide(...args),
  unhidePost: (...args: unknown[]) => mockUndo(...args),
  markPopupSeen: jest.fn(),
}))
let cache: QueryClient
beforeEach(() => {
  jest.useFakeTimers()
  mockCall.mockClear()
  mockClear.mockClear()
  cache = new QueryClient({defaultOptions: {queries: {retry: false}}})
})
afterEach(() => {
  cache.clear()
  jest.useRealTimers()
})
function render() {
  return renderHook(
    () => ({
      agreement: useFeedRatingsAgreementQuery(),
      see: useSeenRatings(true),
      rate: useFeedRatingsMutation(),
    }),
    {
      wrapper: ({children}: {children: ReactNode}) => (
        <QueryClientProvider client={cache}>{children}</QueryClientProvider>
      ),
    },
  ).result
}
it('sends only deduplicated, consented impressions to the feed service', async () => {
  const result = render()
  result.current.see('before')
  await waitFor(() => expect(result.current.agreement.data).toBe(true))
  result.current.see('after')
  result.current.see('after')
  await act(async () => {
    await jest.advanceTimersByTimeAsync(5100)
  })
  expect(mockCall).toHaveBeenCalledTimes(2)
  expect(mockCall).toHaveBeenLastCalledWith(
    app.bsky.feed.sendInteractions,
    {
      interactions: [
        {event: 'app.bsky.feed.defs#interactionSeen', item: 'after'},
      ],
    },
    {service: 'did:web:ratings.test#bsky_fg'},
  )
})
it('discards pending impressions and clears local hides after withdrawal', async () => {
  const result = render()
  await waitFor(() => expect(result.current.agreement.data).toBe(true))
  result.current.see('pending')
  await act(async () => {
    await result.current.rate.mutateAsync([{kind: 'withdraw'}])
    await jest.advanceTimersByTimeAsync(5100)
  })
  expect(mockClear).toHaveBeenCalledWith('reader', true)
  expect(mockCall).toHaveBeenCalledTimes(2)
})
it.each([
  {agreed: false, explainer: ''},
  {agreed: true, explainer: 'old'},
])('blocks views without current agreement %j', async response => {
  mockCall.mockResolvedValueOnce(response)
  const result = render()
  await waitFor(() => expect(result.current.agreement.data).toBe(false))
  result.current.see('private')
  await act(async () => {
    await jest.advanceTimersByTimeAsync(5100)
  })
  expect(mockCall).toHaveBeenCalledTimes(1)
  expect(mockCall.mock.calls[0][0]).toBe(cc.sparkable.feed.getAgreement)
})

it('marks privately in one consent batch and undoes only through the feed service', async () => {
  mockCall.mockResolvedValueOnce({agreed: false, explainer: ''})
  const result = render()
  await waitFor(() => expect(result.current.agreement.data).toBe(false))
  await act(async () => {
    await result.current.rate.mutateAsync([
      {kind: 'consent'},
      {kind: 'notHelpful', post: 'p'},
    ])
  })
  expect(mockHide).toHaveBeenCalledWith('reader', 'p')
  expect(mockCall).toHaveBeenLastCalledWith(
    app.bsky.feed.sendInteractions,
    {
      interactions: [
        {
          event: 'cc.sparkable.feed.defs#consent',
          feedContext: FEED_RATINGS_EXPLAINER,
        },
        {event: 'cc.sparkable.feed.defs#notHelpful', item: 'p'},
      ],
    },
    {service: 'did:web:ratings.test#bsky_fg'},
  )
  await act(async () => {
    await result.current.rate.mutateAsync([{kind: 'clear', post: 'p'}])
  })
  expect(mockUndo).toHaveBeenCalledWith('reader', 'p')
  expect(mockCall).toHaveBeenCalledTimes(3)
  expect(mockCall).toHaveBeenLastCalledWith(
    app.bsky.feed.sendInteractions,
    {interactions: [{event: 'cc.sparkable.feed.defs#clear', item: 'p'}]},
    {service: 'did:web:ratings.test#bsky_fg'},
  )
})
