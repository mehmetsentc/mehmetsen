/**
 * UI-OS-1 fikstür API — NaHaber MERCEK ve MERCEK'ten kurulan Kurgu projesi (YALNIZ `next dev` + fikstür bayrağı).
 * Bütün veriler uydurmadır: gerçek kişi, kurum ya da olay yok. AI, seslendirme ve video üretimi başarılı gösterilmez.
 * Kurgu projesindeki düzenleme yalnız bu sekmenin belleğinde tutulur (yerleştirme akışı denenebilsin); hiçbir yere yazılmaz.
 */
import type { FixtureRoute } from './uiOsFixtureApiTypes'
import type { EditAsset, EditProject, VideoClip } from '@/lib/edit/editProject'

const T0 = Date.UTC(2026, 11, 21, 6, 0, 0)
const iso = (h: number) => new Date(T0 - h * 3_600_000).toISOString()
const BLOCKED = { status: 403, json: { ok: false, error: 'UI-OS fikstür: yazma kapalı', code: 'FIXTURE' } } as const
const svg = (bg: string, fg: string, label: string) => `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="1280" height="720"><rect width="1280" height="720" fill="${bg}"/><path d="M0 560 Q320 440 640 540 T1280 500 V720 H0Z" fill="${fg}"/><text x="640" y="330" font-family="sans-serif" font-size="54" fill="#fff" text-anchor="middle">${label}</text></svg>`)}`

const R1 = 'r_kopru'
const R2 = 'r_su'
const C1 = 'c_kopru_video'
const PID = 'e_mercek01'

const SHOTS: Array<[string, string, string, string, number, 'dolu' | 'bos']> = [
  ['PHOTO', 'Kapalı köprünün girişindeki bariyer ve uyarı levhası', 'Kendi çekiminiz ya da belediyenin duyuru görselleri', 'Giriş', 5200, 'dolu'],
  ['MAP', 'Örnekköy ile ilçe merkezi arasındaki yolu ve köprünün yerini gösteren harita', 'OpenStreetMap', 'Giriş', 6100, 'bos'],
  ['VIDEO', 'Köprüden önce sıkışan trafik; mümkünse sabah saatleri', 'Kendi çekiminiz', 'Giriş', 5400, 'bos'],
  ['DOCUMENT', 'Onarım ihalesinin ilan sayfası, bitiş tarihi görünecek biçimde', 'Yüklediğiniz ihale ilanı PDF’i', 'Söz verilen tarih', 7000, 'dolu'],
  ['TIMELINE', 'İhale, işe başlama ve üç erteleme tarihini gösteren çizgi', '', 'Söz verilen tarih', 8200, 'bos'],
  ['CHART', 'Sözleşme bedeli ile bugünkü bedelin karşılaştırması', 'İhale ilanı ve meclis tutanağı', 'Maliyet', 6400, 'bos'],
  ['SCREENSHOT', 'Belediyenin son erteleme duyurusunun ekran görüntüsü', 'Belediyenin duyurular sayfası', 'Maliyet', 5200, 'bos'],
  ['PHOTO', 'Köprü ayağındaki çalışma alanı', 'Kendi çekiminiz', 'Sakinler ne diyor', 6900, 'dolu'],
  ['REPRESENTATIVE', 'Servis bekleyen öğrenciler; yüzler seçilmeyecek', 'Kendi çekiminiz ya da temsilî görüntü', 'Sakinler ne diyor', 5900, 'bos'],
  ['PHOTO', 'Köprünün gün batımındaki genel görünümü', 'Kendi çekiminiz', 'Kapanış', 6700, 'bos'],
]
const TEXTS = [
  'Örnekköy’ü ilçe merkezine bağlayan köprü on dört aydır kapalı. Söz verilen bitiş tarihi üç kez değişti.',
  'İhale ilanına göre onarım sekiz ayda bitecekti. İlk erteleme zemin etüdüne, ikincisi hava koşullarına bağlandı.',
  'Sözleşme bedeli bu sürede arttı. Artışın hangi kalemlerden geldiği son duyuruda yer almıyor.',
  'Köyden okula giden öğrenciler artık yirmi iki kilometre dolaşıyor. Servis sabah yarım saat erken kalkıyor.',
  'Belediyeye sorduk: Köprü ne zaman açılacak? Yanıt gelince bu videoyu güncelleyeceğiz.',
]
const PARTS = ['Giriş', 'Söz verilen tarih', 'Maliyet', 'Sakinler ne diyor', 'Kapanış']
const SCENES = PARTS.map((title, i) => ({ part: i ? 'BODY' : 'HOOK', title, text: TEXTS[i]!, shots: SHOTS.filter((s) => s[3] === title).map((s) => ({ kind: s[0], add: s[1], find: s[2], source: null, at: '' })) }))

function silence(ms: number): string {
  const rate = 8000
  const n = Math.round((ms / 1000) * rate)
  const v = new DataView(new ArrayBuffer(44 + n))
  const str = (o: number, s: string) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)))
  str(0, 'RIFF'); v.setUint32(4, 36 + n, true); str(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, rate, true); v.setUint32(28, rate, true); v.setUint16(32, 1, true); v.setUint16(34, 8, true); str(36, 'data'); v.setUint32(40, n, true)
  for (let i = 0; i < n; i++) v.setUint8(44 + i, 128)
  return URL.createObjectURL(new Blob([v.buffer], { type: 'audio/wav' }))
}

let project: EditProject | null = null
function getProject(): EditProject {
  if (project) return project
  const img = (id: string, name: string, url: string, source: EditAsset['source'] = 'upload'): EditAsset => ({ id, kind: 'image', source, url, name, durationMs: null, addedAt: T0 } as EditAsset)
  const total = SHOTS.reduce((n, s) => n + s[4], 0)
  const assets: EditAsset[] = [
    img('a_bos', 'Boş yer', svg('#222', '#222', ''), 'slot' as EditAsset['source']),
    img('a_bariyer', 'kopru-bariyer.jpg', svg('#38536b', '#22394d', 'köprü girişi')), img('a_ilan', 'ihale-ilani.png', svg('#6c6250', '#4d4536', 'ihale ilanı')), img('a_ayak', 'kopru-ayagi.jpg', svg('#566b4a', '#3a4b31', 'çalışma alanı')), img('a_yedek', 'dere-yatagi.jpg', svg('#7a5a4a', '#573d30', 'dere yatağı')),
    { id: 'a_ses', kind: 'audio', source: 'tts', url: silence(total), name: 'Seslendirme', durationMs: total, peaks: Array.from({ length: 600 }, (_, i) => Math.min(35, Math.round(6 + 22 * Math.abs(Math.sin(i / 3.1) * Math.sin(i / 17)) + (i % 5) * 1.6)).toString(36)).join(''), addedAt: T0 } as unknown as EditAsset,
  ]
  const filled = ['a_bariyer', 'a_ilan', 'a_ayak']
  let prev = 0
  const clips = SHOTS.map(([kind, add, find, part, ms, state], i) => {
    const lap = i ? Math.min(80, Math.floor(prev / 2)) : 0
    prev = ms + lap
    return { id: `k${String(i).padStart(9, '0')}`, assetId: state === 'dolu' ? filled.shift()! : 'a_bos', inMs: 0, outMs: ms + lap, speed: 1, volume: 1, mute: false, crop: null, rotate: 0, flipH: false, scale: 1, posX: 0, posY: 0, fit: 'blur', brightness: 0, contrast: 1, saturation: 1, filter: 'none', transition: 'none', animIn: 'none', animOut: 'none', slot: { key: `yer${String(i).padStart(3, '0')}`, kind, add, find, source: kind === 'DOCUMENT' ? 'ihale-ilani.pdf' : null, part } } as unknown as VideoClip
  })
  const cues = TEXTS.flatMap((t) => t.match(/[^.?:]+[.?:]/g) ?? [t]).map((t) => t.trim())
  const chars = cues.reduce((n, c) => n + c.length, 0)
  let at = 0
  const texts = cues.map((text, i) => { const startMs = Math.round((at / chars) * total); at += text.length; return { id: `t${String(i).padStart(9, '0')}`, text, startMs, endMs: Math.round((at / chars) * total), style: 'altyazi', x: 0.5, y: 0.84, size: 44, color: '#FFFFFF' } })
  project = {
    id: PID, title: 'Kapalı köprü: On dört ayda ne oldu?', caption: '', aspect: '16:9', assets, clips, texts: texts as EditProject['texts'],
    audio: [{ id: 'v000000001', kind: 'voice', assetId: 'a_ses', music: null, text: TEXTS.join(' '), startMs: 0, endMs: null, volume: 1, fade: false }],
    closing: true, linkedNewsId: null, newsVideo: false, newsApplied: null, mercek: { contentId: C1, researchId: R1, revision: 2 },
    render: { status: 'none', key: null, outputUrl: null, coverUrl: null, seconds: null, error: null, renderedAt: null }, createdBy: 'ui-os-fixture-uid', createdAt: T0, updatedAt: T0,
  } as EditProject
  return project
}

const RESEARCH = [
  { id: R1, title: 'Örnekköy köprüsü neden on dört aydır kapalı?', own: true, state: 'DRAFT', depth: 'STANDART', profile: 'arastirmaci', sources: 3, claims: 0, verified: 0, contents: 2, usd: 0.41, updatedAt: iso(2) },
  { id: R2, title: 'İlçede su kesintileri: Hat yenileme ihalesi ve gecikmeler', own: false, state: 'RESEARCH_COMPLETE', depth: 'DERIN', profile: 'yerel-yonetim', sources: 14, claims: 9, verified: 6, contents: 1, usd: 2.18, updatedAt: iso(26) },
  { id: 'r_pazar', title: 'Pazar yeri taşınırsa esnaf ne kaybeder?', own: false, state: 'RESEARCHING', depth: 'STANDART', profile: 'ekonomi', sources: 5, claims: 0, verified: 0, contents: 0, usd: 0.63, updatedAt: iso(1) },
  { id: 'r_okul', title: 'Yeni okulun açılışı üçüncü kez ertelendi', own: true, state: 'DRAFT', depth: 'STANDART', profile: 'arastirmaci', sources: 1, claims: 0, verified: 0, contents: 0, usd: 0, updatedAt: iso(70) },
]
const CONTENTS = [
  { id: C1, researchId: R1, research: RESEARCH[0]!.title, type: 'YOUTUBE', typeName: 'YouTube senaryosu', group: 'VIDEO', label: 'ANALIZ', state: 'DRAFT', stateReason: null, title: 'Kapalı köprü: On dört ayda ne oldu?', revision: 2, newsId: null, projectId: PID, updatedAt: iso(2), aspect: '16:9', ms: 48_000, sources: 3 },
  { id: 'c_kopru_yazi', researchId: R1, research: RESEARCH[0]!.title, type: 'ARASTIRMA_HABERI', typeName: 'Araştırma haberi', group: 'YAZI', label: 'ARASTIRMA', state: 'EDITORIAL_REVIEW', stateReason: null, title: 'Örnekköy köprüsünde bitiş tarihi üç kez değişti', revision: 3, newsId: null, projectId: null, updatedAt: iso(5), aspect: null, ms: 0, sources: 3 },
  { id: 'c_su_video', researchId: R2, research: RESEARCH[1]!.title, type: 'REELS', typeName: 'Reels anlatımı', group: 'VIDEO', label: 'YORUM', state: 'DRAFT', stateReason: null, title: 'Musluktan neden su akmıyor?', revision: 1, newsId: null, projectId: null, updatedAt: iso(27), aspect: '9:16', ms: 24_000, sources: 2 },
]
const HUMAN = { titleMatch: 'Başlık, metnin ve kanıtların taşıdığından fazlasını söylemiyor', claimLanguage: 'İddia, olgu ve yorum birbirinden ayrılmış; iddialar sahibine atfedilmiş', legal: 'Masumiyet karinesi, hakaret ve kişisel veri yönünden okundu', facts: 'Metindeki ad, tarih ve rakamları kendi araştırmam ve belgelerimle karşılaştırdım' }
const REPLY = { UNSET: 'Karar verilmedi', NOT_NEEDED: 'Cevap hakkı gerekmiyor', REQUESTED: 'Görüş istendi, yanıt bekleniyor', RECEIVED: 'Yanıt alındı ve metne girdi', NO_ANSWER: 'Görüş istendi, yanıt gelmedi; metinde yazıyor' }

function content(id: string) {
  const c = CONTENTS.find((x) => x.id === id)
  if (!c) return null
  const video = c.group === 'VIDEO'
  const scenes = c.id === C1 ? SCENES : SCENES.slice(0, 2)
  const body = video ? scenes.map((s) => s.text).join('\n\n') : TEXTS.join('\n\n')
  const ms = c.id === C1 ? SHOTS.reduce((n, s) => n + s[4], 0) : 24_000
  return {
    content: { ...c, spot: video ? '' : 'İhale ilanında sekiz ay olarak yazan süre on dört aya çıktı.', body, manual: { human: { titleMatch: true }, reply: 'UNSET' }, approvedAt: null, voice: c.id === C1 ? { seconds: ms / 1000, chars: body.length, stale: false, note: null, at: T0 } : null, meta: { sources: ['s1'], seconds: 60, aspect: c.type === 'REELS' ? '9:16' : '16:9', voiceProfile: 'arastirmaci-erkek', alternativeTitles: ['Köprü kapalı, soru açık', 'Üç erteleme, bir köprü'], socialCaption: 'Örnekköy köprüsü on dört aydır kapalı.', warnings: video ? [] : ['Bedel artışının kaynağı metinde yazmıyor.'], ...(video ? { scenes, media: [] } : {}) } },
    checks: [{ id: 'sources', ok: true, block: true, text: '3 kaynak okunmuş durumda' }, { id: 'softClaims', ok: true, block: false, text: 'Doğrulanmamış iddia kullanılmıyor' }, { id: 'risky', ok: true, block: false, text: 'Riskli ifade taramasında bulgu yok' }, { id: 'reply', ok: false, block: true, text: 'Cevap hakkı: Karar verilmedi' }, ...Object.entries(HUMAN).map(([k, text]) => ({ id: k, ok: k === 'titleMatch', block: true, text }))],
    moves: c.state === 'DRAFT' ? ['FACT_CHECK', 'REJECTED', 'ARCHIVED'] : ['FACT_CHECK', 'NEEDS_SOURCES', 'NEEDS_RESPONSE', 'DRAFT', 'REJECTED'],
    canBecomeNews: !video, humanChecks: HUMAN, replyStates: REPLY, duration: { ms, measured: c.id === C1 }, projectCurrent: c.id === C1, grave: null, tooLong: null,
    revisions: [{ revision: c.revision, title: c.title, ai: false, at: iso(2) }, { revision: 1, title: c.title, ai: true, at: iso(6) }], busy: false, job: null,
  }
}
const src = (id: string, name: string, verification: string, documentId: string | null = null) => ({ id, kind: documentId ? 'OFFICIAL' : 'NEWS', kindText: documentId ? 'Resmî belge' : 'Haber', origin: 'EDITOR', name, url: documentId ? null : 'https://ornek.invalid', documentId, publishedAt: null, accessedAt: iso(8), finding: 'Onarım süresi sekiz ay olarak yazıyor.', quote: 'İşin süresi yer tesliminden itibaren sekiz aydır.', location: 's. 2', excerpt: '', verification, note: null, suspicious: false })
function detail(id: string) {
  const r = RESEARCH.find((x) => x.id === id)
  if (!r) return null
  const busy = r.state === 'RESEARCHING'
  const plan = { purpose: 'Hat yenileme işinin neden geciktiğini belgelerle göstermek.', scope: 'Son üç yıl; yalnız ilçe merkezi.', questions: ['İhale ne zaman yapıldı?', 'Süre uzatımı kaç kez verildi?', 'Kesintiler hangi mahallelerde yoğun?'], sourceTargets: ['İhale ilanları', 'Meclis tutanakları'], searchQueries: ['örnek ilçe su hattı ihale'], risks: ['Kesinti süreleri mahalleye göre değişiyor.'], missing: ['Yüklenicinin yanıtı'] }
  const claim = (i: number, text: string, status: string, main: boolean) => ({ id: `cl${i}`, text, kind: 'FACT', main, status, source_ids: status === 'VERIFIED' ? ['s1', 's2'] : [], note: '', origin: 'AI', reviewed_by: null })
  return {
    research: { id, title: r.title, question: r.title, purpose: '', startKind: r.own ? 'OWN' : 'TOPIC', own: r.own, input: {}, depth: r.depth, profile: r.profile, webSearch: !r.own, limits: { maxSources: 24, searchRounds: 3, maxSearches: 5, maxMinutes: 40, maxOutputTokens: 20000, maxCostUsd: 8, verifyPass: true }, state: r.state, stateReason: null, plan: r.own ? null : plan, planApprovedAt: r.own ? null : iso(30), summary: r.own || busy ? '' : 'Hat yenileme işi iki kez uzatıldı. Kesintilerin yarısından fazlası üç mahallede toplanıyor.', busy, job: busy ? { kind: 'RESEARCH', at: T0, done: false, error: null } : null, step: busy ? 'SEARCH' : null, stepText: busy ? 'Kaynak aranıyor' : null, round: 1, log: [{ at: T0, step: 'SEARCH', note: '5 kaynak bulundu' }], stalled: false, createdAt: iso(90), updatedAt: r.updatedAt },
    sources: r.sources ? [src('s1', 'İhale ilanı', 'QUOTE_OK', 'd1'), src('s2', 'Meclis tutanağı, mart oturumu', 'READ'), src('s3', 'Belediyenin son duyurusu', 'READ')] : [],
    claims: r.own || busy ? [] : [claim(1, 'Hat yenileme işinin süresi iki kez uzatıldı.', 'VERIFIED', true), claim(2, 'Kesintiler en çok üç mahallede yaşandı.', 'VERIFIED', false), claim(3, 'Gecikmenin nedeni boru tedariki.', 'UNVERIFIED', true)],
    entities: r.own ? [] : [{ id: 'n1', type: 'INSTITUTION', name: 'Örnek Belediyesi', note: '', origin: 'AI' }, { id: 'n2', type: 'TENDER', name: 'Hat yenileme ihalesi', note: '', origin: 'AI' }],
    links: r.own ? [] : [{ id: 'l1', from_id: 'n1', to_id: 'n2', label: 'ihaleyi açtı', source_id: 's1', verified: true, origin: 'AI' }],
    events: r.own ? [] : [{ id: 'ev1', date_text: 'Mart 2025', date_sort: '2025-03-01', title: 'İhale yapıldı', detail: '', source_id: 's1', origin: 'AI' }, { id: 'ev2', date_text: 'Kasım 2025', date_sort: '2025-11-01', title: 'İlk süre uzatımı', detail: '', source_id: 's2', origin: 'AI' }],
    notes: r.own || busy ? [] : [{ id: 'nt1', kind: 'OPEN_QUESTION', body: 'Yüklenici gecikmeyle ilgili ne diyor?', source_ids: [], origin: 'AI', created_at: iso(28) }], documents: r.sources ? [{ id: 'd1', name: 'ihale-ilani.pdf', mime: 'application/pdf', size: 284_000, flags: [], status: 'ANALYZED', analysis: { summary: 'İhale ilanı.' } }] : [],
    contents: CONTENTS.filter((c) => c.researchId === id).map((c) => ({ id: c.id, type: c.type, label: c.label, state: c.state, title: c.title, revision: c.revision, news_id: null, project_id: c.projectId })),
    estimate: { totalUsd: 3.2, steps: [{ name: 'Kaynak arama', usd: 2 }, { name: 'Analiz', usd: 1.2 }] }, cost: { usd: r.usd, calls: 3 }, runs: r.own ? 0 : 1,
    history: r.own || busy ? [] : [{ action: 'claim.review', created_at: iso(20), resource_id: 'cl1', detail: { from: 'UNVERIFIED', to: 'VERIFIED', note: 'İhale ilanı ve tutanak aynı tarihi veriyor.' } }],
  }
}
const STATUS = {
  flags: { MERCEK_ENABLED: true, MERCEK_AI_ENABLED: true, MERCEK_AUTO_RESEARCH_ENABLED: false, MERCEK_TTS_ENABLED: true, MERCEK_PUBLISH_ENABLED: true }, ready: true, block: null, blockText: null, activated: true, emergencyStop: false,
  limits: { dailyUsd: 25, monthlyUsd: 200, perResearchUsd: 10 }, spent: { dayUsd: 1.04, monthUsd: 9.7 }, key: { label: 'Fikstür', hint: '…0000', allowanceUsd: 100, spentUsd: 9.7, remainingUsd: 90.3, periodStart: iso(500), resetDay: 1, syncedAt: iso(3) },
  names: { profiles: { arastirmaci: 'Araştırmacı gazeteci', 'siyasi-analist': 'Siyasi analist', 'kamu-harcamalari': 'Kamu harcamaları araştırmacısı', hukuk: 'Hukuk araştırmacısı', ekonomi: 'Ekonomi araştırmacısı', 'yerel-yonetim': 'Yerel yönetim araştırmacısı', medya: 'Medya araştırmacısı', yorumcu: 'Eleştirel yorumcu', dogrulama: 'Doğrulama editörü' }, voices: { 'arastirmaci-erkek': 'Araştırmacı erkek', 'arastirmaci-kadin': 'Araştırmacı kadın', 'sakin-analist': 'Sakin analist', 'elestirel-yorumcu': 'Eleştirel yorumcu', belgesel: 'Belgesel anlatıcısı', 'duygulu-erkek': 'Duygulu anlatım, erkek', 'duygulu-kadin': 'Duygulu anlatım, kadın' } },
  can: { research: true, approve: true, configure: true },
}
const M = '/api/admin/mercek'
const one = (v: unknown) => (v ? { json: v } : { status: 404, json: { ok: false, error: 'Kayıt bulunamadı', code: 'NOT_FOUND' } })
const last = (p: string, i: number) => decodeURIComponent(p.split('/')[i] ?? '')

/** Stüdyo içi MERCEK sekmesi: dosya açılır, senaryo birkaç saniyede «yazılır». Hiçbir model çağrılmaz. */
let fresh: { title: string; own: boolean; plan: boolean; researched: boolean; until: number; kind: string; made: boolean } | null = null
function freshDetail() {
  const base = detail(R1)!
  const f = fresh!
  const busy = Date.now() < f.until
  const written = f.made && !busy
  return { ...base, claims: [], research: { ...base.research, id: 'r_yeni', title: f.title, own: f.own, state: f.own || !f.researched || busy ? 'DRAFT' : 'RESEARCH_COMPLETE', busy, job: f.kind ? { kind: f.kind, at: T0, done: !busy, error: null } : null, stepText: null, plan: f.plan && !(busy && f.kind === 'PLAN') ? detail(R2)!.research.plan : null },
    contents: written ? base.contents.filter((c) => c.type === 'YOUTUBE') : [] }
}
let plain: EditProject | null = null
const plainProject = () => (plain ??= (() => { const { mercek: _m, ...p } = getProject(); return { ...p, id: 'e_siradan1', title: 'Sıradan video projesi', assets: p.assets.filter((a) => a.id !== 'a_bos'), clips: p.clips.filter((c) => c.assetId !== 'a_bos').map(({ slot: _s, ...c }) => c) } as EditProject })())

/** Dikey, dolu proje: üç fotoğraf, bir video, başlık, altyazı, ses ve müzik (`e_dolu916`). Medya /public içindedir. */
/** Yenilemeden sonra da okunur: «kapat, yeniden aç» denemesi için */
const FULL_KEY = 'uios:e_dolu916'
const savedFull = (): EditProject | null => { try { return JSON.parse(sessionStorage.getItem(FULL_KEY) ?? 'null') } catch { return null } }
let full: EditProject | null = null
const fullProject = () => (full ??= savedFull() ?? (() => {
  const base = getProject()
  const k = base.clips.find((c) => c.assetId !== 'a_bos')!
  const t = base.texts[0]!
  const pic = (id: string, name: string, file: string): EditAsset => ({ id, kind: 'image', source: 'upload', url: `/reels/kartlar/${file}.jpg`, name, durationMs: null, addedAt: T0 } as EditAsset)
  const ids = ['f_cadde', 'f_mahalle', 'f_yol', 'f_cadde']
  const { mercek: _m, ...rest } = base
  return {
    ...rest, id: 'e_dolu916', title: 'Yağmurda trafik: üç görüntü', aspect: '9:16',
    assets: [pic('f_cadde', 'cadde.jpg', 'egitim'), pic('f_mahalle', 'mahalle.jpg', 'dunya'), pic('f_yol', 'yol.jpg', 'asayis'), { ...base.assets.find((a) => a.id === 'a_ses')!, url: silence(14_000), durationMs: 14_000 }],
    clips: ids.map((assetId, i) => { const { slot: _s, ...c } = k; return { ...c, id: `d${String(i).padStart(9, '0')}`, assetId, inMs: 0, outMs: 3500, fit: 'cover' } }),
    texts: [
      { ...t, id: 'b000000001', text: 'Sağanak trafiği yavaşlattı', style: 'baslik', startMs: 0, endMs: 3400, x: 0.5, y: 0.2, size: 84 },
      ...['Kent merkezinde sabah yağmur başladı.', 'Sürücüler hızını düşürdü.', 'Yaya geçitlerinde sıra oluştu.', 'Yağışın akşam dinmesi bekleniyor.'].map((text, i) => ({ ...t, id: `y${String(i).padStart(9, '0')}`, text, style: 'altyazi', startMs: i * 3500 + 50, endMs: i * 3500 + 3400, x: 0.5, y: 0.74, size: 60 })),
    ] as EditProject['texts'],
    audio: [
      { id: 'v000000002', kind: 'voice', assetId: 'a_ses', music: null, text: 'Seslendirme', startMs: 0, endMs: null, volume: 1, fade: false },
      { id: 'm000000002', kind: 'music', assetId: null, music: 'sakin', text: null, startMs: 0, endMs: null, volume: 0.2, fade: true },
    ] as EditProject['audio'],
  } as EditProject
})())

/** Uzun video dayanıklılığı: 98 görüntü yeri, her cümle altyazı; `e_stres20dk` ve `e_stres30dk`. */
const stress: Record<string, EditProject> = {}
function stressProject(minutes: number): EditProject {
  return (stress[minutes] ??= (() => {
    const base = getProject()
    const total = minutes * 60_000
    const n = 98
    const step = Math.round(total / n)
    const clips = Array.from({ length: n }, (_, i) => {
      const c = base.clips[i % base.clips.length]!
      return { ...c, id: `s${String(i).padStart(9, '0')}`, assetId: i % 4 ? c.assetId : 'a_bariyer', inMs: 0, outMs: step + (i ? 40 : 0), slot: { ...c.slot!, key: `st${String(i).padStart(4, '0')}`, part: `Bölüm ${Math.floor(i / 10) + 1}` } }
    })
    const lines = minutes * 20
    const texts = Array.from({ length: lines }, (_, i) => ({ ...base.texts[i % base.texts.length]!, id: `x${String(i).padStart(9, '0')}`, startMs: Math.round((i * total) / lines), endMs: Math.round(((i + 1) * total) / lines) - 20 }))
    return { ...base, id: `e_stres${minutes}dk`, title: `Dayanıklılık: ${minutes} dakika, ${n} görüntü`, clips, texts, audio: [] } as EditProject
  })())
}

export const MERCEK_FIXTURE_ROUTES: FixtureRoute[] = [
  { method: 'GET', path: '/api/admin/video/projects/e_dolu916', respond: () => ({ json: { ok: true, project: fullProject() } }) },
  { method: 'PATCH', path: '/api/admin/video/projects/e_dolu916', respond: ({ body }) => { full = { ...fullProject(), ...(body as Partial<EditProject>), id: 'e_dolu916' } as EditProject; try { sessionStorage.setItem(FULL_KEY, JSON.stringify(full)) } catch { /* depo kapalı */ } return { json: { ok: true, project: full } } } },
  { method: 'GET', path: /^\/api\/admin\/video\/projects\/e_stres(20|30)dk$/, respond: ({ pathname }) => ({ json: { ok: true, project: stressProject(pathname.includes('30') ? 30 : 20) } }) },
  { method: 'PATCH', path: /^\/api\/admin\/video\/projects\/e_stres(20|30)dk$/, respond: ({ pathname, body }) => { const m = pathname.includes('30') ? 30 : 20; const { title, caption, aspect, clips, texts, audio, closing } = { ...stressProject(m), ...(body as Partial<EditProject>) }; stress[m] = { ...stressProject(m), title, caption, aspect, clips, texts, audio, closing }; return { json: { ok: true, project: stress[m] } } } },
  { method: 'POST', path: `${M}/research`, respond: ({ body }) => { const b = body as { question: string; startKind: string }; fresh = { title: b.question, own: b.startKind === 'OWN', plan: false, researched: false, until: 0, kind: '', made: false }; return { json: { id: 'r_yeni' } } } },
  { method: 'GET', path: `${M}/research/r_yeni`, respond: () => one(fresh && freshDetail()) },
  { method: 'POST', path: `${M}/research/r_yeni/plan`, respond: () => { Object.assign(fresh!, { plan: true, kind: 'PLAN', until: Date.now() + 2500 }); return { json: { ok: true } } } },
  { method: 'POST', path: `${M}/research/r_yeni/start`, respond: () => { Object.assign(fresh!, { researched: true, kind: 'RESEARCH', until: Date.now() + 2500 }); return { json: { ok: true } } } },
  { method: 'POST', path: `${M}/research/r_yeni/contents`, respond: () => { Object.assign(fresh!, { made: true, kind: 'CONTENT', until: Date.now() + 3500 }); return { json: { ok: true } } } },
  { method: 'POST', path: '/api/admin/video/projects/e_siradan1/draw', respond: ({ body }) => { const p = plainProject(); plain = { ...p, assets: [...p.assets, { id: `a_cizim${p.assets.length}`, kind: 'image', source: 'upload', url: `${svg('#4a5568', '#2d3748', 'fikstür çizimi')}#${p.assets.length}`, name: `Temsilî: ${(body as { prompt: string }).prompt}`, durationMs: null, addedAt: T0 } as EditAsset] }; return { json: { ok: true, project: plain } } } },
  { method: 'PATCH', path: '/api/admin/video/projects/e_siradan1', respond: ({ body }) => { const { title, caption, aspect, clips, texts, audio, closing } = { ...plainProject(), ...(body as Partial<EditProject>) }; plain = { ...plainProject(), title, caption, aspect, clips, texts, audio, closing }; return { json: { ok: true, project: plain } } } },
  { method: 'GET', path: `${M}/status`, respond: () => ({ json: STATUS }) },
  { method: 'GET', path: `${M}/research`, respond: ({ search }) => ({ json: { items: RESEARCH.filter((r) => (!search.get('state') || r.state === search.get('state')) && r.title.toLocaleLowerCase('tr').includes((search.get('q') ?? '').toLocaleLowerCase('tr'))) } }) },
  { method: 'GET', path: /^\/api\/admin\/mercek\/research\/[^/]+$/, respond: ({ pathname }) => one(detail(last(pathname, 5))) },
  { method: 'GET', path: /^\/api\/admin\/mercek\/research\/[^/]+\/content-estimate$/, respond: ({ search }) => ({ json: { usd: search.get('seconds') ? 0.35 + Number(search.get('seconds')) / 900 : 0.28, textUsd: 0.3, files: 1, leftUsd: 7.5, model: 'Claude Sonnet 5.6' } }) },
  { method: 'GET', path: `${M}/contents`, respond: ({ search }) => ({ json: { items: CONTENTS.filter((c) => !search.get('group') || (search.get('group') === 'VIDEO') === (c.group === 'VIDEO')) } }) },
  { method: 'GET', path: /^\/api\/admin\/mercek\/contents\/[^/]+\/revisions\/\d+$/, respond: ({ pathname }) => { const c = content(last(pathname, 5)); const n = Number(last(pathname, 7)); return one(c && { revision: n, title: c.content.title, spot: '', ai: n === 1, at: iso(6), body: n === c.content.revision ? c.content.body : c.content.body.split('\n\n').slice(0, -1).map((t, i) => (i ? t : `${t} (ilk yazım)`)).join('\n\n') }) } },
  { method: 'GET', path: /^\/api\/admin\/mercek\/contents\/[^/]+$/, respond: ({ pathname }) => one(content(last(pathname, 5))) },
  { method: 'GET', path: /^\/api\/admin\/mercek\/contents\/[^/]+\/voice-estimate$/, respond: () => ({ json: { text: TEXTS.join(' '), chars: TEXTS.join(' ').length, seconds: 62, freeLeft: 812_000, overFree: false, cost: 'Ücretsiz kotadan', voice: { name: 'Araştırmacı erkek' } } }) },
  // Hazır fikstür projesini açar; yeni kayıt oluşturmaz.
  { method: 'POST', path: /^\/api\/admin\/mercek\/contents\/[^/]+\/media-studio$/, respond: () => ({ json: { projectId: PID } }) },
  // Görsel hazırlama akışı: sabit yanıt; hiçbir model çağrılmaz, çizilen kutuda «fikstür» yazar.
  { method: 'GET', path: /^\/api\/admin\/mercek\/contents\/[^/]+\/visuals$/, respond: () => ({ json: { usd: 0.21, model: 'Claude Sonnet 5.6', photos: true } }) },
  { method: 'POST', path: /^\/api\/admin\/mercek\/contents\/[^/]+\/visuals\/plan$/, respond: ({ body }) => ({ json: { items: (body as { keys: string[] }).keys.map((key) => { const kind = getProject().clips.find((c) => c.slot?.key === key)?.slot?.kind; return kind === 'VIDEO' || kind === 'PHOTO' ? { key, spec: { type: 'WORDS', lines: ['Köprü neden kapalı?'] }, reason: '' } : { key, spec: { type: 'PHOTO', prompt: 'fixture' }, reason: '' } }) } }) },
  { method: 'POST', path: /^\/api\/admin\/mercek\/contents\/[^/]+\/visuals\/draw$/, respond: () => { const p = getProject(); const id = `a_hazir${p.assets.length}`; const url = `${svg('#4a5568', '#2d3748', 'fikstür')}#/hazir-0123456789abcdef.png`; project = { ...p, assets: [...p.assets, { id, kind: 'image', source: 'upload', url, name: 'Temsilî: fikstür', durationMs: null, posterUrl: url, addedAt: T0 } as EditAsset] }; return { json: { project, assetId: id } } } },
  { method: 'POST', path: /^\/api\/admin\/mercek\/contents\/[^/]+\/visuals\/find$/, respond: () => { const p = getProject(); const id = `a_foto${p.assets.length}`; const url = `${svg('#2d3748', '#1a202c', 'fikstür')}#/foto-0123456789abcdef.png`; project = { ...p, assets: [...p.assets, { id, kind: 'image', source: 'upload', url, name: 'Fotoğraf: fikstür', durationMs: null, posterUrl: url, addedAt: T0 } as EditAsset] }; return { json: { project, assetId: id, missing: [] } } } },
  { method: 'GET', path: `${M}/documents`, respond: () => ({ json: { items: [{ id: 'd1', name: 'ihale-ilani.pdf', mime: 'application/pdf', size: 284_000, flags: [], status: 'ANALYZED', analysis: null, research_id: R1, title: RESEARCH[0]!.title, verification: 'QUOTE_OK', source_id: 's1', created_at: iso(20) }] } }) },
  { method: 'GET', path: `${M}/review`, respond: () => ({ json: { contents: [CONTENTS[1]], claims: [{ id: 'cl3', text: 'Gecikmenin nedeni boru tedariki.', status: 'UNVERIFIED', kind: 'FACT', note: '', sources: 0, research_id: R2, title: RESEARCH[1]!.title }] } }) },
  { method: 'GET', path: `/api/admin/video/projects/${PID}`, respond: () => ({ json: { ok: true, project: getProject() } }) },
  // Aynı klipler, MERCEK bağı olmadan: sıradan Kurgu projesi
  { method: 'GET', path: '/api/admin/video/projects/e_siradan1', respond: () => ({ json: { ok: true, project: plainProject() } }) },
  { method: 'PATCH', path: `/api/admin/video/projects/${PID}`, respond: ({ body }) => { const { title, caption, aspect, clips, texts, audio, closing } = { ...getProject(), ...(body as Partial<EditProject>) }; project = { ...getProject(), title, caption, aspect, clips, texts, audio, closing, updatedAt: Date.now() }; return { json: { ok: true, project } } } },
  ...(['POST', 'PATCH', 'PUT', 'DELETE'] as const).map((method): FixtureRoute => ({ method, path: /^\/api\/admin\/mercek\//, respond: () => BLOCKED })),
]
