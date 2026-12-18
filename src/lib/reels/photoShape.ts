/**
 * FOTOĞRAF ORANINA GÖRE YERLEŞİM (18 Ara 2026, kullanıcı kararı): haberin görseli kırpılmaz, tamamı görünür.
 * Önceki düzen her fotoğrafı üstteki 1080×1450 alana kırparak dolduruyordu; yatay fotoğrafta genişliğin yarısı
 * gidiyor, haberde adı geçen kişi kareden çıkıyordu. Artık oran sınıfına göre ayrı yerleşim:
 *  - dikey (9:16 ve daha uzun): ekranın tamamı; yazılar altta, tasarımın geçişi üstünde
 *  - portre (3:4, 4:5, 2:3): yazının üstündeki alana boyca sığar, yanlar tasarımın zemini
 *  - kare (1:1), yatay (4:3, 3:2), geniş (16:9 ve daha geniş): tam genişlik, başlığın hemen üstüne oturur;
 *    üstte kalan boşluk tasarımın zemini (logo ve «yapay zekâ seslendirmesi» etiketi orada)
 */
export type PhotoShape = 'dikey' | 'portre' | 'kare' | 'yatay' | 'genis'
export type PhotoRect = { shape: PhotoShape; x: number; y: number; w: number; h: number }

/** Yazı katmanının üstünde görselin tamamen açık kaldığı alanın alt sınırı (tasarım geçişi 1060'ta başlar). */
export const PHOTO_CLEAR_BOTTOM = 1180

export function photoShape(w: number, h: number): PhotoShape {
  const r = w > 0 && h > 0 ? w / h : 1
  if (r < 0.66) return 'dikey'
  if (r < 0.9) return 'portre'
  if (r < 1.15) return 'kare'
  if (r < 1.55) return 'yatay'
  return 'genis'
}

/** Görselin ekrandaki dikdörtgeni: kırpmadan sığar (contain). */
export function photoRect(w: number, h: number, screenW = 1080, screenH = 1920, clearBottom = PHOTO_CLEAR_BOTTOM): PhotoRect {
  const shape = photoShape(w, h)
  const r = w > 0 && h > 0 ? w / h : 1
  const fit = (bw: number, bh: number, top: number): PhotoRect => {
    const ph = Math.round(Math.min(bh, bw / r))
    const pw = Math.min(bw, Math.round(ph * r))
    return { shape, x: Math.round((screenW - pw) / 2), y: Math.round(top + (bh - ph) / 2), w: pw, h: ph }
  }
  if (shape === 'dikey') return fit(screenW, screenH, 0)
  if (shape === 'portre') return fit(screenW, clearBottom, 0)
  // tam genişlikte görsel başlığın hemen üstüne oturur (başlıkla arasında boşluk kalmaz)
  const rect = fit(screenW, clearBottom, 0)
  return { ...rect, y: clearBottom - rect.h }
}

/**
 * HAREKETLİ, KIRPILMAYAN KUTU (18 Ara 2026, kullanıcı: «tam resim görünecek şekilde animasyonlu efektli olsun»).
 * Görselin tamamı her an görünür: kutu `photoRect` alanının içinde yavaşça büyüyüp küçülür ve kayar
 * (photoMotion.ts duraklarıyla, hiç durmadan). Kutu alanın dışına çıkmaz; yazıya binmez, kenar kesilmez.
 */
export const MOVE_MIN_SCALE = 0.9
export function movingPhotoRect(
  pr: { x: number; y: number; w: number; h: number },
  m: { z: number; x: number; y: number },
): { x: number; y: number; w: number; h: number } {
  // photoMove yakınlığı 1,02…1,15 → ölçek 0,90…1,00 (en yakın durakta alanı tam doldurur)
  const k = Math.max(0, Math.min(1, (m.z - 1.02) / 0.13))
  const s = MOVE_MIN_SCALE + (1 - MOVE_MIN_SCALE) * k
  const w = pr.w * s, h = pr.h * s
  const fx = (pr.w - w) / 2, fy = (pr.h - h) / 2
  return { x: pr.x + fx + m.x * fx, y: pr.y + fy + m.y * fy, w, h }
}
