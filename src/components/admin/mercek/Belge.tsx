'use client'

import { useState } from 'react'
import { Badge, Btn, Confirm, Modal, useAction } from '@/components/admin/apiMerkezi/ui'
import { blobUrl, saveAs, type Doc } from './client'

export function DocView({ doc, onClose }: { doc: Doc; onClose: () => void }) {
  const [warn, setWarn] = useState(false)
  const { busy, act } = useAction()
  const a = doc.analysis
  const risky = doc.flags.includes('ACTIVE_CONTENT')
  const download = async () => saveAs(await blobUrl(`documents/${doc.id}/file`), doc.name)
  if (warn) return <Confirm title="Etkin içerikli belge" action="Yine de indir" text="Bu PDF açıldığında kod çalıştırabilecek ya da dışarı bağlanabilecek öğeler taşıyor. MERCEK içinde çalıştırılmaz; bilgisayarınızda açarsanız risk size aittir." run={download} onClose={() => setWarn(false)} />
  return (
    <Modal title={doc.name} wide onClose={onClose}>
      {risky ? <p role="alert" className="rounded-lg bg-amber-500/10 p-3 text-sm text-amber-800 dark:text-amber-200">Bu belge etkin içerik taşıyor. İnceleme güvenlidir; indirmeden önce uyarı gösterilir.</p> : null}
      {!a ? <p className="text-sm">Bu belge için ayrı inceleme yok. Araştırmada inceleme sırasında, kendi araştırmanızda ise yazdırırken okunur.</p> : a.error ? <p role="alert" className="text-sm text-red-600">İncelenemedi: {a.error}</p> : (
        <div className="space-y-4 text-sm">
          <p className="text-[rgb(var(--color-muted))]">{[a.documentType, a.issuer, a.dateText].filter(Boolean).join(' · ')}</p>
          <p>{a.summary}</p>
          <div><h3 className="mb-1 font-semibold">Bulgular</h3><ul className="space-y-3">{a.facts?.map((f, i) => <li key={i}><p>{f.text} <span className="text-xs text-[rgb(var(--color-muted))]">({f.location}{f.checked === true ? '; metinde bulundu' : f.checked === false ? '; metinde bulunamadı' : ''})</span></p><blockquote className="mt-1 border-l-2 border-[rgb(var(--color-brand))] pl-3 text-[rgb(var(--color-muted))]">“{f.quote}”</blockquote></li>)}</ul></div>
          {a.redFlags?.length ? <div><h3 className="mb-1 font-semibold">Dikkat çeken noktalar</h3><ul className="list-disc space-y-1 pl-5">{a.redFlags.map((x, i) => <li key={i}>{x}</li>)}</ul></div> : null}
          <p className="text-xs text-[rgb(var(--color-muted))]">Okunabilirlik: {a.legibility}. PDF ve görselde alıntının yerini siz denetlemelisiniz.</p>
        </div>
      )}
      <div className="flex items-center justify-between gap-2"><Badge tone="mute">{doc.mime}</Badge><Btn busy={busy} onClick={() => (risky ? setWarn(true) : void act(download))}>İndir</Btn></div>
    </Modal>
  )
}
