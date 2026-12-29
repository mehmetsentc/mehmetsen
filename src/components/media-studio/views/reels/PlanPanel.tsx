'use client'

/**
 * KURGULANMIŞ PLAN — üretimden önce okunan sahne sırası (Master Talimat s.8 ve s.17).
 * Hiçbir istek göndermez: seçimlerin ne üreteceğini yazar, düzenlenecek ayara götürür.
 */
import type { LucideIcon } from 'lucide-react'
import { Flag, ListOrdered, Newspaper, PlaySquare, Sparkles } from 'lucide-react'
import { Button } from '../../ui'
import { KindThumb, type KindColor } from '../../ui/kind'
import type { ReelsCtl } from './types'

function PlanRow({ src, icon, color, badge, title, text, children }: { src?: string | null; icon: LucideIcon; color: KindColor; badge: string; title: string; text: string; children?: React.ReactNode }) {
  return (
    <li className="st-inset flex gap-3 p-2.5">
      <KindThumb src={src} label={badge} icon={icon} color={color} compact className="h-[72px] w-[104px] shrink-0 rounded-md" />
      <div className="min-w-0 flex-1">
        <p className="st-h3">{title}</p>
        <p className="st-meta mt-0.5 line-clamp-3">{text}</p>
        {children ? <div className="mt-1 flex flex-wrap gap-1">{children}</div> : null}
      </div>
    </li>
  )
}

export function PlanPanel({ c, onEdit }: { c: ReelsCtl; onEdit: () => void }) {
  const digest = c.mode === 'digest'
  const secs = c.script.trim() ? Math.round(c.script.trim().length / 14) : null
  const edit = <Button size="sm" variant="ghost" onClick={onEdit}>Değiştir</Button>
  return (
    <div className="st-scroll min-h-0 flex-1 overflow-y-auto p-4">
      <ol className="space-y-2" aria-label={digest ? 'Bülten akışı' : 'Kurgulanmış plan'}>
        {digest ? (
          <>
            <PlanRow icon={PlaySquare} color="slate" badge="Giriş" title={`Giriş: ${c.dTitle || 'başlık yazılmadı'}`} text="Haberlerin sıralandığı liste kartı">{edit}</PlanRow>
            {c.selected.map((n, i) => (
              <PlanRow key={n.newsId} src={n.imageUrl} icon={Newspaper} color="blue" badge={`Haber ${i + 1}`} title={`Haber ${i + 1}: ${n.title}`} text={n.mediaOk ? 'Haberin görseliyle, yaklaşık 30–40 saniye' : 'Görselin hakkı onaylı değil; marka arka planı kullanılır'}>
                <Button size="sm" variant="ghost" onClick={() => c.toggleDigest(n)}>Çıkar</Button>
              </PlanRow>
            ))}
            <PlanRow icon={Flag} color="slate" badge="Kapanış" title="Kapanış" text={c.text.outro[c.dOutro]?.[0] ?? c.dOutro}>{edit}</PlanRow>
          </>
        ) : (
          <>
            <PlanRow src={c.mode === 'upload' ? c.ownVideo?.poster : c.picked?.imageUrl} icon={PlaySquare} color="blue" badge="Açılış" title={`Açılış: ${c.text.intro[c.intro]?.[0] ?? c.intro}`} text={c.picked?.title ?? ''}>{edit}</PlanRow>
            <PlanRow icon={ListOrdered} color="purple" badge="Ana bilgi" title={secs ? `Ana bilgi, yaklaşık ${secs} sn` : 'Ana bilgi'} text={c.script.trim() || (c.voiced ? 'Metin henüz yazılmadı. Boş bırakılırsa üretim sırasında AI editör haberden yazar.' : 'Ekran metni üretim sırasında haberden hazırlanır.')}>
              <Button size="sm" variant="ghost" icon={Sparkles} busy={c.busy === 'plan'} disabled={!!c.busy} onClick={c.plan}>{c.script.trim() ? 'AI yeniden yazsın' : 'AI metin önersin'}</Button>
              {edit}
            </PlanRow>
            <PlanRow icon={Flag} color="green" badge="Kapanış" title="Kapanış" text={c.text.outro[c.outro]?.[0] ?? c.outro}>{edit}</PlanRow>
          </>
        )}
      </ol>
      <p className="mt-4 text-[13px] font-semibold text-[rgb(var(--color-body))]">AI önerisi → editör kararı → üretim</p>
    </div>
  )
}
