import { beforeEach, describe, expect, it } from 'vitest'
import { clearFeed, markFeedSeen, pushFeed, readFeed, readFeedSeenAt, unseenCount } from './notificationFeed'

beforeEach(() => {
  const store = new Map<string, string>()
  ;(globalThis as Record<string, unknown>).localStorage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
    removeItem: (k: string) => void store.delete(k),
  }
  ;(globalThis as Record<string, unknown>).window = { dispatchEvent: () => true }
  ;(globalThis as Record<string, unknown>).CustomEvent = class {
    constructor(public type: string) {}
  }
})

describe('notificationFeed', () => {
  it('newest first, same id only once', () => {
    pushFeed({ id: 'a', kind: 'success', title: 'A', at: 1 })
    pushFeed({ id: 'b', kind: 'error', title: 'B', at: 2 })
    pushFeed({ id: 'a', kind: 'success', title: 'A again', at: 3 })
    expect(readFeed().map((x) => x.id)).toEqual(['b', 'a'])
  })

  it('keeps at most 40 items', () => {
    for (let i = 0; i < 45; i++) pushFeed({ id: `n${i}`, kind: 'info', title: 'x', at: i })
    expect(readFeed()).toHaveLength(40)
    expect(readFeed()[0]!.id).toBe('n44')
  })

  it('unseen count follows the seen mark; clear empties', () => {
    pushFeed({ id: 'a', kind: 'success', title: 'A', at: 100 })
    pushFeed({ id: 'b', kind: 'success', title: 'B', at: 200 })
    expect(unseenCount(readFeed(), readFeedSeenAt())).toBe(2)
    markFeedSeen(150)
    expect(unseenCount(readFeed(), readFeedSeenAt())).toBe(1)
    clearFeed()
    expect(readFeed()).toEqual([])
  })
})
