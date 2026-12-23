/**
 * ESKİ SOSYAL EKRANLAR (23) → YENİ SOSYAL MEDYA EKRANLARI — tek eşleme tablosu (23 Ara 2026).
 *
 * Kural: yalnız yeni karşılığı TAM çalışan ekran yönlendirilir. Karşılığı eksik olan ekran SİLİNMEZ ve
 * yönlendirilmez; `missing` alanı neyin eksik olduğunu söyler. Hiçbir eski sayfa dosyası kaldırılmadı.
 *  - Yönlendirme yalnız yeni stüdyo bayrağı açıkken çalışır (bayrak burada okunur, değiştirilmez).
 *  - `?eski=1` her zaman eski ekranı açar (kaçış yolu).
 *  - OAuth dönüşü alan (`/admin/social`, `/accounts`) ve davet kabul eden (`/workspace/accept`) adresler
 *    hiçbir koşulda yönlendirilmez: adresteki dönüş parametreleri / belirteç kaybolmamalıdır.
 * Saf modül: testi `socialLegacyMap.test.ts`.
 */
export type LegacyVerdict = 'tam' | 'kismi' | 'yok' | 'baska-alan'

export interface LegacySocialScreen {
  path: string
  label: string
  /** Yeni karşılık (yoksa null). Yönlendirme hedefi DEĞİL; hedef `legacySocialRedirect` ile hesaplanır. */
  target: string | null
  verdict: LegacyVerdict
  /** Yeni stüdyo açıkken güvenle yönlendirilir mi? */
  redirect: boolean
  /** Yeni ekranda bulunmayan işlevler (boşsa eksik yok). */
  missing: string
}

const L = '/admin/social'
const N = '/admin/sosyal'

export const LEGACY_SOCIAL_SCREENS: LegacySocialScreen[] = [
  { path: L, label: 'Paylaşım Masası', target: `${N}/olustur`, verdict: 'kismi', redirect: false, missing: 'Kategori kuralları, otomatik paylaşım anahtarları, zorla yeniden paylaşım, eski yol belirteci, Facebook uygulaması bağlantısı (OAuth dönüşü bu adrese gelir), tanılama' },
  { path: `${L}/accounts`, label: 'Sosyal Hesaplar', target: `${N}/hesaplar`, verdict: 'kismi', redirect: false, missing: 'Hesap bağlama / yeniden bağlama, bağlantı denetimi, duraklatma, kaldırma, yayın kapsamı, Facebook sayfa seçimi (OAuth dönüşü bu adrese gelir). Yeni ekran salt okur.' },
  { path: `${L}/agent`, label: 'Vekil Editör', target: null, verdict: 'yok', redirect: false, missing: 'Yeni karşılığı yok' },
  { path: `${L}/analytics`, label: 'Analiz', target: `${N}/analiz`, verdict: 'kismi', redirect: false, missing: 'CSV ve PDF dışa aktarma, hesap raporları (dönem seçimi, elle ölçüm)' },
  { path: `${L}/automation`, label: 'Otomasyon Kuralları', target: `${N}/otomasyonlar`, verdict: 'tam', redirect: true, missing: '' },
  { path: `${L}/calendar`, label: 'Planlı Paylaşımlar', target: `${N}/takvim`, verdict: 'tam', redirect: true, missing: '' },
  { path: `${L}/comments`, label: 'Yorumlar', target: `${N}/yorumlar`, verdict: 'kismi', redirect: false, missing: 'Çoklu seçimle toplu onay / ret, site yorumu durum sekmeleri, istek üzerine AI taslak' },
  { path: `${L}/gorsel`, label: 'Post Kartı', target: '/admin/kart-studyosu', verdict: 'baska-alan', redirect: false, missing: 'Medya Stüdyosu ekranı; çok görselli haberde kare başına görsel seçimi yalnız burada' },
  { path: `${L}/health`, label: 'Sistem Sağlığı ve Uyum', target: `${N}/saglik`, verdict: 'kismi', redirect: false, missing: 'Veri silme / yetki kaldırma istekleri, işçi sayaçları' },
  { path: `${L}/history`, label: 'Yayın Geçmişi', target: `${N}/paylasimlar`, verdict: 'tam', redirect: true, missing: '' },
  { path: `${L}/inbox`, label: 'Mesajlar', target: `${N}/gelen-kutusu`, verdict: 'kismi', redirect: false, missing: 'Otomatik cevap ayarları (genel duraklatma, kaydetme, abonelik), AI taslak' },
  { path: `${L}/network`, label: 'İl Ağı', target: `${N}/ag`, verdict: 'kismi', redirect: false, missing: 'Harita, il başına kurallar ve geçmiş' },
  { path: `${L}/overview`, label: 'Genel Bakış (eski)', target: N, verdict: 'kismi', redirect: false, missing: 'Günlük / haftalık özet sayıları, açık kural sayısı, son kayıtlar. Bayrak kapalıyken açılış ekranı ve «Eski ekranlar» girişi budur.' },
  { path: `${L}/places`, label: 'Konumlar', target: null, verdict: 'yok', redirect: false, missing: 'Yeni karşılığı yok' },
  { path: `${L}/reels`, label: 'Reels', target: '/admin/media-studio/reels', verdict: 'baska-alan', redirect: false, missing: 'Medya Stüdyosu ekranı; adres ve parametreler zaten Medya Stüdyosuna çevriliyor (studioNav)' },
  { path: `${L}/settings`, label: 'Ayarlar', target: `${N}/ayarlar`, verdict: 'tam', redirect: true, missing: '' },
  { path: `${L}/shares`, label: 'Hesaplara Paylaş', target: `${N}/olustur`, verdict: 'kismi', redirect: false, missing: 'Belirsiz yayını onaylı yeniden gönderme, yayıncı kapsamlı haber listesi, telefondaki paylaşım merkezi (mobil menü bu adrese gider)' },
  { path: `${L}/sound`, label: 'İl Ses ve Renk', target: '/admin/media-studio/reels/ayarlar', verdict: 'baska-alan', redirect: false, missing: 'Medya Stüdyosu ekranı' },
  { path: `${L}/studio`, label: 'Video Stüdyosu', target: '/admin/media-studio/reels', verdict: 'baska-alan', redirect: false, missing: 'Medya Stüdyosu ekranı (karakter seçimi parametresi korunmalı)' },
  { path: `${L}/team`, label: 'Ekip ve Yetkiler', target: `${N}/ekip`, verdict: 'tam', redirect: true, missing: '' },
  { path: `${L}/uncertain`, label: 'Belirsiz Yayınlar', target: `${N}/paylasimlar?durum=belirsiz`, verdict: 'kismi', redirect: false, missing: 'İnsan onaylı yeniden gönderme yalnız eski ekranda (bilerek). Platformdan doğrulama yeni ekranda da var.' },
  { path: `${L}/workspace`, label: 'Çalışma Alanları', target: `${N}/ekip?bolum=calisma-alanlari`, verdict: 'tam', redirect: true, missing: '' },
  { path: `${L}/workspace/accept`, label: 'Davet kabul', target: null, verdict: 'yok', redirect: false, missing: 'Davet belirteci adresin # bölümünde gelir; asla yönlendirilmez' },
]

const ACCOUNT_ID = /^[a-z]+_[A-Za-z0-9_-]{1,64}$/

/**
 * Eski adres için yönlendirme hedefi; yönlendirme yoksa null.
 * Bilinmeyen parametreler hedefe aynen taşınır; hesap parametresi (`account`) yeni adına (`hesap`) çevrilir.
 */
export function legacySocialRedirect(pathname: string, search: string, flags: { socialV3: boolean }): string | null {
  if (!flags.socialV3) return null
  const path = pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname
  const row = LEGACY_SOCIAL_SCREENS.find((r) => r.path === path)
  if (!row || !row.redirect || !row.target) return null
  const q = new URLSearchParams(search)
  if (q.get('eski') === '1') return null
  const [base, fixed = ''] = row.target.split('?')
  const out = new URLSearchParams(fixed)
  const account = q.get('account') ?? ''
  q.delete('account')
  let dest = base!
  if (ACCOUNT_ID.test(account)) {
    // Otomasyon hesabın kendi sekmesinde açılır; diğer ekranlar hesabı süzgeç olarak alır.
    if (path === `${L}/automation`) dest = `${N}/hesap/${encodeURIComponent(account)}/otomasyon`
    else out.set('hesap', account)
  }
  for (const [k, v] of q) if (!out.has(k)) out.set(k, v)
  const str = out.toString()
  return str ? `${dest}?${str}` : dest
}

/** Yeni ekrandan eski ekrana bilerek dönmek için adres (yönlendirmeyi atlar). */
export const legacyEscapeHref = (path: string): string => `${path}?eski=1`
