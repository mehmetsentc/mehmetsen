/**
 * NaHaber ücretsiz çizim servisi (Cloudflare Workers AI). Bağlama: AI.
 * Yalnız NaHaber sunucusunun imzaladığı, en çok 2 dakikalık istekleri kabul eder; hiçbir şey saklamaz.
 */
const KEY_URL = 'https://www.nahaber.com/api/cizim/anahtar'
const MODEL = '@cf/black-forest-labs/flux-2-klein-4b'
const TRANSLATE = '@cf/meta/m2m100-1.2b'
const json = (status, data) => new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } })
const bytes = (b64) => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))
const size = (n) => (Number.isInteger(n) && n >= 512 && n <= 1344 && n % 16 === 0 ? n : 1024)

/** Sitenin açık anahtarı (gizli değildir, yalnız imza doğrular). Sunucu anahtarı değişirse güncel olan KEY_URL'den okunur. */
const PUBLIC_KEY = 'u4fBcsdJvNsb0NuJsq/d8Jz4ZkkJSVbbvHXDVgnuRmo='
let cached = null
async function siteKey() {
  if (cached && Date.now() - cached.at < 600_000) return cached.key
  const res = await fetch(KEY_URL, { headers: { 'user-agent': 'nahaber-cizim' } })
  if (!res.ok) throw new Error(`anahtar okunamadı: HTTP ${res.status}`)
  cached = { at: Date.now(), key: (await res.json()).key }
  return cached.key
}
async function signed(sig, body) {
  const check = async (raw) => crypto.subtle.verify({ name: 'Ed25519' }, await crypto.subtle.importKey('raw', bytes(raw), { name: 'Ed25519' }, false, ['verify']), bytes(sig), new TextEncoder().encode(body))
  return !!sig && ((await check(PUBLIC_KEY)) || (await check(await siteKey())))
}

export default {
  async fetch(request, env) {
    if (request.method !== 'POST') return json(405, { error: 'method' })
    const body = await request.text()
    if (body.length > 12_000) return json(413, { error: 'size' })
    let p
    try {
      const ok = await signed(request.headers.get('x-imza') ?? '', body)
      if (!ok) console.error('imza tutmadı')
      p = ok ? JSON.parse(body) : null
    } catch (e) {
      console.error('imza denetlenemedi:', String(e?.message ?? e))
      p = null
    }
    if (!p || Math.abs(Date.now() - p.at) > 120_000) return json(401, { error: 'signature' })
    try {
      if (typeof p.translate === 'string') {
        const r = await env.AI.run(TRANSLATE, { text: p.translate, source_lang: 'turkish', target_lang: 'english' })
        return json(200, { text: r.translated_text ?? '' })
      }
      if (typeof p.prompt !== 'string' || !p.prompt.trim()) return json(400, { error: 'prompt' })
      const form = new FormData()
      form.append('prompt', p.prompt)
      form.append('width', String(size(p.width)))
      form.append('height', String(size(p.height)))
      const packed = new Response(form)
      const r = await env.AI.run(MODEL, { multipart: { body: packed.body, contentType: packed.headers.get('content-type') } })
      return json(200, { image: r.image })
    } catch (e) {
      const text = String(e?.message ?? e)
      console.error('çizim hatası:', text)
      return /neuron|quota|daily|allocation|4006|429/i.test(text) ? json(429, { error: 'quota' }) : json(502, { error: 'draw' })
    }
  },
}
