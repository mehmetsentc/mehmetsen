import { describe, expect, it } from 'vitest'
import type { GorevTask } from './gorevTypes'
import {
  DEFAULT_FILTER,
  NO_CATEGORY,
  applyFacetFilters,
  applyFilter,
  currentStepLabel,
  facetsOf,
  filterToQuery,
  groupTasks,
  parseFilter,
  shareAccountFromJobId,
  statusCounts,
} from './gorevFilter'

let n = 0
function task(p: Partial<GorevTask>): GorevTask {
  n++
  return {
    id: `t${n}`,
    source: 'is',
    label: 'Haber videosu',
    title: `Haber ${n}`,
    newsId: null,
    href: '/admin/social/reels',
    status: 'done',
    startedAt: 1000 - n,
    finishedAt: 1000,
    error: null,
    outputUrl: null,
    steps: { steps: [], updatedAt: 0 },
    category: null,
    account: null,
    ...p,
  }
}

describe('Görev Merkezi — paylaşım hesabı iş kimliğinden', () => {
  it('share_{haber}_{hesap}_{biçim}', () => {
    expect(shareAccountFromJobId('share_abc123XYZ_instagram-17841400_reel')).toEqual({ platform: 'instagram', accountId: 'instagram_17841400' })
  })
  it('dil / stil ekli paylaşım', () => {
    expect(shareAccountFromJobId('share_abc123XYZ_facebook-1029_reel_ku_kutulu')?.accountId).toBe('facebook_1029')
  })
  it('eshare / mshare / sshare / lshare', () => {
    expect(shareAccountFromJobId('eshare_p1_key9_tiktok-abc-def_reel')?.accountId).toBe('tiktok_abc-def')
    expect(shareAccountFromJobId('mshare_p1_clip2_youtube-UC12_video')?.platform).toBe('youtube')
    expect(shareAccountFromJobId('sshare_p1_k_threads-55_reel')?.platform).toBe('threads')
    expect(shareAccountFromJobId('lshare_l1_cards_k7_instagram-9')?.accountId).toBe('instagram_9')
  })
  it('paylaşım olmayan iş → null', () => {
    expect(shareAccountFromJobId('build_abc123')).toBeNull()
    expect(shareAccountFromJobId('aiwrite_x_instagram-1')).toBeNull()
    expect(shareAccountFromJobId('share_abc_reel')).toBeNull()
  })
})

describe('Görev Merkezi — filtre adres satırı', () => {
  it('varsayılan boş sorgu; gidiş-dönüş', () => {
    expect(filterToQuery(DEFAULT_FILTER)).toBe('')
    const f = { status: 'hata' as const, kind: 'Paylaşım', category: 'Spor', account: 'platform:instagram', group: 'hesap' as const }
    expect(parseFilter(filterToQuery(f))).toEqual(f)
  })
  it('geçersiz durum / grup varsayılana döner', () => {
    expect(parseFilter('durum=xx&grup=yy')).toEqual(DEFAULT_FILTER)
  })
})

describe('Görev Merkezi — filtre ve gruplama', () => {
  const ig = { id: 'instagram_1', platform: 'instagram', name: 'NaHaber' }
  const fb = { id: 'facebook_2', platform: 'facebook', name: null }
  const list = [
    task({ label: 'Paylaşım', category: 'Spor', account: ig, status: 'running' }),
    task({ label: 'Paylaşım', category: 'Asayiş', account: fb, status: 'failed' }),
    task({ label: 'Haber videosu', category: 'Spor' }),
    task({ source: 'gpu', label: 'AI Stüdyo · Video' }),
  ]

  it('tür / kategori / hesap / platform', () => {
    expect(applyFilter(list, { ...DEFAULT_FILTER, kind: 'Paylaşım' })).toHaveLength(2)
    expect(applyFilter(list, { ...DEFAULT_FILTER, kind: 'AI Stüdyo' })).toHaveLength(1)
    expect(applyFilter(list, { ...DEFAULT_FILTER, category: 'Spor' })).toHaveLength(2)
    expect(applyFilter(list, { ...DEFAULT_FILTER, category: NO_CATEGORY })).toHaveLength(1)
    expect(applyFilter(list, { ...DEFAULT_FILTER, account: 'platform:facebook' })).toHaveLength(1)
    expect(applyFilter(list, { ...DEFAULT_FILTER, account: 'hesap:instagram_1' })[0]!.account).toBe(ig)
    expect(applyFilter(list, { ...DEFAULT_FILTER, status: 'hata', category: 'Spor' })).toHaveLength(0)
  })

  it('sayaçlar durum dışındaki filtrelere göre', () => {
    expect(statusCounts(applyFacetFilters(list, { ...DEFAULT_FILTER, kind: 'Paylaşım', status: 'biten' }))).toEqual({ tumu: 2, suren: 1, biten: 0, hata: 1 })
  })

  it('seçenekler listede olanlardan', () => {
    const f = facetsOf(list)
    expect(f.kinds.map((x) => x.value)).toEqual(['Paylaşım', 'AI Stüdyo', 'Haber videosu'])
    expect(f.categories.map((x) => x.value)).toEqual(['Spor', 'Asayiş', NO_CATEGORY])
    expect(f.platforms.map((x) => x.label).sort()).toEqual(['Facebook', 'Instagram'])
    expect(f.accounts.find((x) => x.value === 'hesap:instagram_1')?.label).toBe('Instagram · NaHaber')
  })

  it('süren işler her zaman ilk grupta; kalanlar seçilen alana göre', () => {
    const byCat = groupTasks(list, 'kategori')
    expect(byCat.map((g) => g.title)).toEqual(['Şu an sürenler', 'Asayiş', 'Spor', 'Kategorisiz'])
    const byAcc = groupTasks(list, 'hesap')
    expect(byAcc.map((g) => g.title)).toEqual(['Şu an sürenler', 'Facebook', 'Paylaşım dışı işler'])
    expect(groupTasks(list, 'yok').map((g) => g.tasks.length)).toEqual([1, 3])
    expect(groupTasks(list.slice(2), 'yok')).toEqual([{ key: '__son', title: '', tasks: list.slice(2) }])
  })

  it('habere göre: aynı haberin işleri bir arada, toplu ve bağsız işler sonda', () => {
    const l = [task({ newsId: 'Ab12cd34', title: 'Yangın' }), task({ newsId: 'list_x1', title: 'Top 10' }), task({ newsId: 'Ab12cd34', title: 'Yangın', label: 'Paylaşım' }), task({ newsId: 'approve' }), task({})]
    const g = groupTasks(l, 'haber')
    expect(g.map((x) => [x.title, x.tasks.length])).toEqual([['Yangın', 2], ['Top 10', 1], ['Habere ya da projeye bağlı olmayan işler', 2]])
    expect(parseFilter('grup=haber').group).toBe('haber')
  })

  it('o anki adım adı', () => {
    const steps = {
      steps: [
        { id: 'a', label: 'Haber okunuyor', state: 'done' as const },
        { id: 'b', label: 'Sahneler çiziliyor', state: 'run' as const, pct: 0.42 },
      ],
      updatedAt: 0,
    }
    expect(currentStepLabel({ status: 'running', steps })).toBe('Sahneler çiziliyor · %42')
    expect(currentStepLabel({ status: 'done', steps: { steps: [steps.steps[0]!], updatedAt: 0 } })).toBe('Bitti')
  })
})
