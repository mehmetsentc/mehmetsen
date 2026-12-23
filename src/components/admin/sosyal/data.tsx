'use client'

/**
 * Sosyal Stüdyo istemci veri katmanı.
 *  - useStudioQuery: adres değişince önceki istek iptal edilir; geç gelen eski yanıt yeni ekrana
 *    asla yazılmaz (sıra numarası). Kendiliğinden yenileme yok: yalnız açılışta, «Yenile» ile ve
 *    işlemden sonra (maliyet kontrolü).
 *  - StudioDataProvider: hesap listesi tek sefer okunur; profil fotoğrafları yalnız ekranda
 *    görünen kartlar için, 24'erli toplu istekle ve sunucu önbelleğinden gelir.
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { socialApi } from '@/components/social/socialClient'
import type { CapabilityKey } from '@/lib/social/accounts/capabilityMatrix'
import type { CapabilityState } from '@/lib/social/inbox/model'

export type ApiResult<T> = Awaited<ReturnType<typeof socialApi<T>>>

export function studioCall<T>(path: string, init: RequestInit = {}): Promise<ApiResult<T>> {
  return socialApi<T>(path, init)
}

export function useStudioQuery<T>(path: string | null) {
  const [state, setState] = useState<{ data: T | null; error: string | null; status: number; loading: boolean; at: number | null }>({ data: null, error: null, status: 0, loading: !!path, at: null })
  const seq = useRef(0)
  const ctrl = useRef<AbortController | null>(null)
  const load = useCallback(
    async (keep = false) => {
      ctrl.current?.abort()
      const my = ++seq.current
      if (!path) {
        setState({ data: null, error: null, status: 0, loading: false, at: null })
        return
      }
      const ac = new AbortController()
      ctrl.current = ac
      setState((s) => ({ ...s, data: keep ? s.data : null, loading: true, error: null }))
      const r = await socialApi<T>(path, { signal: ac.signal })
      if (my !== seq.current) return // eski yanıt: yeni ekrana yazılmaz
      setState(r.ok ? { data: r.data, error: null, status: 200, loading: false, at: Date.now() } : { data: null, error: r.error, status: r.status, loading: false, at: null })
    },
    [path],
  )
  useEffect(() => {
    void load()
    return () => ctrl.current?.abort()
  }, [load])
  const reload = useCallback(() => load(true), [load])
  return { ...state, reload }
}

// ── Hesaplar ────────────────────────────────────────────────────────────────

export type Platform = 'instagram' | 'facebook' | 'threads' | 'tiktok' | 'youtube'

export interface Workload {
  unreadMessages: number
  awaitingMessages: number
  awaitingComments: number
  scheduled: number
}

export interface StudioAccount {
  id: string
  platform: Platform
  displayName: string
  username: string | null
  ownerKind: 'user' | 'publisher' | 'central' | 'province' | 'workspace'
  ownership: { citySlug: string | null; publisherId: string | null; central: boolean }
  connectionMethod: string
  status: 'active' | 'paused' | 'needs_reauth' | 'disabled'
  statusReason: string | null
  platformAccountType: string | null
  tokenExpiresAt: number | null
  tokenWarning: boolean
  publishBlocker: string | null
  permissionsVerifiedAt: number | null
  connectionCheckedAt: number | null
  tokenRefreshedAt: number | null
  canManage: boolean
  canPublish: boolean
  formats: string[]
  /** Reels / video hikâye (sunucu: supportsReel). Eski yanıtta yoksa bilinmiyor sayılır, engel üretmez. */
  videoFormats?: string[]
  scope: { geo: { kind: string; citySlugs?: string[]; citySlug?: string; districtSlugs?: string[] }; allCategories: boolean; categoryIds: string[] } | null
  capabilities: Array<{ key: CapabilityKey; state: CapabilityState; missing: string[] }>
  avatarUrl?: string | null
  workload: Workload | null
}

type AccountsPayload = { generatedAt: number; central: boolean; workloadAt: number | null; accounts: StudioAccount[] }

interface StudioData {
  loading: boolean
  error: string | null
  central: boolean
  generatedAt: number | null
  workloadAt: number | null
  accounts: StudioAccount[]
  byId: Map<string, StudioAccount>
  reload: () => Promise<void>
  avatar: (id: string) => string | null | undefined
  wantAvatars: (ids: string[]) => void
}

const Ctx = createContext<StudioData | null>(null)
export const useStudioData = () => {
  const v = useContext(Ctx)
  if (!v) throw new Error('StudioDataProvider yok')
  return v
}

export function StudioDataProvider({ children }: { children: ReactNode }) {
  const q = useStudioQuery<AccountsPayload>('/api/admin/social/studio/accounts')
  const [avatars, setAvatars] = useState<Record<string, string | null>>({})
  const asked = useRef(new Set<string>())
  const queue = useRef(new Set<string>())
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    const seed: Record<string, string | null> = {}
    for (const a of q.data?.accounts ?? []) if (a.avatarUrl !== undefined) seed[a.id] = a.avatarUrl
    if (Object.keys(seed).length) setAvatars((m) => ({ ...seed, ...m }))
  }, [q.data])

  const flush = useCallback(async () => {
    timer.current = null
    const ids = [...queue.current]
    queue.current.clear()
    for (let i = 0; i < ids.length; i += 24) {
      const part = ids.slice(i, i + 24)
      const r = await socialApi<{ avatars: Record<string, string | null> }>('/api/admin/social/studio/avatars', { method: 'POST', body: JSON.stringify({ ids: part }) })
      if (r.ok) setAvatars((m) => ({ ...m, ...r.data.avatars }))
      else for (const id of part) asked.current.delete(id) // bir sonraki görünüşte yeniden denenir
    }
  }, [])

  const wantAvatars = useCallback(
    (ids: string[]) => {
      for (const id of ids) {
        if (asked.current.has(id)) continue
        asked.current.add(id)
        queue.current.add(id)
      }
      if (queue.current.size && !timer.current) timer.current = setTimeout(() => void flush(), 150)
    },
    [flush],
  )

  const accounts = useMemo(() => q.data?.accounts ?? [], [q.data])
  const value = useMemo<StudioData>(
    () => ({
      loading: q.loading && !q.data,
      error: q.error,
      central: q.data?.central ?? false,
      generatedAt: q.data?.generatedAt ?? null,
      workloadAt: q.data?.workloadAt ?? null,
      accounts,
      byId: new Map(accounts.map((a) => [a.id, a])),
      reload: q.reload,
      avatar: (id: string) => (id in avatars ? avatars[id] : undefined),
      wantAvatars,
    }),
    [q.loading, q.data, q.error, q.reload, accounts, avatars, wantAvatars],
  )
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

/** Bir hesabın kısa adı: @kullanıcı ya da görünen ad. */
export const handle = (a: Pick<StudioAccount, 'username' | 'displayName'>) => (a.username ? `@${a.username}` : a.displayName)

export const capOf = (a: StudioAccount, key: CapabilityKey) => a.capabilities.find((c) => c.key === key)?.state ?? 'unknown'

/** Eksik izin uyarısı gereken iş (yalnız «missing»; «unknown» eski bağlantı demektir, hata sayılmaz). */
export function missingCaps(a: StudioAccount): CapabilityKey[] {
  return a.capabilities.filter((c) => c.state === 'missing').map((c) => c.key)
}

export function newRequestId(): string {
  const b = new Uint8Array(12)
  crypto.getRandomValues(b)
  return `r${Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('')}`
}
