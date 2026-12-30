'use client'

/**
 * Oturum + çalışma alanı bağlamı. Seçili alan sekme bazındadır; önbellek alan
 * anahtarlıdır, alan değişince boşalır ve geç gelen eski yanıt atılır. Sunucu
 * bu seçime güvenmez: üyelik ve izin her istekte yeniden doğrulanır.
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { onAuthStateChanged } from 'firebase/auth'
import { auth } from '@/lib/firebase/auth'
import { readTabWorkspace, WorkspaceScopedCache, writeTabWorkspace } from '@/lib/social/workspace/clientScope'
import type { WorkspacePermission } from '@/lib/social/workspace/permissions'
import type { WorkspaceRole } from '@/lib/social/workspace/types'
import { studioFetch, type ApiResult } from './api'

export interface StudioWorkspace {
  id: string
  name: string
  kind: string
  logoUrl: string | null
  isTest: boolean
  expiresAt: number | null
  role: WorkspaceRole
  /** Sunucu bayrağı: bu alan platforma gönderebilir mi? Yalnız gösterim; sunucu yeniden denetler. */
  publishOpen: boolean
  /** Sunucu bayrağı: TikTok müşteri yayını açık mı? Kapalıyken arayüz TikTok'u yayın hedefi saymaz. */
  tiktokOpen: boolean
  approvalRequired: boolean
  /** Yayın saatlerinin yazıldığı ve gösterildiği saat dilimi. */
  timezone: string
  permissions: WorkspacePermission[]
}

interface Ctx {
  state: 'loading' | 'signed_out' | 'ready' | 'error'
  error: string | null
  email: string | null
  workspaces: StudioWorkspace[]
  workspace: StudioWorkspace | null
  choose(id: string): void
  leave(): void
  refresh(preferred?: string | null): Promise<void>
  cache: WorkspaceScopedCache<unknown>
}

const StudioContext = createContext<Ctx | null>(null)

export function StudioProvider({ children }: { children: React.ReactNode }) {
  const [uid, setUid] = useState<string | null | undefined>(undefined)
  const [email, setEmail] = useState<string | null>(null)
  const [list, setList] = useState<StudioWorkspace[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [selected, setSelected] = useState<string | null>(null)
  const cacheRef = useRef(new WorkspaceScopedCache<unknown>())

  const select = useCallback((id: string | null) => {
    cacheRef.current.switchTo(id)
    if (id) writeTabWorkspace(window.sessionStorage, id)
    setSelected(id)
  }, [])

  const refresh = useCallback(
    async (preferred?: string | null) => {
      const r = await studioFetch<{ workspaces: StudioWorkspace[] }>('')
      if (!r.ok) {
        setError(r.error)
        return
      }
      setError(null)
      setList(r.data.workspaces)
      const want = preferred ?? readTabWorkspace(window.sessionStorage)
      const rows = r.data.workspaces
      // Birden çok alan varsa ya da istenen alana erişim kalktıysa seçimi kullanıcı
      // yapar; sessizce başka bir alana geçilmez.
      select(rows.find((w) => w.id === want)?.id ?? (rows.length === 1 && !preferred ? rows[0]!.id : null))
    },
    [select],
  )

  useEffect(
    () =>
      onAuthStateChanged(auth, (u) => {
        // Başka bir kullanıcı geldiyse öncekinin verisi ekranda kalmaz.
        cacheRef.current.switchTo(null)
        setSelected(null)
        setList(null)
        setEmail(u?.email ?? null)
        setUid(u?.uid ?? null)
      }),
    [],
  )

  useEffect(() => {
    if (uid) void refresh(new URLSearchParams(window.location.search).get('ws'))
  }, [uid, refresh])

  const value = useMemo<Ctx>(
    () => ({
      state: uid === undefined ? 'loading' : uid === null ? 'signed_out' : error && !list ? 'error' : list ? 'ready' : 'loading',
      error,
      email,
      workspaces: list ?? [],
      workspace: list?.find((w) => w.id === selected) ?? null,
      choose: (id) => select(id),
      leave: () => select(null),
      refresh,
      cache: cacheRef.current,
    }),
    [uid, error, email, list, selected, refresh, select],
  )
  return <StudioContext.Provider value={value}>{children}</StudioContext.Provider>
}

export function useStudio(): Ctx {
  const c = useContext(StudioContext)
  if (!c) throw new Error('StudioProvider yok')
  return c
}

/** Seçili alanla çalışan sayfalar için: kabuk, alan seçilmeden bunları göstermez. */
export function useWorkspace(): { ws: StudioWorkspace; can(p: WorkspacePermission): boolean; call<T>(path: string, init?: Parameters<typeof studioFetch>[1]): Promise<ApiResult<T>> } {
  const { workspace, refresh } = useStudio()
  if (!workspace) throw new Error('Çalışma alanı seçilmedi')
  const id = workspace.id
  const call = useCallback(
    async <T,>(path: string, init?: Parameters<typeof studioFetch>[1]) => {
      const r = await studioFetch<T>(`/${id}${path}`, init)
      // Üyelik kaldırılmış ya da rol düşürülmüş olabilir: liste ve izinler yenilenir.
      if (!r.ok && (r.status === 403 || (r.status === 404 && r.code === 'not_found'))) void refresh(id)
      return r
    },
    [id, refresh],
  )
  return { ws: workspace, can: (p) => workspace.permissions.includes(p), call }
}

/** Alan anahtarlı GET. `reload` önbelleği atlar. */
export function useResource<T>(path: string | null): { data: T | null; error: string | null; loading: boolean; reload(): void } {
  const { cache } = useStudio()
  const { call } = useWorkspace()
  // Sonuç, ait olduğu yolla birlikte tutulur: yol değiştiği anda önceki sayfanın
  // satırları ve imleci yeni sayfa numarasıyla birlikte hiç gösterilmez.
  const [state, setState] = useState<{ path: string | null; data: T | null; error: string | null }>({ path: null, data: null, error: null })
  const [tick, setTick] = useState(0)

  useEffect(() => {
    if (path === null) return
    let live = true
    const requested = { workspaceId: cache.workspaceId, generation: cache.generation }
    void call<T>(path).then((r) => {
      if (!live) return
      if (!r.ok) return setState((s) => ({ path, data: s.path === path ? s.data : null, error: r.error }))
      if (cache.put(path, r.data, requested)) setState({ path, data: r.data, error: null })
    })
    return () => {
      live = false
    }
  }, [path, tick, cache, call])

  const own = path !== null && state.path === path
  const data = own ? state.data : path !== null ? ((cache.get(path) as T | undefined) ?? null) : null
  const error = own ? state.error : null
  const loading = path !== null && data === null && error === null

  return { data, error, loading, reload: () => setTick((t) => t + 1) }
}
