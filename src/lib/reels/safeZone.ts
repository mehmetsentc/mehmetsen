/**
 * Uygulama arayüzünün örttüğü bölgeler (1080×1920). Çizim motoru da telefon önizlemesi de buradan okur.
 * reel: Instagram / Facebook Reels; telefonlar kenarlardan ~55 px kırpar, üstte durum çubuğu ve kamera, altta ad,
 * açıklama ve ses satırı, sağda beğen / yorum sütunu (y ≈ 1250'den aşağı) durur.
 * story: Meta'nın hikâye önerisi: üst 250, alt 340 px boş; kenar payı 65 px.
 */
export const SAFE = { x: 84, top: 244, bottom: 1500, right: 176 } as const
export const STORY_SAFE = { x: 65, top: 250, bottom: 1580, right: 65 } as const
export const safeZoneOf = (format: 'reel' | 'story' | 'video_story') => (format === 'reel' ? SAFE : STORY_SAFE)
