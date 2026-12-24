/**
 * GÖREV MERKEZİ — sınıflandırma, filtre ve gruplama (saf modül; istemci + sunucu + test).
 *
 *  - iş türü: etiketten (Paylaşım, Haber videosu, AI haber yazımı…); GPU işleri tek tür «AI Stüdyo»
 *  - paylaşım hesabı: iş kimliğinden (`share_{haber}_{hesap}_{biçim}`, `eshare_…`, `mshare_…`,
 *    `sshare_…`, `lshare_…`). `reelJobId` alt çizgiyi tireye çevirdiği için hesap kimliği
 *    `instagram-123` olarak durur; Firestore kimliği `instagram_123` olarak geri kurulur.
 *  - filtre seçimi adres satırında (`?durum=…&tur=…&kat=…&hesap=…&grup=…`) saklanır.
 */
import type { GorevTask } from './gorevTypes'

export const GOREV_PLATFORMS = ['facebook', 'instagram', 'threads', 'youtube', 'tiktok'] as const
export type GorevPlatform = (typeof GOREV_PLATFORMS)[number]

export const PLATFORM_LABEL: Record<GorevPlatform, string> = {
  facebook: 'Facebook',
  instagram: 'Instagram',
  threads: 'Threads',
  youtube: 'YouTube',
  tiktok: 'TikTok',
}

const SHARE_ACCOUNT = /^(facebook|instagram|threads|youtube|tiktok)-([0-9A-Za-z-]{1,64})$/

/**
 * Paylaşım işinin hesabı (iş kimliğinden). Paylaşım işi değilse ya da hesap bulunamazsa null.
 * Dönen `accountId` Firestore `socialAccounts` kimliğidir (`platform_dışKimlik`).
 */
export function shareAccountFromJobId(jobId: string): { platform: GorevPlatform; accountId: string } | null {
  const parts = jobId.split('_')
  if (!/^(share|eshare|mshare|sshare|lshare)$/.test(parts[0] ?? '')) return null
  // ilk parça tür, ikincisi haber / proje kimliği; hesap bunlardan sonra gelir
  for (let i = 2; i < parts.length; i++) {
    const m = SHARE_ACCOUNT.exec(parts[i]!)
    if (m) return { platform: m[1] as GorevPlatform, accountId: `${m[1]}_${m[2]}` }
  }
  return null
}

/** İşin türü (filtre ve gruplama için). */
export function taskKind(t: Pick<GorevTask, 'source' | 'label'>): string {
  return t.source === 'gpu' ? 'AI Stüdyo' : t.label
}

export type GorevStatusFilter = 'tumu' | 'suren' | 'biten' | 'hata'
export type GorevGroupBy = 'yok' | 'tur' | 'kategori' | 'hesap' | 'haber'

export type GorevFilterState = {
  status: GorevStatusFilter
  /** boş = hepsi */
  kind: string
  category: string
  /** `platform:instagram` ya da `hesap:instagram_123`; boş = hepsi */
  account: string
  group: GorevGroupBy
}

export const DEFAULT_FILTER: GorevFilterState = { status: 'tumu', kind: '', category: '', account: '', group: 'yok' }

/** Kategorisi olmayan işler (liste videosu, AI Stüdyo…) için filtre değeri. */
export const NO_CATEGORY = '-'
const STATUSES: GorevStatusFilter[] = ['tumu', 'suren', 'biten', 'hata']
const GROUPS: GorevGroupBy[] = ['yok', 'tur', 'kategori', 'hesap', 'haber']
const clean = (v: string | null | undefined) => (v ?? '').trim().slice(0, 120)

const KEYS = { status: 'durum', kind: 'tur', category: 'kat', account: 'hesap', group: 'grup' } as const

export function parseFilter(search: string | URLSearchParams | null | undefined): GorevFilterState {
  const p = typeof search === 'string' || !search ? new URLSearchParams(search ?? '') : search
  const status = p.get(KEYS.status) as GorevStatusFilter | null
  const group = p.get(KEYS.group) as GorevGroupBy | null
  return {
    status: status && STATUSES.includes(status) ? status : 'tumu',
    kind: clean(p.get(KEYS.kind)),
    category: clean(p.get(KEYS.category)),
    account: clean(p.get(KEYS.account)),
    group: group && GROUPS.includes(group) ? group : 'yok',
  }
}

/** Varsayılandan farklı alanlar adres satırına yazılır (sıra sabit). */
export function filterToQuery(f: GorevFilterState): string {
  const p = new URLSearchParams()
  if (f.status !== 'tumu') p.set(KEYS.status, f.status)
  if (f.kind) p.set(KEYS.kind, f.kind)
  if (f.category) p.set(KEYS.category, f.category)
  if (f.account) p.set(KEYS.account, f.account)
  if (f.group !== 'yok') p.set(KEYS.group, f.group)
  return p.toString()
}

export const isDefaultFilter = (f: GorevFilterState) => filterToQuery(f) === ''

function matchStatus(t: GorevTask, s: GorevStatusFilter): boolean {
  if (s === 'tumu') return true
  if (s === 'suren') return t.status === 'running'
  if (s === 'biten') return t.status === 'done'
  return t.status === 'failed'
}

function matchAccount(t: GorevTask, a: string): boolean {
  if (!a) return true
  if (!t.account) return false
  if (a.startsWith('platform:')) return t.account.platform === a.slice(9)
  if (a.startsWith('hesap:')) return t.account.id === a.slice(6)
  return false
}

/** Durum dışındaki filtreler (sayaçlar bunlara göre hesaplanır). */
export function applyFacetFilters(tasks: GorevTask[], f: GorevFilterState): GorevTask[] {
  return tasks.filter(
    (t) =>
      (!f.kind || taskKind(t) === f.kind) &&
      (!f.category || (f.category === NO_CATEGORY ? !t.category : t.category === f.category)) &&
      matchAccount(t, f.account),
  )
}

export function applyFilter(tasks: GorevTask[], f: GorevFilterState): GorevTask[] {
  return applyFacetFilters(tasks, f).filter((t) => matchStatus(t, f.status))
}

export function statusCounts(tasks: GorevTask[]): Record<GorevStatusFilter, number> {
  return {
    tumu: tasks.length,
    suren: tasks.filter((t) => t.status === 'running').length,
    biten: tasks.filter((t) => t.status === 'done').length,
    hata: tasks.filter((t) => t.status === 'failed').length,
  }
}

export type FacetOption = { value: string; label: string; count: number }
export type GorevFacets = { kinds: FacetOption[]; categories: FacetOption[]; platforms: FacetOption[]; accounts: FacetOption[] }

const byCount = (a: FacetOption, b: FacetOption) => b.count - a.count || a.label.localeCompare(b.label, 'tr')

/** Listede gerçekten bulunan türler / kategoriler / hesaplar (seçim kutuları için). */
export function facetsOf(tasks: GorevTask[]): GorevFacets {
  const kinds = new Map<string, number>()
  const cats = new Map<string, number>()
  const plats = new Map<string, number>()
  const accs = new Map<string, { label: string; count: number }>()
  let noCat = 0
  for (const t of tasks) {
    const k = taskKind(t)
    kinds.set(k, (kinds.get(k) ?? 0) + 1)
    if (t.category) cats.set(t.category, (cats.get(t.category) ?? 0) + 1)
    else noCat++
    if (t.account) {
      plats.set(t.account.platform, (plats.get(t.account.platform) ?? 0) + 1)
      const cur = accs.get(t.account.id)
      accs.set(t.account.id, { label: accountLabel(t.account), count: (cur?.count ?? 0) + 1 })
    }
  }
  return {
    kinds: [...kinds].map(([value, count]) => ({ value, label: value, count })).sort(byCount),
    categories: [
      ...[...cats].map(([value, count]) => ({ value, label: value, count })).sort(byCount),
      ...(noCat && cats.size ? [{ value: NO_CATEGORY, label: 'Kategorisiz', count: noCat }] : []),
    ],
    platforms: [...plats].map(([p, count]) => ({ value: `platform:${p}`, label: PLATFORM_LABEL[p as GorevPlatform] ?? p, count })).sort(byCount),
    accounts: [...accs].map(([id, v]) => ({ value: `hesap:${id}`, label: v.label, count: v.count })).sort(byCount),
  }
}

export function accountLabel(a: NonNullable<GorevTask['account']>): string {
  const p = PLATFORM_LABEL[a.platform as GorevPlatform] ?? a.platform
  return a.name ? `${p} · ${a.name}` : p
}

export type GorevGroup = { key: string; title: string; tasks: GorevTask[] }

/** Toplu işlerin `newsId` alanına yazdığı sabit sözcükler: proje ya da haber değildir. */
const BULK_KEYS = new Set(['approve', 'aiwrite'])

/**
 * Gruplar: süren işler her zaman en üstte kendi grubunda; kalanlar seçilen alana göre
 * (en kalabalık grup önce, «belirsiz» grubu en sonda). Grup içi sıra korunur (yeni → eski).
 */
export function groupTasks(tasks: GorevTask[], by: GorevGroupBy): GorevGroup[] {
  const running = tasks.filter((t) => t.status === 'running')
  const rest = tasks.filter((t) => t.status !== 'running')
  const out: GorevGroup[] = []
  if (running.length) out.push({ key: '__suren', title: 'Şu an sürenler', tasks: running })
  if (by === 'yok') {
    if (rest.length) out.push({ key: '__son', title: running.length ? 'Son 24 saat' : '', tasks: rest })
    return out
  }
  const keyOf = (t: GorevTask): [string, string] | null => {
    if (by === 'tur') return [taskKind(t), taskKind(t)]
    if (by === 'kategori') return t.category ? [t.category, t.category] : null
    // aynı haberin / projenin bütün işleri (video, kart, paylaşım) bir arada; başlık en yeni işten gelir
    if (by === 'haber') return t.newsId && !BULK_KEYS.has(t.newsId) ? [t.newsId, t.title ?? t.label] : null
    return t.account ? [t.account.id, accountLabel(t.account)] : null
  }
  const groups = new Map<string, GorevGroup>()
  const other: GorevTask[] = []
  for (const t of rest) {
    const k = keyOf(t)
    if (!k) {
      other.push(t)
      continue
    }
    const g = groups.get(k[0]) ?? { key: k[0], title: k[1], tasks: [] }
    g.tasks.push(t)
    groups.set(k[0], g)
  }
  out.push(...[...groups.values()].sort((a, b) => b.tasks.length - a.tasks.length || a.title.localeCompare(b.title, 'tr')))
  if (other.length) out.push({ key: '__diger', title: by === 'kategori' ? 'Kategorisiz' : by === 'hesap' ? 'Paylaşım dışı işler' : by === 'haber' ? 'Habere ya da projeye bağlı olmayan işler' : 'Diğer', tasks: other })
  return out
}

/** Satırda gösterilecek o anki adım: çalışan → hatalı → son biten. */
export function currentStepLabel(t: Pick<GorevTask, 'status' | 'steps'>): string {
  const s = t.steps.steps
  const run = s.find((x) => x.state === 'run')
  if (run) return run.pct != null && run.pct > 0 ? `${run.label} · %${Math.round(run.pct * 100)}` : run.label
  const fail = s.find((x) => x.state === 'fail')
  if (fail) return fail.label
  if (t.status === 'done') return 'Bitti'
  const done = [...s].reverse().find((x) => x.state === 'done')
  return done?.label ?? 'Bekliyor'
}
