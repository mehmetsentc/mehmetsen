/**
 * UI-OS-1 fikstür — Sosyal Stüdyo V3 (/admin/sosyal/**) ekranlarının DOLU durumları.
 *
 * YALNIZ `next dev` + fikstür bayrağı. Bütün veriler uydurmadır: kişi / marka / kurum adı yok,
 * dış alan adı yok (görsel ve profil adresleri null). İl adları gerçek il listesindendir.
 * Yazma uçları (POST/PATCH/DELETE) 403 «yazma kapalı» döner: hiçbir işlem başarılı gibi görünmez.
 * Bu modül çalışma zamanında uygulama koduna bağlanmaz (yalnız `import type`).
 */
import type { FixtureRoute } from './uiOsFixtureApiTypes'
import type { Platform, StudioAccount, Workload } from '@/components/admin/sosyal/data'
import type { SocialMe, SocialAccountRow } from '@/components/social/socialClient'
import { TURKISH_PROVINCES } from '@/constants/cities'
import type { CapabilityKey } from '@/lib/social/accounts/capabilityMatrix'
import type { CapabilityState } from '@/lib/social/inbox/model'
import type { SocialHealthReport } from '@/lib/social/health/report'
import type { PlatformStatus } from '@/lib/social/health/platformStatus'
import type { SocialReport, ReportAccount, AccountLine, DayLine, TopPost, ReportLine, ReportDays, MetricSums } from '@/lib/social/analytics/report'
import type { EngagementMetrics } from '@/lib/social/engagement/model'
import type { TargetOption } from '@/lib/social/accounts/manualTargets'
import type { AutomationFormat } from '@/lib/social/accounts/capabilities'
import type { SocialAccountPublic, SocialConnectionMethod } from '@/lib/social/accounts/types'
import { defaultPublishScope } from '@/lib/social/accounts/publishScope'
import type { AutomationRule } from '@/lib/social/automation/types'
import type { AutomationJobPublic } from '@/lib/social/automation/jobs'
import type { ScheduledMode } from '@/lib/social/scheduledShareModel'
import type { InboxSettings } from '@/lib/social/inbox/model'
import type { AccountReport, AccountReportRow, Bucket, Cell, Figures, Period } from '@/lib/social/accountMetrics/model'

// ── Zaman ───────────────────────────────────────────────────────────────────

const MIN = 60_000
const H = 60 * MIN
const D = 24 * H
/** Dakikaya yuvarlanmış «şimdi»: aynı istekte tutarlı zaman damgaları. */
const nowMs = () => Math.floor(Date.now() / MIN) * MIN
const dayFmt = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Istanbul', year: 'numeric', month: '2-digit', day: '2-digit' })
const istDay = (ms: number) => dayFmt.format(new Date(ms))

const READ_ONLY = { ok: false, error: 'UI-OS fikstür: yazma kapalı', code: 'fixture_read_only' } as const
const forbid = () => ({ status: 403, json: READ_ONLY })
const fxSettledRecords = new Set<string>()
let fxCheckCount = 0

// ── İller ───────────────────────────────────────────────────────────────────

const CITY: Record<string, string> = {
  ankara: 'Ankara',
  izmir: 'İzmir',
  eskisehir: 'Eskişehir',
  trabzon: 'Trabzon',
  rize: 'Rize',
  samsun: 'Samsun',
  ordu: 'Ordu',
  giresun: 'Giresun',
  antalya: 'Antalya',
  van: 'Van',
}
const KARADENIZ = ['trabzon', 'rize', 'samsun', 'ordu', 'giresun']
const PUBLISHER_ID = 'fikstur-yayinci-van'
const PUBLISHER_NAME = 'Fikstür Van Gazetesi'

// ── Hesaplar ────────────────────────────────────────────────────────────────

const ALL_CAPS: CapabilityKey[] = ['post', 'story', 'video', 'comments_read', 'comments_reply', 'messages', 'insights']
const UNSUPPORTED: Record<Platform, CapabilityKey[]> = {
  instagram: [],
  facebook: [],
  threads: ['story', 'messages'],
  tiktok: ['story', 'messages', 'comments_reply'],
  youtube: ['story', 'messages'],
}
const MISSING_PERM: Partial<Record<CapabilityKey, string>> = {
  insights: 'instagram_manage_insights',
  messages: 'instagram_manage_messages',
  comments_reply: 'instagram_manage_comments',
  video: 'publish_video',
}
function caps(platform: Platform, missing: CapabilityKey[] = [], unknown: CapabilityKey[] = []): StudioAccount['capabilities'] {
  return ALL_CAPS.map((key) => {
    const state: CapabilityState = UNSUPPORTED[platform].includes(key) ? 'unsupported' : missing.includes(key) ? 'missing' : unknown.includes(key) ? 'unknown' : 'granted'
    return { key, state, missing: state === 'missing' ? [MISSING_PERM[key] ?? `${key}_permission`] : [] }
  })
}
const METHOD: Record<Platform, SocialConnectionMethod> = {
  instagram: 'instagram_login',
  facebook: 'facebook_login',
  threads: 'threads_oauth',
  youtube: 'google_oauth',
  tiktok: 'tiktok_oauth',
}
const wl = (unreadMessages: number, awaitingMessages: number, awaitingComments: number, scheduled: number): Workload => ({ unreadMessages, awaitingMessages, awaitingComments, scheduled })

type AccSeed = Pick<StudioAccount, 'id' | 'platform' | 'displayName' | 'username' | 'ownerKind'> & Partial<StudioAccount>

function account(s: AccSeed, now: number): StudioAccount {
  const base: StudioAccount = {
    id: s.id,
    platform: s.platform,
    displayName: s.displayName,
    username: s.username,
    ownerKind: s.ownerKind,
    ownership: { citySlug: null, publisherId: null, central: s.ownerKind === 'central' },
    connectionMethod: METHOD[s.platform],
    status: 'active',
    statusReason: null,
    platformAccountType: s.platform === 'instagram' ? 'BUSINESS' : s.platform === 'facebook' ? 'PAGE' : null,
    tokenExpiresAt: now + 45 * D,
    tokenWarning: false,
    publishBlocker: null,
    permissionsVerifiedAt: now - 2 * D,
    connectionCheckedAt: now - 3 * H,
    tokenRefreshedAt: now - 6 * D,
    canManage: true,
    canPublish: true,
    formats: s.platform === 'threads' || s.platform === 'youtube' || s.platform === 'tiktok' ? ['post'] : ['post', 'story'],
    scope: { geo: { kind: 'national' }, allCategories: true, categoryIds: [] },
    capabilities: caps(s.platform),
    avatarUrl: null,
    workload: wl(0, 0, 0, 0),
  }
  return { ...base, ...s }
}

/** Çekirdek 14 hesap: diğer fikstür kayıtları (plan, mesaj, yorum, hedef seçimi) bunlara bağlıdır. */
function buildCoreAccounts(now: number): StudioAccount[] {
  const prov = (c: string) => ({ citySlug: c, publisherId: null, central: false })
  return [
    account({ id: 'instagram_9100000000000001', platform: 'instagram', displayName: 'Fikstür NaHaber Merkez', username: 'nahaber_fikstur_merkez', ownerKind: 'central', workload: wl(6, 4, 11, 5) }, now),
    account({ id: 'facebook_9100000000000002', platform: 'facebook', displayName: 'Fikstür NaHaber Merkez', username: null, ownerKind: 'central', workload: wl(3, 2, 7, 4) }, now),
    account({ id: 'threads_9100000000000003', platform: 'threads', displayName: 'Fikstür NaHaber Merkez', username: 'nahaber_fikstur_merkez', ownerKind: 'central', workload: wl(0, 0, 3, 2) }, now),
    account({ id: 'youtube_UCfiksturNaHaberVideo000', platform: 'youtube', displayName: 'Fikstür NaHaber Video', username: 'nahaber_fikstur_video', ownerKind: 'central', capabilities: caps('youtube', [], ['insights']), workload: wl(0, 0, 2, 1) }, now),
    account(
      {
        id: 'instagram_9100000000000005',
        platform: 'instagram',
        displayName: 'Fikstür Turizm',
        username: 'nahaber_fikstur_turizm',
        ownerKind: 'central',
        scope: { geo: { kind: 'national' }, allCategories: false, categoryIds: ['turizm', 'gezi'] },
        capabilities: caps('instagram', ['insights']),
        workload: wl(1, 1, 2, 2),
      },
      now,
    ),
    account(
      {
        id: 'instagram_9100000000000006',
        platform: 'instagram',
        displayName: 'Fikstür Ankara Haber',
        username: 'nahaber_fikstur_ankara',
        ownerKind: 'province',
        ownership: prov('ankara'),
        scope: { geo: { kind: 'provinces', citySlugs: ['ankara'] }, allCategories: true, categoryIds: [] },
        workload: wl(9, 7, 14, 3),
      },
      now,
    ),
    account(
      {
        id: 'facebook_9100000000000007',
        platform: 'facebook',
        displayName: 'Fikstür Ankara Haber',
        username: null,
        ownerKind: 'province',
        ownership: prov('ankara'),
        scope: { geo: { kind: 'provinces', citySlugs: ['ankara'] }, allCategories: true, categoryIds: [] },
        workload: wl(2, 2, 5, 2),
      },
      now,
    ),
    account(
      {
        id: 'instagram_9100000000000008',
        platform: 'instagram',
        displayName: 'Fikstür Eskişehir Haber',
        username: 'nahaber_fikstur_eskisehir',
        ownerKind: 'province',
        ownership: prov('eskisehir'),
        connectionMethod: 'facebook_login',
        tokenExpiresAt: now + 5 * D,
        tokenWarning: true,
        scope: { geo: { kind: 'provinces', citySlugs: ['eskisehir'] }, allCategories: true, categoryIds: [] },
        capabilities: caps('instagram', ['messages']),
        workload: wl(1, 1, 4, 1),
      },
      now,
    ),
    account(
      {
        id: 'instagram_9100000000000009',
        platform: 'instagram',
        displayName: 'Fikstür İzmir Haber',
        username: 'nahaber_fikstur_izmir',
        ownerKind: 'province',
        ownership: prov('izmir'),
        status: 'needs_reauth',
        statusReason: 'Erişim anahtarı platform tarafından reddedildi — yeniden bağlanmalı',
        publishBlocker: 'status_needs_reauth',
        canPublish: false,
        tokenExpiresAt: now - 2 * D,
        scope: { geo: { kind: 'provinces', citySlugs: ['izmir'] }, allCategories: true, categoryIds: [] },
        capabilities: caps('instagram', [], ['messages', 'insights']),
        workload: null,
      },
      now,
    ),
    account(
      {
        id: 'tiktok_fikstur-izmir-01',
        platform: 'tiktok',
        displayName: 'Fikstür İzmir Video',
        username: 'nahaber_fikstur_izmir_video',
        ownerKind: 'province',
        ownership: prov('izmir'),
        publishBlocker: 'publish_permission_unverified',
        scope: { geo: { kind: 'provinces', citySlugs: ['izmir'] }, allCategories: false, categoryIds: ['yerel-haber', 'yerel-etkinlik'] },
        workload: wl(0, 0, 1, 0),
      },
      now,
    ),
    account(
      {
        id: 'instagram_9100000000000011',
        platform: 'instagram',
        displayName: 'Fikstür Trabzon Haber',
        username: 'nahaber_fikstur_trabzon',
        ownerKind: 'province',
        ownership: prov('trabzon'),
        scope: { geo: { kind: 'provinces', citySlugs: ['trabzon'] }, allCategories: true, categoryIds: [] },
        workload: wl(2, 1, 3, 2),
      },
      now,
    ),
    account(
      {
        id: 'instagram_9100000000000012',
        platform: 'instagram',
        displayName: 'Fikstür Karadeniz Haber',
        username: 'nahaber_fikstur_karadeniz',
        ownerKind: 'central',
        scope: { geo: { kind: 'provinces', citySlugs: KARADENIZ }, allCategories: true, categoryIds: [] },
        workload: wl(4, 3, 6, 3),
      },
      now,
    ),
    account(
      {
        id: 'facebook_9100000000000013',
        platform: 'facebook',
        displayName: PUBLISHER_NAME,
        username: null,
        ownerKind: 'publisher',
        ownership: { citySlug: null, publisherId: PUBLISHER_ID, central: false },
        status: 'paused',
        statusReason: 'Yayıncı tarafından geçici olarak duraklatıldı',
        publishBlocker: 'status_paused',
        canPublish: false,
        scope: { geo: { kind: 'provinces', citySlugs: ['van'] }, allCategories: true, categoryIds: [] },
        workload: wl(0, 0, 0, 0),
      },
      now,
    ),
    account(
      {
        id: 'youtube_UCfiksturAntalyaHaber000',
        platform: 'youtube',
        displayName: 'Fikstür Antalya Haber',
        username: 'nahaber_fikstur_antalya',
        ownerKind: 'province',
        ownership: prov('antalya'),
        scope: { geo: { kind: 'provinces', citySlugs: ['antalya'] }, allCategories: true, categoryIds: [] },
        capabilities: caps('youtube', ['insights']),
        workload: wl(0, 0, 1, 1),
      },
      now,
    ),
  ]
}

// ── Ölçek: 81 il yapısını temsil eden ek il hesapları (UI-OS-1 final) ────────
// Hepsi uydurma «Fikstür» hesaplarıdır; il adları gerçek il listesindendir. Durumlar sırayla
// çeşitlenir (bağlı, süre doluyor, yeniden bağlanmalı, duraklatıldı, eksik / doğrulanmamış izin).
const EXTRA_CITIES: Array<[string, string]> = [
  ['istanbul', 'İstanbul'], ['bursa', 'Bursa'], ['konya', 'Konya'], ['adana', 'Adana'], ['gaziantep', 'Gaziantep'], ['kayseri', 'Kayseri'],
  ['mersin', 'Mersin'], ['diyarbakir', 'Diyarbakır'], ['erzurum', 'Erzurum'], ['sakarya', 'Sakarya'], ['kocaeli', 'Kocaeli'], ['denizli', 'Denizli'],
  ['mugla', 'Muğla'], ['aydin', 'Aydın'], ['balikesir', 'Balıkesir'], ['canakkale', 'Çanakkale'], ['edirne', 'Edirne'], ['tekirdag', 'Tekirdağ'],
  ['malatya', 'Malatya'], ['sivas', 'Sivas'], ['hatay', 'Hatay'], ['sanliurfa', 'Şanlıurfa'], ['mardin', 'Mardin'], ['kars', 'Kars'],
  ['artvin', 'Artvin'], ['bolu', 'Bolu'], ['zonguldak', 'Zonguldak'], ['sinop', 'Sinop'], ['nevsehir', 'Nevşehir'], ['afyonkarahisar', 'Afyonkarahisar'],
]
for (const [slug, name] of EXTRA_CITIES) CITY[slug] = name
const PUBLISHER2_ID = 'fikstur-yayinci-konya'
const PUBLISHER2_NAME = 'Fikstür Konya Ekspres'

function buildExtraAccounts(now: number): StudioAccount[] {
  const out: StudioAccount[] = []
  EXTRA_CITIES.forEach(([slug, name], i) => {
    const publisher = slug === 'konya'
    const ownerKind: StudioAccount['ownerKind'] = publisher ? 'publisher' : 'province'
    const ownership = publisher ? { citySlug: null, publisherId: PUBLISHER2_ID, central: false } : { citySlug: slug, publisherId: null, central: false }
    const scope = { geo: { kind: 'provinces', citySlugs: [slug] }, allCategories: true, categoryIds: [] as string[] }
    const label = publisher ? PUBLISHER2_NAME : `Fikstür ${name} Haber`
    const n = (k: number) => (i * 7 + k * 3) % 9
    const plats: Platform[] = ['instagram']
    if (i % 2 === 0) plats.push('facebook')
    if (i % 5 === 0) plats.push('youtube')
    if (i % 7 === 3) plats.push('tiktok')
    plats.forEach((platform, j) => {
      const id = platform === 'youtube' ? `youtube_UCfikstur${slug}0000` : platform === 'tiktok' ? `tiktok_fikstur-${slug}-01` : `${platform}_92${String(i).padStart(2, '0')}${j}000000000`
      const reauth = platform === 'instagram' && i % 13 === 8
      const paused = platform === 'facebook' && i % 17 === 12
      const expiring = platform === 'instagram' && i % 10 === 7
      const missing: CapabilityKey[] = platform === 'instagram' && i % 9 === 4 ? ['insights'] : platform === 'instagram' && i % 11 === 6 ? ['messages', 'comments_reply'] : platform === 'facebook' && i % 8 === 6 ? ['insights'] : []
      const unknown: CapabilityKey[] = platform === 'instagram' && i % 6 === 5 ? ['messages', 'insights'] : platform === 'youtube' && i % 10 === 5 ? ['insights'] : []
      out.push(
        account(
          {
            id,
            platform,
            displayName: platform === 'tiktok' || platform === 'youtube' ? (publisher ? PUBLISHER2_NAME : `Fikstür ${name} Video`) : label,
            username: platform === 'facebook' ? null : `nahaber_fikstur_${slug}${platform === 'tiktok' || platform === 'youtube' ? '_video' : ''}`,
            ownerKind,
            ownership,
            scope,
            capabilities: caps(platform, missing, unknown),
            ...(reauth
              ? { status: 'needs_reauth' as const, statusReason: 'Erişim anahtarı geçersiz — yeniden bağlanmalı', publishBlocker: 'status_needs_reauth', canPublish: false, tokenExpiresAt: now - 3 * D, workload: null }
              : paused
                ? { status: 'paused' as const, statusReason: 'İl editörü tarafından duraklatıldı', publishBlocker: 'status_paused', canPublish: false, workload: wl(0, 0, 0, 0) }
                : {
                    ...(expiring ? { tokenExpiresAt: now + 4 * D, tokenWarning: true } : {}),
                    workload: platform === 'instagram' ? wl(n(1), n(1) % 5, n(2), n(3) % 4) : platform === 'facebook' ? wl(n(4) % 3, n(4) % 3, n(5) % 6, n(6) % 3) : wl(0, 0, n(7) % 4, n(8) % 2),
                  }),
          },
          now,
        ),
      )
    })
  })
  return out
}

/** Yalnız fikstürde: `localStorage['uios-hesap']` ile 1–1000 hesap (kalabalık liste denemesi). */
function accountCountWanted(): number {
  const n = typeof window === 'undefined' ? 0 : Number(window.localStorage.getItem('uios-hesap'))
  return Number.isInteger(n) && n > 0 ? Math.min(n, 1000) : 0
}

function buildAccounts(now: number): StudioAccount[] {
  const base = [...buildCoreAccounts(now), ...buildExtraAccounts(now)]
  const want = accountCountWanted()
  if (!want) return base
  if (want <= base.length) return base.slice(0, want)
  const out = [...base]
  // Kalabalık liste denemesi: 81 il × 3 platform düzeninde uydurma hesap (kimlikler tekil, adlar il adıyla)
  for (let i = 0; out.length < want; i++) {
    const p = TURKISH_PROVINCES[i % TURKISH_PROVINCES.length]!
    const platform = (['instagram', 'facebook', 'threads'] as const)[Math.floor(i / TURKISH_PROVINCES.length) % 3]!
    const reauth = i % 19 === 4
    out.push(account({ id: `${platform}_93${String(i).padStart(4, '0')}0000000`, platform, displayName: `Fikstür ${p.name} Yerel ${i + 1}`, username: platform === 'facebook' ? null : `fikstur_${p.slug}_${i + 1}`, ownerKind: 'province', ownership: { citySlug: p.slug, publisherId: null, central: false }, scope: { geo: { kind: 'provinces', citySlugs: [p.slug] }, allCategories: true, categoryIds: [] }, workload: reauth ? null : wl(i % 4, i % 3, i % 6, i % 2), ...(reauth ? { status: 'needs_reauth' as const, statusReason: 'Erişim anahtarı geçersiz — yeniden bağlanmalı', publishBlocker: 'status_needs_reauth', canPublish: false } : {}) }, now))
  }
  return out
}

const accById = (now: number) => new Map(buildAccounts(now).map((a) => [a.id, a]))
const accName = (a: StudioAccount) => (a.username ? `@${a.username}` : a.displayName)

// ── Haberler (uydurma başlıklar) ────────────────────────────────────────────

type FixtureNews = { newsId: string; title: string; citySlug: string | null; categoryId: string; ageH: number; eligible: boolean; code: string | null; reason: string | null; action: string | null }
const NEWS: FixtureNews[] = [
  { newsId: 'fikstur-haber-001', title: 'Fikstür: Ankara’da yeni bisiklet yolu hattı hizmete açıldı', citySlug: 'ankara', categoryId: 'yerel-haber', ageH: 1, eligible: true, code: null, reason: null, action: null },
  { newsId: 'fikstur-haber-002', title: 'Fikstür: Trabzon sahilinde yaz festivali programı açıklandı', citySlug: 'trabzon', categoryId: 'yerel-etkinlik', ageH: 2, eligible: true, code: null, reason: null, action: null },
  { newsId: 'fikstur-haber-003', title: 'Fikstür: Antalya’da kış turizmi sezonu erken başladı', citySlug: 'antalya', categoryId: 'turizm', ageH: 3, eligible: true, code: null, reason: null, action: null },
  { newsId: 'fikstur-haber-004', title: 'Fikstür: Eskişehir’de öğrenci kulüplerinden ortak bilim fuarı', citySlug: 'eskisehir', categoryId: 'yerel-egitim', ageH: 4, eligible: true, code: null, reason: null, action: null },
  { newsId: 'fikstur-haber-005', title: 'Fikstür: İzmir körfezinde temizlik çalışması sürüyor', citySlug: 'izmir', categoryId: 'yerel-gundem', ageH: 5, eligible: true, code: null, reason: null, action: null },
  { newsId: 'fikstur-haber-006', title: 'Fikstür: Ulusal ekonomi gündeminde haftanın özeti', citySlug: null, categoryId: 'ekonomi', ageH: 6, eligible: true, code: null, reason: null, action: null },
  { newsId: 'fikstur-haber-007', title: 'Fikstür: Van gölü kıyısında kuş gözlem haftası', citySlug: 'van', categoryId: 'gezi', ageH: 8, eligible: true, code: null, reason: null, action: null },
  { newsId: 'fikstur-haber-008', title: 'Fikstür: Görselsiz kısa duyuru metni', citySlug: 'ankara', categoryId: 'yerel-gundem', ageH: 9, eligible: false, code: 'no_image', reason: 'Haberde paylaşılabilir görsel yok', action: 'Habere görsel ekleyin' },
  { newsId: 'fikstur-haber-009', title: 'Fikstür: Rize’de çay hasadı için hazırlıklar tamamlandı', citySlug: 'rize', categoryId: 'yerel-ekonomi', ageH: 11, eligible: true, code: null, reason: null, action: null },
  { newsId: 'fikstur-haber-010', title: 'Fikstür: Hassas içerik işaretli örnek haber', citySlug: 'samsun', categoryId: 'yerel-asayis', ageH: 14, eligible: false, code: 'sensitive_blocked', reason: 'Hassas haber — sosyal medyada otomatik paylaşılmaz', action: null },
]
const newsUrl = (id: string) => `/haber/${id}`
const newsById = (id: string) => NEWS.find((n) => n.newsId === id)

// ── Planlı paylaşımlar ───────────────────────────────────────────────────────

type PlanItem = { id: string; newsId: string; newsTitle: string; mode: ScheduledMode; platform: Platform; accountId: string; accountName: string; dueAt: number | null; status: string; error: string | null; externalPostId: string | null; updatedAt: number }

function buildPlans(now: number): PlanItem[] {
  const by = accById(now)
  const seeds: Array<[string, string, ScheduledMode, number, string, string | null]> = [
    ['instagram_9100000000000001', 'fikstur-haber-006', 'post', 2 * H, 'queued', null],
    ['instagram_9100000000000001', 'fikstur-haber-003', 'reel', 1 * D + 3 * H, 'queued', null],
    ['facebook_9100000000000002', 'fikstur-haber-006', 'post', 2 * H + 15 * MIN, 'queued', null],
    ['threads_9100000000000003', 'fikstur-haber-006', 'post', 5 * H, 'queued', null],
    ['instagram_9100000000000005', 'fikstur-haber-003', 'story', 2 * D + 4 * H, 'queued', null],
    ['instagram_9100000000000006', 'fikstur-haber-001', 'post', 30 * MIN, 'queued', null],
    ['instagram_9100000000000006', 'fikstur-haber-001', 'story', 3 * D, 'queued', null],
    ['facebook_9100000000000007', 'fikstur-haber-001', 'post', 4 * D + 2 * H, 'queued', null],
    ['instagram_9100000000000011', 'fikstur-haber-002', 'reel', 6 * D, 'queued', null],
    ['instagram_9100000000000012', 'fikstur-haber-009', 'post', 7 * D + 5 * H, 'queued', null],
    ['youtube_UCfiksturAntalyaHaber000', 'fikstur-haber-003', 'reel', 9 * D, 'queued', null],
    ['instagram_9100000000000008', 'fikstur-haber-004', 'post', -3 * H, 'failed', 'Platform görseli reddetti (en-boy oranı desteklenmiyor)'],
    ['instagram_9100000000000012', 'fikstur-haber-002', 'reel', -5 * H, 'uncertain', 'Platform yanıtı zaman aşımına uğradı — platformda kontrol edin'],
    ['instagram_9100000000000001', 'fikstur-haber-007', 'post', -1 * D, 'published', null],
    ['facebook_9100000000000002', 'fikstur-haber-007', 'post', -1 * D + 10 * MIN, 'published', null],
    ['instagram_9100000000000009', 'fikstur-haber-005', 'post', -2 * D, 'skipped', 'Hesap yeniden bağlantı bekliyor'],
  ]
  return seeds.map(([accountId, newsId, mode, off, status, error], i) => {
    const a = by.get(accountId)!
    return {
      id: `fikstur-plan-${String(i + 1).padStart(3, '0')}`,
      newsId,
      newsTitle: newsById(newsId)?.title ?? newsId,
      mode,
      platform: a.platform,
      accountId,
      accountName: accName(a),
      dueAt: now + off,
      status,
      error,
      externalPostId: status === 'published' ? `fikstur-ext-${i + 1}` : null,
      updatedAt: now - (i + 1) * 7 * MIN,
    }
  })
}

// ── Gelen kutusu ─────────────────────────────────────────────────────────────

type ReplyView = { status: string; text: string; at: number; errorCode: string | null } | null
type Conv = {
  conversationId: string
  accountId: string
  platform: Platform
  participantId: string
  participantName: string | null
  participantUsername: string | null
  lastMessageAt: number
  lastInboundAt: number | null
  preview: string
  unread: number
  status: 'open' | 'done' | 'archived'
  window: 'open' | 'human_agent' | 'closed'
  accountName: string | null
  reply?: ReplyView
  draft?: { text: string } | null
}
type Msg = { messageId: string; direction: 'in' | 'out'; text: string; attachments: string[]; at: number; deleted?: boolean; source?: string }
type Thread = { conv: Conv; messages: Msg[] }

function buildThreads(now: number): Thread[] {
  const by = accById(now)
  const mk = (
    n: number,
    accountId: string,
    who: [string | null, string | null],
    status: Conv['status'],
    win: Conv['window'],
    unread: number,
    msgs: Array<[Msg['direction'], string, number, string[]?]>,
    extra: Partial<Conv> = {},
  ): Thread => {
    const a = by.get(accountId)!
    const messages: Msg[] = msgs.map(([direction, text, agoMin, attachments], i) => ({ messageId: `fikstur-msg-${n}-${i + 1}`, direction, text, attachments: attachments ?? [], at: now - agoMin * MIN, source: direction === 'out' ? 'nahaber' : undefined }))
    const last = messages[messages.length - 1]
    const lastIn = [...messages].reverse().find((m) => m.direction === 'in')
    return {
      conv: {
        conversationId: `fikstur-konusma-${String(n).padStart(2, '0')}`,
        accountId,
        platform: a.platform,
        participantId: `fikstur-kisi-${n}`,
        participantName: who[0],
        participantUsername: who[1],
        lastMessageAt: last.at,
        lastInboundAt: lastIn?.at ?? null,
        preview: last.text.slice(0, 120),
        unread,
        status,
        window: win,
        accountName: accName(a),
        reply: null,
        draft: null,
        ...extra,
      },
      messages,
    }
  }
  return [
    mk(1, 'instagram_9100000000000006', ['Fikstür Okur Bir', 'fikstur_okur_1'], 'open', 'open', 2, [
      ['in', 'Merhaba, bisiklet yolu haberinde geçen güzergâh haritası paylaşılacak mı?', 95],
      ['out', 'Merhaba, haritayı belediyeden istedik; gelince haberin içine ekleyeceğiz.', 88],
      ['in', 'Teşekkürler. Hattın hangi mahallelerden geçtiğini biliyor musunuz?', 61],
      ['out', 'Şimdilik açıklanan güzergâh merkez ile kampüs arası. Ayrıntılar haberde güncellenecek.', 55],
      ['in', 'Harika. Fotoğraf çektim, işinize yararsa gönderebilirim.', 20, ['image']],
      ['in', 'Bir de açılış saati belli mi?', 12],
    ], { draft: { text: 'Fotoğraf için teşekkürler! Açılış saati henüz açıklanmadı; belli olunca haberde paylaşacağız.' } }),
    mk(2, 'instagram_9100000000000006', ['Fikstür Okur İki', 'fikstur_okur_2'], 'open', 'open', 1, [
      ['in', 'Mahallemizdeki su kesintisi hakkında haber yapabilir misiniz?', 300],
      ['out', 'Merhaba, bilgiyi editörlerimize ilettik. Teşekkürler.', 280],
      ['in', 'Teşekkürler, fotoğraf da gönderiyorum.', 25, ['image']],
    ]),
    mk(3, 'instagram_9100000000000001', [null, 'fikstur_okur_3'], 'open', 'human_agent', 1, [
      ['in', 'Geçen haftaki ekonomi özetinin video versiyonu var mı?', 60 * 30],
    ]),
    mk(4, 'facebook_9100000000000002', ['Fikstür Okur Dört', null], 'open', 'open', 0, [
      ['in', 'Haberinizde bir yazım hatası var, bilginize.', 180],
      ['out', 'Bildiriminiz için teşekkürler, düzeltildi.', 150],
    ], { reply: { status: 'sent', text: 'Bildiriminiz için teşekkürler, düzeltildi.', at: now - 150 * MIN, errorCode: null } }),
    mk(5, 'instagram_9100000000000012', ['Fikstür Okur Beş', 'fikstur_okur_5'], 'open', 'closed', 0, [
      ['in', 'Karadeniz yayla şenlikleri takvimini paylaşır mısınız?', 60 * 24 * 9],
    ]),
    mk(6, 'instagram_9100000000000008', ['Fikstür Okur Altı', 'fikstur_okur_6'], 'open', 'open', 1, [
      ['in', 'Bilim fuarına katılım ücretsiz mi?', 40],
    ], { draft: { text: 'Merhaba, fuar girişi ücretsizdir; ayrıntılar haberde yer alıyor.' } }),
    mk(7, 'instagram_9100000000000005', ['Fikstür Okur Yedi', 'fikstur_okur_7'], 'done', 'open', 0, [
      ['in', 'Kış turizmi haberindeki tesislerin listesi var mı?', 60 * 20],
      ['out', 'Merhaba, listeyi haberin sonuna ekledik.', 60 * 19],
    ]),
    mk(8, 'facebook_9100000000000007', ['Fikstür Okur Sekiz', null], 'archived', 'closed', 0, [
      ['in', 'Eski bir haber hakkında soru.', 60 * 24 * 12],
      ['out', 'Yanıtımız mesajınızda.', 60 * 24 * 12 - 30],
    ]),
    mk(9, 'instagram_9100000000000011', ['Fikstür Okur Dokuz', 'fikstur_okur_9'], 'open', 'open', 3, [
      ['in', 'Festival programında konser saatleri değişti mi?', 90],
      ['in', 'Bir de otopark bilgisi var mı?', 70],
      ['in', 'Teşekkürler şimdiden 🙏', 65],
    ]),
    mk(10, 'instagram_9100000000000001', ['Fikstür Okur On', 'fikstur_okur_10'], 'open', 'open', 0, [
      ['in', 'Haber linkini paylaşabilir misiniz?', 200],
      ['out', 'Bağlantı profilimizde yer alıyor.', 190],
    ], { reply: { status: 'failed', text: 'Bağlantı profilimizde yer alıyor.', at: now - 190 * MIN, errorCode: 'window_closed' } }),
  ]
}

// ── Yorumlar ─────────────────────────────────────────────────────────────────

type Comment = {
  id: string
  accountId: string
  platform: Platform
  author: string | null
  text: string
  at: number | null
  siteStatus: 'pending' | 'approved' | 'rejected' | 'removed'
  hidden: boolean
  reply: { status: string; text: string; at: number; errorCode: string | null } | null
  draft: { text: string } | null
  post: { ledgerId: string; newsId: string; title: string | null; imageUrl: string | null; newsUrl: string | null; permalink: string | null }
}

function buildComments(now: number): Comment[] {
  const by = accById(now)
  const c = (n: number, accountId: string, newsId: string, author: string | null, text: string, agoMin: number, o: Partial<Comment> = {}): Comment => ({
    id: `fikstur-yorum-${String(n).padStart(3, '0')}`,
    accountId,
    platform: by.get(accountId)!.platform,
    author,
    text,
    at: now - agoMin * MIN,
    siteStatus: 'pending',
    hidden: false,
    reply: null,
    draft: null,
    post: { ledgerId: `fikstur-defter-${accountId}-${newsId}`, newsId, title: newsById(newsId)?.title ?? null, imageUrl: null, newsUrl: newsUrl(newsId), permalink: null },
    ...o,
  })
  return [
    c(1, 'instagram_9100000000000006', 'fikstur-haber-001', 'fikstur_okur_1', 'Çok güzel bir gelişme, umarım diğer ilçelere de gelir.', 35),
    c(2, 'instagram_9100000000000006', 'fikstur-haber-001', 'fikstur_okur_11', 'Güzergâh haritası paylaşılabilir mi?', 30, { draft: { text: 'Haritayı haberin içine ekledik, teşekkürler.' } }),
    c(3, 'instagram_9100000000000006', 'fikstur-haber-001', 'fikstur_okur_12', 'Hafta sonu da açık olacak mı?', 22),
    c(14, 'instagram_9100000000000006', 'fikstur-haber-001', 'fikstur_okur_23', 'Kask zorunlu mu olacak?', 90, { siteStatus: 'approved', reply: { status: 'sent', text: 'Belediye açıklamasına göre kask önerilir; zorunluluk yok.', at: now - 80 * MIN, errorCode: null } }),
    c(15, 'instagram_9100000000000006', 'fikstur-haber-001', 'fikstur_okur_24', 'Akşam aydınlatması yeterli mi, bilgi var mı?', 70, { siteStatus: 'approved', reply: { status: 'sent', text: 'Hat boyunca yeni aydınlatma kurulduğu bildirildi.', at: now - 64 * MIN, errorCode: null } }),
    c(4, 'facebook_9100000000000007', 'fikstur-haber-001', 'Fikstür Okur On Üç', 'Bilgilendirme için teşekkürler.', 120, { siteStatus: 'approved', reply: { status: 'sent', text: 'Biz teşekkür ederiz.', at: now - 100 * MIN, errorCode: null } }),
    c(5, 'instagram_9100000000000001', 'fikstur-haber-006', 'fikstur_okur_14', 'Özet çok faydalı, her hafta devam edin.', 300, { siteStatus: 'approved' }),
    c(6, 'instagram_9100000000000001', 'fikstur-haber-006', 'fikstur_okur_15', 'Reklam içerikli örnek yorum (gizlendi)', 280, { hidden: true, siteStatus: 'rejected' }),
    c(7, 'threads_9100000000000003', 'fikstur-haber-006', 'fikstur_okur_16', 'Kaynak hangi rapor?', 240),
    c(8, 'instagram_9100000000000011', 'fikstur-haber-002', 'fikstur_okur_9', 'Konser saatleri ne zaman belli olur?', 80),
    c(9, 'instagram_9100000000000011', 'fikstur-haber-002', 'fikstur_okur_17', 'Geçen yıl çok kalabalıktı, ulaşım planı var mı?', 75, { reply: { status: 'failed', text: 'Ulaşım planı haberde.', at: now - 70 * MIN, errorCode: 'rate_limited' } }),
    c(10, 'instagram_9100000000000005', 'fikstur-haber-003', 'fikstur_okur_18', 'Hangi tesisler açık?', 60 * 6, { reply: { status: 'sent', text: 'Listeyi habere ekledik.', at: now - 60 * 5 * MIN, errorCode: null }, siteStatus: 'approved' }),
    c(11, 'youtube_UCfiksturAntalyaHaber000', 'fikstur-haber-003', 'Fikstür İzleyici', 'Video çok güzel olmuş.', 60 * 8),
    c(12, 'instagram_9100000000000012', 'fikstur-haber-009', 'fikstur_okur_19', 'Hasat ne zaman başlıyor?', 60 * 3),
    c(13, 'instagram_9100000000000008', 'fikstur-haber-004', null, 'Silinmiş kullanıcıdan örnek yorum', 60 * 26, { siteStatus: 'removed' }),
  ]
}

function filterComments(all: Comment[], f: string | null, accountId: string | null): Comment[] {
  return all.filter((c) => {
    if (accountId && c.accountId !== accountId) return false
    if (f === 'awaiting') return !c.hidden && !c.reply && c.siteStatus !== 'removed'
    if (f === 'answered') return !!c.reply
    if (f === 'hidden') return c.hidden
    return true
  })
}

// ── Paylaşımlar (yayın defteri + platform) ──────────────────────────────────

type Metrics = Partial<Record<'views' | 'likes' | 'comments' | 'shares' | 'saves', number>>
type LedgerPost = { id: string; newsId: string; format: string; status: string; title: string | null; imageUrl: string | null; newsUrl: string | null; externalPostId: string | null; permalink: string | null; trigger: string | null; updatedAt: number; publishedAt: number | null; errorCode: string | null; metrics: Metrics | null; metricsState: string | null; metricsAt: number | null; missing: string[] }
type PlatformPost = { id: string; kind: 'image' | 'video' | 'reel' | 'carousel' | 'story' | 'text' | 'unknown'; caption: string; mediaUrl: string | null; thumbnailUrl: string | null; permalink: string | null; at: number | null; likes: number | null; comments: number | null }
type ReadState = 'ok' | 'permission_missing' | 'unsupported' | 'account_unavailable' | 'error'
type PlatformComment = { id: string; author: string | null; text: string; at: number | null; replies: Array<{ id: string; author: string | null; text: string; at: number | null }> }

/** Hesap kimliğinden sabit, küçük bir sayı (her hesapta farklı ama tutarlı sayılar). */
function seedOf(s: string): number {
  let h = 7
  for (const ch of s) h = (h * 31 + ch.charCodeAt(0)) % 9973
  return h
}

function buildLedger(account: StudioAccount, now: number): LedgerPost[] {
  const s = seedOf(account.id)
  const insightsMissing = account.capabilities.some((c) => c.key === 'insights' && c.state === 'missing')
  const rows: Array<[string, string, string, number, string | null]> = [
    ['fikstur-haber-001', 'post', 'succeeded', 2, null],
    ['fikstur-haber-002', account.platform === 'threads' ? 'text' : 'reel', 'succeeded', 6, null],
    ['fikstur-haber-003', 'story', 'succeeded', 20, null],
    ['fikstur-haber-004', 'post', 'failed', 26, 'media_rejected'],
    ['fikstur-haber-005', 'reel', 'uncertain', 30, 'timeout'],
    ['fikstur-haber-006', 'post', 'succeeded', 48, null],
    ['fikstur-haber-007', 'post', 'succeeded', 72, null],
    ['fikstur-haber-009', 'post', 'publishing', 0, null],
  ]
  return rows.map(([newsId, format, status, agoH, errorCode], i) => {
    const ok = status === 'succeeded'
    const story = format === 'story'
    const metrics: Metrics | null = ok && !story ? { likes: 40 + ((s + i * 37) % 400), comments: 2 + ((s + i * 11) % 40), shares: (s + i) % 25, saves: (s + i * 3) % 30, ...(insightsMissing ? {} : { views: 900 + ((s * (i + 3)) % 9000) }) } : null
    return {
      id: `fikstur-defter-${account.id}-${newsId}`,
      newsId,
      format,
      status,
      title: newsById(newsId)?.title ?? null,
      imageUrl: null,
      newsUrl: newsUrl(newsId),
      externalPostId: ok ? `fikstur-ext-${i + 1}` : null,
      permalink: null,
      trigger: i % 3 === 0 ? 'automation' : 'manual',
      updatedAt: now - agoH * H,
      publishedAt: ok ? now - agoH * H : null,
      errorCode,
      metrics,
      metricsState: ok ? (story ? 'unsupported' : 'ok') : null,
      metricsAt: ok && !story ? now - 40 * MIN : null,
      missing: insightsMissing && ok ? ['views'] : [],
    }
  })
}

function platformPosts(account: StudioAccount, now: number): { state: ReadState; items: PlatformPost[]; next: string | null; cachedAt: number } {
  if (account.status === 'needs_reauth' || account.status === 'paused') return { state: 'account_unavailable', items: [], next: null, cachedAt: now }
  if (account.platform === 'tiktok') return { state: 'unsupported', items: [], next: null, cachedAt: now }
  const kinds: PlatformPost['kind'][] = account.platform === 'threads' ? ['text', 'image', 'text', 'text', 'image', 'text'] : account.platform === 'youtube' ? ['video', 'video', 'video', 'video'] : ['image', 'reel', 'carousel', 'image', 'reel', 'image', 'video', 'image', 'carousel']
  const s = seedOf(account.id)
  return {
    state: 'ok',
    items: kinds.map((kind, i) => ({
      id: `fikstur-platform-${account.id}-${i + 1}`,
      kind,
      caption: i === 2 ? 'Fikstür: platformda doğrudan yapılmış (NaHaber dışı) örnek gönderi — uzun açıklama metni satır kaydırma ve taşma denetimi için yeterince uzundur.' : `Fikstür gönderi ${i + 1}: ${NEWS[i % NEWS.length].title}`,
      mediaUrl: null,
      thumbnailUrl: null,
      permalink: null,
      at: now - (i * 9 + 3) * H,
      likes: kind === 'text' && i % 2 ? null : 20 + ((s + i * 41) % 600),
      comments: 1 + ((s + i * 7) % 50),
    })),
    next: null,
    cachedAt: now - 2 * MIN,
  }
}

function platformComments(postId: string, now: number): { state: ReadState; items: PlatformComment[]; missing: string[]; cachedAt: number } {
  return {
    state: 'ok',
    missing: [],
    cachedAt: now - MIN,
    items: [
      { id: `${postId}-y1`, author: 'fikstur_okur_21', text: 'Paylaşım için teşekkürler.', at: now - 50 * MIN, replies: [{ id: `${postId}-y1-c1`, author: 'nahaber_fikstur_merkez', text: 'Biz teşekkür ederiz.', at: now - 40 * MIN }] },
      { id: `${postId}-y2`, author: 'fikstur_okur_22', text: 'Devamı gelecek mi?', at: now - 30 * MIN, replies: [] },
      { id: `${postId}-y3`, author: null, text: 'Adı okunamayan kullanıcıdan örnek yorum', at: now - 10 * MIN, replies: [] },
    ],
  }
}

// ── Sistem sağlığı ───────────────────────────────────────────────────────────

function buildHealth(now: number): SocialHealthReport {
  const accounts = buildAccounts(now)
  const byPlatform: NonNullable<SocialHealthReport['accounts']>['byPlatform'] = {}
  for (const p of ['facebook', 'instagram', 'threads', 'youtube', 'tiktok'] as const) byPlatform[p] = { total: 0, active: 0, needsReauth: 0, paused: 0, disabled: 0 }
  for (const a of accounts) {
    const r = byPlatform[a.platform]
    r.total++
    if (a.status === 'active') r.active++
    else if (a.status === 'needs_reauth') r.needsReauth++
    else if (a.status === 'paused') r.paused++
    else r.disabled++
  }
  const ps = (platform: PlatformStatus['platform'], label: string, o: Partial<PlatformStatus>): PlatformStatus => ({
    platform,
    label,
    oauthConfigured: true,
    environment: 'PRODUCTION',
    appReview: 'UNKNOWN',
    advancedAccess: 'UNKNOWN',
    publicOnboarding: 'NOT_AVAILABLE',
    productionApproval: 'UNKNOWN',
    publishingVerification: 'NOT_TESTED',
    webhookVerification: 'NOT_TESTED',
    source: 'UI-OS fikstür (gerçek durum değildir)',
    note: 'Fikstür verisi — onay durumu canlı kaynaktan okunmadı.',
    ...o,
  })
  return {
    generatedAt: now - 2 * MIN,
    platforms: [
      ps('facebook', 'Facebook', { appReview: 'NOT_SUBMITTED', advancedAccess: 'STANDARD_ONLY', publishingVerification: 'PASS', webhookVerification: 'PASS' }),
      ps('instagram', 'Instagram', { appReview: 'NOT_SUBMITTED', advancedAccess: 'STANDARD_ONLY', publishingVerification: 'PASS', webhookVerification: 'PASS' }),
      ps('threads', 'Threads', { appReview: 'NOT_SUBMITTED', publishingVerification: 'PASS', webhookVerification: 'NOT_APPLICABLE' }),
      ps('youtube', 'YouTube', { appReview: 'NOT_REQUIRED', advancedAccess: 'NOT_APPLICABLE', publicOnboarding: 'AVAILABLE', productionApproval: 'NOT_REQUIRED', publishingVerification: 'PASS', webhookVerification: 'NOT_APPLICABLE' }),
      ps('tiktok', 'TikTok', { environment: 'SANDBOX', productionApproval: 'REQUIRED', publishingVerification: 'NOT_TESTED', webhookVerification: 'NOT_CONFIGURED' }),
    ],
    accounts: { total: accounts.length, byPlatform },
    webhook: { verifyTokenConfigured: true, signatureSecrets: 1 },
    worker: {
      lastRunAt: now - 4 * MIN,
      durationMs: 18_400,
      enabledRules: 6,
      reconcileRan: true,
      jobsProcessed: 3,
      tokenCheckedAt: now - 2 * H,
      tokenError: null,
      tokens: { refreshed: 2, failed: 0, expired: 1, skipped: 11, expiredFound: 1, dueFound: 2 },
      engagement: { refreshed: 24, failed: 1, dropped: 0, seeded: 4 },
      ageMinutes: 4,
    },
    publishing: { uncertain: 2, uncertainCapped: false },
    compliance: {
      enforced: ['data_deletion', 'deauthorize'],
      total: 3,
      byStatus: { processed: 2, pending: 1 },
      pendingErasure: 1,
      unprocessed: 1,
      recent: [
        { provider: 'facebook', event: 'deauthorize', status: 'processed', matched: 1, enforced: true, erasureState: null, receivedAt: now - 3 * D },
        { provider: 'instagram', event: 'data_deletion', status: 'pending', matched: 0, enforced: true, erasureState: 'pending', receivedAt: now - 1 * D },
      ],
    },
    erasure: { automatic: false, reason: 'Fikstür: otomatik silme kapalı (gerçek ayar okunmadı).' },
    inboxAi: { dm: false, comments: 'manual', providers: [] },
    flags: { testMode: true, fbLoginConfigFlag: false, publicAccess: [] },
  }
}

// ── Analizler ────────────────────────────────────────────────────────────────

const EMPTY_SUMS = (): MetricSums => ({ views: null, likes: null, comments: null, shares: null, saves: null })
function line(posts: Array<{ format: string; metrics: EngagementMetrics | null }>): ReportLine {
  const sums = EMPTY_SUMS()
  let trackable = 0
  let measured = 0
  let likeN = 0
  for (const p of posts) {
    if (p.format === 'post' || p.format === 'reel') trackable++
    if (!p.metrics || !Object.keys(p.metrics).length) continue
    measured++
    for (const k of Object.keys(p.metrics) as Array<keyof MetricSums>) {
      const v = p.metrics[k]
      if (typeof v === 'number') sums[k] = (sums[k] ?? 0) + v
    }
    if (typeof p.metrics.likes === 'number') likeN++
  }
  return { published: posts.length, trackable, measured, sums, avgLikes: likeN && sums.likes !== null ? Math.round(sums.likes / likeN) : null }
}

function buildReport(now: number, search: URLSearchParams): SocialReport {
  const d = Number(search.get('days'))
  const days: ReportDays = d === 14 || d === 30 ? d : 7
  const since = now - days * D
  const accountId = search.get('accountId')
  const platform = search.get('platform')
  const city = search.get('city')
  const all = buildAccounts(now)
  const cityOf = (a: StudioAccount) => a.ownership.citySlug
  const chosen = all.filter((a) => (!accountId || a.id === accountId) && (!platform || a.platform === platform) && (!city || cityOf(a) === city))
  const rep = (a: StudioAccount): ReportAccount => ({
    id: a.id,
    name: accName(a),
    platform: a.platform,
    citySlug: cityOf(a),
    cityName: cityOf(a) ? CITY[cityOf(a)!] ?? null : null,
    insightsMissing: a.capabilities.some((c) => c.key === 'insights' && c.state === 'missing'),
    active: a.status === 'active',
  })
  type P = { id: string; newsId: string; account: StudioAccount; format: string; publishedAt: number; metrics: EngagementMetrics | null }
  const posts: P[] = []
  for (const a of chosen) {
    if (a.status !== 'active' || a.platform === 'tiktok') continue
    const s = seedOf(a.id)
    const insightsMissing = rep(a).insightsMissing
    const n = Math.min(days, 6 + (s % 8)) * (days === 7 ? 1 : 2)
    for (let i = 0; i < n; i++) {
      const at = now - ((i * days * D) / n + ((s * 13 + i * 7) % 600) * MIN)
      if (at < since) continue
      const format = i % 5 === 3 ? 'story' : i % 3 === 1 ? 'reel' : 'post'
      const metrics: EngagementMetrics | null =
        format === 'story' || i % 7 === 6
          ? null
          : { likes: 30 + ((s + i * 53) % 700), comments: 1 + ((s + i * 17) % 60), shares: (s + i * 5) % 40, saves: (s + i * 3) % 55, ...(insightsMissing ? {} : { views: 800 + ((s * (i + 2)) % 14000) }) }
      posts.push({ id: `fikstur-rapor-${a.id}-${i}`, newsId: NEWS[(s + i) % NEWS.length].newsId, account: a, format, publishedAt: at, metrics })
    }
  }
  const accounts: AccountLine[] = chosen
    .filter((a) => posts.some((p) => p.account.id === a.id))
    .map((a) => ({ account: rep(a), ...line(posts.filter((p) => p.account.id === a.id)) }))
  const idle = chosen.filter((a) => !posts.some((p) => p.account.id === a.id)).map(rep)
  const daily: DayLine[] = []
  for (let i = days - 1; i >= 0; i--) {
    const day = istDay(now - i * D)
    daily.push({ day, ...line(posts.filter((p) => istDay(p.publishedAt) === day)) })
  }
  const top: TopPost[] = posts
    .filter((p) => p.metrics && typeof p.metrics.likes === 'number')
    .sort((x, y) => (y.metrics!.likes ?? 0) - (x.metrics!.likes ?? 0))
    .slice(0, 10)
    .map((p) => ({ id: p.id, newsId: p.newsId, title: newsById(p.newsId)?.title ?? null, accountName: accName(p.account), platform: p.account.platform, format: p.format, publishedAt: p.publishedAt, permalink: null, metrics: p.metrics! }))
  const citySlugs = [...new Set(all.map(cityOf).filter((c): c is string => !!c))]
  return {
    generatedAt: now - MIN,
    days,
    since,
    capped: false,
    total: line(posts),
    accounts,
    idle,
    daily,
    top,
    lastReadAt: now - 35 * MIN,
    cities: citySlugs.map((slug) => ({ slug, name: CITY[slug] ?? slug })).sort((a, b) => a.name.localeCompare(b.name, 'tr')),
    platforms: [...new Set(all.map((a) => a.platform))],
  }
}

// ── Hedef seçimi (Reels / elle paylaşım) ─────────────────────────────────────

type FixtureTarget = TargetOption & { matchReason?: string }
const CATEGORY_NAME: Record<string, string> = { turizm: 'Turizm', gezi: 'Gezi', 'yerel-haber': 'Yerel Haber', 'yerel-etkinlik': 'Yerel Etkinlik' }

function buildTargets(now: number, newsId: string, formats: AutomationFormat[]): FixtureTarget[] {
  const news = newsById(newsId) ?? NEWS[0]
  const out: FixtureTarget[] = []
  // Hedef seçimi çekirdek hesaplarla kalır (Medya Stüdyosu paylaşım ekranı aynı görünür).
  for (const a of buildCoreAccounts(now)) {
    if (a.platform === 'tiktok') continue // TikTok bu akışta listelenmez (ayrı onaylı akış)
    const geo = a.scope?.geo
    const cities = geo?.kind === 'provinces' ? geo.citySlugs ?? [] : []
    const cityName = news.citySlug ? CITY[news.citySlug] ?? news.citySlug : null
    const catOk = !a.scope || a.scope.allCategories || a.scope.categoryIds.includes(news.categoryId)
    const geoOk = geo?.kind !== 'provinces' || (news.citySlug !== null && cities.includes(news.citySlug))
    const catText = !a.scope || a.scope.allCategories ? 'Kategori: tüm kategoriler' : `Kategori: ${a.scope.categoryIds.map((c) => CATEGORY_NAME[c] ?? c).join(', ')} kapsamında`
    const geoText =
      geo?.kind !== 'provinces'
        ? 'Konum: ulusal hesap'
        : a.ownership.citySlug === news.citySlug
          ? `Konum: kendi ili (${cityName})`
          : `Konum: bölge kapsamında (${cityName})`
    let code: string | null = null
    let reason: string | null = null
    let reconnect = false
    if (a.status === 'needs_reauth') {
      code = 'status_needs_reauth'
      reason = 'Hesap yeniden bağlantı bekliyor — Hesaplar ekranından yeniden bağlayın'
      reconnect = true
    } else if (a.status === 'paused') {
      code = 'status_paused'
      reason = 'Hesap duraklatıldı; yayıncı yeniden açana kadar paylaşım yapılamaz'
    } else if (!geoOk) {
      code = 'geo_mismatch'
      reason = `Konum uymuyor: haber ${cityName ?? 'ulusal'}, hesap ${cities.map((c) => CITY[c] ?? c).join(', ')}`
    } else if (!catOk) {
      code = 'category_mismatch'
      reason = `Kategori uymuyor: hesap yalnız ${a.scope!.categoryIds.map((c) => CATEGORY_NAME[c] ?? c).join(', ')}`
    } else if (a.id === 'facebook_9100000000000002' && news.newsId === 'fikstur-haber-001') {
      code = 'already_published'
      reason = 'Bu haber bu hesapta zaten yayımlandı (gönderi); tekrar gönderilmez'
    }
    const selectable = code === null
    out.push({
      accountId: a.id,
      platform: a.platform,
      displayName: a.displayName,
      username: a.username,
      ownerKind: a.ownerKind,
      citySlug: a.ownership.citySlug,
      selectable,
      code,
      reason,
      reconnect,
      canManage: a.canManage,
      ledger: code === 'already_published' ? [{ format: formats[0] ?? 'post', status: 'succeeded', externalPostId: 'fikstur-ext-onceki' }] : [],
      ...(selectable ? { matchReason: `${geoText} · ${catText}` } : {}),
    })
  }
  return out
}

const VIDEO_PLATFORMS = new Set<string>(['instagram', 'facebook', 'youtube', 'threads'])
const FORMATS_OK = new Set<AutomationFormat>(['post', 'story', 'reel', 'video_story'])

// ── Otomasyon paneli (eski bileşen, Yönetim → Otomasyonlar) ─────────────────

function toPublic(a: StudioAccount, now: number): SocialAccountPublic {
  return {
    id: a.id,
    platform: a.platform,
    externalId: a.id.slice(a.id.indexOf('_') + 1),
    displayName: a.displayName,
    username: a.username,
    ownership: { citySlug: a.ownership.citySlug, publisherId: a.ownership.publisherId, central: a.ownership.central },
    ownerKind: a.ownerKind,
    connectionMethod: a.connectionMethod as SocialConnectionMethod,
    status: a.status,
    statusReason: a.statusReason,
    connectedBy: null,
    connectedAt: now - 60 * D,
    updatedAt: now - D,
    tokenExpiresAt: a.tokenExpiresAt,
    tokenExpiryVerified: true,
    grantedPermissions: null,
    permissionsVerifiedAt: a.permissionsVerifiedAt,
    platformAccountType: a.platformAccountType,
    tokenWarning: a.tokenWarning ? 'Erişim süresi 7 günden az' : null,
    tokenRefreshedAt: a.tokenRefreshedAt,
    connectionCheckedAt: a.connectionCheckedAt,
    publishPermission: a.status === 'needs_reauth' ? 'missing' : 'verified',
    requiredPermissions: [],
  }
}

/** `/api/social/accounts` satırı: SocialAccountPublic + yönetim alanları + health (UI-OS-1 düzeltme). */
function toRow(a: StudioAccount, now: number): SocialAccountRow {
  return {
    ...toPublic(a, now),
    canManage: a.canManage,
    canPublish: a.canPublish,
    formats: a.formats as SocialAccountRow['formats'],
    ...(a.scope && a.connectionMethod !== 'legacy' ? { publishScope: { ...defaultPublishScope(toPublic(a, now), a.formats as SocialAccountRow['formats']), ...a.scope } as SocialAccountRow['publishScope'] } : {}),
    health: {
      connected: a.status !== 'disabled',
      publishBlocker: (a.publishBlocker ?? null) as SocialAccountRow['health']['publishBlocker'],
      tokenExpiresAt: a.tokenExpiresAt,
      tokenWarning: !!a.tokenWarning,
    },
  }
}

type RuleRow = AutomationRule & { summary: string }
function buildRules(now: number): RuleRow[] {
  const by = accById(now)
  const r = (id: string, accountId: string, name: string, o: Partial<AutomationRule>, summary: string): RuleRow => {
    const a = by.get(accountId)!
    return {
      id,
      name,
      accountId,
      platform: a.platform,
      ownership: { citySlug: a.ownership.citySlug, publisherId: a.ownership.publisherId, central: a.ownership.central },
      publisherId: null,
      geo: { kind: 'national' },
      categoryIds: [],
      allCategories: true,
      featuredMode: 'categories_only',
      featuredKind: 'either',
      formats: ['post'],
      dailyLimit: 10,
      minIntervalMinutes: 30,
      quietHours: { startHour: 0, endHour: 7 },
      enabled: true,
      enabledAt: now - 10 * D,
      createdAt: now - 20 * D,
      createdBy: 'fikstur-uid',
      updatedAt: now - 2 * D,
      updatedBy: 'fikstur-uid',
      ...o,
      summary,
    }
  }
  return [
    r('fikstur-kural-1', 'instagram_9100000000000006', 'Ankara yerel haberleri', { geo: { kind: 'provinces', citySlugs: ['ankara'] }, formats: ['post', 'story'] }, 'Ankara · tüm kategoriler · gönderi + hikâye · günde en çok 10'),
    r('fikstur-kural-2', 'instagram_9100000000000012', 'Karadeniz bölge akışı', { geo: { kind: 'provinces', citySlugs: KARADENIZ }, dailyLimit: 8 }, 'Karadeniz (5 il) · tüm kategoriler · gönderi · günde en çok 8'),
    r('fikstur-kural-3', 'instagram_9100000000000005', 'Turizm ve gezi', { allCategories: false, categoryIds: ['turizm', 'gezi'], formats: ['post', 'reel'] }, 'Ulusal · Turizm, Gezi · gönderi + Reels'),
    r('fikstur-kural-4', 'facebook_9100000000000002', 'Merkez manşetler', { featuredMode: 'featured_only', featuredKind: 'national', dailyLimit: 6 }, 'Yalnız nahaber.com manşeti · gönderi · günde en çok 6'),
    r('fikstur-kural-5', 'instagram_9100000000000009', 'İzmir (bağlantı bekliyor)', { geo: { kind: 'provinces', citySlugs: ['izmir'] }, enabled: false, enabledAt: null }, 'İzmir · kapalı (hesap yeniden bağlanmalı)'),
  ]
}

function buildJobs(now: number): AutomationJobPublic[] {
  const by = accById(now)
  const j = (n: number, accountId: string, newsId: string, format: AutomationFormat, status: AutomationJobPublic['status'], agoMin: number, errorCode: string | null = null): AutomationJobPublic => ({
    id: `fikstur-is-${n}`,
    newsId,
    newsTitle: newsById(newsId)?.title ?? newsId,
    accountId,
    platform: by.get(accountId)!.platform,
    format,
    ruleIds: ['fikstur-kural-1'],
    status,
    dueAt: now - agoMin * MIN,
    attempts: status === 'failed' ? 3 : 1,
    errorCode,
    errorMessage: errorCode ? 'Fikstür hata açıklaması' : null,
    externalPostId: status === 'published' ? `fikstur-ext-is-${n}` : null,
    createdAt: now - (agoMin + 5) * MIN,
    updatedAt: now - agoMin * MIN,
  })
  return [
    j(1, 'instagram_9100000000000006', 'fikstur-haber-001', 'post', 'published', 50),
    j(2, 'instagram_9100000000000006', 'fikstur-haber-001', 'story', 'queued', -20),
    j(3, 'instagram_9100000000000012', 'fikstur-haber-009', 'post', 'processing', 1),
    j(4, 'instagram_9100000000000005', 'fikstur-haber-003', 'reel', 'uncertain', 300, 'timeout'),
    j(5, 'facebook_9100000000000002', 'fikstur-haber-006', 'post', 'failed', 600, 'rate_limited'),
    j(6, 'instagram_9100000000000006', 'fikstur-haber-008', 'post', 'skipped', 700, 'daily_limit'),
  ]
}

// ── Bölümlü ekranlar (?bolum=): otomatik cevap · toplu onay · hesap raporu · konum · vekil editör ──

function buildInboxSettings(now: number) {
  const accounts = buildCoreAccounts(now).map((a, i) => {
    const settings: InboxSettings = { commentMode: i % 3 === 0 ? 'draft' : 'off', dmMode: i % 4 === 0 ? 'draft' : 'off', autoCategories: ['thanks', 'link_request'], dailyLimit: 20, minIntervalSec: 120, paused: i === 5, updatedAt: i % 3 === 0 ? now - 2 * D : null, updatedBy: null }
    const cap = (k: CapabilityKey) => { const v = a.capabilities.find((x) => x.key === k)?.state; return v === 'granted' || v === 'missing' || v === 'unsupported' ? v : 'unknown' }
    return { accountId: a.id, platform: a.platform, connectionMethod: METHOD[a.platform], name: accName(a), status: a.status, citySlug: a.ownership.citySlug, central: a.ownership.central, reply: cap('comments_reply'), messages: cap('messages'), missing: a.capabilities.flatMap((x) => x.missing), settings, messagesSubscribedAt: cap('messages') === 'granted' ? now - 9 * D : null }
  })
  return { accounts, global: { env: false, paused: false, enabled: false }, webhookConfigured: true }
}

function buildModeration(now: number, status: string) {
  const all = buildComments(now)
  const row = (c: Comment) => ({ id: c.id, newsId: c.post.newsId, newsTitle: c.post.title, platform: c.platform, author: c.author, text: c.text, createdAt: c.at, fetchedAt: now - 5 * MIN, status: c.siteStatus, permalink: null, category: 'question' as const, autoBlock: null, reply: null, hidden: c.hidden })
  const recent = NEWS.slice(0, 3).map((n, i) => ({ newsId: n.newsId, slug: null, title: n.title, updatedAt: now - (i + 1) * 40 * MIN, totals: { views: 1200 * (i + 1), likes: 64 * (i + 1), comments: 7 + i }, targets: [
    { platform: 'instagram' as const, accountName: '@nahaber_fikstur_merkez', state: i === 1 ? 'permission_missing' : 'ok', missing: i === 1 ? ['instagram_manage_insights'] : [], permalink: null, metrics: (i === 1 ? {} : { views: 1200 * (i + 1), likes: 64 * (i + 1) }) as Record<string, number> },
  ] }))
  return { comments: all.filter((c) => c.siteStatus === status).map(row), pendingCount: all.filter((c) => c.siteStatus === 'pending').length, recent }
}

const cell = (value: number | null, partial = false): Cell => ({ value, partial })
function figuresOf(seed: number, k: number, state: AccountReportRow['states']): Figures {
  return { followersChange: cell(((seed % 41) - 8) * k), views: cell(state.views === 'ok' ? (900 + (seed % 5200)) * k : null, seed % 7 === 0), likes: cell(state.likes === 'ok' ? (30 + (seed % 260)) * k : null) }
}
const PERIOD_LEN: Record<Period, number> = { gun: 1, hafta: 7, ay: 30 }
function buildAccountReport(now: number, period: Period): AccountReport {
  const n = PERIOD_LEN[period]
  const rows = buildAccounts(now).map((a): AccountReportRow => {
    const seed = seedOf(a.id)
    const broken = a.status !== 'active'
    const states: AccountReportRow['states'] = a.platform === 'youtube' ? { followers: 'ok', views: 'ok', likes: 'unsupported' } : seed % 3 === 0 ? { followers: 'ok', views: 'permission', likes: 'permission' } : { followers: 'ok', views: 'ok', likes: 'ok' }
    return { id: a.id, platform: a.platform, name: accName(a), owner: a.ownership.publisherId ? 'Fikstür yayıncı' : 'NaHaber', status: a.status, followers: broken ? null : 800 + (seed % 42_000), measuredAt: broken ? null : now - 9 * H, states: broken ? {} : states, problem: broken ? 'needs_reauth' : null, now: broken ? { followersChange: cell(null), views: cell(null), likes: cell(null) } : figuresOf(seed, n, states), before: broken ? { followersChange: cell(null), views: cell(null), likes: cell(null) } : figuresOf(seed + 13, n, states) }
  })
  return { enabled: true, period, from: istDay(now - n * D), to: istDay(now - D), rows }
}
function buildAccountDetail(now: number, id: string, period: Period): Bucket[] {
  const n = PERIOD_LEN[period]
  const seed = seedOf(id)
  return Array.from({ length: period === 'gun' ? 14 : 6 }, (_, i) => ({ from: istDay(now - (i + 1) * n * D), to: istDay(now - (i * n + 1) * D), followersEnd: 800 + (seed % 42_000) - i * 12 * n, ...figuresOf(seed + i * 5, n, { followers: 'ok', views: 'ok', likes: 'ok' }) }))
}
const periodOf = (v: string | null): Period => (v === 'gun' || v === 'ay' ? v : 'hafta')

function buildAgent(now: number) {
  const accounts = buildCoreAccounts(now).slice(0, 5).map((a, i) => ({
    account: { id: a.id, platform: a.platform, displayName: a.displayName, username: a.username, status: a.status },
    settings: { mode: i < 3 ? ('shadow' as const) : ('off' as const), slots: ['09:00', '18:30'], awayUntil: null, picksPerSlot: 1 },
    profile: { samples: [46, 31, 7, 18, 0][i]!, categories: { turizm: 0.48, 'yerel-haber': 0.36, gezi: 0.16 }, hours: Array.from({ length: 24 }, (_, h) => (h > 7 && h < 23 ? (h * 7 + i) % 9 : 0)), featuredShare: 0.35, perDay: 3.2, medianDelayMin: i === 4 ? null : 42 },
    agreement7d: { comparable: i < 2 ? 9 : 0, matched: i < 2 ? 6 : 0, rate: i < 2 ? 0.67 : null },
    runs: i < 2 ? [{ id: `fikstur-vekil-${i}`, slotKey: `${istDay(now)} 09:00`, status: 'picked' as const, samples: 46, considered: 18, awayAtSlot: false, picks: [{ newsId: NEWS[i]!.newsId, title: NEWS[i]!.title, score: 0.78, reasons: ['İl eşleşiyor', 'Kategori sık seçiliyor'] }], evaluation: { editorActed: true, anyPickMatched: i === 0, manualNewsIds: [NEWS[0]!.newsId] } }] : [],
  }))
  return { shadowEnabled: true, accounts, corrections: { total: 14, byField: { citySlug: 6, districtSlug: 3, categoryId: 5 }, topPairs: [{ field: 'citySlug', from: 'ankara', to: 'eskisehir', count: 4 }, { field: 'categoryId', from: 'gezi', to: 'turizm', count: 3 }], topSources: [{ sourceHost: 'kaynak.example', count: 5 }] } }
}

const PLACES = [
  { key: 'canakkale', placeId: '900000000000001', name: 'Çanakkale (fikstür)', source: 'manual' as const, ago: 3 * D, note: null },
  { key: 'canakkale__gelibolu', placeId: '900000000000002', name: 'Gelibolu (fikstür)', source: 'auto' as const, ago: 2 * D, note: null },
  { key: 'rize', placeId: null, name: null, source: 'auto' as const, ago: 1 * D, note: 'no_match' },
  { key: 'van', placeId: null, name: null, source: 'auto' as const, ago: 5 * H, note: 'search_unavailable' },
]

// ── Rotalar ──────────────────────────────────────────────────────────────────

const A = '/api/admin/social'

export const SOCIAL_FIXTURE_ROUTES: FixtureRoute[] = [
  // Hesaplar (StudioDataProvider — bütün V3 ekranları)
  {
    method: 'GET',
    path: `${A}/studio/accounts`,
    note: 'Sosyal Stüdyo hesap listesi (14 çekirdek + 30 ilde ek fikstür hesap)',
    respond: () => {
      const now = nowMs()
      return { json: { generatedAt: now - MIN, central: true, workloadAt: now - 3 * MIN, accounts: buildAccounts(now) } }
    },
  },
  {
    method: 'POST',
    path: `${A}/studio/avatars`,
    note: 'Profil fotoğrafları (okuma; hepsi null — dış adres yok)',
    respond: ({ body }) => {
      const ids = body && typeof body === 'object' && Array.isArray((body as { ids?: unknown }).ids) ? ((body as { ids: unknown[] }).ids.filter((x) => typeof x === 'string') as string[]) : []
      return { json: { avatars: Object.fromEntries(ids.map((id) => [id, null])) } }
    },
  },
  // Takvim / Genel Bakış / hesap çalışma alanı
  {
    method: 'GET',
    path: `${A}/scheduled-shares`,
    note: 'Planlı paylaşımlar (bekleyen, hatalı, belirsiz, paylaşılan)',
    respond: ({ search }) => {
      const id = search.get('accountId')
      const items = buildPlans(nowMs()).filter((p) => !id || p.accountId === id)
      return { json: { items } }
    },
  },
  { method: 'PATCH', path: `${A}/scheduled-shares`, note: 'yazma kapalı', respond: forbid },
  { method: 'POST', path: `${A}/scheduled-shares`, note: 'yazma kapalı', respond: forbid },
  // Sonucu belirsiz yayınlar (salt okuma listesi). Sayım health.publishing.uncertain ile aynıdır (2).
  {
    method: 'GET',
    path: `${A}/publish-records`,
    note: 'Belirsiz yayın kayıtları (okuma)',
    respond: () => {
      const now = nowMs()
      const records = [
        { id: 'fx-rec-1', newsId: 'fikstur-haber-002', accountId: 'instagram_9100000000000012', accountLabel: 'Fikstür Trabzon Haber', platform: 'instagram', format: 'reel', state: 'uncertain', attemptId: 'f0000000-0000-4000-8000-000000000001', errorCode: 'transport_error', attempts: 1, updatedAt: now - 5 * H, newsTitle: 'Fikstür: Trabzon sahilinde yaz festivali programı açıklandı' },
        { id: 'fx-rec-2', newsId: 'card_fikstur-haber-005_a1b2c3d4e5f6', accountId: 'facebook_9100000000000002', accountLabel: 'Fikstür Ankara Haber', platform: 'facebook', format: 'post', state: 'lease_expired', attemptId: null, errorCode: null, attempts: 2, updatedAt: now - 26 * H, newsTitle: null },
      ]
      const open = records.filter((r) => !fxSettledRecords.has(r.id))
      return { json: { records: open, total: open.length, totalCapped: false } }
    },
  },
  // Doğrulama (okuma): fikstürde platform çağrısı YOK. İlk denetim «hâlâ belirsiz», ikincisi «platformda bulundu»
  // döner ki iki sonuç da ekranda görülebilsin. Durum yalnız süreç belleğinde tutulur.
  {
    method: 'POST',
    path: /^\/api\/admin\/social\/publish-records\/[^/]+\/check$/,
    note: 'Belirsiz yayın doğrulama (fikstür: platform çağrısı yok)',
    respond: ({ pathname, body }) => {
      const id = decodeURIComponent(pathname.split('/').slice(-2)[0] ?? '')
      const attemptId = body && typeof body === 'object' ? (body as { attemptId?: unknown }).attemptId : null
      if (id !== 'fx-rec-1') return { status: 409, json: { error: 'Bu denetim yalnız video paylaşımları içindir', code: 'format_unsupported' } }
      if (attemptId !== 'f0000000-0000-4000-8000-000000000001') return { status: 409, json: { error: 'Kayıt siz baktıktan sonra değişti — listeyi yenileyin', code: 'stale_record' } }
      if (fxSettledRecords.has(id)) return { status: 409, json: { error: 'Kayıt artık belirsiz değil — listeyi yenileyin', code: 'not_uncertain' } }
      fxCheckCount += 1
      if (fxCheckCount < 2) return { json: { state: 'unknown', code: 'too_early', permalink: null, message: 'Platform videoyu hâlâ işliyor olabilir; birkaç dakika sonra yeniden denetleyin' } }
      fxSettledRecords.add(id)
      return { json: { state: 'published', code: null, permalink: 'https://www.instagram.com/reel/FIKSTUR/', message: 'Gönderi platformda bulundu; kayıt «yayınlandı» olarak kapatıldı' } }
    },
  },
  { method: 'POST', path: /^\/api\/admin\/social\/publish-records\/[^/]+\/republish$/, note: 'yeniden gönderme kapalı', respond: forbid },
  // Sistem sağlığı
  { method: 'GET', path: `${A}/health`, note: 'Sistem sağlığı özeti', respond: () => ({ json: buildHealth(nowMs()) satisfies SocialHealthReport }) },
  // Analizler
  { method: 'GET', path: `${A}/analytics`, note: 'Analiz raporu (fikstür sayılar)', respond: ({ search }) => ({ json: buildReport(nowMs(), search) satisfies SocialReport }) },
  // Gelen kutusu
  {
    method: 'GET',
    path: `${A}/inbox/conversations`,
    note: 'Konuşma listesi ve tek konuşma (?id=)',
    respond: ({ search }) => {
      const threads = buildThreads(nowMs())
      const accountId = search.get('accountId')
      const id = search.get('id')
      if (id) {
        const t = threads.find((x) => x.conv.conversationId === id && (!accountId || x.conv.accountId === accountId))
        return t ? { json: { conversation: t.conv, messages: t.messages } } : { status: 404, json: { error: 'Konuşma bulunamadı' } }
      }
      const status = search.get('status') ?? 'all'
      const conversations = threads
        .map((t) => t.conv)
        .filter((c) => (!accountId || c.accountId === accountId) && (status === 'all' || c.status === status))
        .sort((x, y) => y.lastMessageAt - x.lastMessageAt)
      return { json: { conversations } }
    },
  },
  { method: 'POST', path: `${A}/inbox/conversations`, note: 'yazma kapalı (cevap / arşiv)', respond: forbid },
  // Yorumlar
  {
    method: 'GET',
    path: `${A}/studio/comments`,
    note: 'Yorumlar (gönderiye / hesaba göre)',
    respond: ({ search }) => ({ json: { items: filterComments(buildComments(nowMs()), search.get('filter'), search.get('accountId')), truncated: false, generatedAt: nowMs() } }),
  },
  { method: 'POST', path: `${A}/inbox/comments`, note: 'yazma kapalı (cevap / gizle)', respond: forbid },
  { method: 'POST', path: `${A}/comments`, note: 'yazma kapalı (site onayı)', respond: forbid },
  // Paylaşımlar
  {
    method: 'GET',
    path: `${A}/studio/posts`,
    note: 'Yayın defteri ve platform gönderileri (?source=platform)',
    respond: ({ search }) => {
      const now = nowMs()
      const a = accById(now).get(search.get('accountId') ?? '')
      if (!a) return { status: 404, json: { error: 'Hesap bulunamadı' } }
      if (search.get('source') === 'platform') return { json: platformPosts(a, now) }
      return { json: { items: buildLedger(a, now), generatedAt: now - MIN } }
    },
  },
  {
    method: 'GET',
    path: `${A}/studio/platform-comments`,
    note: 'Platform gönderisinin yorumları',
    respond: ({ search }) => ({ json: platformComments(search.get('postId') ?? 'fikstur-gonderi', nowMs()) }),
  },
  { method: 'POST', path: `${A}/studio/platform-comments`, note: 'yazma kapalı', respond: forbid },
  // İçerik Oluştur / Hesaplar
  {
    method: 'GET',
    path: '/api/social/me',
    note: 'Kullanıcının sosyal yetkileri (merkez)',
    respond: () => {
      const me: SocialMe = {
        central: true,
        provinces: [],
        staff: true,
        publishers: [
          { id: PUBLISHER_ID, name: PUBLISHER_NAME, canManage: true },
          { id: PUBLISHER2_ID, name: PUBLISHER2_NAME, canManage: true },
        ],
        platforms: {
          facebook: { ready: true, publicAccess: 'pending', appId: null },
          instagram: { ready: true, publicAccess: 'pending', appId: null },
          threads: { ready: true, publicAccess: 'pending', appId: null },
          youtube: { ready: true, publicAccess: 'approved', appId: null },
          tiktok: { ready: false, publicAccess: 'pending', appId: null },
        },
      }
      return { json: me }
    },
  },
  {
    method: 'GET',
    path: '/api/social/news',
    note: 'Paylaşılabilir son haberler (uygunluk gerekçesiyle)',
    respond: () => {
      const now = nowMs()
      return {
        json: {
          items: NEWS.map((n) => ({ newsId: n.newsId, title: n.title, publishedAt: now - n.ageH * H, citySlug: n.citySlug, imageUrl: null, url: newsUrl(n.newsId), live: true, eligible: n.eligible, code: n.code, reason: n.reason, action: n.action })),
        },
      }
    },
  },
  {
    method: 'GET',
    path: '/api/social/targets',
    note: 'Elle paylaşım hedefleri (seçilebilir / gerekçeli seçilemez)',
    respond: ({ search }) => {
      const formats = (search.get('formats') ?? 'post').split(',').filter((f): f is AutomationFormat => FORMATS_OK.has(f as AutomationFormat))
      return { json: { options: buildTargets(nowMs(), search.get('newsId') ?? '', formats.length ? formats : ['post']) } }
    },
  },
  {
    method: 'GET',
    path: `${A}/reels/share`,
    note: 'Reels / kaydırmalı video hedef hesapları (uygunluk gerekçesiyle)',
    respond: ({ search }) => {
      if (search.get('notice') === '1') return { json: { notice: null } }
      if (search.get('job') !== null) return { status: 404, json: { error: 'İş bulunamadı' } }
      const carousel = search.get('format') === 'carousel'
      const fmt: AutomationFormat = carousel ? 'post' : search.get('format') === 'video_story' ? 'video_story' : 'reel'
      const accounts = buildTargets(nowMs(), search.get('newsId') ?? '', [fmt])
        .filter((o) => (carousel ? o.platform === 'instagram' : VIDEO_PLATFORMS.has(o.platform)))
        .map((o) => ({ accountId: o.accountId, platform: o.platform, displayName: o.displayName, username: o.username, selectable: o.selectable, reason: o.reason, ...(o.matchReason ? { matchReason: o.matchReason } : {}) }))
      return { json: { accounts } }
    },
  },
  { method: 'POST', path: `${A}/reels/share`, note: 'yazma kapalı (video üretimi / paylaşım / AI metin yok)', respond: forbid },
  { method: 'POST', path: `${A}/force-reshare`, note: 'yazma kapalı', respond: forbid },
  { method: 'POST', path: /^\/api\/admin\/news\/[^/]+\/cards$/, note: 'yazma kapalı (kart üretimi / paylaşım)', respond: forbid },
  // Otomasyonlar (eski kural paneli)
  { method: 'GET', path: '/api/social/rules', note: 'Otomasyon kuralları', respond: () => ({ json: { rules: buildRules(nowMs()) } }) },
  { method: 'GET', path: '/api/social/accounts', note: 'Otomasyon paneli hesapları', respond: () => { const now = nowMs(); return { json: { accounts: buildAccounts(now).map((a) => toRow(a, now)) } } } },
  {
    method: 'GET',
    path: `${A}/automation/rules`,
    note: 'Merkez otomasyon özeti (sayaçlar, çalışan)',
    respond: () => {
      const now = nowMs()
      const rules = buildRules(now)
      return {
        json: {
          rules,
          accounts: buildAccounts(now).map((a) => toRow(a, now)),
          legacyAccountIds: { facebook: null, instagram: null, threads: null },
          handoffs: {},
          counters: Object.fromEntries(rules.filter((r) => r.enabled).map((r, i) => [r.accountId, { today: 2 + i, lastSentAt: now - (i + 1) * 40 * MIN }])),
          reconcile: { cursor: now - 10 * MIN, updatedAt: now - 10 * MIN },
          worker: { lastRunAt: now - 4 * MIN, durationMs: 18_400, enabledRules: 4, reconcileRan: true, tokenCheckedAt: now - 2 * H, tokenError: null, tokens: { refreshed: 2, failed: 0, expired: 1, skipped: 11 }, engagement: { refreshed: 24, failed: 1, dropped: 0, seeded: 4 } },
        },
      }
    },
  },
  { method: 'GET', path: `${A}/automation/jobs`, note: 'Son 7 gün otomasyon işleri', respond: () => ({ json: { jobs: buildJobs(nowMs()) } }) },
  {
    method: 'GET',
    path: '/api/social/history',
    note: 'Paylaşım geçmişi: defter kayıtları (records) + otomasyon işleri (jobs) — historyForActor ile aynı şekil',
    respond: () => {
      const now = nowMs()
      const accs = buildAccounts(now)
      const st = ['succeeded', 'succeeded', 'failed', 'uncertain', 'succeeded', 'publishing']
      const records = accs.slice(0, 12).map((a, i) => ({ accountId: a.id, status: st[i % st.length], updatedAt: now - (i + 1) * 47 * MIN, platform: a.platform, newsId: `fx-news-${Math.floor(i / 2) + 1}`, newsTitle: `Fikstür haberi ${Math.floor(i / 2) + 1}`, format: i % 4 < 2 ? 'post' : 'reel', externalPostId: null }))
      return { json: { records, jobs: buildJobs(now), completeSince: 0 } }
    },
  },
  { method: 'POST', path: '/api/social/rules', note: 'yazma kapalı', respond: forbid },
  { method: 'POST', path: '/api/social/rules/preview', note: 'yazma kapalı (önizleme sunucu okuması ister)', respond: forbid },
  { method: 'PATCH', path: /^\/api\/social\/rules\/[^/]+$/, note: 'yazma kapalı', respond: forbid },
  { method: 'DELETE', path: /^\/api\/social\/rules\/[^/]+$/, note: 'yazma kapalı', respond: forbid },
  { method: 'POST', path: `${A}/automation/handoff`, note: 'yazma kapalı', respond: forbid },
  { method: 'POST', path: '/api/social/eligibility', note: 'yazma kapalı', respond: forbid },
  // Bölümlü ekranlar
  { method: 'GET', path: `${A}/inbox/settings`, note: 'Otomatik cevap ayarları', respond: () => ({ json: buildInboxSettings(nowMs()) }) },
  { method: 'POST', path: `${A}/inbox/settings`, note: 'yazma kapalı', respond: forbid },
  { method: 'GET', path: `${A}/comments`, note: 'Toplu yorum onayı', respond: ({ search }) => ({ json: buildModeration(nowMs(), search.get('status') ?? 'pending') }) },
  {
    method: 'GET',
    path: `${A}/account-metrics`,
    note: 'Hesap raporları (dönem ve hesap ayrıntısı)',
    respond: ({ search }) => {
      const id = search.get('account')
      const period = periodOf(search.get('period'))
      return { json: id ? { buckets: buildAccountDetail(nowMs(), id, period) } : buildAccountReport(nowMs(), period) }
    },
  },
  { method: 'POST', path: `${A}/account-metrics`, note: 'ölçüm kapalı', respond: forbid },
  { method: 'GET', path: `${A}/places`, note: 'Konum etiketleri', respond: () => ({ json: { places: PLACES.map(({ ago, ...p }) => ({ ...p, checkedAt: nowMs() - ago })) } }) },
  { method: 'POST', path: `${A}/places`, note: 'yazma kapalı', respond: forbid },
  { method: 'GET', path: `${A}/agent`, note: 'Vekil Editör (gölge) özeti', respond: () => ({ json: buildAgent(nowMs()) }) },
  { method: 'PUT', path: `${A}/agent`, note: 'yazma kapalı', respond: forbid },
]
