'use client'

/**
 * Manual share target picker (Görev 17 / 18 EK) — shared by the news list
 * popover (desktop), the mobile share sheet and the social composer.
 *
 * - One checkbox per connected account; several accounts per platform may be
 *   chosen. Nothing is preselected; a platform with no ticked account is simply
 *   not published to.
 * - No «Onyeditivi (mevcut bağlantı)» / legacy option.
 * - The list comes from /api/social/targets?newsId=…&formats=…: the user's
 *   permitted accounts with this news item's own location, the account's
 *   post/story scope, connection health, supported formats and the shared
 *   ledger (already published / uncertain) evaluated per account. The server
 *   re-checks everything at publish time.
 * - Accounts that cannot be chosen stay visible with their reason.
 * - When the news item or format changes, selections are re-validated; any
 *   target that is no longer eligible is removed and reported.
 */
import { useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { auth } from '@/lib/firebase/auth'
import { useIsMobileAdminViewport } from '@/hooks/useIsMobileAdminViewport'
import { cn } from '@/lib/utils'

export type TargetPlatform = 'facebook' | 'instagram' | 'threads' | 'youtube'
/** platform → selected account ids (empty = not published on that platform). */
export type TargetSelection = Record<TargetPlatform, string[]>
export const EMPTY_TARGETS: TargetSelection = { facebook: [], instagram: [], threads: [], youtube: [] }

export type TargetOption = {
  accountId: string
  platform: TargetPlatform
  displayName: string
  username: string | null
  ownerKind: string
  citySlug: string | null
  selectable: boolean
  code: string | null
  reason: string | null
  /** UI-OS-1: seçilebilir hesapta neden uygun olduğu (yalnız gösterim) */
  matchReason?: string | null
  reconnect: boolean
  canManage: boolean
  ledger?: Array<{ format: string; status: string; externalPostId: string | null }>
  /** YENİDEN GÖNDER: daha önce yayımlanmış, editörün seçimiyle yeniden gönderilecek */
  republish?: boolean
}

export const PLATFORM_NAME: Record<TargetPlatform, string> = { facebook: 'Facebook', instagram: 'Instagram', threads: 'Threads', youtube: 'YouTube' }

export function accountLabel(o: Pick<TargetOption, 'displayName' | 'username'>): string {
  return o.username ? `${o.displayName} (@${o.username})` : o.displayName
}

/** Selected targets → `{ platform: accountId[] }` for the API (only chosen ones). */
export function explicitTargets(sel: TargetSelection): Partial<Record<TargetPlatform, string[]>> {
  return Object.fromEntries(Object.entries(sel).filter(([, v]) => v.length > 0)) as Partial<Record<TargetPlatform, string[]>>
}

export function targetCount(sel: TargetSelection): number {
  return sel.facebook.length + sel.instagram.length + sel.threads.length + sel.youtube.length
}

/** Platform flags derived from the selection (a platform is on only if it has targets). */
export function platformsOf(sel: TargetSelection) {
  return { facebook: sel.facebook.length > 0, instagram: sel.instagram.length > 0, threads: sel.threads.length > 0, youtube: sel.youtube.length > 0, twitter: false }
}

/** «Instagram · NaHaber Antalya (@antalya_nahaber_com)» lines for confirmations. */
export function selectedLabels(sel: TargetSelection, options: TargetOption[]): string[] {
  const byId = new Map(options.map((o) => [o.accountId, o]))
  return (Object.keys(sel) as TargetPlatform[]).flatMap((p) => sel[p].map((id) => `${PLATFORM_NAME[p]} · ${byId.has(id) ? accountLabel(byId.get(id)!) : id}`))
}

/**
 * İLGİSİZ HESAPLAR (Aralık 2026): haberin konumu / kategorisi / editör kapsamı ya da biçim kapsamı
 * dışında kalan hesaplar. «Zaten yayımlandı», «yeniden bağla» gibi durumlar ilgisiz sayılmaz (bilgi verir).
 */
export function isIrrelevantTarget(o: Pick<TargetOption, 'selectable' | 'code'>): boolean {
  if (o.selectable || !o.code) return false
  return o.code.startsWith('outside_') || o.code === 'format_not_allowed'
}

/** «İlgisizleri gizle» tercihi tarayıcıda kalır: bir kez açılınca kapatılana kadar her haberde geçerli. */
export const HIDE_IRRELEVANT_KEY = 'nahaber:targets-hide-irrelevant'

function useHideIrrelevant(): [boolean, (v: boolean) => void] {
  const [hide, setHide] = useState(false)
  useEffect(() => {
    try {
      setHide(localStorage.getItem(HIDE_IRRELEVANT_KEY) === '1')
    } catch {
      /* depolama kapalı */
    }
  }, [])
  const set = (v: boolean) => {
    setHide(v)
    try {
      if (v) localStorage.setItem(HIDE_IRRELEVANT_KEY, '1')
      else localStorage.removeItem(HIDE_IRRELEVANT_KEY)
    } catch {
      /* yok */
    }
  }
  return [hide, set]
}

type LoadState = { kind: 'loading' } | { kind: 'error'; message: string } | { kind: 'ok'; options: TargetOption[] }

export function ComposerTargetPicker({
  newsId,
  mode,
  republish = false,
  value,
  onChange,
  onOptions,
  include,
}: {
  republish?: boolean
  newsId: string
  mode: 'post' | 'story' | 'both' | 'reel' | 'video_story'
  value: TargetSelection
  onChange: (next: TargetSelection) => void
  /** Lets the caller show the chosen account names in its confirmation. */
  onOptions?: (options: TargetOption[]) => void
  /** Optional narrowing (e.g. a publisher's own accounts on the publisher page). */
  include?: (o: TargetOption) => boolean
}) {
  const [state, setState] = useState<LoadState>({ kind: 'loading' })
  const [dropped, setDropped] = useState<string[]>([])
  const [hideIrrelevant, setHideIrrelevant] = useHideIrrelevant()
  const isPhone = useIsMobileAdminViewport() === true
  const [find, setFind] = useState('')
  const formats = mode === 'both' ? 'post,story' : mode
  const valueRef = useRef(value)
  valueRef.current = value

  useEffect(() => {
    let cancelled = false
    setState({ kind: 'loading' })
    void (async () => {
      try {
        const token = (await auth.currentUser?.getIdToken()) ?? ''
        const res = await fetch(`/api/social/targets?newsId=${encodeURIComponent(newsId)}&formats=${formats}${republish ? '&republish=1' : ''}`, {
          headers: { Authorization: `Bearer ${token}` },
          credentials: 'same-origin',
        })
        const body = (await res.json().catch(() => null)) as { options?: TargetOption[]; error?: string } | null
        if (cancelled) return
        if (!res.ok || !body?.options) return setState({ kind: 'error', message: res.status === 401 ? 'Oturum gerekli' : 'Hesaplar yüklenemedi' })
        const options = include ? body.options.filter(include) : body.options
        setState({ kind: 'ok', options })
        onOptions?.(options)
        // Re-validate the current selection against the fresh evaluation.
        const ok = new Set(options.filter((o) => o.selectable).map((o) => o.accountId))
        const byId = new Map(options.map((o) => [o.accountId, o]))
        const cur = valueRef.current
        const gone: string[] = []
        const next: TargetSelection = { facebook: [], instagram: [], threads: [], youtube: [] }
        for (const p of Object.keys(next) as TargetPlatform[]) {
          for (const id of cur[p] ?? []) {
            if (ok.has(id)) next[p].push(id)
            else gone.push(`${PLATFORM_NAME[p]} · ${byId.has(id) ? accountLabel(byId.get(id)!) : id}${byId.get(id)?.reason ? ` — ${byId.get(id)!.reason}` : ''}`)
          }
        }
        setDropped(gone)
        if (gone.length) onChange(next)
      } catch {
        if (!cancelled) setState({ kind: 'error', message: 'Hesaplar yüklenemedi' })
      }
    })()
    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [newsId, republish, formats])

  // YouTube: yalnız Reels videosu (Shorts). Gönderi / hikâye / video hikâye YouTube API'sinde yok.
  const platforms = useMemo<TargetPlatform[]>(() => (mode === 'post' || mode === 'both' ? ['facebook', 'instagram', 'threads'] : mode === 'reel' ? ['facebook', 'instagram', 'threads', 'youtube'] : ['facebook', 'instagram']), [mode])

  if (state.kind === 'loading') return <p className="text-xs text-[rgb(var(--color-muted))]">Hesaplar yükleniyor…</p>
  if (state.kind === 'error') return <p className="text-xs text-red-700 dark:text-red-300">{state.message}. Paylaşım yapılmaz.</p>

  const toggle = (p: TargetPlatform, id: string) => {
    const has = value[p].includes(id)
    onChange({ ...value, [p]: has ? value[p].filter((x) => x !== id) : [...value[p], id] })
  }
  const any = state.options.length > 0
  const count = targetCount(value)
  const selectableIn = (p: TargetPlatform) => state.options.filter((o) => o.platform === p && o.selectable).map((o) => o.accountId)
  const selectAll = () => {
    const next: TargetSelection = { facebook: [], instagram: [], threads: [], youtube: [] }
    for (const p of platforms) next[p] = selectableIn(p)
    onChange(next)
  }
  const allSelectable = platforms.reduce((n, p) => n + selectableIn(p).length, 0)
  const chosen = selectedLabels(value, state.options)
  const irrelevantCount = state.options.filter((o) => platforms.includes(o.platform) && isIrrelevantTarget(o)).length
  const needle = find.trim().toLocaleLowerCase('tr')
  const found = (o: TargetOption) => !needle || accountLabel(o).toLocaleLowerCase('tr').includes(needle)
  const renderRow = (p: TargetPlatform, o: TargetOption) => {
    const on = value[p].includes(o.accountId)
    if (isPhone && o.selectable) {
      return (
        <label key={o.accountId} className={cn('flex min-h-[60px] cursor-pointer items-center gap-3 rounded-xl border bg-[rgb(var(--color-card))] px-3 py-2', on ? 'border-[rgb(var(--color-brand))]' : 'border-[rgb(var(--color-border))]')}>
          <span className="min-w-0 flex-1">
            <span className="block break-words text-[15px] font-medium text-[rgb(var(--color-text))]">{accountLabel(o)}</span>
            <span className={cn('block text-[13px]', o.republish ? 'text-amber-800 dark:text-[#EDB64F]' : 'text-[rgb(var(--color-muted))]')}>{o.republish ? 'Daha önce paylaşıldı, yeniden gönderilecek' : o.matchReason ? `${o.matchReason} · Uygun` : 'Uygun'}</span>
          </span>
          <input type="checkbox" className="order-first" checked={on} onChange={() => toggle(p, o.accountId)} />
        </label>
      )
    }
    return (
      <div key={o.accountId} className={cn('rounded-md px-1.5 py-1', on && 'bg-blue-50 dark:bg-blue-950/30')}>
        <label className={cn('flex items-center gap-2 text-xs', o.selectable ? 'cursor-pointer' : 'opacity-60')}>
          <input type="checkbox" disabled={!o.selectable} checked={on} onChange={() => toggle(p, o.accountId)} />
          <span className="font-semibold text-[rgb(var(--color-text))]">{accountLabel(o)}</span>
        </label>
        {o.selectable && o.republish ? (
          <p className="ml-5 text-[11px] font-semibold text-amber-700 dark:text-amber-300">Daha önce paylaşıldı · yeniden gönderilecek</p>
        ) : null}
        {o.selectable && o.matchReason ? (
          <p className="ml-5 text-[11px] text-[rgb(var(--color-muted))]">Uygun: {o.matchReason}</p>
        ) : null}
        {!o.selectable && (
          <p className="ml-5 text-[11px] text-amber-700 dark:text-amber-300">
            {o.reason}
            {o.reconnect && o.canManage && (
              <>
                {' · '}
                <Link href={o.ownerKind === 'user' || o.ownerKind === 'publisher' ? '/settings/social' : '/admin/social/accounts'} className="font-semibold underline max-lg:inline-flex max-lg:min-h-11 max-lg:items-center max-lg:text-[14px]">
                  Yeniden bağla
                </Link>
              </>
            )}
          </p>
        )}
      </div>
    )
  }
  /** Telefon: yalnız seçilebilen hesaplar listelenir; ötekiler nedeniyle birlikte tek satırda katlı durur. */
  const closed = isPhone ? state.options.filter((o) => platforms.includes(o.platform) && !o.selectable) : []
  return (
    <div className="space-y-2" aria-label="Hedef hesaplar">
      {!any && (
        <p className="text-xs text-[rgb(var(--color-muted))]">
          Kullanabileceğiniz bağlı hesap yok — paylaşım yapılmaz.{' '}
          <Link href="/admin/social/accounts" className="font-semibold text-[rgb(var(--color-text))] underline">
            Önce hesap bağla
          </Link>
        </p>
      )}
      {dropped.length > 0 && (
        <div role="status" className="rounded-md bg-amber-50 px-2 py-1.5 text-[11px] text-amber-900 dark:bg-amber-950/40 dark:text-amber-100">
          <p className="font-semibold">Artık uygun olmayan hedefler seçimden çıkarıldı:</p>
          <ul className="list-disc pl-4">
            {dropped.map((d) => (
              <li key={d}>{d}</li>
            ))}
          </ul>
        </div>
      )}
      {irrelevantCount > 0 && !isPhone && (
        <label className="flex cursor-pointer items-center gap-2 rounded-md border border-[rgb(var(--color-border))] px-2 py-1.5 text-[11px]">
          <input type="checkbox" checked={hideIrrelevant} onChange={(e) => setHideIrrelevant(e.target.checked)} />
          <span className="font-semibold text-[rgb(var(--color-text))]">İlgisiz hesapları gizle</span>
          <span className="text-[rgb(var(--color-muted))]">
            {hideIrrelevant ? `${irrelevantCount} hesap gizli (konum / kategori kapsamı dışı) · her haberde gizli kalır` : `${irrelevantCount} hesap bu haberin kapsamı dışında`}
          </span>
        </label>
      )}
      {isPhone && allSelectable > 1 ? (
        <div className="space-y-2">
          <input type="search" value={find} onChange={(e) => setFind(e.target.value)} aria-label="Hesap adı ara" placeholder="Hesap adı ara" className="h-12 w-full rounded-[10px] border border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))] px-3 text-[16px]" />
          <label className="flex min-h-12 cursor-pointer items-center gap-3 px-3 text-[15px]">
            Uygun {allSelectable} hesabın tümünü seç
            <input type="checkbox" className="order-first" checked={count === allSelectable} onChange={(e) => (e.target.checked ? selectAll() : onChange({ facebook: [], instagram: [], threads: [], youtube: [] }))} />
          </label>
        </div>
      ) : null}
      {allSelectable > 1 && !isPhone && (
        <div className="flex items-center gap-2 text-[11px]">
          <button type="button" onClick={selectAll} className="rounded-md bg-[rgb(var(--color-brand))] px-2 py-1 font-bold text-white">
            Uygun hepsini seç ({allSelectable})
          </button>
          {count > 0 && (
            <button type="button" onClick={() => onChange({ facebook: [], instagram: [], threads: [], youtube: [] })} className="font-semibold text-[rgb(var(--color-muted))] underline">
              Temizle
            </button>
          )}
        </div>
      )}
      {platforms.map((p) => {
        const opts = state.options.filter((o) => o.platform === p && (isPhone ? o.selectable && found(o) : !(hideIrrelevant && isIrrelevantTarget(o))))
        if (opts.length === 0) return null
        const sel = selectableIn(p)
        const allOn = sel.length > 0 && sel.every((id) => value[p].includes(id))
        return (
          <fieldset key={p} className={isPhone ? 'space-y-2' : 'space-y-0.5'}>
            <legend className={cn('flex w-full items-center justify-between', isPhone ? 'pb-1 text-[15px] font-semibold text-[rgb(var(--color-text))]' : 'text-[10px] font-bold uppercase tracking-wide text-[rgb(var(--color-muted))]')}>
              <span>{isPhone ? `${PLATFORM_NAME[p]} · ${sel.length} uygun${value[p].length ? `, ${value[p].length} seçili` : ''}` : `${PLATFORM_NAME[p]} ${value[p].length > 0 ? `· ${value[p].length} seçili` : '· seçilmezse bu platformda paylaşılmaz'}`}</span>
              {sel.length > 1 && !isPhone && (
                <button type="button" onClick={() => onChange({ ...value, [p]: allOn ? [] : sel })} className="normal-case text-blue-700 underline dark:text-blue-300">
                  {allOn ? 'Hiçbiri' : `Tümü (${sel.length})`}
                </button>
              )}
            </legend>
            {opts.map((o) => renderRow(p, o))}
          </fieldset>
        )
      })}
      {isPhone && any && allSelectable === 0 ? <p className="text-[rgb(var(--color-text))]">Bu haber için uygun hesap yok.</p> : null}
      {closed.length > 0 && (
        <details className="rounded-md border border-[rgb(var(--color-border))] px-3">
          <summary className="flex min-h-11 cursor-pointer items-center justify-between gap-2 text-[14px] text-[rgb(var(--color-muted))]">
            <span>{closed.length} kapsam dışı hesap gizli</span>
            <span className="text-[rgb(var(--text-link))]">Nedenini gör</span>
          </summary>
          <div className="pb-2">{closed.map((o) => renderRow(o.platform, o))}</div>
        </details>
      )}
      {any && !isPhone && (
        <div className="rounded-md bg-[rgb(var(--color-surface))] px-2 py-1.5 text-[11px]">
          <p className="font-semibold text-[rgb(var(--color-text))]">Seçilen uygun hesaplar: {count} hedef</p>
          {chosen.length > 0 ? (
            <ul className="list-disc pl-4 text-[rgb(var(--color-muted))]">
              {chosen.map((c) => (
                <li key={c}>{c}</li>
              ))}
            </ul>
          ) : (
            <p className="text-[rgb(var(--color-muted))]">Henüz hesap seçilmedi; paylaşım yapılmaz.</p>
          )}
        </div>
      )}
    </div>
  )
}
