import { describe, expect, it } from 'vitest'
import { RenderBusyError, renderGateState, withRenderSlot } from './renderGate'

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

describe('çizim sırası', () => {
  it('aynı anda tek çizim; sıradaki bitince başlar', async () => {
    const order: string[] = []
    const a = withRenderSlot(async () => { order.push('a+'); await sleep(30); order.push('a-') }, 1000)
    const b = withRenderSlot(async () => { order.push('b+'); await sleep(5); order.push('b-') }, 1000)
    await Promise.all([a, b])
    expect(order).toEqual(['a+', 'a-', 'b+', 'b-'])
    expect(renderGateState()).toEqual({ active: 0, waiting: 0 })
  })
  it('sıra gelmezse açık hata; video fotoğrafa çevrilmez', async () => {
    const long = withRenderSlot(() => sleep(60), 1000)
    await expect(withRenderSlot(async () => 1, 10)).rejects.toBeInstanceOf(RenderBusyError)
    await long
    expect(renderGateState()).toEqual({ active: 0, waiting: 0 })
  })
  it('hata atan çizim sırayı kilitlemez', async () => {
    await expect(withRenderSlot(async () => { throw new Error('x') }, 100)).rejects.toThrow('x')
    await expect(withRenderSlot(async () => 2, 100)).resolves.toBe(2)
  })
})
