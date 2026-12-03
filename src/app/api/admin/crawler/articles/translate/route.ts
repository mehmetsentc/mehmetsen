/**
 * HAM HABER ÇEVİRİ — POST { id, lang } → { title, description, body } seçilen dilde.
 * Yabancı dildeki kaynak haberini okumak / kontrol etmek için; kalıcı yazmaz. Gemini hızlı model
 * (haber başına ~0,001 $; AI maliyet panelinde «raw_translate» olarak görünür).
 */
import { NextResponse } from 'next/server'
import { verifyCmsToken } from '@/lib/cmsAuthServer'
import { DrizzleCrawlerStore } from '@/services/crawler/store/drizzle'
import { geminiFastChat } from '@/lib/ai/providers/geminiChat'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 60

const LANGS: Record<string, string> = { tr: 'Türkçe', en: 'English', de: 'Deutsch', fr: 'Français', es: 'Español', ar: 'العربية', ru: 'Русский', it: 'Italiano' }

export async function POST(request: Request) {
  const auth = await verifyCmsToken(request, 'news:read')
  if (!auth) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const body = (await request.json().catch(() => ({}))) as { id?: string; lang?: string }
  const lang = body.lang && LANGS[body.lang] ? body.lang : 'tr'
  if (!body.id || !/^[A-Za-z0-9_-]{4,80}$/.test(body.id)) return NextResponse.json({ error: 'Geçersiz haber' }, { status: 400 })
  const a = await new DrizzleCrawlerStore().getRawArticle(body.id)
  if (!a) return NextResponse.json({ error: 'Haber bulunamadı' }, { status: 404 })
  const src = { title: a.title ?? '', description: a.description ?? '', body: (a.articleBodyText ?? '').slice(0, 6000) }
  try {
    const r = await geminiFastChat({
      messages: [
        { role: 'system', content: `You are a professional news translator. Translate the JSON fields into ${LANGS[lang]}. Keep names, numbers and quotes accurate; do not add or remove information. Answer only JSON: {"title":"","description":"","body":""}.` },
        { role: 'user', content: JSON.stringify(src) },
      ],
      temperature: 0.2,
      maxTokens: 6000,
      timeoutMs: 45_000,
      jsonMode: true,
      telemetry: { agentName: 'raw_translate', operation: 'raw_translate' },
    })
    const j = JSON.parse(r.text.replace(/^```(?:json)?|```$/g, '').trim()) as { title?: string; description?: string; body?: string }
    return NextResponse.json({ lang, title: j.title ?? '', description: j.description ?? '', body: j.body ?? '' })
  } catch (err) {
    return NextResponse.json({ error: `Çeviri yapılamadı: ${err instanceof Error ? err.message.slice(0, 120) : 'hata'}` }, { status: 502 })
  }
}
