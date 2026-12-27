'use client'

/**
 * Hesaplarım — bütün hesaplar tek yerde. Süzgeçler adres çubuğunda tutulur (geri tuşu ve paylaşılan
 * bağlantı aynı görünümü açar). Sayaçlar sunucudan gelir; yetkisi olmayan kullanıcıda «—» görünür.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { AlertTriangle, Building2, CalendarClock, CheckCircle2, CircleDashed, LayoutGrid, List, MapPin, MessageSquare, Plus, RefreshCw, SlidersHorizontal, Users, X, XCircle, Inbox as InboxIcon } from 'lucide-react'
import { cn } from '@/lib/utils'
import { TURKISH_PROVINCES } from '@/constants/cities'
import { TURKEY_REGIONS, regionOf } from '@/constants/turkeyRegions'
import { DEFAULT_CATEGORIES } from '@/constants/config'
import { accountState, STATE_LABEL, needsAction, type AccountState } from '@/lib/social/accounts/accountListView'
import { CAPABILITY_LABEL } from '@/lib/social/accounts/capabilityMatrix'
import { SocialAccountsManager, type ReturnedAccount } from '@/components/social/SocialAccountsManager'
import type { SocialMe } from '@/components/social/socialClient'
import { RETURN_PARAMS, forgetSettingsReturn, rememberAccountsReturn, rememberScopeDraft } from '@/lib/social/accounts/settingsReturn'
import { useStudioData, useStudioQuery, missingCaps, type StudioAccount, type Platform } from '../data'
import { accountHref } from '../nav'
import { AccountAvatar, Empty, ErrorBox, PLATFORM, PLATFORMS, PlatformGlyph, Pill, SearchBox, Skeleton, btnGhost, btnPrimary, btnSecondary, card, focus, muted, fmtAgo } from '../ui'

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

type Yetki = '' | 'eksik' | 'dogrulanmamis' | 'tam'
type Filters = { q: string; p: '' | Platform; il: string; bolge: string; marka: string; kat: string; durum: '' | 'ready' | 'attention' | 'reconnect' | 'paused' | 'disconnected'; msg: boolean; yorum: boolean; yetki: Yetki; gorunum: 'kart' | 'liste'; grup: 'il' | 'yok' }

function readFilters(sp: URLSearchParams | null): Filters {
  const g = (k: string) => sp?.get(k) ?? ''
  // «izin=1» eski bağlantılar için okunmaya devam eder (= eksik izin süzgeci)
  const yetki = (['eksik', 'dogrulanmamis', 'tam'].includes(g('yetki')) ? g('yetki') : g('izin') === '1' ? 'eksik' : '') as Yetki
  return { q: g('q'), p: (PLATFORMS as string[]).includes(g('p')) ? (g('p') as Platform) : '', il: g('il'), bolge: g('bolge'), marka: g('marka'), kat: g('kat'), durum: (['ready', 'attention', 'reconnect', 'paused', 'disconnected'].includes(g('durum')) ? g('durum') : '') as Filters['durum'], msg: g('msg') === '1', yorum: g('yorum') === '1', yetki, gorunum: g('gorunum') === 'kart' ? 'kart' : 'liste', grup: g('grup') === 'yok' ? 'yok' : 'il' }
}

function brandOf(a: StudioAccount): string {
  if (a.ownerKind === 'central') return 'central'
  if (a.ownerKind === 'province') return 'province'
  if (a.ownerKind === 'publisher') return `pub:${a.ownership.publisherId}`
  return a.ownerKind
}

const unverifiedCaps = (a: StudioAccount) => a.capabilities.filter((c) => c.state === 'unknown').map((c) => c.key)

/** İl grubu anahtarı: sahiplik ili → tek illi yayın kapsamı → çok illi (bölgesel) → merkez/ulusal. */
const GROUP_CENTRAL = '__merkez'
const GROUP_MULTI = '__bolgesel'
function groupOf(a: StudioAccount): string {
  if (a.ownership.citySlug) return a.ownership.citySlug
  const c = citiesOf(a)
  if (c.length === 1) return c[0]
  if (c.length > 1) return GROUP_MULTI
  return GROUP_CENTRAL
}
const groupLabel = (k: string) => (k === GROUP_CENTRAL ? 'Merkez ve ulusal hesaplar' : k === GROUP_MULTI ? 'Bölgesel (çok illi) hesaplar' : provinceName(k))

const PAGE = 60
const TOTAL_PROVINCES = 81

export function AccountsScreen() {
  const { accounts, byId, loading, error, central, reload, workloadAt } = useStudioData()
  const sp = useSearchParams()
  const router = useRouter()
  const [f, setF] = useState<Filters>(() => readFilters(sp))
  // «Daha fazla» ile açılan satır sayısı da adreste: hesaptan geri dönünce liste kısalmaz
  const [shown, setShown] = useState(() => Math.min(3000, Math.max(PAGE, Math.round(Number(sp?.get('adet'))) || PAGE)))
  const [more, setMore] = useState(false)
  const me = useStudioQuery<SocialMe>('/api/social/me')
  const pubName = useMemo(() => new Map((me.data?.publishers ?? []).map((p) => [p.id, p.name])), [me.data])

  useEffect(() => {
    const qs = new URLSearchParams()
    for (const [k, v] of Object.entries(f)) {
      if (v === true) qs.set(k, '1')
      else if (typeof v === 'string' && v && !(k === 'gorunum' && v === 'liste') && !(k === 'grup' && v === 'il')) qs.set(k, v)
    }
    if (shown > PAGE) qs.set('adet', String(shown))
    // Platform girişinin sonucu süzgeç yazılırken adresten düşmesin; bağlama akışı işi bitince kendisi siler.
    const now = new URLSearchParams(window.location.search)
    for (const k of RETURN_PARAMS) {
      const v = now.get(k)
      if (v) qs.set(k, v)
    }
    const s = qs.toString()
    router.replace(s ? `?${s}` : '?', { scroll: false })
  }, [f, shown, router])

  const set = <K extends keyof Filters>(k: K, v: Filters[K]) => {
    setF((x) => ({ ...x, [k]: v }))
    if (k !== 'gorunum') setShown(PAGE)
  }

  // Yeni hesap: eski ekrandaki bağlama akışının kendisi (aynı uçlar, aynı izinler); dönüşte sonuç ve sayfa seçimi burada.
  const [adding, setAdding] = useState(false)
  const openWizard = (open: boolean) => {
    setAdding(open)
    if (open) rememberAccountsReturn()
    else forgetSettingsReturn()
  }
  const latest = useRef({ byId, reload })
  latest.current = { byId, reload }
  const opened = useRef<string | null>(null)
  const onReturned = useCallback(
    async (r: ReturnedAccount) => {
      if (opened.current === r.id) return
      opened.current = r.id
      rememberScopeDraft(r.id, { district: r.district, prefill: r.prefill })
      const code = new URLSearchParams(window.location.search).get('social') ?? ''
      if (!latest.current.byId.has(r.id)) await latest.current.reload()
      const q = new URLSearchParams({ bolum: 'kapsam', ...(code.startsWith('connected') ? { social: code } : {}) })
      // «Geri» listeye dönsün: sonuç adreste kalırsa liste açılır açılmaz yeniden bu hesaba gelinir.
      const list = new URLSearchParams(window.location.search)
      for (const k of RETURN_PARAMS) list.delete(k)
      window.history.replaceState(null, '', window.location.pathname + (list.toString() ? `?${list.toString()}` : ''))
      router.push(`${accountHref(r.id, 'ayarlar')}?${q.toString()}`)
    },
    [router],
  )

  const brandLabel = useMemo(() => {
    const m = new Map<string, string>()
    for (const a of accounts) {
      const b = brandOf(a)
      m.set(b, b === 'central' ? 'NaHaber merkez' : b === 'province' ? 'İl hesapları' : b.startsWith('pub:') ? pubName.get(b.slice(4)) ?? 'Yayıncı' : b === 'user' ? 'Kişisel' : 'Diğer')
    }
    return m
  }, [accounts, pubName])
  const brandOptions = useMemo(() => [...brandLabel.entries()].sort((x, y) => x[1].localeCompare(y[1], 'tr')), [brandLabel])
  const cityOptions = useMemo(() => [...new Set(accounts.flatMap(citiesOf))].sort((x, y) => provinceName(x).localeCompare(provinceName(y), 'tr')), [accounts])
  const catOptions = useMemo(() => [...new Set(accounts.flatMap((a) => (a.scope && !a.scope.allCategories ? a.scope.categoryIds : [])))].sort(), [accounts])

  const base = useMemo(() => {
    const q = fold(f.q)
    return accounts.filter((a) => {
      if (q) {
        const hay = fold(`${a.displayName} ${a.username ?? ''} ${citiesOf(a).map(provinceName).join(' ')} ${PLATFORM[a.platform].label} ${brandLabel.get(brandOf(a)) ?? ''}`)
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
      if (f.yetki === 'eksik' && missingCaps(a).length === 0) return false
      if (f.yetki === 'dogrulanmamis' && unverifiedCaps(a).length === 0) return false
      if (f.yetki === 'tam' && (missingCaps(a).length > 0 || unverifiedCaps(a).length > 0)) return false
      return true
    })
  }, [accounts, f, brandLabel])
  const counts = useMemo(() => Object.fromEntries(PLATFORMS.map((p) => [p, base.filter((a) => a.platform === p).length])) as Record<Platform, number>, [base])
  const list = useMemo(() => {
    const load = (a: StudioAccount) => (a.workload?.awaitingMessages ?? 0) + (a.workload?.awaitingComments ?? 0)
    const byLoad = (x: StudioAccount, y: StudioAccount) => load(y) - load(x) || x.displayName.localeCompare(y.displayName, 'tr') || x.platform.localeCompare(y.platform)
    const rows = base.filter((a) => !f.p || a.platform === f.p)
    if (f.grup === 'yok') return rows.sort(byLoad)
    const rank = (k: string) => (k === GROUP_CENTRAL ? 0 : k === GROUP_MULTI ? 1 : 2)
    return rows.sort((x, y) => {
      const gx = groupOf(x)
      const gy = groupOf(y)
      return rank(gx) - rank(gy) || groupLabel(gx).localeCompare(groupLabel(gy), 'tr') || byLoad(x, y)
    })
  }, [base, f.p, f.grup])
  const visible = list.slice(0, shown)
  const groups = useMemo(() => {
    if (f.grup === 'yok') return [{ key: '', items: visible }]
    const out: Array<{ key: string; items: StudioAccount[] }> = []
    for (const a of visible) {
      const k = groupOf(a)
      const last = out[out.length - 1]
      if (last && last.key === k) last.items.push(a)
      else out.push({ key: k, items: [a] })
    }
    return out
  }, [visible, f.grup])
  const groupTotals = useMemo(() => {
    const m = new Map<string, number>()
    for (const a of list) m.set(groupOf(a), (m.get(groupOf(a)) ?? 0) + 1)
    return m
  }, [list])
  const provinceCount = useMemo(() => new Set(accounts.flatMap(citiesOf)).size, [accounts])
  const activeMore = [f.il, f.bolge, f.marka, f.kat, f.durum, f.yetki].filter(Boolean).length
  const reset = () => {
    setF((x) => ({ ...readFilters(null), gorunum: x.gorunum, grup: x.grup }))
    setShown(PAGE)
  }
  const brandText = (a: StudioAccount) => brandLabel.get(brandOf(a)) ?? ''

  if (error) return <ErrorBox error={error} onRetry={() => void reload()} />
  return (
    <div className="mx-auto w-full max-w-[1680px] px-3 py-4 sm:px-5 lg:px-6">
      {/* Araç çubuğu: arama · hızlı süzgeçler · görünüm */}
      <div className="flex flex-wrap items-center gap-2">
        <SearchBox value={f.q} onChange={(v) => set('q', v)} placeholder="Hesap, il veya marka ara…" className="w-full sm:w-[300px]" />
        <button type="button" onClick={() => setMore((v) => !v)} aria-expanded={more} className={cn(btnSecondary, 'lg:hidden max-sm:px-2.5', activeMore && 'border-[rgb(var(--color-brand))]')} aria-label="Süzgeçler">
          <SlidersHorizontal className="h-4 w-4" aria-hidden /> <span className="max-sm:hidden">Süzgeçler</span>{activeMore ? ` (${activeMore})` : ''}
        </button>
        <Toggle on={f.msg} onClick={() => set('msg', !f.msg)} disabled={!central} title={central ? undefined : 'Mesaj sayıları yalnız merkez yöneticiye açık'} icon={<InboxIcon className="h-4 w-4" aria-hidden />} label="Cevap bekleyen mesaj" short="Mesaj" />
        <Toggle on={f.yorum} onClick={() => set('yorum', !f.yorum)} disabled={!central} icon={<MessageSquare className="h-4 w-4" aria-hidden />} label="Cevap bekleyen yorum" short="Yorum" />
        <Toggle on={f.yetki === 'eksik'} onClick={() => set('yetki', f.yetki === 'eksik' ? '' : 'eksik')} warn icon={<AlertTriangle className="h-4 w-4" aria-hidden />} label="Eksik izin" />
        <div className="ml-auto flex items-center gap-1">
          <button type="button" onClick={() => set('grup', f.grup === 'il' ? 'yok' : 'il')} aria-pressed={f.grup === 'il'} className={cn(btnGhost, 'h-8 px-2.5 text-[12.5px]', f.grup === 'il' && 'bg-[rgb(var(--color-surface))]')} title="Hesapları il başlıklarıyla grupla">
            <MapPin className="h-4 w-4" aria-hidden /> <span className="max-sm:hidden">İle göre grupla</span>
          </button>
          <button type="button" onClick={() => openWizard(!adding)} disabled={!me.data} aria-expanded={adding} title={me.error ? `Yetkiler okunamadı: ${me.error}` : 'Yeni hesap bağla'} aria-label="Yeni hesap ekle" className={cn(btnPrimary, 'h-8 px-2.5 text-[12.5px]')}>
            <Plus className="h-4 w-4" aria-hidden /> <span className="max-sm:hidden">Yeni hesap ekle</span>
          </button>
          <button type="button" onClick={() => void reload()} className={cn(btnGhost, 'h-8 w-8 px-0')} title="Yenile" aria-label="Hesapları yenile">
            <RefreshCw className="h-4 w-4" aria-hidden />
          </button>
          <div role="group" aria-label="Görünüm" className="flex rounded-lg border border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))] p-0.5">
            <ViewBtn on={f.gorunum === 'liste'} onClick={() => set('gorunum', 'liste')} icon={<List className="h-4 w-4" aria-hidden />} label="Liste" />
            <ViewBtn on={f.gorunum === 'kart'} onClick={() => set('gorunum', 'kart')} icon={<LayoutGrid className="h-4 w-4" aria-hidden />} label="Kart" />
          </div>
        </div>
      </div>

      {me.data ? (
        <div className="mt-3 empty:hidden [&>div:empty]:hidden">
          <SocialAccountsManager mode="admin" connectOnly me={me.data} wizardOpen={adding} onWizardOpenChange={openWizard} onAccountReturned={onReturned} />
        </div>
      ) : null}

      {/* Süzgeç satırı: geniş ekranda hep açık, dar ekranda «Süzgeçler» ile */}
      <div className={cn('mt-3 gap-2 sm:grid-cols-3 lg:grid-cols-6', more ? 'grid' : 'hidden lg:grid')}>
        <Select label="İl" value={f.il} onChange={(v) => set('il', v)} options={cityOptions.map((c) => [c, provinceName(c)])} empty="Tüm iller" />
        <Select label="Bölge" value={f.bolge} onChange={(v) => set('bolge', v)} options={TURKEY_REGIONS.map((r) => [r.id, r.name])} empty="Tüm bölgeler" />
        <Select label="Marka / sahip" value={f.marka} onChange={(v) => set('marka', v)} options={brandOptions} empty="Tüm markalar" />
        <Select label="Bağlantı durumu" value={f.durum} onChange={(v) => set('durum', v as Filters['durum'])} options={[['ready', 'Bağlı ve hazır'], ['attention', 'İşlem gerekli'], ['reconnect', 'Yeniden bağlanmalı'], ['paused', 'Duraklatıldı'], ['disconnected', 'Bağlı değil']]} empty="Tüm bağlantılar" />
        <Select label="Yetki" value={f.yetki} onChange={(v) => set('yetki', v as Yetki)} options={[['eksik', 'Eksik izni olan'], ['dogrulanmamis', 'Doğrulanmamış izni olan'], ['tam', 'İzinleri tam']]} empty="Tüm yetki durumları" />
        <Select label="Kategori" value={f.kat} onChange={(v) => set('kat', v)} options={catOptions.map((c) => [c, CATEGORY.get(c) ?? c])} empty="Tüm kategoriler" />
      </div>

      <div className="mt-3 flex min-w-0 items-center gap-2">
        <div className="flex min-w-0 flex-1 items-center gap-2 overflow-x-auto pb-1 [scrollbar-width:none]" role="tablist" aria-label="Platform">
          <Chip active={!f.p} onClick={() => set('p', '')} label="Tümü" count={base.length} />
          {PLATFORMS.filter((p) => counts[p] > 0 || f.p === p).map((p) => (
            <Chip key={p} active={f.p === p} onClick={() => set('p', p)} label={PLATFORM[p].label} count={counts[p]} glyph={p} />
          ))}
        </div>
        {activeMore ? (
          <button type="button" onClick={reset} className={cn(btnGhost, 'h-8 shrink-0 px-2 text-[12.5px] text-[rgb(var(--color-brand))]')}>
            <X className="h-3.5 w-3.5" aria-hidden /> Süzgeçleri temizle
          </button>
        ) : null}
      </div>
      <p className={cn('mt-1 text-[12px]', muted)}>
        <b className="text-[rgb(var(--color-text))]">{list.length}</b> hesap · {provinceCount}/{TOTAL_PROVINCES} ilde hesap var
      </p>

      {loading ? (
        <div className={cn(card, 'mt-3')}>
          <Skeleton rows={8} />
        </div>
      ) : list.length === 0 ? (
        <div className={cn(card, 'mt-3')}>
          <Empty icon={<Users />} title={accounts.length ? 'Süzgeçlere uyan hesap yok' : 'Görebildiğiniz hesap yok'} text={accounts.length ? 'Aramayı ya da süzgeçleri değiştirin.' : 'Size bağlı ya da yönetiminize verilmiş bir sosyal hesap bulunmuyor.'} action={accounts.length ? <button type="button" onClick={reset} className={btnSecondary}>Süzgeçleri temizle</button> : me.data ? <button type="button" onClick={() => openWizard(true)} className={btnPrimary}>Yeni hesap ekle</button> : undefined} />
        </div>
      ) : f.gorunum === 'kart' ? (
        <div className="mt-3 space-y-5">
          {groups.map((g) => (
            <section key={g.key || 'all'} aria-label={g.key ? groupLabel(g.key) : 'Hesaplar'}>
              {g.key ? <GroupHead k={g.key} n={groupTotals.get(g.key) ?? g.items.length} /> : null}
              <ul className="grid gap-3 [grid-template-columns:repeat(auto-fill,minmax(min(100%,300px),1fr))]">
                {g.items.map((a) => (
                  <AccountCard key={a.id} a={a} />
                ))}
              </ul>
            </section>
          ))}
        </div>
      ) : (
        <div className={cn(card, 'mt-3 overflow-hidden')}>
          {/* Geniş ekran: tablo · tablet ve telefonda: iki satırlı kompakt liste */}
          <table className="w-full table-fixed text-[13px] max-lg:hidden">
            <colgroup>
              <col />
              <col className="w-[150px] xl:w-[190px]" />
              <col className="w-[132px]" />
              <col className="w-[150px]" />
              <col className="w-[64px]" />
              <col className="w-[64px]" />
              <col className="w-[64px]" />
            </colgroup>
            <thead className="bg-[rgb(var(--color-surface)/0.7)]">
              <tr className={cn('border-b border-[rgb(var(--color-border))] text-left text-[11px] font-semibold uppercase tracking-wide', muted)}>
                <th className="px-3 py-2">Hesap</th>
                <th className="px-2 py-2">İl / marka</th>
                <th className="px-2 py-2">Bağlantı</th>
                <th className="px-2 py-2">İzinler</th>
                <th className="px-2 py-2 text-right" title="Cevap bekleyen özel mesaj">Mesaj</th>
                <th className="px-2 py-2 text-right" title="Cevap bekleyen yorum">Yorum</th>
                <th className="px-3 py-2 text-right" title="Planlı paylaşım">Plan</th>
              </tr>
            </thead>
            {groups.map((g) => (
              <tbody key={g.key || 'all'} className="divide-y divide-[rgb(var(--color-border)/0.7)]">
                {g.key ? (
                  <tr className="bg-[rgb(var(--color-surface)/0.45)]">
                    <th colSpan={7} scope="rowgroup" className="border-y border-[rgb(var(--color-border))] px-3 py-1.5 text-left">
                      <GroupHead k={g.key} n={groupTotals.get(g.key) ?? g.items.length} inline />
                    </th>
                  </tr>
                ) : null}
                {g.items.map((a) => (
                  <AccountTr key={a.id} a={a} brand={brandText(a)} />
                ))}
              </tbody>
            ))}
          </table>
          <div className="lg:hidden">
            {groups.map((g) => (
              <div key={g.key || 'all'}>
                {g.key ? (
                  <div className="border-b border-[rgb(var(--color-border))] bg-[rgb(var(--color-surface)/0.45)] px-3 py-1.5">
                    <GroupHead k={g.key} n={groupTotals.get(g.key) ?? g.items.length} inline />
                  </div>
                ) : null}
                <ul className="divide-y divide-[rgb(var(--color-border)/0.7)]">
                  {g.items.map((a) => (
                    <AccountRow key={a.id} a={a} brand={brandText(a)} />
                  ))}
                </ul>
              </div>
            ))}
          </div>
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
        {Math.min(shown, list.length)} / {list.length} hesap gösteriliyor. {central ? `Sayaçlar: son ${workloadAt ? fmtAgo(workloadAt) : '—'} önce okundu; «cevap bekleyen» NaHaber üzerinden cevaplanmamış demektir.` : 'Mesaj ve yorum sayaçları yalnız merkez sosyal medya yöneticisine görünür.'}
      </p>
    </div>
  )
}

function Toggle({ on, onClick, icon, label, short, disabled, title, warn }: { on: boolean; onClick: () => void; icon: React.ReactNode; label: string; short?: string; disabled?: boolean; title?: string; warn?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={on}
      disabled={disabled}
      title={title}
      className={cn(btnSecondary, 'h-9 max-sm:px-2.5 max-sm:text-[12.5px]', on && (warn ? 'border-amber-500 bg-amber-500/10 text-amber-800 dark:text-amber-300' : 'border-[rgb(var(--color-brand))] bg-[rgb(var(--color-brand)/0.08)] text-[rgb(var(--color-brand))]'))}
    >
      {icon} <span className={short ? 'max-sm:hidden' : undefined}>{label}</span>
      {short ? <span className="sm:hidden">{short}</span> : null}
    </button>
  )
}

function ViewBtn({ on, onClick, icon, label }: { on: boolean; onClick: () => void; icon: React.ReactNode; label: string }) {
  return (
    <button type="button" aria-pressed={on} onClick={onClick} className={cn('flex h-7 items-center gap-1.5 rounded-md px-2 text-[12.5px] font-semibold', on ? 'bg-[rgb(var(--admin-sidebar))] text-white dark:bg-[rgb(var(--color-surface))]' : muted, focus)} aria-label={`${label} görünümü`}>
      {icon}
      <span className="max-sm:hidden">{label}</span>
    </button>
  )
}

function GroupHead({ k, n, inline }: { k: string; n: number; inline?: boolean }) {
  const region = k.startsWith('__') ? null : TURKEY_REGIONS.find((r) => r.id === regionOf(k))?.name
  return (
    <h3 className={cn('flex items-center gap-2 text-[12.5px] font-bold', !inline && 'mb-2')}>
      {k.startsWith('__') ? <Building2 className="h-3.5 w-3.5 text-[rgb(var(--color-brand))]" aria-hidden /> : <MapPin className="h-3.5 w-3.5 text-[rgb(var(--color-brand))]" aria-hidden />}
      <span className="normal-case tracking-normal text-[rgb(var(--color-text))]">{groupLabel(k)}</span>
      {region ? <span className={cn('font-normal normal-case', muted)}>{region}</span> : null}
      <span className={cn('ml-auto font-semibold normal-case tabular-nums', muted)}>{n} hesap</span>
    </h3>
  )
}

/** İzin özeti: eksik (kırmızı ✕), doğrulanmamış (sarı kesikli halka) ve tam (yeşil ✓) ayrı, metinle. */
function PermSummary({ a, compact }: { a: StudioAccount; compact?: boolean }) {
  const miss = missingCaps(a)
  const unk = unverifiedCaps(a)
  if (!miss.length && !unk.length)
    return (
      <span className="inline-flex items-center gap-1 text-[12.5px] font-medium text-emerald-700 dark:text-emerald-300">
        <CheckCircle2 className="h-3.5 w-3.5" aria-hidden /> Tam
      </span>
    )
  return (
    <span className={cn('flex min-w-0 gap-1', compact ? 'flex-row flex-wrap' : 'flex-col')}>
      {miss.length ? (
        <Link href={accountHref(a.id, 'ayarlar')} title={`Eksik: ${miss.map((k) => CAPABILITY_LABEL[k]).join(', ')}`} className="inline-flex items-center gap-1 truncate text-[12.5px] font-semibold text-red-700 hover:underline dark:text-red-300">
          <XCircle className="h-3.5 w-3.5 shrink-0" aria-hidden /> {miss.length} eksik
        </Link>
      ) : null}
      {unk.length ? (
        <span title={`Doğrulanmadı: ${unk.map((k) => CAPABILITY_LABEL[k]).join(', ')}`} className="inline-flex items-center gap-1 truncate text-[12.5px] font-medium text-amber-800 dark:text-amber-300">
          <CircleDashed className="h-3.5 w-3.5 shrink-0" aria-hidden /> {unk.length} doğrulanmadı
        </span>
      ) : null}
    </span>
  )
}

function WorkNum({ href, n, title }: { href: string; n: number | null | undefined; title: string }) {
  if (n === null || n === undefined)
    return (
      <span className={muted} title="Yetkiniz yok ya da okunamadı">
        —
      </span>
    )
  return (
    <Link href={href} title={title} className={cn('inline-flex min-w-7 justify-end rounded px-1 font-semibold tabular-nums hover:underline', n ? 'text-[rgb(var(--color-text))]' : 'font-normal text-[rgb(var(--color-muted))]')}>
      {n}
    </Link>
  )
}

function AccountTr({ a, brand }: { a: StudioAccount; brand: string }) {
  const w = a.workload
  const city = citiesOf(a)
  return (
    <tr className="hover:bg-[rgb(var(--color-surface)/0.6)]">
      <td className="px-3 py-2">
        <Link href={accountHref(a.id)} className={cn('flex min-w-0 items-center gap-2.5 rounded-md', focus)}>
          <AccountAvatar account={a} size={32} />
          <span className="min-w-0">
            <span className="block truncate font-semibold">{a.displayName}</span>
            <span className={cn('block truncate text-[12px]', muted)}>
              {a.username ? `@${a.username}` : 'Sayfa'} · {PLATFORM[a.platform].label}
            </span>
          </span>
        </Link>
      </td>
      <td className="px-2 py-2">
        <span className="block truncate">{city.length > 1 ? `${city.length} il` : city[0] ? provinceName(city[0]) : 'Ulusal'}</span>
        <span className={cn('block truncate text-[12px]', muted)}>{brand}</span>
      </td>
      <td className="px-2 py-2">
        <StatePill a={a} />
      </td>
      <td className="px-2 py-2">
        <PermSummary a={a} />
      </td>
      <td className="px-2 py-2 text-right">
        <WorkNum href={accountHref(a.id, 'mesajlar')} n={w?.awaitingMessages} title="Cevap bekleyen mesaj" />
      </td>
      <td className="px-2 py-2 text-right">
        <WorkNum href={accountHref(a.id, 'yorumlar')} n={w?.awaitingComments} title="Cevap bekleyen yorum" />
      </td>
      <td className="px-3 py-2 text-right">
        <WorkNum href={accountHref(a.id, 'takvim')} n={w?.scheduled} title="Planlı paylaşım" />
      </td>
    </tr>
  )
}

function Select({ label, value, onChange, options, empty = 'Tümü' }: { label: string; value: string; onChange: (v: string) => void; options: Array<[string, string]>; empty?: string }) {
  return (
    <label className="flex min-w-0 flex-col text-[12px] font-semibold">
      <span className="sr-only">{label}</span>
      <select value={value} onChange={(e) => onChange(e.target.value)} title={label} className={cn('h-9 min-w-0 rounded-lg border bg-[rgb(var(--color-card))] px-2 text-[13px]', value ? 'border-[rgb(var(--color-brand)/0.6)] font-semibold text-[rgb(var(--color-text))]' : 'border-[rgb(var(--color-border))] font-normal', focus)}>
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
    <button type="button" role="tab" aria-selected={active} onClick={onClick} className={cn('inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full border px-3 text-[13px] font-semibold transition-colors', active ? 'border-transparent bg-[rgb(var(--admin-sidebar))] text-white dark:bg-white dark:text-[rgb(var(--admin-sidebar))]' : 'border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))] hover:bg-[rgb(var(--color-surface))]', focus)}>
      {/* Siyah logolu platformlar (Threads, TikTok) koyu temada görünmez olmasın: metin rengini kullanır */}
      {glyph ? <span style={{ color: active || glyph === 'threads' || glyph === 'tiktok' ? undefined : PLATFORM[glyph].color }}><PlatformGlyph p={glyph} /></span> : null}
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
  const unk = unverifiedCaps(a)
  if (!miss.length && !unk.length) return null
  return (
    <div className="space-y-1">
      {miss.length ? (
        <Link href={accountHref(a.id, 'ayarlar')} className="flex items-center gap-1.5 rounded-md bg-red-500/10 px-2 py-1 text-[12px] font-medium text-red-800 hover:underline dark:text-red-300">
          <XCircle className="h-3.5 w-3.5 shrink-0" aria-hidden />
          <span className="truncate">Eksik izin: {miss.map((k) => CAPABILITY_LABEL[k]).join(', ')}</span>
        </Link>
      ) : null}
      {unk.length ? (
        <p className="flex items-center gap-1.5 rounded-md bg-amber-500/10 px-2 py-1 text-[12px] font-medium text-amber-800 dark:text-amber-300" title="Eski bağlantı: izin listesi kaydedilmemiş">
          <CircleDashed className="h-3.5 w-3.5 shrink-0" aria-hidden />
          <span className="truncate">Doğrulanmadı: {unk.map((k) => CAPABILITY_LABEL[k]).join(', ')}</span>
        </p>
      ) : null}
    </div>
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

function AccountRow({ a, brand }: { a: StudioAccount; brand: string }) {
  const w = a.workload
  const city = citiesOf(a)
  return (
    <li className="px-3 py-2.5">
      <div className="flex min-w-0 items-center gap-2.5">
        <Link href={accountHref(a.id)} className={cn('flex min-w-0 flex-1 items-center gap-2.5 rounded-md', focus)}>
          <AccountAvatar account={a} size={34} />
          <span className="min-w-0">
            <span className="block truncate text-[13.5px] font-semibold">{a.displayName}</span>
            <span className={cn('block truncate text-[12px]', muted)}>
              {a.username ? `@${a.username}` : PLATFORM[a.platform].label}
              {city.length > 1 ? ` · ${city.length} il` : city[0] ? ` · ${provinceName(city[0])}` : ''}
              {brand ? ` · ${brand}` : ''}
            </span>
          </span>
        </Link>
        <StatePill a={a} />
      </div>
      <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 pl-[44px] text-[12.5px]">
        <span className="inline-flex items-center gap-1" title="Cevap bekleyen mesaj">
          <InboxIcon className={cn('h-3.5 w-3.5', muted)} aria-hidden /> <WorkNum href={accountHref(a.id, 'mesajlar')} n={w?.awaitingMessages} title="Cevap bekleyen mesaj" />
        </span>
        <span className="inline-flex items-center gap-1" title="Cevap bekleyen yorum">
          <MessageSquare className={cn('h-3.5 w-3.5', muted)} aria-hidden /> <WorkNum href={accountHref(a.id, 'yorumlar')} n={w?.awaitingComments} title="Cevap bekleyen yorum" />
        </span>
        <span className="inline-flex items-center gap-1" title="Planlı paylaşım">
          <CalendarClock className={cn('h-3.5 w-3.5', muted)} aria-hidden /> <WorkNum href={accountHref(a.id, 'takvim')} n={w?.scheduled} title="Planlı paylaşım" />
        </span>
        <span className="ml-auto">
          <PermSummary a={a} compact />
        </span>
      </div>
    </li>
  )
}
