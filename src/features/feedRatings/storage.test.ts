import {afterEach, beforeEach, expect, it, jest} from '@jest/globals'
import {act, renderHook} from '@testing-library/react-native'

import {
  clearRatings,
  hideFeedRatingsPost,
  markPopupSeen,
  popupSeen,
  unhidePost,
  useCanUndo,
  useFeedRatingsHiddenPosts,
  wasDeleted,
} from './storage'

const mockStore = new Map<string, unknown>()
jest.mock('#/storage', () => ({
  Storage: class {
    get(key: string[]) {
      return mockStore.get(key.join('|'))
    }
    set(key: string[], value: unknown) {
      mockStore.set(key.join('|'), value)
    }
    addOnValueChangedListener() {
      return {remove: () => {}}
    }
  },
}))
beforeEach(() => {
  jest.useFakeTimers()
  mockStore.clear()
})
afterEach(() => {
  jest.useRealTimers()
})
it('keeps Undo local and does not hide again after the timer expires', () => {
  hideFeedRatingsPost('a', 'p')
  const hook = renderHook(() => useCanUndo('a', 'p'))
  expect(hook.result.current).toBe(true)
  act(() => unhidePost('a', 'p'))
  expect(hook.result.current).toBe(false)
  expect(mockStore.get('a|hidden')).toEqual({})
})
it('clears one account on withdrawal or missing agreement, including pending hides', () => {
  hideFeedRatingsPost('a', 'p')
  hideFeedRatingsPost('b', 'p')
  markPopupSeen('a')
  clearRatings('a', true)
  expect(popupSeen('a')).toBe(false)
  expect(wasDeleted('a')).toBe(true)
  expect(mockStore.get('a|hidden')).toEqual({})
  expect(mockStore.get('b|hidden')).toHaveProperty('p')
  clearRatings('b')
  expect(mockStore.get('b|hidden')).toEqual({})
})
it('expires hides 90 days after the UTC Monday', () => {
  jest.setSystemTime(new Date('2026-12-27T12:00:00Z'))
  hideFeedRatingsPost('a', 'p')
  jest.advanceTimersByTime(8100)
  expect(
    renderHook(() => useFeedRatingsHiddenPosts('a')).result.current,
  ).toEqual(['p'])
  jest.setSystemTime(Date.parse('2026-12-21T00:00:00Z') + 90 * 86400000)
  expect(
    renderHook(() => useFeedRatingsHiddenPosts('a')).result.current,
  ).toEqual([])
  expect(mockStore.get('a|hidden')).toEqual({})
})

it('keeps an opened post hidden after the inline Undo window ends', () => {
  hideFeedRatingsPost('reader', 'post')
  const {result} = renderHook(() => ({
    undo: useCanUndo('reader', 'post'),
    hidden: useFeedRatingsHiddenPosts('reader').includes('post'),
  }))
  expect(result.current).toEqual({undo: true, hidden: false})
  act(() => {
    jest.advanceTimersByTime(8000)
  })
  expect(result.current).toEqual({undo: false, hidden: true})
})
