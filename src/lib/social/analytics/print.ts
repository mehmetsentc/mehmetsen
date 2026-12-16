/**
 * Raporun yazdırılabilir (PDF) hali — saf metin üretir, tarayıcıda da güvenli.
 * Sayı kuralı ekranla aynı: okunmamış ya da izni olmayan sayı «—» / «izin yok» olur, 0 yazılmaz.
 */
import type { AccountLine, MetricSums, SocialReport } from './report'

const nf = new Intl.NumberFormat('tr-TR')
const n1 = new Intl.NumberFormat('tr-TR', { maximumFractionDigits: 1 })
const show = (v: number | null | undefined) => (typeof v === 'number' ? nf.format(v) : '—')
const full = new Intl.DateTimeFormat('tr-TR', { timeZone: 'Europe/Istanbul', day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' })
const dayFmt = new Intl.DateTimeFormat('tr-TR', { timeZone: 'Europe/Istanbul', day: 'numeric', month: 'long', year: 'numeric' })
const shortDay = new Intl.DateTimeFormat('tr-TR', { timeZone: 'Europe/Istanbul', day: 'numeric', month: 'long', weekday: 'short' })

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)

const CSS = `
@page{size:A4;margin:14mm 12mm 16mm}
*{box-sizing:border-box}
body{margin:0;font:10px/1.45 Inter,"Helvetica Neue",Arial,sans-serif;color:#111827;-webkit-print-color-adjust:exact;print-color-adjust:exact}
header{border-bottom:3px solid #e30613;padding-bottom:8px;margin-bottom:12px}
.brand{color:#e30613;font-size:13px;font-weight:800}
h1{font-size:20px;margin:2px 0}
h2{font-size:13px;margin:18px 0 6px;break-after:avoid}
p{margin:0 0 6px}.m{color:#4b5563}
.k{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}
.k div{border:1px solid #d1d5db;border-radius:6px;padding:8px 10px}
.k b{display:block;font-size:17px}
table{width:100%;border-collapse:collapse}
thead{display:table-header-group}
tr{break-inside:avoid}
th{font-size:9px;color:#4b5563;border-bottom:1.5px solid #111827;text-align:left;padding:4px 5px;vertical-align:bottom}
td{border-bottom:1px solid #e5e7eb;padding:4px 5px;vertical-align:top}
.n{text-align:right;white-space:nowrap;font-variant-numeric:tabular-nums}
a{color:#1d4ed8}`

const KEYS = ['likes', 'comments', 'views', 'shares', 'saves'] as const

function platformLines(rows: readonly AccountLine[]) {
  const map = new Map<string, { accounts: number; published: number; trackable: number; measured: number; sums: MetricSums }>()
  for (const r of rows) {
    const l = map.get(r.account.platform) ?? { accounts: 0, published: 0, trackable: 0, measured: 0, sums: { views: null, likes: null, comments: null, shares: null, saves: null } }
    l.accounts++
    l.published += r.published
    l.trackable += r.trackable
    l.measured += r.measured
    for (const k of KEYS) if (r.sums[k] !== null) l.sums[k] = (l.sums[k] ?? 0) + r.sums[k]!
    map.set(r.account.platform, l)
  }
  return [...map].sort((a, b) => b[1].published - a[1].published)
}

export function reportHtml(
  data: SocialReport,
  o: { title: string; rows: readonly AccountLine[]; scope: string; platformLabel: (p: string) => string; formatLabel: (f: string) => string },
): string {
  const t = data.total
  const pl = (p: string) => esc(o.platformLabel(p))
  const td = (v: string) => `<td class="n">${v}</td>`
  const table = (head: string[], left: number, body: string[]) =>
    `<table><thead><tr>${head.map((h, i) => `<th${i >= left ? ' class="n"' : ''}>${h}</th>`).join('')}</tr></thead><tbody>${body.map((b) => `<tr>${b}</tr>`).join('')}</tbody></table>`
  const views = (r: AccountLine) => (r.sums.views === null && r.account.insightsMissing ? 'izin yok' : show(r.sums.views))
  const kpi = (label: string, value: string) => `<div>${label}<b>${value}</b></div>`

  return `<!doctype html><html lang="tr"><head><meta charset="utf-8"><title>${esc(o.title)}</title><style>${CSS}</style></head><body>
<header><div class="brand">NaHaber</div><h1>Sosyal Medya Analiz Raporu</h1>
<div class="m">${dayFmt.format(data.since)} – ${dayFmt.format(data.generatedAt)} (son ${data.days} gün) · ${esc(o.scope)} · Hazırlanma: ${full.format(data.generatedAt)}</div></header>
<div class="k">${[
    kpi('Paylaşım', show(t.published)),
    kpi('Beğeni', show(t.sums.likes)),
    kpi('Yorum', show(t.sums.comments)),
    kpi('Görüntülenme (izni olan hesaplar)', show(t.sums.views)),
    kpi('Gönderi başına beğeni', t.avgLikes === null ? '—' : n1.format(t.avgLikes)),
    kpi('Sayısı okunan gönderi', `${show(t.measured)} / ${show(t.trackable)}`),
  ].join('')}</div>
<p class="m" style="margin-top:8px">«—» sayının okunmadığını, «izin yok» hesapta görüntülenme izninin verilmediğini gösterir; ikisi de sıfır demek değildir. Toplamlar yalnız okunan gönderileri kapsar. Hikâyeler yalnız paylaşım sayısına girer.${o.rows.some((r) => !r.account.active) ? ' «Bağlantısı kaldırılmış hesap» satırı, dönem içinde paylaşım yapılmış ama artık bağlı olmayan hesabı gösterir.' : ''}${data.lastReadAt ? ` Platformdan son okuma: ${full.format(data.lastReadAt)}.` : ''}${data.capped ? ' Dönemde çok fazla kayıt var; yalnız en yeni kayıtlar kapsandı.' : ''}</p>
<h2>Platformlara göre</h2>
${table(['Platform', 'Hesap', 'Paylaşım', 'Beğeni', 'Yorum', 'Görüntülenme', 'Okunan'], 1, platformLines(o.rows).map(([p, l]) => `<td>${pl(p)}</td>${[show(l.accounts), show(l.published), show(l.sums.likes), show(l.sums.comments), show(l.sums.views), `${show(l.measured)} / ${show(l.trackable)}`].map(td).join('')}`))}
<h2>Hesaplar (${o.rows.length})</h2>
${table(['Hesap', 'Platform', 'Şehir', 'Paylaşım', 'Beğeni', 'Yorum', 'Görüntülenme', 'Gönderi başına beğeni', 'Okunan'], 3, o.rows.map((r) => `<td><b>${esc(r.account.name)}</b></td><td>${pl(r.account.platform)}</td><td>${esc(r.account.cityName ?? '—')}</td>${[show(r.published), show(r.sums.likes), show(r.sums.comments), views(r), r.avgLikes === null ? '—' : n1.format(r.avgLikes), `${show(r.measured)} / ${show(r.trackable)}`].map(td).join('')}`))}
${data.idle.length ? `<p style="margin-top:8px"><b>Bu dönemde paylaşım yapılmayan bağlı hesaplar (${data.idle.length}):</b> ${data.idle.map((a) => `${esc(a.name)} (${pl(a.platform)})`).join(', ')}</p>` : ''}
${data.top.length ? `<h2>En çok etkileşim alan gönderiler (beğeni + yorum)</h2>${table(['Haber', 'Hesap', 'Tarih', 'Beğeni', 'Yorum', 'Görüntülenme'], 3, data.top.map((p) => {
    const title = esc(p.title ?? 'Başlık okunamadı')
    return `<td>${p.permalink && /^https:\/\//.test(p.permalink) ? `<a href="${esc(p.permalink)}">${title}</a>` : title}</td><td>${esc(p.accountName)}<br><span class="m">${pl(p.platform)} ${esc(o.formatLabel(p.format))}</span></td><td style="white-space:nowrap">${shortDay.format(p.publishedAt)}</td>${[show(p.metrics.likes), show(p.metrics.comments), show(p.metrics.views)].map(td).join('')}`
  }))}` : ''}
<h2>Paylaşım gününe göre</h2>
${table(['Gün', 'Paylaşım', 'Beğeni', 'Yorum', 'Görüntülenme', 'Okunan'], 1, data.daily.map((d) => `<td>${shortDay.format(new Date(`${d.day}T12:00:00+03:00`))}</td>${[show(d.published), show(d.sums.likes), show(d.sums.comments), show(d.sums.views), `${show(d.measured)} / ${show(d.trackable)}`].map(td).join('')}`))}
</body></html>`
}
