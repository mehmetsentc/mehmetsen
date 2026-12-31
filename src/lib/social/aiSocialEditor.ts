/**
 * AI Social Media Editor
 *
 * Gemini / DeepSeek ile haber için sosyal medya içeriği üretir:
 *   - headline: Story/OG görseline — 1 satır veya 2–3 vurucu satır gazete manşeti (max 52)
 *   - storySummary: Manşet altı: tam faydalı özet (ne oldu + etki), TAM cümle (max 170)
 *   - caption:  FB/IG POST açıklaması — tam manşet anlamı + tam kısa özet (URL yok)
 *   - hashtags: 5 ilgili Türkçe hashtag
 *   - altText:  SEO uyumlu görsel alt metni
 *
 * Gemini API: REST (SDK yok)
 * Env: GEMINI_API_KEY, GEMINI_MODEL (default: gemini-2.5-flash)
 */

import { guardRoles, ROLE_FIDELITY_RULES } from '@/lib/ai/editorial/roleGuard'
import { formatTrDate, PRESENTER_RULES } from '@/lib/ai/editorial/followUp'
import { DEATH_LANGUAGE_RULE } from './sensitiveNews'
import { clampAtWordBoundary, clampCompleteSentences, overlayHeadlineFromTitle } from './feedCaption'
import { NAHABER_SOCIAL_SHARE_STYLE } from '@/lib/ai/editorial/headlineStyle'
import { isGarbledSocialCopy, repairSocialCopyAgainstSource } from './socialFactualFidelity'
import { recordDirectDeepSeekObservation } from '@/lib/ai/deepseekClient'
import { runAI } from '@/lib/ai/router/aiRouter'
import { shouldUseMultiProviderChain } from '@/lib/ai/router/flags'
import { DEFAULT_SHARE_TAGS } from '@/lib/social/defaultTags'

const GEMINI_MODEL = process.env.GEMINI_MODEL?.trim() || 'gemini-2.5-flash'
const GEMINI_BASE = 'https://generativelanguage.googleapis.com/v1beta/models'
const DEEPSEEK_BASE = 'https://api.deepseek.com/v1/chat/completions'

/** Kısa ama TAM manşet; yarım sıfat kesimi olmasın (max 120, softMax ile tam başlık) */
const HEADLINE_MAX = 120
const HEADLINE_SOFT_MAX = 160
/** Tam özet için biraz daha alan; lacivert panel sığacak şekilde */
const STORY_SUMMARY_MAX = 200
/** Post caption gövdesi — cümle ortasından kesilmez; URL/hashtag publisher ekler */
const CAPTION_MAX = 900

/** Meta CTA / "habere git" kalıpları — özet metninden temizlenir */
const META_CTA_RE =
  /\b(detaylar(?:ı|ın)?\s+(?:için\s+)?(?:haberimizde|tıklayın|tıkla)|haberimizde|haberin\s+devamı|devamı\s+için|devamını\s+oku|tıklayın|tıkla(?:yın)?|linkten\s+oku|okumak\s+için|haberi\s+oku|ayrıntılar(?:\s+için)?|işte\s+detaylar|detaylar\s+için)\b/giu

export interface AISocialContent {
  headline: string
  /** Hikaye OG görselinde manşetin altındaki tam faydalı özet (tam cümleler) */
  storySummary: string
  caption: string
  hashtags: string[]
  altText: string
}

const SYSTEM_PROMPT = `Sen NaHaber'in Sosyal Medya Editörüsün.
Türkçe haberlerden Instagram ve Facebook (özellikle HİKAYE / story görseli) için profesyonel içerik üretiyorsun.
Ton: ciddi haber odası / gazete manşeti — net, güçlü, abartısız.
${PRESENTER_RULES}
${ROLE_FIDELITY_RULES}
Görsel format: Post görseli 4:5 (1080×1350), tam sayfa haber fotoğrafı (full-bleed); manşet + özet alttan yukarı koyu lacivert gradient scrim üzerinde.

ÇİFT HEDEF (ikisi birden zorunlu):
1) MERAK: Manşet feed'de "dur, bunu okuyayım" dedirtsin. En çarpıcı olguyu söyle; sayıyı, ismi ve kararı saklama.
2) BİLGİ + OLGUSAL SADAKAT: Ne olduğu storySummary ve caption'da tam anlaşılsın. Kısaltırken anlam taşıyan kelime ASLA düşürme.

OLGU SADAKATİ — KESİN:
- Kaynaktaki sayı, özel isim, yer adı, unvan ve isim tamlamasının baş ismini KORU.
- YASAK örnek: "15 hava aracı müdahale etti" → "15 hava müdahale etti" (yanlış + dilbilgisi bozuk). DOĞRU: "15 hava aracı müdahale etti".
- Benzer: "itfaiye ekibi", "orman yangını", "yerleşim yeri", "jandarma ekipleri" — tamlama ismini atma.
- Rakamı yuvarlama / değiştirme / uydurma YASAK. Haberde yoksa ekleme.
- Türkçe dilbilgisi doğru olsun: özne tam ve anlamlı; "15 hava müdahale etti" gibi eksik isim tamlaması YASAK.

ÖNCELİKLİ HEDEF — DİKKAT ÇEKİCİLİK:
- Manşet ve alt açıklama OKUMAYA TEŞVİK EDİCİ olmalı; sıradan haber özeti yapıştırma gibi durmamalı.
- Merak uyandır, çarpıcı detayı öne çıkar — ama doğruluktan asla taviz verme.
- Ucuz clickbait / sahte vaat / abartılı şok dili YASAK — NaHaber güvenilir haber tonu korunur.
- ${NAHABER_SOCIAL_SHARE_STYLE}

KURALLAR:
- headline: Görsel manşeti (max ${HEADLINE_MAX} karakter). Haber başlığı zaten kancaysa onu koru; sonucu ekleyerek özet cümleye çevirme.
  * Yeni haber / yeni iddia / alakasız slogan UYDURMA. Kişi, yer, sayı başlıkta varsa koru; jenerik "büyük kaza" yazma.
  * "Dikkat çekeyim diye" kaynakta olmayan sır uydurmak YASAK.
  * UZUNLUK / SATIR: Ya TEK SATIRDA sığacak kadar kısa OL, YA DA 2–3 tematik satır için satır sonlarını \\n ile belirt. Max 3 satır.
  * TAM kelimeler; yarım cümle / kesik kelime YASAK. Nokta ile bitirme (gazete manşeti gibi).
  * Karakter sınırı için kelime atmak zorundaysan önce sıfat/bağlaç at; sayı + isim tamlamasını ASLA atma.
- storySummary: Manşetin ALTINDA görünecek TAM FAYDALI ÖZET. 1 veya 2 TAM cümle; toplam max ${STORY_SUMMARY_MAX} karakter. Her cümle nokta, ünlem veya soru işareti ile bitsin. Asla cümleyi veya kelimeyi ortadan kesme.
  * 1. görev — ANLAŞILIRLIK: Ne olduğu net olsun (kim/ne/nerede + haberin konusu olan olay; takip haberinde YENİ GELİŞME, ana olay en fazla yarım cümle ve tarihiyle). Okuyucu özetten haberi anlamalı; teaser / "ipuucu verip sakla" YASAK.
  * 2. görev — MERAK + DERİNLİK İŞTAHI: Özetin kendisi de ilgi çekici olsun; monoton "X açıklandı, Y yapıldı" kalıplarına düşme. Haberdeki en somut ayrıntıyı öne çıkar; etki ve sonucu yalnız haberde yazıyorsa söyle — "git oku" demeden.
  * YASAK meta CTA kalıpları (özetten ASLA kullanma): "haberimizde", "detayları haberimizde", "detaylar için", "devamı için", "devamını oku", "tıklayın", "tıkla", "linkten", "haberi oku", "ayrıntılar", "işte detaylar" vb.
  * Sade, akıcı, dilbilgisi doğru Türkçe; jargon ve abartı yok. Olgu kelimelerini düşürme.
- caption: Facebook/Instagram POST açıklama gövdesi (URL ve hashtag YOK — sistem ekler).
  * ÖNEMLİ — TEKRAR YASAK: Sistem otomatik olarak "📰 {başlık}" ekliyor ve görselde de başlık var.
    Caption'da başlığı ASLA tekrarlama, başlıkla aynı anlama gelen cümle kurma.
  * AMAÇ: Feed'de kaydıran kullanıcıyı yakalamak — başlıktan SONRA gelen bilgi/bağlam/derinlik olsun.
  * İçerik: Olayın AYRINTISI + kısa ARKA PLANI (etkisi yalnız haberde yazıyorsa) — başlıkta olmayan ek bilgiyi öne çıkar. Takip haberinde ilk paragraf yeni gelişme; geçmiş olay en fazla bir cümle, tarihiyle ve geçmiş zamanla.
    Ne zaman, nerede, nasıl, neden, kim etkilendi; sayı/isim/tamlama doğru.
  * Toplam ~400–700 karakter. 1. paragraf emoji ile başlasın (🔴 değil — başlıkta kullanılmış olabilir).
    Paragraflar arasında boş satır (\\n\\n).
  * YALNIZCA tamamlanmış cümleler; yarım cümle, kesik kelime, "…" ile biten teaser YASAK.
  * URL / "linkten okuyun" / "haberimizde" ekleme.
  * NOT: Post görseli 4:5 (1080×1350) — caption kısa-orta olsun, görselle uyumlu uzunluk.
- hashtags: TAM OLARAK 5 adet, Türkçe, #ile başlayan, haber konusuyla ilgili
- altText: SEO uyumlu, haber ne anlattığını açıklayan, 10-20 kelime
- HASSAS HABER DİLİ: ${DEATH_LANGUAGE_RULE} Kan, yöntem ve sansasyonel ayrıntı verme; kan, yöntem ve sansasyonel ayrıntı verme; intiharda yöntem ve yer yazma; #cinayet #intihar #uyuşturucu #ölüm gibi hashtag kullanma (#asayiş + il/ilçe kullan). Kelimeleri yıldızla maskeleme.
- ÇIKTI: Yalnızca geçerli JSON, başka hiçbir şey ekleme`

function buildPrompt(title: string, description: string, cityName: string, history = ''): string {
  return `${history ? `${history}\n\n` : ''}BUGÜN: ${formatTrDate(Date.now(), true)} (Europe/Istanbul). Metinde bugünden önceki tarihe ait olay geçmiştir; yeni olmuş gibi yazma.
Aşağıdaki haber için sosyal medya + hikaye görseli içeriği oluştur.
ÖNEMLİ: Başlık ve açıklamalar hem DİKKAT ÇEKİCİ / MERAK UYANDIRICI hem BİLGİLENDİRİCİ olsun. Sıradan özet yapıştırma. Doğruluktan taviz yok: sayı, isim, "hava aracı" gibi tamlama isimlerini düşürme; Türkçe dilbilgisi doğru olsun.

BAŞLIK: ${title}
HABERİN İÇERİĞİ: ${description.slice(0, 3500)}
ŞEHİR: ${cityName}
GÖRSEL FORMAT: Post 4:5 (1080×1350) — tam sayfa haber fotoğrafı; manşet+özet alttan yukarı gradient scrim üzerinde

JSON şeması:
{
  "headline": "string (max ${HEADLINE_MAX}: BAŞLIĞIN kısaltılmış hali; uydurma manşet yok; nokta yok)",
  "storySummary": "string (1-2 tam cümle, max ${STORY_SUMMARY_MAX} karakter: ne oldu, nerede, kim; etki yalnız haberde yazıyorsa; olgu sadık; meta CTA YASAK — haberimizde/tıkla/devamı yok; noktalama ile bitsin; merak uyandırıcı)",
  "caption": "string (2-3 paragraf: tam manşet anlamı + tam kısa özet; 400-800 karakter; emoji ile başlar; \\n\\n; URL yok; yarım cümle yok; ilk cümle yakalayıcı + doğru)",
  "hashtags": ["#hashtag1", "#hashtag2", "#hashtag3", "#hashtag4", "#hashtag5"],
  "altText": "string (10-20 kelime, SEO açıklaması)"
}`
}

function stripMetaCtas(s: string): string {
  return s
    .replace(META_CTA_RE, '')
    .replace(/\s{2,}/g, ' ')
    .replace(/\s+([.!?])/g, '$1')
    .replace(/^[.\s,;:—–-]+/, '')
    .trim()
}

/** Caption gövdesi: paragraf yapısını koru; aşırı uzunsa cümle sınırında kısalt. */
function clampCaptionBody(s: string, max: number): string {
  const normalized = s
    .replace(/\r\n/g, '\n')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
  if (normalized.length <= max) return normalized
  // Paragrafları tek tek biriktir; yarım paragraf ekleme
  const paras = normalized.split(/\n\n+/).map((p) => p.trim()).filter(Boolean)
  const kept: string[] = []
  let used = 0
  for (const p of paras) {
    const next = kept.length === 0 ? p : `\n\n${p}`
    if (used + next.length <= max) {
      kept.push(p)
      used += next.length
      continue
    }
    const remain = max - used - (kept.length ? 2 : 0)
    if (remain >= 60) {
      const partial = clampCompleteSentences(p, remain)
      if (partial) kept.push(partial)
    }
    break
  }
  return kept.join('\n\n') || clampCompleteSentences(normalized.replace(/\n+/g, ' '), max)
}

function fallbackStorySummary(title: string, caption: string): string {
  const fromCaption = stripMetaCtas(
    caption
      .replace(/^[\p{Emoji_Presentation}\p{Extended_Pictographic}\s]+/u, '')
      .split(/\n+/)[0]
      ?.trim() || ''
  )
  const base = fromCaption.length >= 40 ? fromCaption : title
  const clamped = clampCompleteSentences(stripMetaCtas(base), STORY_SUMMARY_MAX, STORY_SUMMARY_MAX + 32)
  if (/[.!?]$/.test(clamped)) return clamped
  // Tek satır başlıktan özet üretilemediyse noktalı kısa cümle
  return clampAtWordBoundary(`${clamped.replace(/[.!?…]+$/, '')}.`, STORY_SUMMARY_MAX)
}

function fallbackCaption(title: string, description: string): string {
  const cleaned = stripMetaCtas(description.replace(/\s+/g, ' ').trim())
  const body = cleaned ? clampCompleteSentences(cleaned, 280, 360) : ''
  if (body && toTrLowerSafe(body) !== toTrLowerSafe(title)) {
    return `📰 ${title}\n\n${body}`
  }
  return `📰 ${title}`
}

function toTrLowerSafe(s: string): string {
  return s.toLocaleLowerCase('tr-TR')
}

function parseAISocialJSON(raw: string, title: string, description = ''): AISocialContent | null {
  try {
    const cleaned = raw.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim()
    const p = JSON.parse(cleaned) as Partial<AISocialContent>
    const str = (v: unknown, fallback: string): string =>
      typeof v === 'string' && v.trim() ? v.trim() : fallback
    const tags: string[] = Array.isArray(p.hashtags)
      ? p.hashtags.map((t) => { const s = String(t).trim(); return s.startsWith('#') ? s : `#${s}` }).slice(0, 5)
      : []
    for (const t of DEFAULT_SHARE_TAGS) if (tags.length < 5 && !tags.includes(t)) tags.push(t)
    const fidelity = (s: string) =>
      guardRoles(repairSocialCopyAgainstSource(s, title, description), `${title}\n${description}`).text
    let caption = clampCaptionBody(fidelity(str(p.caption, `📰 ${title}`)), CAPTION_MAX)
    if (isGarbledSocialCopy(caption)) {
      caption = fallbackCaption(title, description)
    }
    const headline = overlayHeadlineFromTitle(title, HEADLINE_MAX, HEADLINE_SOFT_MAX)
    let storySummary = clampCompleteSentences(
      fidelity(stripMetaCtas(str(p.storySummary, fallbackStorySummary(title, caption)))),
      STORY_SUMMARY_MAX,
      STORY_SUMMARY_MAX + 32,
    )
    if (isGarbledSocialCopy(storySummary)) {
      storySummary = fallbackStorySummary(title, caption)
    }
    return {
      headline,
      storySummary,
      caption,
      hashtags: tags,
      altText:  clampAtWordBoundary(str(p.altText, title), 200),
    }
  } catch {
    return null
  }
}

async function generateWithGemini(
  title: string, description: string, cityName: string, history = ''
): Promise<AISocialContent | null> {
  const apiKey = process.env.GEMINI_API_KEY?.trim()
  if (!apiKey) return null
  const url = `${GEMINI_BASE}/${GEMINI_MODEL}:generateContent?key=${apiKey}`
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ role: 'user', parts: [{ text: buildPrompt(title, description, cityName, history) }] }],
        systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] },
        generationConfig: { temperature: 0.4, topP: 0.85, maxOutputTokens: 1024, responseMimeType: 'application/json' },
        safetySettings: [
          { category: 'HARM_CATEGORY_HARASSMENT',       threshold: 'BLOCK_NONE' },
          { category: 'HARM_CATEGORY_HATE_SPEECH',       threshold: 'BLOCK_NONE' },
          { category: 'HARM_CATEGORY_SEXUALLY_EXPLICIT', threshold: 'BLOCK_NONE' },
          { category: 'HARM_CATEGORY_DANGEROUS_CONTENT', threshold: 'BLOCK_NONE' },
        ],
      }),
    })
    if (!res.ok) {
      const err = await res.text().catch(() => '')
      console.error(`[aiSocialEditor] Gemini HTTP ${res.status}: ${err.slice(0, 200)}`)
      return null
    }
    const data = (await res.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>
      error?: { message?: string }
    }
    if (data.error) { console.error('[aiSocialEditor] Gemini error:', data.error.message); return null }
    const raw = data.candidates?.[0]?.content?.parts?.[0]?.text?.trim()
    if (!raw) return null
    return parseAISocialJSON(raw, title, description)
  } catch (err) {
    console.error('[aiSocialEditor] Gemini exception:', err)
    return null
  }
}

async function generateWithDeepSeek(
  title: string, description: string, cityName: string, history = ''
): Promise<AISocialContent | null> {
  const apiKey = process.env.DEEPSEEK_API_KEY?.trim()
  if (!apiKey) return null
  try {
    const startedAt = Date.now()
    const res = await fetch(DEEPSEEK_BASE, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${apiKey}` },
      body: JSON.stringify({
        model: process.env.DEEPSEEK_NEWS_MODEL || 'deepseek-v4-flash',
        messages: [
          { role: 'system', content: SYSTEM_PROMPT },
          { role: 'user', content: buildPrompt(title, description, cityName, history) },
        ],
        temperature: 0.4,
        max_tokens: 1024,
        response_format: { type: 'json_object' },
        thinking: { type: 'disabled' },
      }),
    })
    if (!res.ok) {
      const err = await res.text().catch(() => '')
      recordDirectDeepSeekObservation({
        agentName: 'social_editor',
        operation: 'generate_social',
        promptVersion: 'social-editor:v1',
        startedAt,
        success: false,
        statusCode: res.status,
        errorMessage: err.slice(0, 200),
      })
      console.error(`[aiSocialEditor] DeepSeek HTTP ${res.status}: ${err.slice(0, 200)}`)
      return null
    }
    const data = (await res.json()) as { choices?: Array<{ message?: { content?: string } }>; usage?: unknown }
    const raw = data.choices?.[0]?.message?.content?.trim()
    recordDirectDeepSeekObservation({
      agentName: 'social_editor',
      operation: 'generate_social',
      promptVersion: 'social-editor:v1',
      startedAt,
      success: Boolean(raw),
      statusCode: 200,
      body: data,
      errorMessage: raw ? undefined : 'empty_content',
    })
    if (!raw) return null
    return parseAISocialJSON(raw, title, description)
  } catch (err) {
    console.error('[aiSocialEditor] DeepSeek exception:', err)
    return null
  }
}

/** Paylaşım metni; yazıldıktan sonra haberle karşılaştırılır (son okuma, 25 Ara 2026). */
export async function generateSocialContent(title: string, description: string, cityName = 'Çanakkale', history = ''): Promise<AISocialContent | null> {
  const written = await writeSocialContent(title, description, cityName, history)
  if (!written) return null
  const { finalRead } = await import('@/lib/ai/editorial/finalRead')
  const { finalReadAsk } = await import('@/lib/ai/editorial/finalReadAsk')
  const read = await finalRead({ storySummary: written.storySummary, caption: written.caption }, [title, description, history].filter(Boolean).join('\n\n'), finalReadAsk('social_final_read', 15_000))
  return read.applied.length ? { ...written, ...read.fields } : written
}

async function writeSocialContent(
  title: string,
  description: string,
  cityName = 'Çanakkale',
  /** OLAYIN GEÇMİŞİ: gelişme haberinde önceki haberler (`followUpHistoryBlock`); yoksa boş */
  history = '',
): Promise<AISocialContent | null> {
  // Test (preview) ortamında sosyal AI çağrılmaz; yerel metin yedeği kullanılır.
  const { isSocialTestMode } = await import('./testEnvironment')
  if (isSocialTestMode()) return null
  const { mayAutomatedCrawlerUseAi, isManualEditorAiEnabled } = await import(
    '@/services/crawler/automatedAiPolicy'
  )
  const { getAiUsageContext } = await import('@/lib/ai/usage/context')
  const ctx = getAiUsageContext()
  const isManual = ctx?.ingestionLane === 'manual_editor'
  if (isManual) {
    if (!isManualEditorAiEnabled()) return null
  } else {
    if (!mayAutomatedCrawlerUseAi()) return null
  }

  if (shouldUseMultiProviderChain('social', title)) {
    try {
      const routed = await runAI({
        agent: 'social_editor',
        operation: 'generate_social',
        promptVersion: 'social-editor:v1',
        taskType: 'social',
        messages: [
          { role: 'system', content: SYSTEM_PROMPT },
          { role: 'user', content: buildPrompt(title, description, cityName, history) },
        ],
        temperature: 0.4,
        maxTokens: 1024,
        jsonMode: true,
        validate: (raw) => parseAISocialJSON(raw, title, description),
        cohortKey: title,
      })
      const result = routed.value
      if (result && typeof result === 'object') {
        result.headline = overlayHeadlineFromTitle(title, HEADLINE_MAX, HEADLINE_SOFT_MAX)
        if (isGarbledSocialCopy(result.caption)) {
          result.caption = fallbackCaption(title, description)
        }
        if (isGarbledSocialCopy(result.storySummary)) {
          result.storySummary = fallbackStorySummary(title, result.caption)
        }
        return result
      }
    } catch (err) {
      console.error('[aiSocialEditor] multi-provider failed:', err instanceof Error ? err.message : err)
    }
    return null
  }

  const result = await generateWithDeepSeek(title, description, cityName, history)
  if (result) {
    result.headline = overlayHeadlineFromTitle(title, HEADLINE_MAX, HEADLINE_SOFT_MAX)
    if (isGarbledSocialCopy(result.caption)) {
      result.caption = fallbackCaption(title, description)
    }
    if (isGarbledSocialCopy(result.storySummary)) {
      result.storySummary = fallbackStorySummary(title, result.caption)
    }
    console.log('[aiSocialEditor] DeepSeek ile içerik üretildi')
    return result
  }
  console.error('[aiSocialEditor] DeepSeek başarısız — null döndürülüyor')
  return null
}
