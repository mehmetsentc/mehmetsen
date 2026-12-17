'use client'

/**
 * Hesaplarım — bütün hesaplar tek yerde. Süzgeçler adres çubuğunda tutulur (geri tuşu ve paylaşılan
 * bağlantı aynı görünümü açar). Sayaçlar sunucudan gelir; yetkisi olmayan kullanıcıda «—» görünür.
 */
import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { AlertTriangle, CalendarClock, LayoutGrid, List, MessageSquare, RefreshCw, SlidersHorizontal, Users, Inbox as InboxIcon } from 'lucide-react'
import { cn } from '@/lib/utils'
import { TURKISH_PROVINCES } from '@/constants/cities'
import { TURKEY_REGIONS, regionOf } from '@/constants/turkeyRegions'
import { DEFAULT_CATEGORIES } from '@/constants/config'
import { accountState, STATE_LABEL, needsAction, type AccountState } from '@/lib/social/accounts/accountListView'
import { CAPABILITY_LABEL } from '@/lib/social/accounts/capabilityMatrix'
import { useStudioData, useStudioQuery, missingCaps, type StudioAccount, type Platform } from '../data'
import { accountHref } from '../nav'
import { AccountAvatar, Empty, ErrorBox, PLATFORM, PLATFORMS, PlatformGlyph, Pill, SearchBox, Skeleton, btnGhost, btnSecondary, card, focus, muted, fmtAgo } from '../ui'

const PROVINCE = new Map(TURKISH_PROVINCES.map((p) => [p.slug, p.name]))
const CATEGORY = new Map(DEFAULT_CATEGORIES.map((c) => [c.id, c.name]))
export const provinceName = (s: string | null | undefined) => (s ? PROVINCE.get(s) ?? s : '')

export function stateOf(a: StudioAccount): AccountState {
  return accountState({
    id: a.id,
    platform: a.platform,
    displayName: a.displayName,
    username: a.username,
    ownerKind: a.ownerKind,
    ownership: a.ownership,
    connectionMethod: a.connectionMethod,
    status: a.status,
    tokenExpiresAt: a.tokenExpiresAt,
    connectionCheckedAt: a.connectionCheckedAt,
    health: { publishBlocker: a.publishBlocker, tokenWarning: a.tokenWarning },
  })
}

export function StatePill({ a }: { a: StudioAccount }) {
  const s = stateOf(a)
  const tone = s === 'ready' ? 'ok' : s === 'paused' || s === 'disconnected' ? 'neutral' : s === 'reconnect' ? 'bad' : 'warn'
  return <Pill tone={tone}>{s === 'ready' ? 'Bağlı' : STATE_LABEL[s]}</Pill>
}

/** Hesabın ilişkili olduğu iller: sahiplik ili + yayın kapsamındaki iller. */
function citiesOf(a: StudioAccount): string[] {
  const out = new Set<string>()
  if (a.ownership.citySlug) out.add(a.ownership.citySlug)
  const g = a.scope?.geo
  if (g?.kind === 'provinces') for (const c of g.citySlugs ?? []) out.add(c)
  if (g?.kind === 'districts' && g.citySlug) out.add(g.citySlug)
  return [...out]
}

const fold = (s: string) =>
  s
    .toLocaleLowerCase('tr-TR')
    .replace(/ç/g, 'c')
    .replace(/ğ/g, 'g')
    .replace(/ı/g, 'i')
    .replace(/ö/g, 'o')
    .replace(/ş/g, 's')
    .replace(/ü/g, 'u')
    .replace(/^@+/, '')
    .trim()

type Filters = { q: string; p: '' | Platform; il: string; bolge: string; marka: string; kat: string; durum: '' | 'ready' | 'attention' | 'reconnect' | 'paused' | 'disconnected'; msg: boolean; yorum: boolean; izin: boolean; gorunum: 'kart' | 'liste' }

function readFilters(sp: URLSearchParams | null): Filters {
  const g = (k: string) => sp?.get(k) ?? ''
  return { q: g('q'), p: (PLATFORMS as string[]).includes(g('p')) ? (g('p') as Platform) : '', il: g('il'), bolge: g('bolge'), marka: g('marka'), kat: g('kat'), durum: (['ready', 'attention', 'reconnect', 'paused', 'disconnected'].includes(g('durum')) ? g('durum') : '') as Filters['durum'], msg: g('msg') === '1', yorum: g('yorum') === '1', izin: g('izin') === '1', gorunum: g('gorunum') === 'liste' ? 'liste' : 'kart' }
}

function brandOf(a: StudioAccount): string {
  if (a.ownerKind === 'central') return 'central'
  if (a.ownerKind === 'province') return 'province'
  if (a.ownerKind === 'publisher') return `pub:${a.ownership.publisherId}`
  return a.ownerKind
}

const PAGE = 36

export function AccountsScreen() {
  const { accounts, loading, error, central, reload, workloadAt } = useStudioData()
  const sp = useSearchParams()
  const router = useRouter()
  const [f, setF] = useState<Filters>(() => readFilters(sp))
  const [shown, setShown] = useState(PAGE)
  const [more, setMore] = useState(false)
  const me = useStudioQuery<{ publishers: Array<{ id: string; name: string }> }>('/api/social/me')
  const pubName = useMemo(() => new Map((me.data?.publishers ?? []).map((p) => [p.id, p.name])), [me.data])

  useEffect(() => {
    const qs = new URLSearchParams()
    for (const [k, v] of Object.entries(f)) {
      if (v === true) qs.set(k, '1')
      else if (typeof v === 'string' && v && !(k === 'gorunum' && v === 'kart')) qs.set(k, v)
    }
    const s = qs.toString()
    router.replace(s ? `?${s}` : '?', { scroll: false })
    setShown(PAGE)
  }, [f, router])

  const set = <K extends keyof Filters>(k: K, v: Filters[K]) => setF((x) => ({ ...x, [k]: v }))

  const brandOptions = useMemo(() => {
    const m = new Map<string, string>()
    for (const a of accounts) {
      const b = brandOf(a)
      m.set(b, b === 'central' ? 'NaHaber merkez' : b === 'province' ? 'İl hesapları' : b.startsWith('pub:') ? pubName.get(b.slice(4)) ?? 'Yayıncı' : b === 'user' ? 'Kişisel' : 'Diğer')
    }
    return [...m.entries()].sort((x, y) => x[1].localeCompare(y[1], 'tr'))
  }, [accounts, pubName])
  const cityOptions = useMemo(() => [...new Set(accounts.flatMap(citiesOf))].sort((x, y) => provinceName(x).localeCompare(provinceName(y), 'tr')), [accounts])
  const catOptions = useMemo(() => [...new Set(accounts.flatMap((a) => (a.scope && !a.scope.allCategories ? a.scope.categoryIds : [])))].sort(), [accounts])

  const base = useMemo(() => {
    const q = fold(f.q)
    return accounts.filter((a) => {
      if (q) {
        const hay = fold(`${a.displayName} ${a.username ?? ''} ${citiesOf(a).map(provinceName).join(' ')} ${PLATFORM[a.platform].label} ${brandOptions.find(([k]) => k === brandOf(a))?.[1] ?? ''}`)
        if (!hay.includes(q)) return false
      }
      if (f.il && !citiesOf(a).includes(f.il)) return false
      if (f.bolge && !citiesOf(a).some((c) => regionOf(c) === f.bolge)) return false
      if (f.marka && brandOf(a) !== f.marka) return false
      if (f.kat && !(a.scope && !a.scope.allCategories && a.scope.categoryIds.includes(f.kat))) return false
      const st = stateOf(a)
      if (f.durum === 'ready' && !(st === 'ready' || st === 'expiring')) return false
      if (f.durum === 'attention' && !needsAction(st)) return false
      if ((f.durum === 'reconnect' || f.durum === 'paused' || f.durum === 'disconnected') && st !== f.durum) return false
      if (f.msg && !(a.workload && a.workload.awaitingMessages > 0)) return false
      if (f.yorum && !(a.workload && a.workload.awaitingComments > 0)) return false
      if (f.izin && missingCaps(a).length === 0) return false
      return true
    })
  }, [accounts, f, brandOptions])
  const counts = useMemo(() => Object.fromEntries(PLATFORMS.map((p) => [p, base.filter((a) => a.platform === p).length])) as Record<Platform, number>, [base])
  const list = useMemo(
    () =>
      base
        .filter((a) => !f.p || a.platform === f.p)
        .sort((x, y) => (y.workload?.awaitingMessages ?? 0) + (y.workload?.awaitingComments ?? 0) - ((x.workload?.awaitingMessages ?? 0) + (x.workload?.awaitingComments ?? 0)) || x.displayName.localeCompare(y.displayName, 'tr')),
    [base, f.p],
  )
  const activeMore = [f.il, f.bolge, f.marka, f.kat, f.durum].filter(Boolean).length + [f.msg, f.yorum, f.izin].filter(Boolean).length
  const reset = () => setF((x) => ({ ...readFilters(null), gorunum: x.gorunum }))

  if (error) return <ErrorBox error={error} onRetry={() => void reload()} />
  return (
    <div className="mx-auto w-full max-w-[1680px] px-3 py-4 sm:px-5 lg:px-6">
      <div className="flex flex-wrap items-center gap-2">
        <SearchBox value={f.q} onChange={(v) => set('q', v)} placeholder="Hesap, il veya marka ara…" className="w-full sm:w-[320px]" />
        <button type="button" onClick={() => setMore((v) => !v)} aria-expanded={more} className={cn(btnSecondary, activeMore && 'border-[rgb(var(--color-brand))]')}>
          <SlidersHorizontal className="h-4 w-4" aria-hidden /> Süzgeçler{activeMore ? ` (${activeMore})` : ''}
        </button>
        <button type="button" onClick={() => set('msg', !f.msg)} aria-pressed={f.msg} className={cn(btnSecondary, f.msg && 'border-[rgb(var(--color-brand))] text-[rgb(var(--color-brand))]')} disabled={!central} title={central ? undefined : 'Mesaj sayıları yalnız merkez yöneticiye açık'}>
          <InboxIcon className="h-4 w-4" aria-hidden /> Cevap bekleyen mesaj
        </button>
        <button type="button" onClick={() => set('yorum', !f.yorum)} aria-pressed={f.yorum} className={cn(btnSecondary, f.yorum && 'border-[rgb(var(--color-brand))] text-[rgb(var(--color-brand))]')} disabled={!central}>
          <MessageSquare className="h-4 w-4" aria-hidden /> Cevap bekleyen yorum
        </button>
        <button type="button" onClick={() => set('izin', !f.izin)} aria-pressed={f.izin} className={cn(btnSecondary, f.izin && 'border-amber-500 text-amber-700 dark:text-amber-300')}>
          <AlertTriangle className="h-4 w-4" aria-hidden /> Eksik izin
        </button>
        <div className="ml-auto flex items-center gap-1">
          <button type="button" onClick={() => void reload()} className={btnGhost} title="Yenile" aria-label="Hesapları yenile">
            <RefreshCw className="h-4 w-4" aria-hidden />
          </button>
          <div role="group" aria-label="Görünüm" className="flex rounded-lg border border-[rgb(var(--color-border))] p-0.5">
            <button type="button" aria-pressed={f.gorunum === 'kart'} onClick={() => set('gorunum', 'kart')} className={cn('flex h-7 w-8 items-center justify-center rounded-md', f.gorunum === 'kart' && 'bg-[rgb(var(--color-surface))]', focus)} aria-label="Kart görünümü">
              <LayoutGrid className="h-4 w-4" />
            </button>
            <button type="button" aria-pressed={f.gorunum === 'liste'} onClick={() => set('gorunum', 'liste')} className={cn('flex h-7 w-8 items-center justify-center rounded-md', f.gorunum === 'liste' && 'bg-[rgb(var(--color-surface))]', focus)} aria-label="Liste görünümü">
              <List className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>

      {more ? (
        <div className={cn(card, 'mt-3 grid gap-3 p-3 sm:grid-cols-2 lg:grid-cols-5')}>
          <Select label="İl" value={f.il} onChange={(v) => set('il', v)} options={cityOptions.map((c) => [c, provinceName(c)])} />
          <Select label="Bölge" value={f.bolge} onChange={(v) => set('bolge', v)} options={TURKEY_REGIONS.map((r) => [r.id, r.name])} />
          <Select label="Marka / sahip" value={f.marka} onChange={(v) => set('marka', v)} options={brandOptions} />
          <Select label="Kategori" value={f.kat} onChange={(v) => set('kat', v)} options={catOptions.map((c) => [c, CATEGORY.get(c) ?? c])} empty="Tüm kategoriler" />
          <Select label="Bağlantı durumu" value={f.durum} onChange={(v) => set('durum', v as Filters['durum'])} options={[['ready', 'Bağlı ve hazır'], ['attention', 'İşlem gerekli'], ['reconnect', 'Yeniden bağlanmalı'], ['paused', 'Duraklatıldı'], ['disconnected', 'Bağlı değil']]} />
          {activeMore ? (
            <button type="button" onClick={reset} className={cn(btnGhost, 'sm:col-span-2 lg:col-span-5 lg:justify-self-start')}>
              Süzgeçleri temizle
            </button>
          ) : null}
        </div>
      ) : null}

      <div className="mt-3 flex items-center gap-2 overflow-x-auto pb-1 [scrollbar-width:none]" role="tablist" aria-label="Platform">
        <Chip active={!f.p} onClick={() => set('p', '')} label="Tümü" count={base.length} />
        {PLATFORMS.filter((p) => counts[p] > 0 || f.p === p).map((p) => (
          <Chip key={p} active={f.p === p} onClick={() => set('p', p)} label={PLATFORM[p].label} count={counts[p]} glyph={p} />
        ))}
      </div>

      {loading ? (
        <div className={cn(card, 'mt-3')}>
          <Skeleton rows={8} />
        </div>
      ) : list.length === 0 ? (
        <div className={cn(card, 'mt-3')}>
          <Empty icon={<Users />} title={accounts.length ? 'Süzgeçlere uyan hesap yok' : 'Görebildiğiniz hesap yok'} text={accounts.length ? 'Aramayı ya da süzgeçleri değiştirin.' : 'Size bağlı ya da yönetiminize verilmiş bir sosyal hesap bulunmuyor.'} action={accounts.length ? <button type="button" onClick={reset} className={btnSecondary}>Süzgeçleri temizle</button> : undefined} />
        </div>
      ) : f.gorunum === 'kart' ? (
        <ul className="mt-3 grid gap-3 [grid-template-columns:repeat(auto-fill,minmax(min(100%,300px),1fr))]">
          {list.slice(0, shown).map((a) => (
            <AccountCard key={a.id} a={a} />
          ))}
        </ul>
      ) : (
        <div className={cn(card, 'mt-3 overflow-hidden')}>
          <ul className="divide-y divide-[rgb(var(--color-border))]">
            {list.slice(0, shown).map((a) => (
              <AccountRow key={a.id} a={a} />
            ))}
          </ul>
        </div>
      )}
      {list.length > shown ? (
        <div className="mt-4 flex justify-center">
          <button type="button" onClick={() => setShown((n) => n + PAGE)} className={btnSecondary}>
            Daha fazla göster ({list.length - shown})
          </button>
        </div>
      ) : null}
      <p className={cn('mt-4 text-[12px]', muted)}>
        {list.length} hesap gösteriliyor. {central ? `Sayaçlar: son ${workloadAt ? fmtAgo(workloadAt) : '—'} önce okundu; «cevap bekleyen» NaHaber üzerinden cevaplanmamış demektir.` : 'Mesaj ve yorum sayaçları yalnız merkez sosyal medya yöneticisine görünür.'}
      </p>
    </div>
  )
}

function Select({ label, value, onChange, options, empty = 'Tümü' }: { label: string; value: string; onChange: (v: string) => void; options: Array<[string, string]>; empty?: string }) {
  return (
    <label className="flex min-w-0 flex-col gap-1 text-[12px] font-semibold">
      <span className={muted}>{label}</span>
      <select value={value} onChange={(e) => onChange(e.target.value)} className={cn('h-9 min-w-0 rounded-lg border border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))] px-2 text-[13px] font-normal', focus)}>
        <option value="">{empty}</option>
        {options.map(([v, l]) => (
          <option key={v} value={v}>
            {l}
          </option>
        ))}
      </select>
    </label>
  )
}

function Chip({ active, onClick, label, count, glyph }: { active: boolean; onClick: () => void; label: string; count: number; glyph?: Platform }) {
  return (
    <button type="button" role="tab" aria-selected={active} onClick={onClick} className={cn('inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full border px-3 text-[13px] font-semibold transition-colors', active ? 'border-transparent bg-[#0b1730] text-white dark:bg-white dark:text-[#0b1730]' : 'border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))] hover:bg-[rgb(var(--color-surface))]', focus)}>
      {glyph ? <span style={{ color: active ? undefined : PLATFORM[glyph].color }} className="dark:text-current"><PlatformGlyph p={glyph} /></span> : null}
      {label}
      <span className="tabular-nums opacity-70">{count}</span>
    </button>
  )
}

function Counter({ href, icon, label, n, warn }: { href: string; icon: React.ReactNode; label: string; n: number | null; warn?: boolean }) {
  return (
    <Link href={href} className={cn('flex min-w-0 flex-1 flex-col items-center gap-0.5 rounded-lg px-1 py-1.5 hover:bg-[rgb(var(--color-surface))]', focus)}>
      <span className={cn('flex items-center gap-1 text-[15px] font-bold tabular-nums', n && warn && 'text-[rgb(var(--color-brand))]')}>
        {icon}
        {n === null ? <span className={muted} title="Yetkiniz yok ya da okunamadı">—</span> : n}
      </span>
      <span className={cn('truncate text-[11.5px]', muted)}>{label}</span>
    </Link>
  )
}

function MissingLine({ a }: { a: StudioAccount }) {
  const miss = missingCaps(a)
  if (!miss.length) return null
  return (
    <Link href={accountHref(a.id, 'ayarlar')} className="flex items-center gap-1.5 rounded-md bg-amber-500/10 px-2 py-1 text-[12px] font-medium text-amber-800 hover:underline dark:text-amber-300">
      <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden />
      <span className="truncate">Eksik izin: {miss.map((k) => CAPABILITY_LABEL[k]).join(', ')}</span>
    </Link>
  )
}

function AccountCard({ a }: { a: StudioAccount }) {
  const w = a.workload
  const city = citiesOf(a)[0]
  return (
    <li className={cn(card, 'flex min-w-0 flex-col gap-3 p-3.5 transition-shadow hover:shadow-md')}>
      <Link href={accountHref(a.id)} className={cn('flex min-w-0 items-center gap-3 rounded-lg', focus)}>
        <AccountAvatar account={a} size={46} />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[14.5px] font-bold">{a.displayName}</span>
          <span className={cn('block truncate text-[12.5px]', muted)}>
            {a.username ? `@${a.username}` : PLATFORM[a.platform].label}
            {city ? ` · ${provinceName(city)}` : ''}
          </span>
        </span>
        <StatePill a={a} />
      </Link>
      <div className="flex items-stretch divide-x divide-[rgb(var(--color-border))] rounded-lg bg-[rgb(var(--color-surface)/0.6)]">
        <Counter href={accountHref(a.id, 'mesajlar')} icon={<InboxIcon className="h-3.5 w-3.5" aria-hidden />} label="Mesaj" n={w ? w.awaitingMessages : null} warn />
        <Counter href={accountHref(a.id, 'yorumlar')} icon={<MessageSquare className="h-3.5 w-3.5" aria-hidden />} label="Yorum" n={w ? w.awaitingComments : null} warn />
        <Counter href={accountHref(a.id, 'takvim')} icon={<CalendarClock className="h-3.5 w-3.5" aria-hidden />} label="Planlı" n={w ? w.scheduled : null} />
      </div>
      <MissingLine a={a} />
    </li>
  )
}

function AccountRow({ a }: { a: StudioAccount }) {
  const w = a.workload
  const city = citiesOf(a)[0]
  return (
    <li className="flex min-w-0 flex-wrap items-center gap-x-4 gap-y-2 px-3 py-2.5 sm:flex-nowrap">
      <Link href={accountHref(a.id)} className={cn('flex min-w-0 flex-1 items-center gap-3 rounded-lg', focus)}>
        <AccountAvatar account={a} size={36} />
        <span className="min-w-0">
          <span className="block truncate text-[13.5px] font-semibold">{a.displayName}</span>
          <span className={cn('block truncate text-[12px]', muted)}>
            {a.username ? `@${a.username}` : PLATFORM[a.platform].label}
            {city ? ` · ${provinceName(city)}` : ''}
          </span>
        </span>
      </Link>
      <StatePill a={a} />
      <div className="flex items-center gap-4 text-[13px] tabular-nums">
        <Link href={accountHref(a.id, 'mesajlar')} className="flex items-center gap-1 hover:underline" title="Cevap bekleyen mesaj">
          <InboxIcon className={cn('h-4 w-4', muted)} aria-hidden /> {w ? w.awaitingMessages : '—'}
        </Link>
        <Link href={accountHref(a.id, 'yorumlar')} className="flex items-center gap-1 hover:underline" title="Cevap bekleyen yorum">
          <MessageSquare className={cn('h-4 w-4', muted)} aria-hidden /> {w ? w.awaitingComments : '—'}
        </Link>
        <Link href={accountHref(a.id, 'takvim')} className="flex items-center gap-1 hover:underline" title="Planlı paylaşım">
          <CalendarClock className={cn('h-4 w-4', muted)} aria-hidden /> {w ? w.scheduled : '—'}
        </Link>
      </div>
      {missingCaps(a).length ? (
        <Link href={accountHref(a.id, 'ayarlar')} title={missingCaps(a).map((k) => CAPABILITY_LABEL[k]).join(', ')}>
          <Pill tone="warn">
            <AlertTriangle className="h-3.5 w-3.5" aria-hidden /> {missingCaps(a).length} izin eksik
          </Pill>
        </Link>
      ) : null}
    </li>
  )
}
