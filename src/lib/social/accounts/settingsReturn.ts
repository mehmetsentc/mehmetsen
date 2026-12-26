/**
 * Platform girişi dönüşü → girişin başlatıldığı ekran («Hesap Ayarları» sekmesi ya da «Hesaplarım»).
 *
 * OAuth dönüş adresi değişmez (`/admin/social/accounts`). Yeniden bağlamada dönüşü ve Facebook sayfa seçimini o ekran
 * işler, sonra hesabın sekmesine dönülür. Yeni hesap «Hesaplarım» ekranından bağlandıysa sonuç ve sayfa seçimi
 * doğrudan oraya taşınır. Kayıt yalnız bu tarayıcı sekmesinde durur ve tek kullanımlıktır; içinde hesap kimliği ve
 * saatten başka bir şey yoktur.
 */
import { BASE, accountHref } from '@/components/admin/sosyal/nav'

const KEY = 'sosyal.ayarDonusu'
const TTL_MS = 30 * 60_000
const ACCOUNT_ID = /^[a-z]+_[A-Za-z0-9_-]{1,64}$/

type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>
const session = (): Store | null => {
  try {
    return window.sessionStorage
  } catch {
    return null
  }
}

export function rememberSettingsReturn(accountId: string, now = Date.now(), store = session()): void {
  try {
    if (ACCOUNT_ID.test(accountId)) store?.setItem(KEY, JSON.stringify({ id: accountId, at: now }))
  } catch {
    /* depolama kapalı: dönüş eski hesap ekranında kalır */
  }
}

/** «Hesaplarım» ekranındaki «Yeni hesap ekle»: dönüşte sonuç bu ekranda gösterilir. */
export function rememberAccountsReturn(now = Date.now(), store = session()): void {
  try {
    store?.setItem(KEY, JSON.stringify({ list: true, at: now }))
  } catch {
    /* depolama kapalı: dönüş eski hesap ekranında kalır */
  }
}

/** Platform dönüşünün adreste taşınan alanları. */
export const RETURN_PARAMS = ['social', 'account', 'fbSelect'] as const

export function forgetSettingsReturn(store = session()): void {
  try {
    store?.removeItem(KEY)
  } catch {
    /* depolama kapalı */
  }
}

/** `search`: dönüş adresinin sorgusu. Gidilecek sekme adresi ya da null (eski ekran kendi işine devam eder). */
export function takeSettingsReturn(search: string, now = Date.now(), store = session()): string | null {
  let rec: { id?: unknown; list?: unknown; at?: unknown } | null = null
  try {
    rec = JSON.parse(store?.getItem(KEY) ?? 'null')
  } catch {
    rec = null
  }
  if (!rec) return null
  const q = new URLSearchParams(search)
  const code = q.get('social')
  if (rec.list === true) {
    forgetSettingsReturn(store)
    if (!code || typeof rec.at !== 'number' || now - rec.at > TTL_MS) return null
    const to = new URLSearchParams()
    for (const k of RETURN_PARAMS) {
      const v = q.get(k)
      if (v) to.set(k, v)
    }
    return `${BASE}/hesaplar?${to.toString()}`
  }
  // Facebook'ta önce sayfa seçilir; seçim bitene kadar kayıt durur.
  if (q.get('fbSelect')) return null
  forgetSettingsReturn(store)
  if (typeof rec.id !== 'string' || !ACCOUNT_ID.test(rec.id) || typeof rec.at !== 'number' || now - rec.at > TTL_MS) return null
  if (!code) return null
  const returned = q.get('account')
  if (returned && returned !== rec.id) return null
  return `${accountHref(rec.id, 'ayarlar')}?social=${encodeURIComponent(code)}`
}

const DRAFT_KEY = 'sosyal.kapsamTaslagi'

/** Sihirbazda seçilen içerik kapsamı: yeni hesabın «Yayın kapsamı» bölümü bununla açılır (kaydedilmez, yalnız önerilir). */
export function rememberScopeDraft<T>(accountId: string, draft: T, now = Date.now(), store = session()): void {
  try {
    if (ACCOUNT_ID.test(accountId)) store?.setItem(DRAFT_KEY, JSON.stringify({ id: accountId, at: now, draft }))
  } catch {
    /* depolama kapalı: kapsam elle seçilir */
  }
}

/** Yalnız okur; ekran açılınca `forgetScopeDraft` ile silinir. */
export function readScopeDraft<T>(accountId: string, now = Date.now(), store = session()): T | null {
  try {
    const v = JSON.parse(store?.getItem(DRAFT_KEY) ?? 'null') as { id?: unknown; at?: unknown; draft?: T } | null
    return v && v.id === accountId && typeof v.at === 'number' && now - v.at <= TTL_MS ? v.draft ?? null : null
  } catch {
    return null
  }
}

export function forgetScopeDraft(store = session()): void {
  try {
    store?.removeItem(DRAFT_KEY)
  } catch {
    /* depolama kapalı */
  }
}
