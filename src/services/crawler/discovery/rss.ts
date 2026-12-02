import * as cheerio from 'cheerio'
import type { DiscoveredFeedItem } from '../types'
import { normalizeArticleUrl } from '../url/normalize'

function decodeXmlText(value: string | undefined | null): string {
  if (!value) return ''
  return value
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .trim()
}

function parseDate(value: string | undefined | null): Date | null {
  if (!value) return null
  // Milliyet: «Wed, 02 Dec 2026 18:15:38  Z» (çift boşluk + Z) — boşlukları sadeleştir
  const clean = value.replace(/\s+/g, ' ').trim()
  const d = new Date(clean)
  if (!Number.isNaN(d.getTime())) return d
  const alt = new Date(clean.replace(/ Z$/, ' GMT'))
  return Number.isNaN(alt.getTime()) ? null : alt
}

function firstText($el: cheerio.Cheerio<any>, selectors: string[]): string {
  for (const selector of selectors) {
    const text = decodeXmlText($el.find(selector).first().text())
    if (text) return text
  }
  return ''
}

function itemLink($item: cheerio.Cheerio<any>, baseUrl?: string): string | null {
  const guidIsPermalink = $item.find('guid').attr('isPermaLink')
  const candidates = [
    $item.find('link').first().attr('href'),
    $item.find('link').first().text(),
    // Milliyet: bağlantı <link> yerine <atom:link href> içinde
    $item.find('atom\\:link').first().attr('href'),
    guidIsPermalink !== 'false' ? $item.find('guid').first().text() : '',
    $item.find('id').first().text(),
  ]
  for (const raw of candidates) {
    const normalized = normalizeArticleUrl(decodeXmlText(raw), baseUrl)
    if (normalized) return normalized
  }
  return null
}

function rssItemImage($item: cheerio.Cheerio<any>): string | null {
  const enclosure = $item.find('enclosure').first()
  const enclosureUrl = enclosure.attr('url')
  const enclosureType = enclosure.attr('type') || ''
  if (enclosureUrl && (!enclosureType || enclosureType.startsWith('image/'))) {
    return decodeXmlText(enclosureUrl)
  }
  const media = $item.find('media\\:content, content').first().attr('url')
  if (media) return decodeXmlText(media)
  const thumb = $item.find('media\\:thumbnail, thumbnail').first().attr('url')
  if (thumb) return decodeXmlText(thumb)
  const img = $item.find('image url').first().text() || $item.find('image').first().attr('url') || $item.find('image').first().text()
  return decodeXmlText(img) || null
}

export function parseRssFeed(xml: string, baseUrl?: string): DiscoveredFeedItem[] {
  const $ = cheerio.load(xml, { xml: true })
  const items: DiscoveredFeedItem[] = []
  $('item').each((_i, el) => {
    const $item = $(el)
    const url = itemLink($item, baseUrl)
    if (!url) return
    items.push({
      url,
      title: firstText($item, ['title']) || null,
      publishedAt: parseDate(firstText($item, ['pubDate', 'published', 'dc\\:date'])),
      guid: decodeXmlText($item.find('guid').first().text()) || null,
      imageUrl: rssItemImage($item),
      description: firstText($item, ['description', 'content\\:encoded', 'summary']) || null,
    })
  })
  return items
}

export function parseAtomFeed(xml: string, baseUrl?: string): DiscoveredFeedItem[] {
  const $ = cheerio.load(xml, { xml: true })
  const items: DiscoveredFeedItem[] = []
  $('entry').each((_i, el) => {
    const $item = $(el)
    const url = itemLink($item, baseUrl)
    if (!url) return
    items.push({
      url,
      title: firstText($item, ['title']) || null,
      publishedAt: parseDate(firstText($item, ['published', 'updated'])),
      guid: decodeXmlText($item.find('id').first().text()) || null,
      imageUrl: rssItemImage($item),
      description: firstText($item, ['summary', 'content']) || null,
    })
  })
  return items
}

export function parseRssOrAtom(xml: string, baseUrl?: string): DiscoveredFeedItem[] {
  const rss = parseRssFeed(xml, baseUrl)
  if (rss.length) return rss
  return parseAtomFeed(xml, baseUrl)
}
