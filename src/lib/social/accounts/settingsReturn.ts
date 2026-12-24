/**
 * Platform girişi dönüşü → girişin başlatıldığı «Hesap Ayarları» sekmesi.
 *
 * OAuth dönüş adresi değişmez (`/admin/social/accounts`): dönüş parametrelerini ve Facebook sayfa seçimini hâlâ
 * o ekran işler. Giriş hesabın kendi sekmesinden başlatıldıysa kullanıcı işlem bitince o sekmeye geri alınır.
 * Kayıt yalnız bu tarayıcı sekmesinde durur ve tek kullanımlıktır; içinde hesap kimliği ve saatten başka bir şey yoktur.
 */
import { accountHref } from '@/components/admin/sosyal/nav'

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

export function forgetSettingsReturn(store = session()): void {
  try {
    store?.removeItem(KEY)
  } catch {
    /* depolama kapalı */
  }
}

/** `search`: dönüş adresinin sorgusu. Gidilecek sekme adresi ya da null (eski ekran kendi işine devam eder). */
export function takeSettingsReturn(search: string, now = Date.now(), store = session()): string | null {
  let rec: { id?: unknown; at?: unknown } | null = null
  try {
    rec = JSON.parse(store?.getItem(KEY) ?? 'null')
  } catch {
    rec = null
  }
  if (!rec) return null
  const q = new URLSearchParams(search)
  const code = q.get('social')
  // Facebook'ta önce sayfa seçilir; seçim bitene kadar kayıt durur.
  if (q.get('fbSelect')) return null
  forgetSettingsReturn(store)
  if (typeof rec.id !== 'string' || !ACCOUNT_ID.test(rec.id) || typeof rec.at !== 'number' || now - rec.at > TTL_MS) return null
  if (!code) return null
  const returned = q.get('account')
  if (returned && returned !== rec.id) return null
  return `${accountHref(rec.id, 'ayarlar')}?social=${encodeURIComponent(code)}`
}

