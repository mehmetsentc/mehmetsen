/**
 * UI-OS-1 fikstür: Yönetim panosunun Firestore'dan okuduğu dolu durumlar (yalnız `next dev` + fikstür).
 * Gerçek kişi/kurum adı yok; sayılar temsili.
 */
import type { OsDashStats, OsLiveEvent } from '@/components/admin/os/NewsroomOsDashboard'
import type { FixtureRoute } from './uiOsFixtureApiTypes'

const at = (minAgo: number) => Date.now() - minAgo * 60_000

export function uiOsFixtureDashboardStats(): OsDashStats {
  return {
    totalPublished: 184_326,
    pendingReview: 47,
    publishedToday: 312,
    totalUsers: 9_840,
    totalReads: 1_284_400,
    smmActive: 0,
    smmTotal: 81,
    draftCount: 129,
    scheduledCount: 6,
    archiveCount: 0,
    aiTaskOpen: 0,
    factCheckOpen: 0,
    seoOpen: 0,
    smmQueue: 0,
  }
}

const EVENTS: Array<Omit<OsLiveEvent, 'createdAt' | 'id' | 'href'> & { min: number }> = [
  { kind: 'breaking', title: 'Fikstür: Kuzey ilçelerinde yoğun kar yağışı nedeniyle okullar bir gün tatil edildi', source: 'Fikstür Ajans', categoryId: 'gundem', cityLabel: 'Erzurum', min: 3 },
  { kind: 'pending', title: 'Fikstür: Belediye meclisi yeni toplu taşıma hatlarını oylamaya sundu', source: 'Fikstür Yerel', categoryId: 'yerel', cityLabel: 'Eskişehir', min: 6 },
  { kind: 'published', title: 'Fikstür: Liglerde haftanın programı açıklandı; derbi pazar akşamı oynanacak', source: 'Fikstür Spor', categoryId: 'spor', min: 9 },
  { kind: 'pending', title: 'Fikstür: Çok uzun başlık örneği — kıyı şeridindeki yeni yürüyüş yolunun ikinci etabı için ihale tarihi, çevre düzenlemesi ve ulaşım planı birlikte açıklandı', source: 'Fikstür Yerel', categoryId: 'yerel', cityLabel: 'Trabzon', min: 14 },
  { kind: 'published', title: 'Fikstür: Merkez bankası haftalık rezerv verilerini paylaştı', source: 'Fikstür Ekonomi', categoryId: 'ekonomi', min: 21 },
  { kind: 'published', title: 'Fikstür: Tarihi çarşıda restorasyon çalışmaları tamamlandı', source: 'Fikstür Kültür', categoryId: 'kultur-sanat', cityLabel: 'Van', min: 33 },
  { kind: 'pending', title: 'Fikstür: Hastanede yeni poliklinik binası hizmete girdi', source: 'Fikstür Sağlık', categoryId: 'saglik', cityLabel: 'Antalya', min: 41 },
  { kind: 'published', title: 'Fikstür: Teknoloji fuarında yerli girişimler ilgi gördü', source: 'Fikstür Teknoloji', categoryId: 'teknoloji', min: 58 },
]

export function uiOsFixtureLiveEvents(): OsLiveEvent[] {
  return EVENTS.map((e, i) => {
    const { min, ...rest } = e
    return { ...rest, id: `fx-${i}`, createdAt: at(min), href: rest.kind === 'pending' ? '/admin/news?filter=pending' : `/admin/news/fx-${i}/edit` }
  })
}

const PROVINCES = ['ankara', 'izmir', 'trabzon', 'antalya', 'eskisehir', 'van', 'erzurum', 'samsun', 'konya', 'mugla', 'canakkale', 'hatay']

/** Pano «AI ekibi / SMM ağı / görevler / sağlık» uçları. */
export const DASHBOARD_FIXTURE_ROUTES: FixtureRoute[] = [
  {
    method: 'GET',
    path: '/api/admin/newsroom-agents',
    note: 'Pano: AI ekibi + 81 il SMM ağı',
    respond: () => ({
      json: {
        agents: [
          { id: 'eic', displayName: 'Fikstür Yayın Yönetmeni AI', roleTemplateId: 'editor-in-chief', status: 'active' },
          { id: 'desk-1', displayName: 'Fikstür Gündem Masası', roleTemplateId: 'desk-editor', status: 'active' },
          { id: 'desk-2', displayName: 'Fikstür Ekonomi Masası', roleTemplateId: 'desk-editor', status: 'active' },
          { id: 'fc-1', displayName: 'Fikstür Doğrulama', roleTemplateId: 'fact-checker', status: 'active' },
          { id: 'seo-1', displayName: 'Fikstür SEO', roleTemplateId: 'seo-editor', status: 'paused' },
          ...PROVINCES.map((p, i) => ({ id: `smm-${p}`, displayName: `Fikstür SMM ${p}`, roleTemplateId: 'city-smm', status: i % 5 === 4 ? 'paused' : 'active', territories: [p] })),
        ],
        counts: { total: 17, smm: PROVINCES.length, local: 9 },
      },
    }),
  },
  {
    method: 'GET',
    path: '/api/admin/agent-tasks',
    note: 'Pano: açık AI görevleri',
    respond: () => ({
      json: {
        tasks: [
          { id: 't1', type: 'FACT_CHECK', status: 'PENDING', assignedAgentId: 'Fikstür Doğrulama', createdAt: at(4) },
          { id: 't2', type: 'SEO', status: 'PROCESSING', assignedAgentId: 'Fikstür SEO', createdAt: at(7) },
          { id: 't3', type: 'REWRITE', status: 'QUEUED', assignedAgentId: 'Fikstür Gündem Masası', createdAt: at(12) },
          { id: 't4', type: 'FACT_CHECK', status: 'DONE', assignedAgentId: 'Fikstür Doğrulama', createdAt: at(30), updatedAt: at(25) },
          { id: 't5', type: 'SUMMARY', status: 'FAILED', assignedAgentId: 'Fikstür Ekonomi Masası', createdAt: at(50), updatedAt: at(48) },
        ],
      },
    }),
  },
  {
    method: 'GET',
    path: '/api/admin/os-ops',
    note: 'Pano: SMM kuyruğu ve sistem sağlığı (?resource=)',
    respond: ({ search }) =>
      search.get('resource') === 'health'
        ? {
            json: {
              checks: [
                // probeSystemHealth ile aynı durum adları: HEALTHY | DEGRADED | DOWN | UNKNOWN
                { id: 'crawler', label: 'Kaynak tarayıcı', status: 'HEALTHY', detail: 'Son tur 6 dk önce (fikstür)', href: '/admin/crawler' },
                { id: 'queue', label: 'Yayın kuyruğu', status: 'DEGRADED', detail: '2 paylaşım sonucu belirsiz (fikstür)', href: '/admin/sosyal/paylasimlar' },
                { id: 'tts', label: 'Seslendirme', status: 'HEALTHY', detail: 'Kota yeterli (fikstür)' },
                { id: 'index', label: 'Firestore dizinleri', status: 'DOWN', detail: 'Bir sayım dizini eksik (fikstür örneği)', href: '/admin/system-health' },
                { id: 'cron', label: 'Zamanlanmış görevler', status: 'UNKNOWN', detail: 'Fikstür ortamında ölçülmedi', href: '/admin/cron' },
              ],
            },
          }
        : { json: { items: [], counts: { queued: 14, failed: 3, published: 41 } } },
  },
]
