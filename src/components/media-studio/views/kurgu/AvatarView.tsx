'use client'

/** KURGU V2 — AI sunucu galerisi. Kayıt, yükleme ve oluşturma AvatarPanel'dedir. */
import type { RefObject } from 'react'
import { ImagePlus, Mic, Sparkles, UserRound } from 'lucide-react'
import { CHARACTER_ROLES, CHARACTER_ROLE_LABEL, type CharacterRole } from '@/lib/characters/characterModel'
import { Button, EmptyState, Field, Pill, Skeleton } from '../../ui'

export type AvatarItem = { key: string; name: string; sub: string; url: string; status: 'hazir' | 'onayli' | 'taslak'; link: string }
export function AvatarView<G extends string>(p: {
  groups: Array<[G, string]>
  group: G
  setGroup: (g: G) => void
  counts: Map<string, number>
  items: AvatarItem[]
  loading: boolean
  mode: null | 'metin' | 'foto'
  setMode: (m: null | 'metin' | 'foto') => void
  name: string
  setName: (v: string) => void
  desc: string
  setDesc: (v: string) => void
  role: CharacterRole
  setRole: (r: CharacterRole) => void
  photo: { preview: string } | null
  busy: string | null
  fileRef: RefObject<HTMLInputElement | null>
  upload: (f: File) => void
  create: () => void
}) {
  const foto = p.mode === 'foto'
  return (
    <div className="flex flex-col gap-3" data-avatar-gallery>
      <div className="grid grid-cols-2 gap-2">
        <Button size="sm" icon={Sparkles} aria-expanded={p.mode === 'metin'} onClick={() => p.setMode(p.mode === 'metin' ? null : 'metin')}>Tariften</Button>
        <Button size="sm" icon={ImagePlus} aria-expanded={foto} onClick={() => p.setMode(foto ? null : 'foto')}>Fotoğraftan</Button>
      </div>
      {p.mode ? (
        <div className="flex flex-col gap-3 border-y border-[rgb(var(--border-subtle))] py-3">
          <Field label="Ad"><input className="st-input" value={p.name} maxLength={40} onChange={(e) => p.setName(e.target.value)} placeholder="Deniz" /></Field>
          <Field label="Rol">
            <select className="st-input" value={p.role} onChange={(e) => p.setRole(e.target.value as CharacterRole)}>
              {CHARACTER_ROLES.map((r) => <option key={r} value={r}>{CHARACTER_ROLE_LABEL[r]}</option>)}
            </select>
          </Field>
          {foto ? (
            <div className="flex items-start gap-3">
              <input ref={p.fileRef} type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={(e) => e.target.files?.[0] && p.upload(e.target.files[0])} />
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {p.photo ? <img src={p.photo.preview} alt="Yüklenen fotoğraf" className="aspect-[3/4] w-20 rounded-lg object-cover" /> : null}
              <div className="min-w-0 flex-1">
                <Button size="sm" icon={ImagePlus} busy={p.busy === 'upload'} onClick={() => p.fileRef.current?.click()}>{p.photo ? 'Değiştir' : 'Fotoğraf seç'}</Button>
                <p className="st-meta mt-2">Yalnız kullanım hakkı sizde olan, önden çekilmiş tek kişilik portre yükleyin.</p>
              </div>
            </div>
          ) : null}
          <Field label={foto ? 'Kısa tanım, isteğe bağlı' : 'Görünüş'}>
            <textarea className="st-input" rows={3} value={p.desc} maxLength={800} onChange={(e) => p.setDesc(e.target.value)} placeholder={foto ? '' : '30’larında, kısa kahverengi saçlı, lacivert ceketli haber sunucusu'} />
          </Field>
          <Button icon={Sparkles} busy={p.busy === 'create'} disabled={p.busy !== null} onClick={p.create}>{foto ? 'Avatarı oluştur' : 'Çiz, 2 seçenek'}</Button>
        </div>
      ) : null}
      <select aria-label="Avatar grubu" className="st-input" value={p.group} onChange={(e) => p.setGroup(e.target.value as G)}>
        {p.groups.map(([g, l]) => <option key={g} value={g}>{l} ({p.counts.get(g) ?? 0})</option>)}
      </select>
      {p.loading ? (
        <div className="grid grid-cols-2 gap-2">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="aspect-[3/4]" />)}</div>
      ) : p.items.length ? (
        <ul className="grid grid-cols-2 gap-2">
          {p.items.map((i) => (
            <li key={i.key}>
              <a href={i.link} className="st-tile block">
                <span className="st-media aspect-[3/4] w-full">
                  <UserRound className="h-6 w-6" aria-hidden="true" />
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={i.url} alt="" loading="lazy" className="absolute inset-0 h-full w-full object-cover" onError={(e) => (e.currentTarget.style.display = 'none')} />
                  {i.status === 'taslak' ? <Pill tone="warn" className="absolute left-1.5 top-1.5">Taslak</Pill> : null}
                </span>
                <span className="block px-2 py-1.5">
                  <span className="block truncate text-[13px] font-semibold text-[rgb(var(--color-text))]">{i.name}</span>
                  <span className="mt-0.5 flex items-center gap-1 text-[12px] font-medium text-[rgb(var(--st-brand-ink))]">
                    {i.status === 'taslak' ? <UserRound className="h-3.5 w-3.5" aria-hidden="true" /> : <Mic className="h-3.5 w-3.5" aria-hidden="true" />}
                    {i.status === 'taslak' ? 'Onayla' : 'Konuştur'}
                  </span>
                </span>
              </a>
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState compact icon={UserRound} title="Bu grupta avatar yok" />
      )}
      <p className="st-meta">Avatar oluşturmak ücretsizdir. Konuşan video AI Stüdyo’da GPU ile üretilir ve ücretlidir.</p>
    </div>
  )
}
