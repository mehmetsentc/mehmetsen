/**
 * Kaynak sayfasını okur. Kapı, projenin SSRF korumalı çekicisidir (publicFetch): iç ağ adresleri, DNS değişimi ve
 * tehlikeli yönlendirmeler reddedilir. robots.txt'ye uyulur. Crawler görevi başlatmaz, crawler verisine yazmaz.
 */
import 'server-only'
import * as cheerio from 'cheerio'
import { UnsafeDownloadUrlError } from '@/video/security/ssrf'
import { fetchPublicFollow, publicFetch, readBodyLimited, type PublicFetch } from '@/video/security/publicFetch'
import { canFetchUrl } from '@/services/crawler/http/robots'
import type { HostLookup } from '@/services/crawler/url/ssrf'
import { extractArticle } from '@/services/crawler/extract/pipeline'
import { sourceTitle } from './text'

const UA = 'Mozilla/5.0 (compatible; NaHaberMercek/1.0)'
const MAX = 3 * 1024 * 1024
let impl: PublicFetch = publicFetch
let lookup: HostLookup | undefined
export const setPageFetchForTests = (f: PublicFetch, l?: HostLookup) => { impl = f; lookup = l }

export type Page = { ok: true; url: string; title: string; text: string; publishedAt: string | null; image: string | null } | { ok: false; reason: string }

async function get(url: string, accept: string): Promise<{ body: Buffer; type: string; url: string }> {
  const { response, finalUrl } = await fetchPublicFollow(url, { timeoutMs: 20_000, maxRedirects: 4, fetchImpl: impl, headers: { 'user-agent': UA, accept, 'accept-language': 'tr,en;q=0.7' } })
  if (!response.ok) { await response.body?.cancel().catch(() => undefined); throw new Error(`HTTP ${response.status}`) }
  return { body: await readBodyLimited(response, MAX), type: response.headers.get('content-type')?.toLowerCase() ?? '', url: finalUrl }
}
const allowed = (url: string) => canFetchUrl({ url, policy: 'FOLLOW', fetchImpl: impl as never, ...(lookup ? { lookup } : {}) })

function decode(body: Buffer, type: string): string {
  const cs = /charset=["']?([\w-]+)/i.exec(type)?.[1] ?? /<meta[^>]+charset=["']?([\w-]+)/i.exec(body.subarray(0, 2048).toString('latin1'))?.[1] ?? 'utf-8'
  try { return new TextDecoder(cs).decode(body) } catch { return body.toString('utf8') }
}
function why(e: unknown): string {
  if (e instanceof UnsafeDownloadUrlError) return 'Adres güvenlik nedeniyle açılmadı'
  const m = e instanceof Error ? e.message : ''
  if (/^HTTP \d/.test(m)) return `Sayfa açılmadı (${m})`
  if (/TOO_LARGE/.test(m)) return 'Sayfa çok büyük'
  return 'Sayfaya ulaşılamadı'
}

/** Resmî duyuru, tablo ve karar sayfaları haber düzeninde değildir; makale çıkmazsa sayfanın ana metni okunur. */
function plainText(html: string): string {
  const $ = cheerio.load(html)
  $('script,style,noscript,template,iframe,svg,nav,header,footer,aside,form').remove()
  $('p,div,li,tr,h1,h2,h3,h4,br,td,th').after(' \n')
  const main = $('main,article,[role=main],#content,.content').first().text()
  const all = main.trim().length >= 80 ? main : $('body').text()
  return all.replace(/[ \t]+/g, ' ').replace(/\s*\n\s*/g, '\n').trim()
}

export async function readPage(raw: string): Promise<Page> {
  try {
    if (!(await allowed(raw))) return { ok: false, reason: 'Site otomatik okumaya izin vermiyor (robots.txt)' }
    const r = await get(raw, 'text/html,application/xhtml+xml')
    if (r.type.includes('pdf') || r.body.subarray(0, 5).toString() === '%PDF-') return { ok: false, reason: 'Kaynak PDF; incelemek için belge olarak yükleyin' }
    if (r.type && !/html|xml|text\/plain/.test(r.type)) return { ok: false, reason: 'Kaynak bir web sayfası değil' }
    const html = decode(r.body, r.type)
    const a = extractArticle(html, r.url)
    const text = (a.articleBodyText || plainText(html)).replaceAll('\u0000', '').trim()
    if (text.length < 80) return { ok: false, reason: 'Sayfada okunabilir metin bulunamadı' }
    const at = a.publishedAt ? new Date(a.publishedAt) : null
    return { ok: true, url: r.url, title: sourceTitle(a.title ?? '') || r.url, text: text.slice(0, 60_000), publishedAt: at && !Number.isNaN(+at) ? at.toISOString() : null, image: a.mainImageUrl ?? null }
  } catch (e) {
    return { ok: false, reason: why(e) }
  }
}

/** Takip edilen liste ya da besleme sayfasının ham metni. */
export async function readListing(url: string): Promise<{ body: string; url: string; xml: boolean }> {
  if (!(await allowed(url))) throw new Error('Site otomatik okumaya izin vermiyor (robots.txt)')
  try {
    const r = await get(url, 'text/html,application/rss+xml,application/atom+xml,application/xml')
    const body = decode(r.body, r.type)
    return { body, url: r.url, xml: /<(rss|feed|rdf:RDF)[\s>]/i.test(body.slice(0, 3000)) }
  } catch (e) {
    throw new Error(why(e))
  }
}
