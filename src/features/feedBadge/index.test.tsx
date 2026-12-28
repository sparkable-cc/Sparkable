import {type ReactNode} from 'react'
import {afterEach, beforeEach, expect, it, jest} from '@jest/globals'
import {i18n} from '@lingui/core'
import {I18nProvider} from '@lingui/react'
import {QueryClient, QueryClientProvider} from '@tanstack/react-query'
import {act, render, screen} from '@testing-library/react-native'

import {cc} from '#/lexicons'
import {FeedBadge} from './index'

const FEED = 'did:web:feed.test'
const BADGED = 'at://did:plc:a/app.bsky.feed.post/1'
const TITLE = 'Appreciated by people with different perspectives'

const mockCall = jest.fn<(...args: unknown[]) => Promise<unknown>>()
const mockService = jest.fn()
let mockFeedDid: string | undefined

jest.mock('#/env', () => ({SPARKABLE_FEED_DID: 'did:web:feed.test'}))
jest.mock('#/lib/lexClient', () => ({
  createServiceClient: (service: string) => {
    mockService(service)
    return {call: mockCall}
  },
}))
jest.mock('#/state/queries', () => ({STALE: {HOURS: {ONE: 3600000}}}))
jest.mock('#/state/queries/util', () => ({
  createQueryKey: (root: string, key: unknown) => [root, key],
}))
jest.mock('#/features/feedFeedback', () => ({
  useFeedFeedbackContext: () => ({
    feedSourceInfo: mockFeedDid && {type: 'feed', view: {did: mockFeedDid}},
  }),
}))
jest.mock('#/alf', () => ({
  atoms: {},
  useTheme: () => ({palette: {primary_700: '#2531B8'}}),
}))
jest.mock('#/components/icons/TEMPLATE', () => ({createSVG: () => () => null}))
jest.mock('#/components/Typography', () => ({
  Text: jest.requireActual<typeof import('react-native')>('react-native').Text,
}))
jest.mock('#/components/Button', () => ({
  Button: ({children}: {children: (state: object) => ReactNode}) =>
    children({hovered: false}),
}))
jest.mock('#/components/Prompt', () => ({
  usePromptControl: () => ({open: jest.fn()}),
  Outer: () => null,
  Content: () => null,
  TitleText: () => null,
  DescriptionText: () => null,
  Actions: () => null,
  Action: () => null,
}))

let cache: QueryClient
beforeEach(() => {
  i18n.loadAndActivate({locale: 'en', messages: {}})
  mockCall.mockReset()
  mockFeedDid = undefined
  cache = new QueryClient({defaultOptions: {queries: {retry: false}}})
})
afterEach(() => cache.clear())

/** Renders a post and waits for the list, if it needs downloading. */
async function show(uri = BADGED) {
  render(
    <I18nProvider i18n={i18n}>
      <QueryClientProvider client={cache}>
        <FeedBadge uri={uri} />
      </QueryClientProvider>
    </I18nProvider>,
  )
  await act(async () => {
    do await new Promise(resolve => setTimeout(resolve))
    while (cache.isFetching())
    // One more turn, for the query to tell the component.
    await new Promise(resolve => setTimeout(resolve))
  })
}
const badge = () => screen.queryByText(TITLE)

it('marks a listed post in the Sparkable feed, even while the badge is off elsewhere', async () => {
  mockCall.mockResolvedValue({posts: [BADGED], everywhere: false})
  mockFeedDid = FEED
  await show()
  expect(badge()).toBeTruthy()
})

it('marks nothing in other views until the service says everywhere', async () => {
  mockCall.mockResolvedValue({posts: [BADGED], everywhere: false})
  await show()
  expect(badge()).toBeNull()
  mockFeedDid = 'did:web:another.feed'
  await show()
  expect(badge()).toBeNull()
})

it('marks a listed post in every view once the service says everywhere', async () => {
  mockCall.mockResolvedValue({posts: [BADGED], everywhere: true})
  await show()
  expect(badge()).toBeTruthy()
})

it('downloads the whole list once, and never names a post', async () => {
  mockCall.mockResolvedValue({posts: [BADGED], everywhere: true})
  for (const n of [2, 3, 4]) {
    await show(`at://did:plc:a/app.bsky.feed.post/${n}`)
    expect(badge()).toBeNull()
  }
  expect(mockCall.mock.calls).toEqual([[cc.sparkable.feed.getBadges, {}]])
  expect(mockService).toHaveBeenCalledWith('https://feed.test')
})

it('asks once, not for every post, while the service is down', async () => {
  mockCall.mockRejectedValue(new Error('down'))
  await show()
  await show()
  expect(badge()).toBeNull()
  expect(mockCall).toHaveBeenCalledTimes(1)
})

it('keeps the last list when a later download fails', async () => {
  mockCall.mockResolvedValueOnce({posts: [BADGED], everywhere: true})
  mockCall.mockRejectedValueOnce(new Error('down'))
  await show()
  await act(() => cache.refetchQueries())
  expect(cache.isFetching()).toBe(0)
  expect(mockCall).toHaveBeenCalledTimes(2)
  expect(badge()).toBeTruthy()
})
