import 'server-only'
/**
 * SIFIR MALİYET ÇİZİM — Cloudflare Workers AI, FLUX.1 [schnell].
 * Her hesaba günde 10.000 Neuron ücretsiz (00:00 UTC'de sıfırlanır); dikey bir çizim ~70 Neuron.
 * Ücretsiz planda kota aşılırsa istek hata verir (ücret çıkmaz).
 * Ortam: CLOUDFLARE_ACCOUNT_ID + CLOUDFLARE_AI_TOKEN (Workers AI okuma/çalıştırma izinli API anahtarı).
 * Referans görsel kabul etmez: karakter tutarlılığı, karakterin kendi onaylı görselinin sahneye
 * yapıştırılmasıyla sağlanır (characterCompose).
 */
export function freeImageReady(): boolean {
  return !!(process.env.CLOUDFLARE_ACCOUNT_ID?.trim() && process.env.CLOUDFLARE_AI_TOKEN?.trim())
}

export async function generateFreeImage(prompt: string): Promise<{ bytes: Buffer; mime: string; model: string }> {
  const acc = process.env.CLOUDFLARE_ACCOUNT_ID?.trim()
  const token = process.env.CLOUDFLARE_AI_TOKEN?.trim()
  if (!acc || !token) throw new Error('Ücretsiz çizim kapalı: CLOUDFLARE_ACCOUNT_ID ve CLOUDFLARE_AI_TOKEN tanımlı değil')
  const model = '@cf/black-forest-labs/flux-1-schnell'
  const res = await fetch(`https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(acc)}/ai/run/${model}`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    // model yalnız prompt + steps kabul ediyor (seed reddediliyor: «Additional properties '/seed' not allowed»)
    body: JSON.stringify({ prompt: prompt.slice(0, 2000), steps: 6 }),
    signal: AbortSignal.timeout(60_000),
  })
  const j = (await res.json().catch(() => null)) as { result?: { image?: string }; success?: boolean; errors?: Array<{ message?: string; code?: number }> } | null
  if (!res.ok || !j?.result?.image) {
    const msg = j?.errors?.[0]?.message ?? `HTTP ${res.status}`
    if (res.status === 429 || /neuron|limit|quota/i.test(msg)) throw new Error('Günlük ücretsiz çizim kotası doldu (Cloudflare, 00:00 UTC\'de yenilenir)')
    throw new Error(`Ücretsiz çizim hatası: ${msg.slice(0, 140)}`)
  }
  return { bytes: Buffer.from(j.result.image, 'base64'), mime: 'image/jpeg', model: 'cf-flux-1-schnell' }
}

/** Çizim sağlayıcısı: STORY_IMAGE_PROVIDER=cloudflare|gemini; verilmezse Cloudflare tanımlıysa ücretsiz yol. */
export function imageProvider(): 'cloudflare' | 'gemini' {
  const v = process.env.STORY_IMAGE_PROVIDER?.trim()
  if (v === 'gemini') return 'gemini'
  if (v === 'cloudflare') return 'cloudflare'
  return freeImageReady() ? 'cloudflare' : 'gemini'
}

/**
 * Türkçe tarif → İngilizce (Cloudflare m2m100, aynı ücretsiz günlük kota). FLUX Türkçe tarifi
 * anlamıyor: «hamam böceği» yerine sıradan bir kadın çiziyordu. Hata olursa metin aynen döner.
 */
export async function translateForImage(text: string): Promise<string> {
  const acc = process.env.CLOUDFLARE_ACCOUNT_ID?.trim()
  const token = process.env.CLOUDFLARE_AI_TOKEN?.trim()
  const t = text.trim()
  if (!acc || !token || !t || !/[çğıöşüÇĞİÖŞÜ]|\b(ve|bir|ile)\b/.test(t)) return t
  try {
    const res = await fetch(`https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(acc)}/ai/run/@cf/meta/m2m100-1.2b`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: t.slice(0, 800), source_lang: 'turkish', target_lang: 'english' }),
      signal: AbortSignal.timeout(20_000),
    })
    const j = (await res.json().catch(() => null)) as { result?: { translated_text?: string } } | null
    const out = j?.result?.translated_text?.trim()
    return res.ok && out ? out : t
  } catch {
    return t
  }
}
