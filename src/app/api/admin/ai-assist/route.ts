import { maskInnerDots } from '@/lib/text/sentenceDots'
import { finalRead } from '@/lib/ai/editorial/finalRead'
import { newsBodyFloor } from '@/lib/contentQuality'
import { NextResponse } from 'next/server'
import { runWithAiUsageContext } from '@/lib/ai/usage/context'
import { verifyCmsToken } from '@/lib/cmsAuthServer'
import { getCityCategoryName } from '@/constants/cities'
import { stripLeadingCity } from '@/lib/ai/editorial/cityDesk'
import { buildBodyBlocksFromAi } from '@/lib/articleBlocksFromAi'
import { articleBlocksToPlainText } from '@/lib/articleBlocks'
import { generateImageAnalysis, type ImageAnalysis } from '@/lib/ai/imageSeo'
import { researchLiveNews } from '@/lib/ai/liveResearch'
import { DEFAULT_CATEGORIES, isKibrisCategoryTree } from '@/constants/config'
import { applyAstrologyCategoryOverride } from '@/lib/categoryOverrides'
import { ASTROLOGY_WRITER_RULES, isAstrologyInput } from '@/lib/ai/editorial/astrology'
import { contentHasIncompleteSegments, titleLooksIncomplete } from '@/lib/ai/textCompleteness'
import { getAiEditorById } from '@/lib/ai/editorial/aiEditorService'
import { buildEditorPrompt } from '@/lib/ai/editorial/promptBuilder'
import { routeEditorial } from '@/lib/ai/editorial/editorRouter'
import { stripHtmlToNewsPlainText } from '@/lib/stripHtmlToNewsPlainText'
import type { AiPromptType } from '@/types/aiEditor'
import { TURKISH_PROVINCES } from '@/constants/cities'
import { resolveCountryFromText } from '@/constants/countries'
import { deriveSeoKeywords, extractSeoKeywordsFromAiPayload } from '@/lib/seoKeywords'
import {
  demoteNeverLocalVertical,
  shouldStripSuggestedCityForCategory,
} from '@/lib/news/neverLocalVerticals'
import { isManualEditorAiEnabled } from '@/services/crawler/automatedAiPolicy'
import { resolveSourceContentGeo, sourceGeoOverride } from '@/lib/geo/sourceContentGeo'
import { isScopeRestricted } from '@/lib/cms/rbacScope'
import { completeHeadlineOr, NAHABER_HEADLINE_STYLE, NAHABER_SOCIAL_SHARE_STYLE, neutralNewsLine } from '@/lib/ai/editorial/headlineStyle'
import { resolveDistributionFields } from '@/lib/news/distributionMeta'
import { describeRoleFixes, guardRoles, ROLE_FIDELITY_RULES, type RoleFix } from '@/lib/ai/editorial/roleGuard'
import { buildFollowUpContext, formatTrDate, pickRelatedNews, type RelatedNews } from '@/lib/ai/editorial/followUp'
import { describeGoalFixes, guardGoalFields } from '@/lib/ai/editorial/goalTally'
import { fixHeadlineFocus, sourceFocusBlock, sourceTitleFits } from '@/lib/ai/editorial/headlineFocus'
import { chooseSourceText, previousTextBlock } from '@/lib/ai/editorial/sourceText'
import { loadRawSourceText } from '@/services/crawler/editorial/rawSourceText'
import { fetchRelatedNewsCandidates } from '@/lib/ai/editorial/editorPastNews'
import { sanitizeRelatedNews } from '@/lib/news/relatedNews'
import { ARTICLE_EAR_RULES } from '@/lib/ai/editorial/editorCharacter'
import { NEWS_PRESENTATION_RULES, stripEditorialSection, stripSourceNotes, TOPIC_ONLY_RULES } from '@/lib/ai/editorial/newsPresentation'
import { rewriteLengthRule, SOURCE_FIDELITY_RULES } from '@/lib/ai/editorial/sourceFidelity'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
/** DeepSeek + araştırma + görsel analizi 120s'i aşıyordu → Vercel HTML 504. */
export const maxDuration = 300

/**
 * www.nahaber.com is behind Cloudflare, which closes a proxied request after
 * 100 s (HTTP 524). Anything past that never reaches the editor, so the whole
 * request (research + DeepSeek) must answer with JSON before ~95 s.
 * The first DeepSeek call gets whatever time is left; a retry only runs when
 * the first call failed fast (429/5xx/empty) and there is still room.
 */
const AI_ASSIST_DEADLINE_MS = 92_000
const DEEPSEEK_FIRST_MS = 80_000
const DEEPSEEK_RETRY_MS = 40_000
const DEEPSEEK_MIN_RETRY_MS = 15_000
const DEADLINE_HEADROOM_MS = 6_000
const HEADLINE_FIX_MS = 14_000
/** Son okuma ana süreden ayrı: yazım uzun sürdüğünde denetim atlanmaz (rota sınırı 300 sn). */
const FINAL_READ_EXTRA_MS = 25_000

type AssistMode =
  | 'create'
  | 'rewrite'
  | 'publish-ready'
  | 'seo'
  | 'tags'
  | 'headline'
  | 'trends'
  | 'keywords'

type ArticleFormatAssist = 'standard' | 'column' | 'analysis'

const CATEGORY_IDS = new Set(DEFAULT_CATEGORIES.map((category) => category.id))

/** AI bazen <p>…</p> sızdırıyor — CMS önizlemede ham etiket görünmesin. */
function stripAiHtmlLeak(text: string): string {
  return stripHtmlToNewsPlainText(text)
}

/** Truncate text at the last word boundary within maxLen. */
function clampAtWordBoundary(text: string, maxLen: number): string {
  if (text.length <= maxLen) return text
  const cut = text.slice(0, maxLen)
  const lastSp = cut.lastIndexOf(' ')
  return lastSp > maxLen * 0.6 ? cut.slice(0, lastSp) : cut
}

/** Truncate text at the last sentence-ending punctuation within maxLen. */
function clampAtSentenceBoundary(text: string, maxLen: number): string {
  if (text.length <= maxLen) return text
  const cut = text.slice(0, maxLen)
  const safe = maskInnerDots(text).slice(0, maxLen)
  const ends = [safe.lastIndexOf('. '), cut.lastIndexOf('? '), cut.lastIndexOf('! ')]
  const best = Math.max(...ends)
  if (best > maxLen * 0.55) return cut.slice(0, best + 1)
  const sp = cut.lastIndexOf(' ')
  return sp > maxLen * 0.6 ? cut.slice(0, sp) : cut
}

const CATEGORY_LIST = DEFAULT_CATEGORIES.map((category) => `${category.id}: ${category.name}`).join(', ')

/** CMS tek-tuş: editör tarzı + net manşet, JSON şeması korunur */
const personaAttentionLock = (opinion: boolean) => `
CMS TEK-TUŞ GÖREVİ — UZMAN AI EDİTÖR:
- Bu AI editörün karakter, ton ve yazım talimatlarına SIKI uy; genel anonim haber dili kullanma
${opinion ? '- Başlık yazının tezini söyler; ŞOK, SKANDAL, hakaret yok' : `- ${NAHABER_HEADLINE_STYLE}`}
- Spot okuyucuyu ilk 2 cümlede bilgilendirsin; 5N1K'dan kaynakta olanları ver (nerede: il ve ilçe), olmayanı yazma
- Gövde editörün tarzında olsun (kelime seçimi, tempo, vurgu); ansiklopedi / okul kompozisyonu yazma
- Kaynakta olmayan sayı, alıntı, olay uydurma
- content: ## H2 kullan (# H1 yok); uzunluk ve bölüm sayısı en sondaki UZUNLUK kuralına göre
- HTML (<p>, <div>, <br>…) ASLA — yalnızca düz metin + markdown
- summary en fazla 280 karakter
- seoTitle KESİNLİKLE 50-65 karakter arasında olsun; 65 karakteri ASLA AŞMA
- seoDescription KESİNLİKLE 140-165 karakter arasında olsun; 165 karakteri ASLA AŞMA
- categoryId geçerli kimliklerden biri; tags 5-8
- seoKeywords ZORUNLU: 8-15 Türkçe SEO anahtar kelimesi; bu alan ASLA boş bırakılmasın
- imageOrder yalnızca verilen görsel URL'lerini içersin
- ${NAHABER_SOCIAL_SHARE_STYLE}
- Her görsel ve video için mediaMeta içinde url + alt + filename doldur
`.trim()

const PUBLISH_JSON_SCHEMA = `
Yalnızca şu JSON şemasını döndür:
{"title":"...","spot":"...","summary":"...","content":"...","seoTitle":"...","seoDescription":"...","categoryId":"...","tags":["..."],"seoKeywords":["..."],"imageOrder":["..."],"socialHeadline":"...","socialStorySummary":"...","socialCaption":"...","pushTitle":"...","pushText":"...","readingTimeMinutes":2,"mediaMeta":[{"url":"...","alt":"...","filename":"..."}]}
Geçerli kategoriler: ${CATEGORY_LIST}
`.trim()

const SYSTEM_PROMPTS: Record<AssistMode, string> = {
  create: `Sen deneyimli bir Türk gazetecisisin. Verilen konuda profesyonel bir haber metni yaz.
JSON formatında yanıt ver: {"title":"...","content":"...","summary":"...","spot":"..."}
spot: 5W+1H (Kim,Ne,Nerede,Ne Zaman,Neden,Nasıl) yanıtlayan 2-4 cümlelik haber girizgahı; spot yalnızca bu alanda, content içinde TEKRAR etme.
content kuralları:
- ## H2 ve ### H3 kullan; # H1 KULLANMA
- HTML etiketleri (<p>, <div>, <br> vb.) ASLA yazma
- Her başlık kendi satırında olsun, en fazla 6 kelime; manşet cümlesi, spot veya görsel caption'ını başlık yapma
- Başlıktan sonra boş satır bırak, sonra tam paragraf
- Başlık ile paragrafı aynı satıra veya bitişik yapıştırma
- content içinde kapak görseli veya spot/giriş paragrafı tekrarı yazma; gövde doğrudan ilk ## bölümüyle başlasın
- MUTLAK TAMLIK: Her cümle/paragraf/başlık eksiksiz bitsin. Kelime ortasında kesme. "ve/ile/için/olan" ile bitirme. "..." ile başlayan yarım paragraf yasak. Token sınırında yeni bölüm açma; son cümleyi nokta ile tamamla.`,

  rewrite: `Sen deneyimli bir Türk gazete editörüsün. Verilen haberi yeniden yaz, daha akıcı ve profesyonel yap.
JSON: {"title":"...","content":"...","summary":"...","spot":"..."}
content kuralları: ## / ### başlıklar kendi satırında (max 6 kelime), ardından boş satır + tam paragraf; # H1 yok; HTML (<p> vb.) yasak; spot ve giriş paragrafını content'e kopyalama; görsel caption'ını H2/H3 yapma.
MUTLAK: Yarım cümle, kesilmiş kelime veya bağlaçla biten paragraf bırakma; her birimi noktalama ile tamamla.`,

  'publish-ready': `Sen NaHaber'in deneyimli genel yayın yönetmenisin. Kullanıcının verdiği ham metni yayıma hazır, kaynağa sadık ve bilgilendirici bir Türkçe habere dönüştür.
Kurallar:
- Ana başlık gazete manşeti olsun: merak kancası + doğru olgu; hikâyenin tamamını başlıkta dökme; ŞOK/SKANDAL yasak.
- spot 5W+1H'yi karşılayan 2-4 cümle olsun; spot yalnızca spot alanında, content içinde tekrar etmesin.
- summary en fazla 280 karakter olsun.
- content BİLGİLENDİRİCİ olsun:
  * Uzunluk ve bölüm sayısı en sondaki UZUNLUK kuralına göre
  * Haberin arka planını (varsa) yalnızca ham metin ve canlı araştırma notlarındaki bilgilerle açıkla
  * Kendi genel bilgini güncel olgu gibi ekleme: kişilerin unvanı, partisi, görevi ve kurumlar hakkındaki bilgin eski olabilir
  * Kapak görseli veya manşet açıklamasını content'e ekleme
- content markdown yapısı ZORUNLU:
  * HTML etiketleri (<p>, <div>, <br>, <span> vb.) ASLA yazma — yalnızca düz metin + ## / ### markdown
  * ## H2 ve gerektiğinde ### H3 kullan; # H1 ASLA kullanma
  * Her başlık haber konusunu özetleyen bağımsız bir etiket olsun; ZORUNLU: en fazla 6 kelime
  * Görsel açıklaması (caption/alt), kişi-yer adı listesi veya uzun cümle başlık OLAMAZ
  * Başlıktan sonra bir boş satır, sonra tam ve eksiksiz paragraf
  * "### BaşlıkParagraf" gibi bitişik yazım YASAK
  * ZORUNLU TAMLIK: Her cümle nokta/ünlem/soru ile bitsin. Kelime ortasında kesme ("gerçek", "yabanc") yasak. "ve/ile/için/olan" ile bitirme. "..." ile başlayan paragraf yasak.
  * Token sınırına yaklaşırsan yeni H2 açma; son cümleyi tamamlayıp bitir.
  * Aynı paragrafı veya spot cümlesini content içinde iki kez yazma
  * İlk satır doğrudan ## ile başlayan ilk bölüm olsun (giriş/spot paragrafı content'te olmasın)
- Ham metindeki spesifik iddiaları (alıntı, sayı, tarih, kişi unvanı) olduğu gibi koru; arka planı yalnızca ham metin ve canlı araştırma notlarından ekle.
- CANLI ARAŞTIRMA NOTLARI varsa bu notlardaki bilgileri öncelikli olarak kullan ve içeriğe entegre et.
- KATEGORİ / KONUM (KESİN):
  * teknoloji, otomobil, sağlık, yaşam, gastronomi, magazin, bilim → ULUSAL kategori; ASLA yerel-haber / yerel-teknoloji / yerel-otomobil.
  * Apple, OpenAI, Honda, sektör/TV haberlerinde TR il/ilçe UYDURMA.
  * "orta/ortada", "genç", "keskin" günlük kelime → Çankırı/Orta, Bingöl/Genç, Kırıkkale/Keskin DEĞİL.
  * Yerel Haber yalnızca belediye/ilçe olayı + metinde kanıtlı il ("Bingöl'ün Genç ilçesinde").
  * AA dateline "ANKARA" olay yeri değildir.
- categoryId alanını en uygun kategoriyle doldur (geçerli listeden).
- Çelişkili veya tek kaynağa dayanan iddiaları kesin bilgi gibi sunma.
- Araştırma notundaki ham URL'leri haber gövdesine yapıştırma; gerektiğinde kaynağı kurum adıyla belirt.
- GÖRSEL YASAĞI: Görsel analizindeki caption veya alt metni haber gövdesinde H2/H3 başlık, paragraf veya alıntı olarak ASLA yazma; bu veriler yalnızca imageOrder sıralaması içindir.
- seoTitle KESİNLİKLE 50-65 karakter arasında olsun; 65 karakteri ASLA AŞMA.
- seoDescription KESİNLİKLE 140-165 karakter arasında olsun; 165 karakteri ASLA AŞMA.
- seoKeywords ZORUNLU: 8-15 Türkçe SEO anahtar kelimesi üret; bu alan ASLA boş bırakılmasın.
- categoryId aşağıdaki geçerli kimliklerden tam biri olsun.
- Kategori seçiminde EN SPESİFİK alt kategoriyi kullan:
  * Burç / günlük burç / haftalık burç / zodyak / yükselen / Koç|Boğa|İkizler|Yengeç|Aslan|Başak|Terazi|Akrep|Yay|Oğlak|Kova|Balık burcu → categoryId: "astroloji" (ASLA "yasam" değil)
  * Moda/giyim → "moda"; anne-çocuk → "anne-cocuk"; dekorasyon → "dekorasyon"; ilişki rehberi → "iliskiler"
  * "yasam" yalnızca yaşam alt dalı belirsizse
- tags 5-8, seoKeywords 8-15 Türkçe ifade olsun.
- imageOrder yalnızca verilen görsel URL'lerini içersin; en ilgili kapak görseli ilk sırada olsun.
- ${NAHABER_SOCIAL_SHARE_STYLE}
- Verilen her görsel VE video için mediaMeta üret (url, alt 10-20 kelime, kısa-slug.uzantı).
- readingTimeMinutes: 200 kelime = 1 dakika; 1-30 arası tam sayı.
Geçerli kategoriler: ${CATEGORY_LIST}
Yalnızca şu JSON şemasını döndür:
{"title":"...","spot":"...","summary":"...","content":"...","seoTitle":"...","seoDescription":"...","categoryId":"...","tags":["..."],"seoKeywords":["..."],"imageOrder":["..."],"socialHeadline":"...","socialStorySummary":"...","socialCaption":"...","pushTitle":"...","pushText":"...","readingTimeMinutes":2,"mediaMeta":[{"url":"...","alt":"...","filename":"..."}]}`,

  seo: `Sen bir SEO uzmanısın. Verilen haber başlığı için SEO meta verisi oluştur.
JSON: {"seoTitle":"...","seoDescription":"..."}
seoTitle: 50-60 karakter. seoDescription: 150-160 karakter. Türkçe olsun.`,

  tags: `Verilen haber için en uygun etiketleri oluştur.
JSON: {"tags":["tag1","tag2",...]} — en fazla 8 etiket, Türkçe, küçük harf.`,

  headline: `Verilen haber içeriği için 5 farklı başlık alternatifi oluştur.
JSON: {"headlines":["başlık1","başlık2","başlık3","başlık4","başlık5"]}`,

  trends: `Türkiye gündemindeki trend konuları analiz et ve haber fikirleri sun.
JSON: {"trends":[{"topic":"...","angle":"...","urgency":"high|medium|low"}]} — 5 trend.`,

  keywords: `Sen bir SEO uzmanısın. Verilen haber başlığı ve içeriği için arama motoru optimizasyonuna uygun anahtar kelimeler oluştur.
JSON: {"keywords":["kelime1","kelime2",...]} — 8 ile 15 arasında anahtar kelime, Türkçe, küçük harf, tekil veya 2-3 kelimelik ifadeler olabilir.
Kişi adları, yer adları, konu başlıkları ve arama niyetiyle eşleşen terimleri dahil et.`,
}

function parseAiJson(raw: string): Record<string, unknown> {
  let jsonStr = raw.trim()
  const fence = jsonStr.match(/```(?:json)?\s*([\s\S]*?)```/)
  if (fence) jsonStr = fence[1]!.trim()
  if (!jsonStr.startsWith('{')) {
    const obj = jsonStr.match(/\{[\s\S]*\}/)
    if (obj) jsonStr = obj[0]
  }
  return JSON.parse(jsonStr) as Record<string, unknown>
}

async function callDeepSeekOnce(
  systemPrompt: string,
  userMessage: string,
  opts: { timeoutMs: number; maxTokens: number; attempt?: number }
): Promise<Record<string, unknown>> {
  const { deepseekChatCompletion } = await import('@/lib/ai/deepseekClient')
  const raw = await runWithAiUsageContext({ ingestionLane: 'manual_editor' }, () =>
    deepseekChatCompletion({
    messages: [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: userMessage },
    ],
    temperature: 0.45,
    maxTokens: opts.maxTokens,
    timeoutMs: opts.timeoutMs,
    disableThinking: true,
    jsonMode: true,
    telemetry: {
      agentName: 'ai_assist',
      operation: 'cms_assist',
      promptVersion: 'ai-assist:v1',
      attempt: opts.attempt ?? 1,
    },
  })
  )
  try {
    return parseAiJson(raw)
  } catch {
    throw new Error(`DeepSeek JSON parse hatası (${raw.length} karakter)`)
  }
}

async function callGeminiFallback(
  systemPrompt: string,
  userMessage: string
): Promise<Record<string, unknown>> {
  const geminiKey = process.env.GEMINI_API_KEY?.trim()
  if (!geminiKey) throw new Error('GEMINI_API_KEY yok')

  const geminiModel = process.env.GEMINI_MODEL?.trim() || 'gemini-2.5-flash'
  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${geminiModel}:generateContent?key=${geminiKey}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ role: 'user', parts: [{ text: userMessage }] }],
        systemInstruction: { parts: [{ text: systemPrompt }] },
        generationConfig: {
          temperature: 0.45,
          maxOutputTokens: 8000,
          responseMimeType: 'application/json',
        },
      }),
      signal: AbortSignal.timeout(55_000),
    }
  )

  if (!res.ok) {
    const body = await res.text().catch(() => '')
    throw new Error(`Gemini HTTP ${res.status}: ${body.slice(0, 200)}`)
  }

  const data = (await res.json()) as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string; thought?: boolean }> } }>
  }
  const parts = data.candidates?.[0]?.content?.parts ?? []
  const raw = parts.find((p) => !p.thought && typeof p.text === 'string')?.text?.trim()
  if (!raw) throw new Error('Gemini: boş yanıt')
  return parseAiJson(raw)
}

async function callAi(
  systemPrompt: string,
  userMessage: string,
  deadlineMs: number
): Promise<Record<string, unknown>> {
  const errors: string[] = []
  const { isGeminiFallbackEnabled, isGeminiCreditError } = await import('@/lib/ai/deepseekClient')
  const remain = () => deadlineMs - Date.now()

  // DeepSeek primary — V4 thinking kapalı + boş yanıtta retry (süre kalırsa)
  if (process.env.DEEPSEEK_API_KEY?.trim()) {
    const firstTimeout = Math.min(DEEPSEEK_FIRST_MS, Math.max(12_000, remain() - DEADLINE_HEADROOM_MS))
    try {
      return await callDeepSeekOnce(systemPrompt, userMessage, {
        timeoutMs: firstTimeout,
        maxTokens: 5000,
        attempt: 1,
      })
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e)
      errors.push(`DeepSeek: ${msg}`)
      const shouldRetry = /timeout|aborted|AbortError|boş yanıt|0 karakter|HTTP 429|HTTP 5\d\d/i.test(
        msg
      )
      const retryBudget = Math.min(DEEPSEEK_RETRY_MS, remain() - DEADLINE_HEADROOM_MS)
      if (shouldRetry && retryBudget >= DEEPSEEK_MIN_RETRY_MS) {
        try {
          console.warn('[ai-assist] DeepSeek retry')
          return await callDeepSeekOnce(systemPrompt, userMessage, {
            timeoutMs: retryBudget,
            maxTokens: 3500,
            attempt: 2,
          })
        } catch (e2) {
          errors.push(`DeepSeek retry: ${e2 instanceof Error ? e2.message : String(e2)}`)
        }
      }
    }
  }

  // Gemini yalnızca açıkça etkinse (kredi yokken varsayılan kapalı)
  if (isGeminiFallbackEnabled() && process.env.GEMINI_API_KEY?.trim()) {
    try {
      console.warn('[ai-assist] Gemini fallback')
      return await callGeminiFallback(systemPrompt, userMessage)
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e)
      if (isGeminiCreditError(msg)) {
        errors.push('Gemini: kredi yok (GEMINI_FALLBACK kapatıldı / billing)')
      } else {
        errors.push(`Gemini: ${msg}`)
      }
    }
  }

  throw new Error(
    errors.length
      ? errors.join(' | ')
      : 'AI anahtarı yapılandırılmamış (DEEPSEEK_API_KEY)'
  )
}

export async function POST(request: Request) {
  const deadlineMs = Date.now() + AI_ASSIST_DEADLINE_MS
  let auth
  try {
    auth = await verifyCmsToken(request, 'ai:use')
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error)
    console.error('[ai-assist] auth', msg)
    return NextResponse.json({ error: 'Yetki doğrulanamadı' }, { status: 401 })
  }
  if (!auth) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  if (!isManualEditorAiEnabled()) {
    return NextResponse.json(
      { error: 'MANUAL_EDITOR_AI_ENABLED=false (Manual editor AI is disabled in production)' },
      { status: 403 }
    )
  }

  let body: {
    mode: AssistMode
    input?: string
    imageUrl?: string
    imageUrls?: string[]
    videoUrls?: string[]
    aiEditorId?: string
    articleFormat?: ArticleFormatAssist
    autoRoute?: boolean
    categoryId?: string
    citySlug?: string
    districtSlug?: string
    isBreaking?: boolean
    /** OLAYIN GEÇMİŞİ (10 Ara): düzenlenen haber ve editörün iliştirdiği önceki haberler */
    newsId?: string
    storyLinks?: unknown[]
    /** Kaynağın özgün manşeti (formdaki başlık önceki AI başlığı olabilir) */
    sourceTitle?: string
    /** Yeniden yazımda istek: kısalt ya da daha açık yaz (telefon AI ekranı) */
    rewriteStyle?: string
  }
  try {
    body = await request.json() as {
      mode: AssistMode
      input?: string
      imageUrl?: string
      imageUrls?: string[]
      videoUrls?: string[]
      aiEditorId?: string
      articleFormat?: ArticleFormatAssist
      autoRoute?: boolean
      categoryId?: string
      citySlug?: string
      districtSlug?: string
      isBreaking?: boolean
      newsId?: string
      storyLinks?: unknown[]
      sourceTitle?: string
      rewriteStyle?: string
    }
  }
  catch { return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 }) }

  const { mode, input: formText = '', imageUrl } = body
  if (!mode || !SYSTEM_PROMPTS[mode]) return NextResponse.json({ error: 'Invalid mode' }, { status: 400 })

  // Kaynağın özgün metni saklıysa haber ondan yazılır; formdaki metin çoğu kez bizim önceki haberimizdir
  const raw =
    mode === 'publish-ready' && body.newsId?.trim() && body.articleFormat !== 'column' && body.articleFormat !== 'analysis'
      ? await loadRawSourceText(body.newsId.trim())
      : null
  const source = raw ? chooseSourceText({ rawTitle: raw.title, rawBody: raw.body, formText }) : null
  const input = source?.text ?? formText
  const previousText = source?.previous ?? ''
  const inputTitle = input.split('\n').find((line) => line.trim())?.trim().slice(0, 200) ?? ''
  const originalTitle = String(body.sourceTitle ?? '').replace(/\s+/g, ' ').trim().slice(0, 200)
  const sourceHeadline = sourceTitleFits(originalTitle, input) ? originalTitle : inputTitle
  const userMessage = mode === 'trends' ? 'Türkiye gündemini analiz et.' : input.trim() || 'Haber içeriği sağlanmadı.'
  const selectedAiEditorId = body.aiEditorId?.trim() || ''
  const autoRoute = body.autoRoute === true || selectedAiEditorId === '__auto__'
  const articleFormat: ArticleFormatAssist =
    body.articleFormat === 'column' || body.articleFormat === 'analysis'
      ? body.articleFormat
      : 'standard'

  // GÖREV 43: il/ilçe önce yapıştırılan özgün metinden bulunur. Formdaki il
  // (personelin kapsam ili, önceki haberden kalan değer) metinle çelişiyorsa ve
  // metin yüksek güvenliyse yönlendirme ve öneri metne göre yapılır.
  // Kapsamlı (il/ilçe) personelin formu kendi kapsamında kalır; sunucu kapsam
  // dışı ile kaydı zaten reddeder — öneri yine eski yoldan gelir.
  const contentGeo =
    !isScopeRestricted(auth.scope) &&
    (mode === 'publish-ready' || mode === 'create' || mode === 'rewrite')
      ? resolveSourceContentGeo({
          title: input.split('\n').find((line) => line.trim()) ?? '',
          body: input,
        })
      : null
  const formCity = body.citySlug?.trim() || ''
  const geoOverride = contentGeo ? sourceGeoOverride(formCity, contentGeo) : null
  const routeCitySlug = geoOverride ? geoOverride.forcedCitySlug ?? null : formCity || null
  const routeDistrictSlug = geoOverride
    ? contentGeo?.districtSlug ?? null
    : body.districtSlug || null

  try {
    let personaMeta: {
      aiEditorId: string
      editorName: string
      editorSlug: string
      promptVersions: Record<string, number>
      routeConfidence?: number
      routeReason?: string
      secondaryEditorSlug?: string | null
      suggestedCategoryId?: string | null
      suggestedCitySlug?: string | null
      suggestedDistrictSlug?: string | null
      suggestedCountrySlug?: string | null
    } | null = null
    let systemPrompt = SYSTEM_PROMPTS[mode]
    let deskCityName = ''
    // haber gövdesi yazan modlar: metin sesli de okunur (Sesli Dinle, Reels)
    if (mode === 'create' || mode === 'rewrite') systemPrompt = `${systemPrompt}\n\n${ARTICLE_EAR_RULES}`

    if (
      (selectedAiEditorId || autoRoute) &&
      (mode === 'publish-ready' || mode === 'create' || mode === 'rewrite')
    ) {
      let editor = selectedAiEditorId && !autoRoute
        ? await getAiEditorById(selectedAiEditorId)
        : null

      let routeMeta: Awaited<ReturnType<typeof routeEditorial>> | null = null
      if (autoRoute || !editor) {
        routeMeta = await routeEditorial({
          preferredAiEditorId: autoRoute ? null : selectedAiEditorId || null,
          categoryId: body.categoryId || null,
          citySlug: routeCitySlug,
          districtSlug: routeDistrictSlug,
          isBreaking: body.isBreaking === true,
          articleFormat,
          text: input,
        })
        editor = routeMeta.editor
      }

      if (!editor || editor.status === 'archived') {
        return NextResponse.json({ error: 'Geçersiz veya arşivlenmiş AI editör' }, { status: 400 })
      }
      deskCityName = editor.citySlug ? getCityCategoryName(editor.citySlug) : ''
      const task: AiPromptType =
        articleFormat === 'column'
          ? 'column'
          : articleFormat === 'analysis'
            ? 'analysis'
            : 'news'
      const provinceName = routeMeta?.citySlug
        ? TURKISH_PROVINCES.find((p) => p.slug === routeMeta.citySlug)?.name
        : undefined
      const built = await buildEditorPrompt({
        editor,
        task,
        sourceTitle: sourceHeadline || undefined,
        sourceBody: input,
        categoryId: routeMeta?.categoryId || body.categoryId || undefined,
        province: provinceName,
        district: routeMeta?.districtSlug || routeDistrictSlug || undefined,
        extraUserNotes:
          mode === 'publish-ready'
            ? 'CMS formundan tek tuşla yayıma hazır, net ve olgusal haber üret.'
            : undefined,
      })
      systemPrompt = [
        built.system,
        personaAttentionLock(articleFormat === 'column' || articleFormat === 'analysis'),
        PUBLISH_JSON_SCHEMA,
      ].join('\n\n')
      personaMeta = {
        aiEditorId: editor.id,
        editorName: editor.name,
        editorSlug: editor.slug,
        promptVersions: built.promptVersions as Record<string, number>,
        routeConfidence: routeMeta?.confidence,
        routeReason: routeMeta?.reason,
        secondaryEditorSlug: routeMeta?.secondaryEditorSlug ?? null,
        suggestedCategoryId: routeMeta?.categoryId ?? null,
        suggestedCitySlug: routeMeta?.citySlug ?? null,
        suggestedDistrictSlug: routeMeta?.districtSlug ?? null,
        suggestedCountrySlug: routeMeta?.countrySlug ?? null,
      }
    }

    // OLAYIN GEÇMİŞİ (10 Ara): haber yazan modlarda AI editör aynı olayın önceki haberlerini bilir.
    // Editör önceki haberleri iliştirdiyse onlar; yoksa pipeline'ın kuralıyla aranır (tek sınırlı sorgu).
    let storyRelated: RelatedNews[] = []
    let storyBlock = ''
    let developing = false
    if (mode === 'publish-ready' || mode === 'rewrite') {
      const firstLine = sourceHeadline
      const picked = Array.isArray(body.storyLinks) ? sanitizeRelatedNews(body.storyLinks, body.newsId?.trim() || undefined) : null
      if (picked && picked.length) {
        storyRelated = picked.map((l) => ({ id: l.id, title: l.title, slug: l.slug ?? null, publishedAt: l.publishedAt, summary: l.summary ?? '', similarity: 1 }))
      } else if (!picked) {
        const candidates = await fetchRelatedNewsCandidates({
          citySlug: personaMeta?.suggestedCitySlug || routeCitySlug,
          categoryId: personaMeta?.suggestedCategoryId || body.categoryId || null,
        }).catch(() => [])
        const selfId = body.newsId?.trim() || ''
        storyRelated = pickRelatedNews(candidates.filter((c) => c.id !== selfId), { title: firstLine, body: input, now: Date.now() })
      }
      const fu = buildFollowUpContext({ now: Date.now(), title: firstLine, body: input, related: storyRelated })
      developing = fu.isFollowUp && articleFormat !== 'column' && articleFormat !== 'analysis'
      if (storyRelated.length || developing) storyBlock = fu.block
      // ASTROLOJİ (14 Ara 2026): burç içeriği haber değil astrolojik yorum olarak yazılır
      if (isAstrologyInput({ title: firstLine, body: input, categoryId: personaMeta?.suggestedCategoryId || body.categoryId || null })) {
        storyBlock = [storyBlock, ASTROLOGY_WRITER_RULES].filter(Boolean).join('\n\n')
      }
    }

    const requestedUrls = [
      ...(imageUrl?.trim() ? [imageUrl.trim()] : []),
      ...(Array.isArray(body.imageUrls) ? body.imageUrls : []),
    ]
      .map((url) => url.trim())
      .filter((url, index, all) => url && all.indexOf(url) === index)
      .slice(0, 6)
    const requestedVideoUrls = (Array.isArray(body.videoUrls) ? body.videoUrls : [])
      .map((url) => url.trim())
      .filter((url, index, all) => url && all.indexOf(url) === index)
      .slice(0, 4)
    const analyzeUrls = requestedUrls.slice(0, 1)

    const researchPromise =
      mode === 'publish-ready'
        ? researchLiveNews({ query: input.slice(0, 500), context: input })
        : Promise.resolve(null)
    const imagePromise =
      mode === 'publish-ready' && analyzeUrls.length > 0
        ? Promise.all(
            analyzeUrls.map(async (url) => {
              const analysis = await runWithAiUsageContext(
                { ingestionLane: 'manual_editor' },
                () =>
                  generateImageAnalysis({
                    imageUrl: url,
                    title: '',
                    content: input.slice(0, 2500),
                  })
              )
              return analysis ? { url, ...analysis } : null
            })
          )
        : Promise.resolve([])
    const [research, settledImages] = await Promise.all([researchPromise, imagePromise])
    const imageAnalyses: Array<ImageAnalysis & { url: string }> = settledImages.filter(
      (item): item is ImageAnalysis & { url: string } => item !== null
    )

    const enrichedUserMessage =
      mode === 'publish-ready'
        ? [
            personaMeta
              ? `YAZAR KİMLİĞİ: ${personaMeta.editorName} (@${personaMeta.editorSlug}) — yukarıdaki karakter/tarz talimatlarına uy.`
              : '',
            sourceHeadline !== inputTitle ? `KAYNAĞIN MANŞETİ (haberin konusu; aşağıdaki ilk satır önceki başlığımızdır): ${sourceHeadline}` : '',
            'HAM HABER METNİ:',
            userMessage.slice(0, 18_000),
            '',
            previousTextBlock(previousText),
            'CANLI GOOGLE ARAŞTIRMA NOTLARI:',
            research
              ? [
                  research.brief,
                  '',
                  'DOĞRULANABİLİR KAYNAKLAR:',
                  ...research.sources.map(
                    (source, index) => `[${index + 1}] ${source.title}: ${source.url}`
                  ),
                ].join('\n')
              : 'Canlı araştırma yapılamadı. Ham metnin dışına çıkma.',
            '',
            'GÖRSEL ANALİZLERİ (YALNIZCA imageOrder sıralaması için — caption/alt metni haber gövdesine YAZMA):',
            imageAnalyses.length > 0
              ? imageAnalyses.map((img, i) =>
                  `[Görsel ${i + 1}] url:${img.url} | role:${img.role} | alaka:${img.relevanceScore}/100 | caption(sadece imageOrder için):"${img.caption}"`
                ).join('\n')
              : 'Görsel yok veya analiz edilemedi.',
            '',
            'MEDYA ENVANTERİ (her biri için mediaMeta alt + filename zorunlu):',
            [
              ...requestedUrls.map((url, i) => `[Görsel ${i + 1}] ${url}`),
              ...requestedVideoUrls.map((url, i) => `[Video ${i + 1}] ${url}`),
            ].join('\n') || 'Medya yok.',
          ]
            .filter(Boolean)
            .join('\n')
        : userMessage
    const writesNews = mode === 'create' || mode === 'rewrite' || mode === 'publish-ready'
    const finalSystemPrompt = writesNews
      ? `${systemPrompt}\n\nBUGÜN: ${formatTrDate(Date.now(), true)} (Europe/Istanbul)\n${ROLE_FIDELITY_RULES}${storyBlock ? `\n\n${storyBlock}` : ''}`
      : systemPrompt
    // Kaynaktan yazan modlarda son söz: kaynağa sadakat + kaynağın taşıdığı uzunluk.
    // Köşe/analiz yorum yazısıdır; persona «news» promptu sadakat bölümünü zaten taşır.
    const fromSource =
      (mode === 'rewrite' || mode === 'publish-ready') && articleFormat !== 'column' && articleFormat !== 'analysis'
    const topicOnly = mode === 'create' && articleFormat !== 'column' && articleFormat !== 'analysis'
    const groundedSystemPrompt = fromSource
      ? [finalSystemPrompt, personaMeta ? '' : `${NEWS_PRESENTATION_RULES}\n\n${SOURCE_FIDELITY_RULES}`, sourceFocusBlock(sourceHeadline, input), rewriteLengthRule(mode, body.rewriteStyle, input)].filter(Boolean).join('\n\n')
      : topicOnly
        ? [finalSystemPrompt, personaMeta ? '' : `${NEWS_PRESENTATION_RULES}\n\n${SOURCE_FIDELITY_RULES}`, TOPIC_ONLY_RULES].filter(Boolean).join('\n\n')
        : finalSystemPrompt
    const parsed = await callAi(groundedSystemPrompt, enrichedUserMessage, deadlineMs)

    // MANŞET ODAĞI (22 ve 24 Ara 2026): manşet kaynağın haberinden uzaklaştıysa (her kategori), bilançoya ya da önceki manşetimize döndüyse
    // yalnız başlık alanları bir kez yeniden yazılır; süre yoksa ya da düzelmezse haber incelemeye kalır.
    let headlineIssue: string | null = null
    let headlineNote: string | undefined
    if (fromSource) {
      const hasTime = () => deadlineMs - Date.now() > HEADLINE_FIX_MS + DEADLINE_HEADROOM_MS
      const str = (k: string) => String(parsed[k] ?? '')
      const focus = await fixHeadlineFocus(
        { title: str('title'), spot: str('spot'), summary: str('summary'), content: str('content'), seoTitle: str('seoTitle'), socialHeadline: str('socialHeadline'), pushTitle: str('pushTitle') },
        { sourceTitle: sourceHeadline, sourceBody: input, previousTitles: storyRelated.map((r) => r.title), developing, facts: `${input}\n${previousText}\n${research?.brief ?? ''}` },
        async (system, user) => {
          if (!hasTime()) throw new Error('süre yetmedi')
          return callDeepSeekOnce(system, user, { timeoutMs: HEADLINE_FIX_MS, maxTokens: 1100 })
        }
      )
      if (focus.changed) Object.assign(parsed, focus.fields)
      headlineIssue = focus.issue
      headlineNote = focus.note
    }

    // SON OKUMA (25 Ara 2026): bitmiş metin kaynakla karşılaştırılır; yanlış cümle dayanağıyla düzelir.
    // Köşe ve analizde görüşe dokunulmaz, yalnız yanlış olgu düzelir.
    let finalReadDone = false
    if (mode === 'rewrite' || mode === 'publish-ready') {
      const checked = Object.fromEntries(
        ['title', 'spot', 'summary', 'content', 'seoTitle', 'seoDescription', 'socialHeadline', 'socialStorySummary', 'socialCaption', 'pushTitle', 'pushText']
          .filter((k) => typeof parsed[k] === 'string' && parsed[k])
          .map((k) => [k, parsed[k]])
      )
      const read = await finalRead(
        checked,
        [input, previousText, research?.brief ?? ''].filter(Boolean).join('\n\n'),
        async (system, user) => {
          const left = deadlineMs + FINAL_READ_EXTRA_MS - Date.now()
          if (left < 6_000) throw new Error('süre yetmedi')
          return callDeepSeekOnce(system, user, { timeoutMs: Math.min(FINAL_READ_EXTRA_MS, left), maxTokens: 1500 })
        },
        { opinion: !fromSource, minWords: mode === 'rewrite' && body.rewriteStyle === 'kisalt' ? 0 : newsBodyFloor(input) }
      )
      if (read.applied.length) Object.assign(parsed, read.fields)
      finalReadDone = read.checked
    }

    // AI-ROLE-1: yeniden yazımda kişi unvanları ham metne (ve canlı araştırma notuna) göre denetlenir.
    // "create" modunda kaynak metin yok (yalnızca konu), orada yalnızca talimat geçerli.
    const roleFixes: RoleFix[] = []
    if (mode === 'rewrite' || mode === 'publish-ready') {
      const roleSource = [userMessage, previousText, research?.brief ?? ''].join('\n')
      for (const key of [
        'title', 'spot', 'summary', 'content', 'seoTitle', 'seoDescription',
        'socialHeadline', 'socialStorySummary', 'socialCaption', 'pushTitle', 'pushText',
      ]) {
        const v = parsed[key]
        if (typeof v !== 'string' || !v) continue
        const r = guardRoles(v, roleSource)
        if (r.fixes.length) {
          parsed[key] = r.text
          roleFixes.push(...r.fixes)
        }
      }
      if (roleFixes.length) {
        console.warn(`[ai-assist] unvan düzeltildi (${roleFixes.length}): ${describeRoleFixes(roleFixes)}`)
      }
      // Golcülerin gol sayısı kaynağın listesine göre (yalnız liste skorla tutuyorsa)
      const goals = guardGoalFields(
        Object.fromEntries(['title', 'spot', 'summary', 'content', 'seoTitle', 'seoDescription', 'socialHeadline', 'socialStorySummary', 'socialCaption', 'pushTitle', 'pushText'].map((k) => [k, parsed[k]])),
        input
      )
      if (goals.fixes.length) {
        Object.assign(parsed, goals.fields)
        console.warn(`[ai-assist] gol sayısı düzeltildi: ${describeGoalFixes(goals.fixes)}`)
      }
    }

    if (mode === 'create' || mode === 'rewrite' || mode === 'publish-ready') {
      // Ölüm dili: başlık, spot ve özette "öldü" → "hayatını kaybetti" (gövde talimatla)
      // İl masası: otomatik akıştaki gibi başlık ve spot «Rize'de …» diye başlamaz
      const withoutCity = (line: string) => (deskCityName ? stripLeadingCity(line, deskCityName) : line)
      // Yarım manşet (yüklemsiz) yerine girdinin ilk satırı, yani kaynak manşet (o da tamsa)
      const sourceLine = sourceHeadline.replace(/^\s*(?:Başlık|Kaynak başlık)\s*:\s*/iu, '').slice(0, 200)
      const title = withoutCity(neutralNewsLine(completeHeadlineOr(stripAiHtmlLeak(String(parsed.title ?? '')), sourceLine)))
      const rawContent = stripAiHtmlLeak(String(parsed.content ?? ''))
      const opinionFormat = articleFormat === 'column' || articleFormat === 'analysis'
      const content = opinionFormat ? rawContent : stripSourceNotes(stripEditorialSection(rawContent)) || rawContent
      const spot = stripSourceNotes(withoutCity(neutralNewsLine(stripAiHtmlLeak(String(parsed.spot ?? '')))))
      const summary = stripSourceNotes(neutralNewsLine(stripAiHtmlLeak(String(parsed.summary ?? ''))))
      const requestedOrder = Array.isArray(parsed.imageOrder)
        ? parsed.imageOrder.map(String).filter((url) => requestedUrls.includes(url))
        : []
      const orderedUrls = [
        ...requestedOrder,
        ...requestedUrls.filter((url) => !requestedOrder.includes(url)),
      ]
      const orderedImages = orderedUrls.map((url) => {
        const analysis = imageAnalyses.find((item) => item.url === url)
        return {
          url,
          caption: analysis?.caption,
          alt: analysis?.alt,
          credit: analysis?.creditHint ?? undefined,
        }
      })
      const bodyBlocks = buildBodyBlocksFromAi({
        title: title || 'Haber',
        spot,
        summary,
        content,
        imageUrl: orderedImages[0]?.url || imageUrl?.trim(),
        imageCaption: orderedImages[0]?.caption || title || undefined,
        additionalImages: orderedImages.slice(1),
        newsFirst: !opinionFormat,
      })
      const categoryCandidate = String(parsed.categoryId ?? '').trim()
      const tags = Array.isArray(parsed.tags)
        ? parsed.tags.map(String).map((tag) => tag.trim().toLowerCase()).filter(Boolean).slice(0, 8)
        : []
      const routedCategory =
        personaMeta?.suggestedCategoryId &&
        CATEGORY_IDS.has(personaMeta.suggestedCategoryId)
          ? personaMeta.suggestedCategoryId
          : null
      const categoryIdRaw = applyAstrologyCategoryOverride(
        CATEGORY_IDS.has(categoryCandidate)
          ? categoryCandidate
          : routedCategory || 'gundem',
        title,
        content,
        tags
      )
      const demotedCat = demoteNeverLocalVertical(categoryIdRaw)
      const categoryId = demotedCat.categoryId || categoryIdRaw
      let seoKeywords = Array.isArray(parsed.seoKeywords)
        ? parsed.seoKeywords.map(String).map((word) => word.trim().toLowerCase()).filter(Boolean).slice(0, 15)
        : []
      if (seoKeywords.length === 0) {
        seoKeywords = deriveSeoKeywords(title, tags, spot)
      }
      const textComplete =
        !contentHasIncompleteSegments(content) &&
        !titleLooksIncomplete(title) &&
        !contentHasIncompleteSegments(spot)
      const researchOk =
        !research || (research.sources.length >= 2 && research.brief.length >= 120)
      const checks = [
        title.length >= 20,
        spot.length >= 80,
        summary.length >= 60,
        content.length >= 400,
        CATEGORY_IDS.has(categoryCandidate) || categoryId === 'astroloji',
        tags.length >= 3,
        String(parsed.seoTitle ?? '').trim().length >= 40,
        String(parsed.seoDescription ?? '').trim().length >= 120,
        researchOk,
        textComplete,
      ]
      let qualityScore = Math.round((checks.filter(Boolean).length / checks.length) * 100)
      // Yarım cümle / kesik başlık varsa puanı sert düşür (screenshot'taki %90 yanılgısını önle)
      if (!textComplete) qualityScore = Math.min(qualityScore, 45)
      const gateDecision =
        qualityScore >= 78 && textComplete && researchOk && !headlineIssue
          ? 'publish'
          : 'review'
      const countryFromText =
        categoryId === 'dunya' || isKibrisCategoryTree(categoryId)
          ? resolveCountryFromText(`${title}\n${spot}\n${content}\n${tags.join(' ')}`)
          : null
      const stripCity =
        categoryId === 'dunya' || shouldStripSuggestedCityForCategory(categoryId)
      const distribution = resolveDistributionFields({
        parsed,
        title,
        spot,
        summary,
        content,
        imageUrls: orderedUrls,
        videoUrls: requestedVideoUrls,
        imageAnalyses,
      })
      const additionalImages = orderedImages.slice(1).map((img) => {
        const meta = distribution.mediaMeta.find((item) => item.url === img.url)
        return {
          ...img,
          alt: meta?.alt || img.alt || '',
          filename: meta?.filename || '',
        }
      })
      return NextResponse.json({
        success: true,
        mode,
        storyLinks: storyRelated.map((r) => ({ id: r.id, title: r.title, slug: r.slug ?? null, publishedAt: r.publishedAt, summary: r.summary })),
        title,
        spot,
        summary,
        content: articleBlocksToPlainText(bodyBlocks) || content,
        bodyBlocks,
        seoTitle: clampAtWordBoundary(String(parsed.seoTitle ?? title).trim(), 65),
        seoDescription: clampAtSentenceBoundary(String(parsed.seoDescription ?? summary).trim(), 165),
        categoryId,
        tags,
        seoKeywords,
        imageOrder: orderedUrls,
        imageAnalyses,
        imageCaption: orderedImages[0]?.caption ?? '',
        additionalImages,
        socialHeadline: distribution.socialHeadline,
        socialStorySummary: distribution.socialStorySummary,
        socialCaption: distribution.socialCaption,
        pushTitle: distribution.pushTitle,
        pushText: distribution.pushText,
        imageAlt: distribution.imageAlt,
        imageFilename: distribution.imageFilename,
        videoAlt: distribution.videoAlt,
        videoFilename: distribution.videoFilename,
        readingTimeMinutes: distribution.readingTimeMinutes,
        mediaMeta: distribution.mediaMeta,
        qualityScore,
        gateDecision,
        headlineIssue,
        sourceTextUsed: !!source,
        ...(headlineNote ? { headlineNote } : {}),
        finalRead: finalReadDone,
        researchSources: research?.sources ?? [],
        researchQueries: research?.searchQueries ?? [],
        liveResearchUsed: Boolean(research),
        aiEditorId: personaMeta?.aiEditorId ?? null,
        editorName: personaMeta?.editorName ?? null,
        editorSlug: personaMeta?.editorSlug ?? null,
        routeConfidence: personaMeta?.routeConfidence ?? null,
        routeReason: personaMeta?.routeReason ?? null,
        secondaryEditorSlug: personaMeta?.secondaryEditorSlug ?? null,
        suggestedCitySlug: stripCity || contentGeo?.likelyNational
          ? null
          : (contentGeo?.confidence === 'high' ? contentGeo.citySlug : null) ??
            personaMeta?.suggestedCitySlug ??
            null,
        suggestedDistrictSlug: stripCity || contentGeo?.likelyNational
          ? null
          : (contentGeo?.confidence === 'high' ? contentGeo.districtSlug : null) ??
            personaMeta?.suggestedDistrictSlug ??
            null,
        geoConfidence: stripCity ? null : contentGeo?.confidence ?? null,
        geoMethod: contentGeo?.method ?? null,
        geoLikelyNational: contentGeo?.likelyNational ?? false,
        geoReplacedFormCity:
          !stripCity && geoOverride && formCity && geoOverride.forcedCitySlug !== formCity
            ? formCity
            : null,
        suggestedCountrySlug:
          personaMeta?.suggestedCountrySlug ?? countryFromText?.slug ?? null,
        articleFormat,
        promptVersions: personaMeta?.promptVersions ?? null,
      })
    }

    if (mode === 'keywords') {
      const titleLine = input.split('\n').find((line) => line.trim())?.trim() ?? ''
      let keywords = extractSeoKeywordsFromAiPayload(parsed)
      if (keywords.length === 0) {
        keywords = deriveSeoKeywords(titleLine, [], input.slice(0, 500))
      }
      return NextResponse.json({ success: true, mode, keywords })
    }

    return NextResponse.json({ success: true, mode, ...parsed })
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error)
    console.error('[ai-assist]', msg)
    return NextResponse.json({ error: `AI isteği başarısız: ${msg}` }, { status: 500 })
  }
}
