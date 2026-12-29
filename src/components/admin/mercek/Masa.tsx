'use client'

/** Dosya masası: özet · kanıt ve bulgular · sıradaki gerekenler (Master Talimat s.58). Metin onayı açık kontrolü gizlemez. */
import { ArrowRight } from 'lucide-react'
import { Button, Note } from '@/components/media-studio/ui'
import { Column, Columns, Fact, ReasonButton } from '@/components/media-studio/ui/Columns'
import { CONTENT_TYPES, OUTPUT_LABEL, STATE_LABEL, type Output } from '@/lib/mercek/config'
import { claimCode, openChecks, sourceCode } from '@/lib/mercek/evidence'
import type { Ctx, Go } from './Arastirma'
import { ClaimPill, SourcePill } from './ortak'

const KIND = { CONTRADICTION: 'Çelişki', CLAIM: 'Karar bekleyen iddia', OPEN_QUESTION: 'Cevapsız soru' } as const
export function Desk({ ctx, go, ready, opening }: { ctx: Ctx; go: Go; ready: boolean; opening: boolean }) {
  const { d, locked } = ctx
  const r = d.research
  const live = d.contents.filter((x) => !['REJECTED', 'ARCHIVED'].includes(x.state))
  const target = live.find((x) => CONTENT_TYPES[x.type].group === 'VIDEO')
  const projects = d.contents.filter((x) => x.project_id).length
  const checks = openChecks(d.claims, d.notes)
  const conflicts = checks.filter((x) => x.kind === 'CONTRADICTION').length
  const input = r.input as { output?: Output; from?: string; to?: string }
  const verified = d.claims.filter((c) => c.status === 'VERIFIED').length
  const approved = live.filter((x) => ['APPROVED', 'PUBLISHED'].includes(x.state)).length
  const shown = d.claims.slice(0, 8)
  return (
    <Columns>
      <Column title="Dosya özeti">
        <Fact label="Kaynak">{d.sources.length} kayıt</Fact>
        <Fact label="Bulgu">{d.claims.length ? `${d.claims.length} kayıt, ${verified} doğrulanmış` : 'Kayıt yok'}</Fact>
        <Fact label="Açık çelişki" tone={conflicts ? 'warn' : undefined}>{conflicts ? `${conflicts} kontrol` : 'Kayıt yok'}</Fact>
        <Fact label="Senaryo ve yazı">{live.length ? `${live.length} metin, ${approved} onaylı` : 'Henüz yok'}</Fact>
        <Fact label="Medya projesi">{projects ? `${projects} bağlantı` : 'Bağlı değil'}</Fact>
        {input.output && OUTPUT_LABEL[input.output] ? <Fact label="Hedef çıktı">{OUTPUT_LABEL[input.output]}</Fact> : null}
        {input.from || input.to ? <Fact label="Dönem">{input.from || 'Başlangıç yok'} – {input.to || 'bugün'}</Fact> : null}
        {r.summary ? <details><summary className="cursor-pointer text-[14px] font-semibold text-[rgb(var(--color-text))]">Araştırma özeti</summary><p className="st-text mt-2 whitespace-pre-line">{r.summary}</p></details> : null}
      </Column>

      <Column title="Kanıt ve bulgular">
        {shown.length ? <ul className="space-y-2">{shown.map((c) => <li key={c.id}><button type="button" onClick={() => go('bulgular')} className="st-row !items-start"><span className="min-w-0 flex-1"><span className="block font-semibold text-[rgb(var(--color-text))]">{claimCode(d.claims, c.id)} • {c.text}</span><span className="st-meta mt-0.5 block">{c.source_ids.length ? c.source_ids.map((i) => sourceCode(d.sources, i)).join(' / ') : 'Kaynak bağlı değil'}{c.main ? ' • ana iddia' : ''}</span></span><ClaimPill status={c.status} /></button></li>)}</ul>
          : d.sources.length ? <><p className="st-meta">{r.own ? 'Bu dosyada ayrı iddia kaydı yok. Metin aşağıdaki malzemeden yazılır; olguları yayın kontrolünde siz karşılaştırırsınız.' : 'Henüz bulgu yok. Araştırma bitince burada sıralanır.'}</p><ul className="space-y-2">{d.sources.slice(0, 6).map((s) => <li key={s.id}><button type="button" onClick={() => go('kaynaklar', { kaynak: s.id })} className="st-row"><span className="min-w-0 flex-1 truncate font-semibold text-[rgb(var(--color-text))]">{sourceCode(d.sources, s.id)} • {s.name}</span><SourcePill verification={s.verification} /></button></li>)}</ul></>
            : <p className="st-meta py-4">Dosyada henüz kaynak ve bulgu yok.</p>}
        <button type="button" onClick={() => go(d.claims.length ? 'bulgular' : 'kaynaklar')} className="st-link mt-1 inline-flex items-center gap-1 self-start">{d.claims.length > shown.length ? `Bütün ${d.claims.length} bulguyu aç` : 'Kaynak ve iddia tablosunu aç'}<ArrowRight className="h-4 w-4" aria-hidden /></button>
      </Column>

      <Column title="Sonraki gerekenler">
        {checks.length ? <Note tone="warn"><p className="font-semibold">{checks.length} açık kontrol</p><ul className="mt-1 space-y-1">{checks.slice(0, 3).map((x) => <li key={x.id} className="line-clamp-3"><span className="font-semibold">{KIND[x.kind]}:</span> {x.text}</li>)}</ul>{approved ? <p className="mt-2">Onaylı metin bu kontrolleri kapatmaz.</p> : null}</Note> : <p className="st-text">{r.busy ? 'Bu dosyada iş sürüyor.' : d.claims.length ? 'Açık kontrol yok.' : ready ? 'Malzeme hazır.' : r.own ? 'Metninizi, belgelerinizi ya da bağlantılarınızı ekleyin.' : 'Planı görüp tutarı onaylayın; araştırma ondan sonra başlar.'}</p>}
        <Button onClick={() => go('bulgular')}>Kontrol kuyruğu</Button>
        {live[0] ? <Button onClick={() => go('yaz', { icerik: (target ?? live[0]!).id })}>{target ? 'Senaryoyu incele' : 'Yazıyı incele'}</Button> : null}
        {target ? <><ReasonButton variant="primary" busy={opening} reason={locked && !target.project_id ? 'Dosya değiştirilemez; bağlı proje yok.' : null} onClick={() => void ctx.studio(target.id)}>Stüdyoya devam</ReasonButton><p className="st-meta">Senaryo: {STATE_LABEL[target.state]}, v{target.revision}. Stüdyoyu açmak yayın onayı değildir.</p></>
          : r.busy || locked ? null
            : live.length ? null
              : ready ? <Button variant="primary" onClick={() => go('yaz')}>Senaryo yazdır</Button>
                : <Button variant="primary" onClick={() => go(r.own ? 'kaynaklar' : 'plan')}>{r.own ? 'Kaynak ekle' : 'Araştırma planını aç'}</Button>}
      </Column>
    </Columns>
  )
}
