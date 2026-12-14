import { describe, expect, it } from 'vitest'
import { summarizePublishRecords } from './publishStats'

describe('summarizePublishRecords', () => {
  it('counts by status and platform; unknown values are kept separate, not dropped', () => {
    const s = summarizePublishRecords(
      [
        { status: 'succeeded', platform: 'instagram' },
        { status: 'succeeded', platform: 'facebook' },
        { status: 'failed', platform: 'instagram' },
        { status: 'uncertain', platform: 'threads' },
        { platform: 'instagram' },
      ],
      1,
      false,
    )
    expect(s.total).toBe(5)
    expect(s.byStatus).toEqual({ succeeded: 2, failed: 1, uncertain: 1, unknown: 1 })
    expect(s.byPlatform.instagram).toEqual({ succeeded: 1, failed: 1, unknown: 1 })
  })
})
