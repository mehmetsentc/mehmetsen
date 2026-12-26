import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createBackGuard } from './leaveGuard'

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: () => {} }) }))

/** Tarayıcı geçmişinin küçük karşılığı: `back` kaydı geri alır ve popstate gönderir. */
function fakeWindow() {
  const stack: Array<{ page: string; state: unknown }> = [{ page: 'liste', state: null }, { page: 'ayarlar', state: null }]
  let i = 1
  const listeners = new Set<() => void>()
  const pop = () => [...listeners].forEach((l) => l())
  return {
    page: () => stack[i].page,
    depth: () => stack.length,
    listeners,
    go(page: string) {
      stack.splice(++i, stack.length, { page, state: null })
    },
    jump(n: number) {
      i += n
      pop()
    },
    addEventListener: (_: string, l: () => void) => void listeners.add(l),
    location: {
      get pathname() {
        return stack[i].page
      },
    },
    /** Next'in sayfa verisi tazelenince yaptığı: kaydın durumu işaretlerimiz olmadan yeniden yazılır. */
    wipe: () => void (stack[i].state = { __NA: true }),
    removeEventListener: (_: string, l: () => void) => void listeners.delete(l),
    history: {
      get state() {
        return stack[i].state
      },
      pushState: (state: unknown) => void stack.splice(i + 1, stack.length, { page: stack[i++].page, state }),
      replaceState: (state: unknown) => void (stack[i].state = state),
      back() {
        if (i > 0) i--
        pop()
      },
    },
  }
}

const tick = () => new Promise((r) => setTimeout(r, 0))

describe('tarayıcının «Geri» tuşu', () => {
  let win: ReturnType<typeof fakeWindow>
  let question: (() => Promise<boolean>) | null
  const guard = () => createBackGuard(win as never, () => question)
  beforeEach(() => {
    win = fakeWindow()
    question = null
  })

  it('kaydedilmemiş değişiklikte sorar; «hayır» denirse ekranda kalır ve sonraki «Geri» yeniden sorar', async () => {
    const ask = vi.fn(async () => false)
    question = ask
    guard().arm()
    win.history.back()
    await tick()
    expect(win.page()).toBe('ayarlar')
    win.history.back()
    await tick()
    expect(win.page()).toBe('ayarlar')
    expect(ask).toHaveBeenCalledTimes(2)
  })

  it('«evet» denirse bir önceki ekrana gidilir ve koruma kalkar', async () => {
    question = async () => true
    guard().arm()
    win.history.back()
    await tick()
    expect(win.page()).toBe('liste')
    expect(win.listeners.size).toBe(0)
  })

  it('kaydedildikten sonra tek «Geri» yeter ve soru sorulmaz', async () => {
    question = vi.fn(async () => true)
    guard().arm()
    const asked = question
    question = null
    win.history.back()
    await tick()
    expect(win.page()).toBe('liste')
    expect(asked).not.toHaveBeenCalled()
  })

  it('kaydedip yeniden değiştirince geçmişe ikinci bir kayıt daha eklenmez', () => {
    question = async () => false
    const g = guard()
    g.arm()
    const depth = win.depth()
    g.arm()
    expect(win.depth()).toBe(depth)
  })

  it('Next geçmişteki işaretleri silse de her «Geri» yeniden sorar', async () => {
    const ask = vi.fn(async () => false)
    question = ask
    const g = guard()
    g.arm()
    for (let n = 1; n <= 3; n++) {
      win.wipe()
      g.arm()
      win.history.back()
      win.wipe()
      await tick()
      expect(win.page()).toBe('ayarlar')
      expect(ask).toHaveBeenCalledTimes(n)
    }
    expect(win.depth()).toBe(3)
  })

  it('işaretler silinmişken kaydedince tek «Geri» yeter', async () => {
    question = async () => false
    guard().arm()
    win.wipe()
    question = null
    win.history.back()
    await tick()
    expect(win.page()).toBe('liste')
  })

  it('ekrandan çıkıp yeniden girince koruma yeniden kurulur', async () => {
    const ask = vi.fn(async () => false)
    question = ask
    const g = guard()
    g.arm()
    win.go('takvim')
    g.left()
    win.go('ayarlar')
    g.arm()
    win.history.back()
    await tick()
    expect(win.page()).toBe('ayarlar')
    expect(ask).toHaveBeenCalledTimes(1)
  })

  it('soru açıkken gelen ikinci «Geri» soruyu yinelemez', async () => {
    let answer: (v: boolean) => void = () => {}
    const ask = vi.fn(() => new Promise<boolean>((r) => (answer = r)))
    question = ask
    guard().arm()
    win.history.back()
    win.jump(0)
    expect(ask).toHaveBeenCalledTimes(1)
    answer(false)
    await tick()
    expect(win.page()).toBe('ayarlar')
  })

  it('kaydettikten sonra iki adım birden geri gidip «İleri» ile dönen kullanıcı geri atılmaz', async () => {
    question = async () => false
    guard().arm()
    question = null
    win.jump(-2)
    expect(win.page()).toBe('liste')
    win.jump(1)
    await tick()
    expect(win.page()).toBe('ayarlar')
  })
})
