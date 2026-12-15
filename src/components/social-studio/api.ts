'use client'

import { auth } from '@/lib/firebase/auth'

export type ApiResult<T> = { ok: true; data: T } | { ok: false; status: number; code: string; error: string }

/** Kimlik başlıkta taşınır; jeton depoya ya da adrese yazılmaz. */
export async function studioFetch<T>(path: string, init: { method?: string; body?: unknown; form?: FormData } = {}): Promise<ApiResult<T>> {
  try {
    const token = await auth.currentUser?.getIdToken()
    if (!token) return { ok: false, status: 401, code: 'unauthorized', error: 'Oturumunuz kapandı. Yeniden giriş yapın.' }
    const res = await fetch(`/api/social-studio/workspaces${path}`, {
      method: init.method ?? 'GET',
      cache: 'no-store',
      headers: { Authorization: `Bearer ${token}`, ...(init.body !== undefined ? { 'Content-Type': 'application/json' } : {}) },
      body: init.form ?? (init.body !== undefined ? JSON.stringify(init.body) : undefined),
    })
    const body = (await res.json().catch(() => ({}))) as Record<string, unknown>
    if (res.ok) return { ok: true, data: body as T }
    return {
      ok: false,
      status: res.status,
      code: typeof body.code === 'string' ? body.code : 'error',
      error: typeof body.error === 'string' ? body.error : 'İşlem tamamlanamadı. Yeniden deneyin.',
    }
  } catch {
    return { ok: false, status: 0, code: 'network', error: 'Sunucuya ulaşılamadı. Bağlantınızı kontrol edip yeniden deneyin.' }
  }
}
