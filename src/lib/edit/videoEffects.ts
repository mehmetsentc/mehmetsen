/**
 * VİDEO EFEKTLERİ (Aralık 2026) — Kurgu kliplerine ve Reels şablonlarına uygulanan efektler
 * (flaş, zoom vuruşu, sarsıntı, glitch, VHS, film greni, parlama, sinema bandı …).
 *
 * Her efekt gerçek bir ffmpeg filtre parçasıdır: girişi alır, aynı boyutta çıkış verir. `t` akışın
 * başından saniyedir (Kurgu: klibin başı, Reels: videonun başı). Parça kendi iç etiketlerini
 * `p` önekiyle adlandırır; böylece tek filtre grafiğinde birden çok kez kullanılabilir.
 * Saf modül: tarayıcıda da içe aktarılır (galeri, önizleme yaklaşımı).
 */

export const VIDEO_EFFECT_CATEGORIES = [
  { id: 'trend', label: 'Trend' },
  { id: 'isik', label: 'Işık · flaş' },
  { id: 'hareket', label: 'Hareket' },
  { id: 'bozulma', label: 'Bozulma · glitch' },
  { id: 'retro', label: 'Retro' },
  { id: 'renk', label: 'Renk · rüya' },
  { id: 'haber', label: 'Haber' },
  { id: 'konu', label: 'Konu · hava' },
] as const
export type VideoEffectCategory = (typeof VIDEO_EFFECT_CATEGORIES)[number]['id']

export interface EffectCtx {
  W: number
  H: number
  /** iç etiket öneki (grafikte tekil) */
  p: string
}

export interface VideoEffect {
  id: string
  label: string
  category: VideoEffectCategory
  desc: string
  /** vuruş: yalnız başta kısa süre · sürekli: baştan sona · ritim: aralıklarla tekrar */
  kind: 'vurus' | 'surekli' | 'ritim'
  /** ffmpeg filtre parçası (giriş → çıkış, boyut korunur) */
  graph: (c: EffectCtx) => string
  /** editör önizlemesi için yaklaşık CSS (filter ve/veya kfx-* animasyonu) */
  css: { filter?: string; animation?: string; overlay?: 'bars' | 'scan' | 'grain' }
}

const even = (n: number) => Math.max(2, Math.round(n / 2) * 2)
/** z(t) katı büyütüp ortadan kırpar (zoom vuruşu / nabız) */
const zoom = (c: EffectCtx, z: string) => `scale=w='trunc(${c.W}*(${z})/2)*2':h='trunc(${c.H}*(${z})/2)*2':eval=frame:flags=bicubic,crop=${c.W}:${c.H}`
/** sarsıntı: biraz büyütüp kırpma penceresini titretir */
const shake = (c: EffectCtx, amp: string) => {
  const m = 1.08
  return `scale=${even(c.W * m)}:${even(c.H * m)},crop=${c.W}:${c.H}:x='(iw-ow)/2+(${amp})*iw*(0.6*sin(t*47)+0.4*sin(t*83))':y='(ih-oh)/2+(${amp})*ih*(0.6*cos(t*41)+0.4*sin(t*67))'`
}
// blend RGB'de yapılır (YUV'de «screen» renkleri mora kaydırır)
const glow = (c: EffectCtx, sigma: number, opacity: number) => `format=gbrp,split=2[${c.p}a][${c.p}b];[${c.p}b]gblur=sigma=${sigma}[${c.p}g];[${c.p}a][${c.p}g]blend=all_mode=screen:all_opacity=${opacity},format=yuv420p`
const SEPIA = 'colorchannelmixer=.393:.769:.189:0:.349:.686:.168:0:.272:.534:.131'

/** düşen tanecik katmanı (kar / yağmur): sabit gürültüden seyrek noktalar, büyütülüp kaydırılır (gri → gbrp) */
const particles = (c: EffectCtx, o: { div: number; thr: number; blur: string; gain: number; vx: number; vy: number }) =>
  `format=yuv420p,scale=${even(c.W / o.div)}:${even(c.H / o.div)},lutyuv=y=128:u=128:v=128,noise=c0s=100:c0f=0,lutyuv=y='if(gt(val,${o.thr}),255,0)':u=128:v=128,scale=${c.W}:${c.H}:flags=bicubic,gblur=${o.blur},lutyuv=y='min(255,val*${o.gain})',scroll=h=${o.vx}:v=${o.vy},format=gbrp`
/** HAFİF (10 Ara): seyrek tane, düşük saydamlık — haber görüntüsü ve yazı rahat okunur */
const snow = (c: EffectCtx) =>
  `format=gbrp,split=3[${c.p}a][${c.p}b][${c.p}c];[${c.p}b]${particles(c, { div: 4, thr: 253, blur: 'sigma=2', gain: 2.4, vx: 0.0007, vy: -0.004 })}[${c.p}s1];` +
  `[${c.p}c]${particles(c, { div: 2, thr: 254, blur: 'sigma=1', gain: 1.6, vx: 0, vy: -0.0022 })}[${c.p}s2];[${c.p}s1][${c.p}s2]blend=all_mode=screen[${c.p}s];` +
  `[${c.p}a]eq=brightness=0.02:saturation=0.85,colorbalance=bs=0.06:bm=0.04,format=gbrp[${c.p}k];[${c.p}k][${c.p}s]blend=all_mode=screen:all_opacity=0.65,format=yuv420p`
const rain = (c: EffectCtx) =>
  `format=gbrp,split=2[${c.p}a][${c.p}b];[${c.p}b]${particles(c, { div: 3, thr: 252, blur: 'sigma=0.8:sigmaV=16', gain: 4.5, vx: 0.004, vy: -0.045 })}[${c.p}s];` +
  `[${c.p}a]eq=brightness=-0.02:saturation=0.92,colorbalance=bs=0.04:bm=0.02,format=gbrp[${c.p}k];[${c.p}k][${c.p}s]blend=all_mode=screen:all_opacity=0.42,format=yuv420p`
/** kenarlardan dönüşümlü kırmızı / mavi polis ışığı (küçük katmanda geq, sonra büyütülür) */
const policeLights = (c: EffectCtx) =>
  `format=gbrp,split=2[${c.p}a][${c.p}b];[${c.p}b]scale=54:96,format=gbrp,geq=r='255*pow(max(0,1-X/(W*0.42)),2)*max(0,sin(T*9))':g='0':b='255*pow(max(0,(X-W*0.58)/(W*0.42)),2)*max(0,-sin(T*9))',scale=${c.W}:${c.H}:flags=bicubic,format=gbrp[${c.p}s];` +
  `[${c.p}a]eq=brightness=-0.06:contrast=1.08:saturation=0.9,vignette=PI/5,format=gbrp[${c.p}k];[${c.p}k][${c.p}s]blend=all_mode=screen:all_opacity=0.6,format=yuv420p`

const E = (id: string, label: string, category: VideoEffectCategory, kind: VideoEffect['kind'], desc: string, graph: VideoEffect['graph'], css: VideoEffect['css']): VideoEffect => ({ id, label, category, kind, desc, graph, css })

export const VIDEO_EFFECTS: VideoEffect[] = [
  // — Trend —
  E('flas-giris', 'Flaş açılış', 'trend', 'vurus', 'Klip beyaz bir flaşla açılır.', () => `eq=brightness='0.85*max(0,1-t/0.35)':eval=frame`, { animation: 'kfx-flash-in 0.5s ease-out' }),
  E('zoom-vurus', 'Zoom vuruşu', 'trend', 'vurus', 'Açılışta hızlı yakınlaşıp yerine oturur.', (c) => zoom(c, '1+0.18*max(0,1-t/0.35)'), { animation: 'kfx-punch 0.45s ease-out' }),
  E('nabiz', 'Nabız', 'trend', 'ritim', 'Görüntü ritimle hafifçe büyüyüp küçülür.', (c) => zoom(c, '1+0.06*exp(-9*mod(t,0.8))'), { animation: 'kfx-pulse 0.8s ease-out infinite' }),
  E('glitch', 'Glitch', 'trend', 'ritim', 'Aralıklarla renk kayması ve parazit.', () => `rgbashift=rh=-16:gh=6:bh=16:enable='lt(mod(t,1.1),0.14)',noise=alls=45:allf=t:enable='lt(mod(t,1.1),0.14)'`, { animation: 'kfx-glitch 1.1s steps(1) infinite' }),
  E('ritim-flasi', 'Ritim flaşı', 'trend', 'ritim', 'Her vuruşta kısa beyaz parlama.', () => `eq=brightness='0.45*exp(-14*mod(t,0.8))':eval=frame`, { animation: 'kfx-beat 0.8s ease-out infinite' }),

  // — Işık · flaş —
  E('parlama', 'Yumuşak parlama', 'isik', 'surekli', 'Işıklı bölgeler hafifçe parlar.', (c) => glow(c, 18, 0.55), { filter: 'brightness(1.08) contrast(0.95) saturate(1.1)' }),
  E('sicak-isik', 'Sıcak ışık dalgası', 'isik', 'surekli', 'Sıcak ışık yavaşça gelip gider.', () => `eq=gamma_r='1.12+0.12*sin(t*1.4)':gamma_b='0.92':saturation=1.08:eval=frame`, { filter: 'sepia(0.25) saturate(1.2)', animation: 'kfx-warm 4s ease-in-out infinite' }),
  E('kamera-flasi', 'Foto flaşı', 'isik', 'ritim', 'Basın toplantısı gibi ara ara foto flaşı.', () => `eq=brightness='0.75*exp(-28*mod(t,1.7))+0.5*exp(-30*mod(t+0.9,2.3))':eval=frame`, { animation: 'kfx-camera 1.7s ease-out infinite' }),
  E('strob', 'Stroboskop', 'isik', 'ritim', 'Hızlı yanıp sönen ışık.', () => `eq=brightness='if(lt(mod(t,0.25),0.06),0.55,0)':eval=frame`, { animation: 'kfx-strobe 0.25s steps(1) infinite' }),

  // — Hareket —
  E('sarsinti', 'Sarsıntı', 'hareket', 'surekli', 'El kamerası gibi hafif titreme.', (c) => shake(c, '0.006'), { animation: 'kfx-shake 0.5s linear infinite' }),
  E('deprem', 'Güçlü sarsıntı', 'hareket', 'vurus', 'Açılışta sert sarsıntı, sonra durulur.', (c) => shake(c, '0.025*max(0,1-t/1.2)'), { animation: 'kfx-quake 1.2s ease-out' }),
  E('hayalet-iz', 'Hayalet iz', 'hareket', 'surekli', 'Hareket eden her şey arkasında iz bırakır.', () => `lagfun=decay=0.9`, { filter: 'contrast(1.05)' }),
  E('yavas-zoom', 'Yavaş yakınlaşma', 'hareket', 'surekli', 'Klip boyunca ağır ağır yakınlaşır.', (c) => zoom(c, '1+min(0.12,t*0.025)'), { animation: 'kfx-slowzoom 6s linear forwards' }),

  // — Bozulma · glitch —
  E('rgb-kayma', 'RGB kayması', 'bozulma', 'surekli', 'Kırmızı ve mavi kanallar ayrışır.', () => `rgbashift=rh=-7:bh=7`, { filter: 'saturate(1.2)', animation: 'kfx-rgb 2s steps(2) infinite' }),
  E('negatif-flas', 'Negatif flaş', 'bozulma', 'ritim', 'Bir anlığına renkler tersine döner.', () => `negate=enable='lt(mod(t,1.6),0.08)'`, { animation: 'kfx-negate 1.6s steps(1) infinite' }),
  E('cift-gorus', 'Çift görüntü', 'bozulma', 'surekli', 'Görüntü yanına hafif kaymış bir kopya bırakır.', (c) => `split=2[${c.p}a][${c.p}b];[${c.p}b]crop=iw-${even(c.W * 0.03)}:ih:${even(c.W * 0.03)}:0,pad=${c.W}:${c.H}:0:0[${c.p}s];[${c.p}a][${c.p}s]blend=all_mode=average`, { filter: 'blur(0.4px)' }),
  E('piksel', 'Piksel', 'bozulma', 'surekli', 'Görüntü iri piksellere bölünür.', (c) => `scale=${even(c.W / 28)}:${even(c.H / 28)},scale=${c.W}:${c.H}:flags=neighbor`, { filter: 'blur(2px) contrast(1.2)' }),

  // — Retro —
  E('vhs', 'VHS', 'retro', 'surekli', 'Eski video kaseti: renk kayması, parazit, solgun renk.', () => `rgbashift=rh=5:bh=-5,noise=alls=16:allf=t,eq=saturation=0.75:contrast=1.06,gblur=sigma=0.7,vignette=PI/5`, { filter: 'saturate(0.75) contrast(1.06) blur(0.4px)', overlay: 'scan' }),
  E('film-greni', 'Film greni', 'retro', 'surekli', 'Sinema filmi greni ve kenar kararması.', () => `noise=alls=20:allf=t+u,eq=contrast=1.05:saturation=0.88,vignette=PI/4.5`, { filter: 'contrast(1.05) saturate(0.88)', overlay: 'grain' }),
  E('eski-film', 'Eski film', 'retro', 'surekli', 'Sepya, titrek ışık ve gren.', () => `${SEPIA},noise=alls=24:allf=t+u,eq=brightness='0.035*sin(t*38)':eval=frame,vignette=PI/4`, { filter: 'sepia(0.85) contrast(1.05)', overlay: 'grain' }),
  E('ekran-tarama', 'Ekran tarama', 'retro', 'surekli', 'Eski monitör gibi yatay tarama çizgileri.', () => `eq=contrast=1.08,drawgrid=w=iw:h=4:t=1:color=black@0.28`, { filter: 'contrast(1.08)', overlay: 'scan' }),
  E('siyah-beyaz-dram', 'Siyah-beyaz dram', 'retro', 'surekli', 'Yüksek kontrastlı siyah-beyaz.', () => `hue=s=0,eq=contrast=1.3:brightness=-0.02,vignette=PI/4`, { filter: 'grayscale(1) contrast(1.3)' }),

  // — Renk · rüya —
  E('renk-pop', 'Renk patlaması', 'renk', 'surekli', 'Canlı, doygun renkler.', () => `eq=saturation=1.55:contrast=1.08`, { filter: 'saturate(1.55) contrast(1.08)' }),
  E('gece-mavisi', 'Gece mavisi', 'renk', 'surekli', 'Soğuk, gece tonları.', () => `colorbalance=rs=-0.08:bs=0.18:bm=0.08,eq=brightness=-0.04:saturation=0.9`, { filter: 'hue-rotate(-12deg) saturate(0.9) brightness(0.96)' }),
  E('ruya', 'Rüya', 'renk', 'surekli', 'Yumuşak, parlak, düşsel görüntü.', (c) => `${glow(c, 26, 0.7)},eq=saturation=1.15:brightness=0.03`, { filter: 'brightness(1.1) saturate(1.15) blur(0.6px)' }),

  // — Haber —
  E('sinema-bandi', 'Sinema bandı', 'haber', 'surekli', 'Üstte ve altta siyah sinema bantları.', () => `drawbox=x=0:y=0:w=iw:h=ih*0.09:color=black:t=fill,drawbox=x=0:y=ih*0.91:w=iw:h=ih*0.09:color=black:t=fill,vignette=PI/6`, { overlay: 'bars' }),
  E('bulanik-sansur', 'Bulanık (hassas görüntü)', 'haber', 'surekli', 'Hassas görüntüyü bütünüyle bulanıklaştırır.', () => `gblur=sigma=28,eq=brightness=-0.05`, { filter: 'blur(14px) brightness(0.95)' }),
  E('ayna', 'Ayna', 'haber', 'surekli', 'Sol yarı aynalanır (simetrik görüntü).', (c) => `crop=${even(c.W / 2)}:${c.H}:0:0,split=2[${c.p}l][${c.p}r];[${c.p}r]hflip[${c.p}f];[${c.p}l][${c.p}f]hstack,scale=${c.W}:${c.H}`, { filter: 'none' }),
  // ── KONU · HAVA (9 Ara 2026): haberin konusuna göre otomatik (topicTheme.ts) ──
  E('kar-yagisi', 'Kar yağışı', 'konu', 'surekli', 'Görüntünün üstüne seyrek, hafif kar taneleri yağar; soğuk ton.', snow, { filter: 'brightness(1.04) saturate(0.85) hue-rotate(-6deg)', animation: 'kfx-snow 6s linear infinite' }),
  E('yagmur', 'Yağmur', 'konu', 'surekli', 'Seyrek, ince yağmur çizgileri; hafif soğuk ton.', rain, { filter: 'brightness(0.95) saturate(0.85)', animation: 'kfx-rain 0.6s linear infinite' }),
  E('polis-isigi', 'Polis ışığı', 'konu', 'ritim', 'Kenarlardan dönüşümlü kırmızı-mavi ışık; asayiş haberleri için.', policeLights, { filter: 'brightness(0.94) contrast(1.08)', animation: 'kfx-police 0.7s steps(2) infinite' }),
]

const BY_ID = new Map(VIDEO_EFFECTS.map((e) => [e.id, e]))
export const videoEffect = (id: string | null | undefined): VideoEffect | null => (id ? BY_ID.get(id) ?? null : null)
export const isVideoEffectId = (v: unknown): v is string => typeof v === 'string' && BY_ID.has(v)
export const effectPreviewUrl = (id: string, ext: 'mp4' | 'jpg' = 'mp4') => `/edit/efektler/${id}.${ext}`

/** `[in]` → `[out]` filtre zinciri; efekt yoksa null */
export function effectFilter(id: string | null | undefined, inLabel: string, outLabel: string, W: number, H: number, prefix: string): string | null {
  const e = videoEffect(id)
  if (!e) return null
  return `[${inLabel}]${e.graph({ W, H, p: prefix })}[${outLabel}]`
}

/**
 * OTOMATİK EFEKT (Kurgu): klip sırasına göre öneri. İlk klip flaşla açılır, kesmeyle gelen klipler
 * zoom vuruşuyla girer; hassas haberde (ölüm / ağır şiddet) vuruşlu efekt kullanılmaz.
 */
export function autoEffects(clips: Array<{ transition: string; kind: 'video' | 'image' | null }>, o: { sensitive?: boolean; breaking?: boolean } = {}): Array<string | null> {
  if (o.sensitive) return clips.map(() => null)
  return clips.map((c, i) => {
    if (i === 0) return o.breaking ? 'flas-giris' : 'zoom-vurus'
    if (c.transition === 'none') return i % 2 ? 'zoom-vurus' : 'flas-giris'
    return c.kind === 'image' ? 'yavas-zoom' : null
  })
}

/**
 * REELS: tüm videoya efekt (girişi `inLabel`). Açılış (vuruş) efektleri yalnız ilk saniyeye
 * uygulanır, kalan kısım işlenmeden geçer (uzun videoda gereksiz işlem süresi yok).
 */
export function reelEffectGraph(id: string | null | undefined, inLabel: string, outLabel: string, W: number, H: number): string | null {
  const e = videoEffect(id)
  if (!e) return null
  const g = e.graph({ W, H, p: 'rfx' })
  if (e.kind !== 'vurus') return `[${inLabel}]format=yuv420p,${g},format=yuv420p[${outLabel}]`
  const cut = e.id === 'deprem' ? 1.3 : 0.6
  return [
    `[${inLabel}]format=yuv420p,split=2[rfxh][rfxt]`,
    `[rfxh]trim=end=${cut},setpts=PTS-STARTPTS,${g},format=yuv420p,setsar=1[rfxa]`,
    `[rfxt]trim=start=${cut},setpts=PTS-STARTPTS,setsar=1[rfxb]`,
    `[rfxa][rfxb]concat=n=2:v=1:a=0[${outLabel}]`,
  ].join(';')
}
