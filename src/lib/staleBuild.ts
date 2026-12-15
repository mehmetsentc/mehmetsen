/**
 * Yayın geçişi: eski sürümü açık kalan sekme, sunucudan silinmiş bir JS/CSS
 * dosyası isterse `ChunkLoadError` alır. Çözüm sayfayı yeniden yüklemektir;
 * React'in `reset()` çağrısı aynı eksik dosyayı yeniden ister.
 */
const KEY = 'nh_stale_build_reload_at'
/** webpack dosya zaman aşımından (120 sn) uzun: kalıcı arızada yenileme döngüsü olmaz. */
export const STALE_RELOAD_COOLDOWN_MS = 10 * 60 * 1000

export function isStaleBuildError(error: unknown): boolean {
  const e = error as { name?: unknown; message?: unknown } | null | undefined
  return e?.name === 'ChunkLoadError' || /^Loading (CSS )?chunk \S+ failed/i.test(String(e?.message ?? ''))
}

/** Otomatik yenileme hakkı varsa kullanır. Depo yoksa hak verilmez (döngü riski). */
export function claimStaleBuildReload(error: unknown, storage: Pick<Storage, 'getItem' | 'setItem'>, now = Date.now()): boolean {
  if (!isStaleBuildError(error)) return false
  try {
    const last = Number(storage.getItem(KEY) ?? 0)
    if (now - last < STALE_RELOAD_COOLDOWN_MS) return false
    storage.setItem(KEY, String(now))
    return true
  } catch {
    return false
  }
}

export function reloadOnceIfStaleBuild(error: unknown): void {
  let storage: Storage
  try {
    storage = window.sessionStorage
  } catch {
    return
  }
  if (claimStaleBuildReload(error, storage)) window.location.reload()
}

/**
 * İlk açılış: eksik dosyayı sayfanın kendi <script> etiketi isterse React'e hata
 * ulaşmaz, ekran «Yükleniyor» halinde kalır. <head> içindeki bu denetim yalnız
 * `load` olayına kadar dinler: sonradan yüklenen bir parça düşerse (ağ kesintisi)
 * kullanıcının yazdığı sayfa yenilenmez. Hak ve süre yukarıdakiyle ortaktır.
 */
export const STALE_BUILD_BOOT_SCRIPT = `(function(){function h(e){var t=e.target,u=t&&(t.tagName==='SCRIPT'?t.src:t.tagName==='LINK'&&t.rel==='stylesheet'?t.href:'');if(!u||u.indexOf(location.origin+'/_next/static/')!==0||navigator.onLine===false)return;try{var n=Date.now(),s=sessionStorage;if(n-Number(s.getItem('${KEY}')||0)<${STALE_RELOAD_COOLDOWN_MS})return;s.setItem('${KEY}',String(n))}catch(_){return}location.reload()}addEventListener('error',h,true);addEventListener('load',function(){removeEventListener('error',h,true)})})()`
