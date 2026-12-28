'use client'

/**
 * YZ AVATAR GALERİSİ (Kurgu editörü sekmesi) — hazır özgün sunucular + Karakter Stüdyosu avatarları,
 * gruplu: Haber sunucusu / Vlog / Gençlik · müzik / Maskot / Avatarlarım.
 *  - «Oluştur»: tariften avatar (ücretsiz çizim servisi; Karakter Stüdyosu'nda taslak olarak açılır).
 *  - «Fotoğraftan avatar»: yüklenen fotoğraf doğrudan avatarın resmi olur (çizim yok, ücretsiz).
 *  - «Konuştur»: AI Stüdyo'yu bu avatar seçili açar. Konuşan avatar GPU'da üretilir (ücretli) — iş orada,
 *    kullanıcının düğmesiyle başlar; buradan iş başlatılmaz.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ImagePlus, Loader2, Mic, Plus, Sparkles, UserRound } from 'lucide-react'
import toast from 'react-hot-toast'
import { cn } from '@/lib/utils'
import { auth } from '@/lib/firebase/auth'
import { reelsCall } from '@/components/admin/social/reelsApi'
import { StudioSide } from './StudioSide'
import { useStudioShell } from '@/components/media-studio/shell/StudioShellContext'
import { AvatarView } from '@/components/media-studio/views/kurgu/AvatarView'
import { CHARACTER_ROLE_LABEL, CHARACTER_ROLES, type CharacterRole, type VideoCharacter } from '@/lib/characters/characterModel'

type Preset = { id: string; name: string; look: string; gender: string; url: string }
type Item = { key: string; name: string; sub: string; url: string; group: Group; status: 'hazir' | 'onayli' | 'taslak'; link: string; characterId?: string }
type Group = 'sunucu' | 'vlog' | 'genclik' | 'maskot' | 'hikaye' | 'benim'

const GROUPS: Array<[Group | 'tumu', string]> = [
  ['tumu', 'Tümü'],
  ['sunucu', 'Haber sunucusu'],
  ['vlog', 'Vlog'],
  ['genclik', 'Gençlik · müzik'],
  ['maskot', 'Maskot'],
  ['hikaye', 'Hikâye'],
  ['benim', 'Avatarlarım'],
]

const inputCls = 'w-full rounded-md border border-[rgb(var(--color-border))] bg-[rgb(var(--color-bg))] px-2 py-1.5 text-[12px] outline-none focus:border-[rgb(var(--color-brand))]'

export function AvatarPanel() {
  const shell = useStudioShell().active
  const [presets, setPresets] = useState<Preset[] | null>(null)
  const [chars, setChars] = useState<VideoCharacter[]>([])
  const [uid, setUid] = useState<string | null>(null)
  const [group, setGroup] = useState<Group | 'tumu'>('tumu')
  const [mode, setMode] = useState<null | 'metin' | 'foto'>(null)
  const [name, setName] = useState('')
  const [desc, setDesc] = useState('')
  const [role, setRole] = useState<CharacterRole>('sunucu')
  const [photo, setPhoto] = useState<{ path: string; preview: string } | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)

  const load = useCallback(async () => {
    setUid(auth.currentUser?.uid ?? null)
    const [a, c] = await Promise.all([
      reelsCall<{ avatars?: Preset[] }>('GET', '/api/admin/ai-studio'),
      reelsCall<{ characters: VideoCharacter[] }>('GET', '/api/admin/characters?status=all'),
    ])
    setPresets(a.ok ? (a.data.avatars ?? []).filter((p) => p.url) : [])
    if (c.ok) setChars(c.data.characters)
    if (!a.ok && !c.ok) toast.error(c.error)
  }, [])
  useEffect(() => {
    void load()
  }, [load])

  const items = useMemo<Item[]>(() => {
    const out: Item[] = (presets ?? []).map((p) => ({ key: `p-${p.id}`, name: p.name, sub: p.look, url: p.url, group: 'sunucu', status: 'hazir', link: `/admin/ai-studyo?avatar=${p.id}` }))
    for (const c of chars) {
      const img = c.image ?? c.candidates[0] ?? null
      if (!img) continue
      out.push({ key: c.id, name: c.name, sub: CHARACTER_ROLE_LABEL[c.role], url: img.url, group: c.role, status: c.status === 'onayli' ? 'onayli' : 'taslak', link: c.status === 'onayli' && c.image ? `/admin/ai-studyo?karakter=${c.id}` : '/admin/karakter-studyosu', characterId: c.id })
    }
    return out
  }, [presets, chars])
  const mine = useMemo(() => new Set(chars.filter((c) => c.createdBy === uid).map((c) => c.id)), [chars, uid])
  const shown = items.filter((i) => group === 'tumu' || (group === 'benim' ? i.characterId && mine.has(i.characterId) : i.group === group))
  const counts = useMemo(() => {
    const m = new Map<string, number>()
    for (const i of items) m.set(i.group, (m.get(i.group) ?? 0) + 1)
    m.set('benim', items.filter((i) => i.characterId && mine.has(i.characterId)).length)
    m.set('tumu', items.length)
    return m
  }, [items, mine])

  const upload = async (f: File) => {
    if (f.size > 4 * 1024 * 1024) return toast.error('Fotoğraf 4 MB’dan küçük olmalı')
    setBusy('upload')
    try {
      const token = (await auth.currentUser?.getIdToken()) ?? ''
      const res = await fetch('/api/admin/ai-studio/upload', { method: 'POST', headers: { 'Content-Type': f.type, Authorization: `Bearer ${token}` }, body: f })
      const j = (await res.json().catch(() => ({}))) as { path?: string; error?: string }
      if (!res.ok || !j.path) throw new Error(j.error || 'Yüklenemedi')
      setPhoto({ path: j.path, preview: URL.createObjectURL(f) })
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Yüklenemedi')
    } finally {
      setBusy(null)
    }
  }

  const create = async () => {
    if (!name.trim()) return toast.error('Avatara bir ad verin')
    if (mode === 'foto' && !photo) return toast.error('Önce fotoğraf yükleyin')
    const description = desc.trim() || (mode === 'foto' ? `${name.trim()} — fotoğraftan oluşturulan ${CHARACTER_ROLE_LABEL[role].toLocaleLowerCase('tr-TR')} avatarı` : '')
    if (!description) return toast.error('Görünüşü kısaca tarif edin')
    setBusy('create')
    const body: Record<string, unknown> = { name: name.trim(), description, role, style: mode === 'foto' ? 'gercekci' : '3d-animasyon' }
    if (mode === 'foto') body.photoPath = photo!.path
    else body.generate = true
    const r = await reelsCall<{ character: VideoCharacter; errors: string[] }>('POST', '/api/admin/characters', body)
    setBusy(null)
    if (!r.ok) return toast.error(r.error)
    if (r.data.errors.length) toast.error(r.data.errors[0]!)
    else toast.success(mode === 'foto' ? 'Avatar oluşturuldu (taslak) — Karakter Stüdyosu’nda onaylayın' : 'Avatar çizildi (taslak) — Karakter Stüdyosu’nda seçip onaylayın')
    setChars((x) => [r.data.character, ...x.filter((c) => c.id !== r.data.character.id)])
    setMode(null)
    setName('')
    setDesc('')
    setPhoto(null)
    setGroup('benim')
  }

  if (shell)
    return <AvatarView groups={GROUPS} group={group} setGroup={setGroup} counts={counts} items={shown} loading={presets === null} mode={mode} setMode={setMode} name={name} setName={setName} desc={desc} setDesc={setDesc} role={role} setRole={setRole} photo={photo} busy={busy} fileRef={fileRef} upload={(f) => void upload(f)} create={() => void create()} />

  return (
    <StudioSide label="Avatar grupları" items={GROUPS.map(([g, l]) => ({ id: g, label: l, count: counts.get(g) ?? 0 }))} value={group} onChange={setGroup}>
    <div className="flex flex-col gap-2 p-2" data-avatar-gallery>
      <div className="grid grid-cols-2 gap-1.5">
        <button type="button" onClick={() => setMode(mode === 'metin' ? null : 'metin')} className={cn('flex flex-col items-start gap-0.5 rounded-lg border p-2 text-left', mode === 'metin' ? 'border-cyan-400 bg-cyan-400/10' : 'border-[rgb(var(--color-border))] hover:border-cyan-400')}>
          <span className="flex items-center gap-1 text-[12px] font-bold"><Sparkles className="h-3.5 w-3.5 text-violet-500" /> Avatar oluştur</span>
          <span className="text-[10px] text-[rgb(var(--color-muted))]">Tariften çizilir · ücretsiz</span>
        </button>
        <button type="button" onClick={() => setMode(mode === 'foto' ? null : 'foto')} className={cn('flex flex-col items-start gap-0.5 rounded-lg border p-2 text-left', mode === 'foto' ? 'border-cyan-400 bg-cyan-400/10' : 'border-[rgb(var(--color-border))] hover:border-cyan-400')}>
          <span className="flex items-center gap-1 text-[12px] font-bold"><ImagePlus className="h-3.5 w-3.5 text-emerald-500" /> Fotoğraftan avatar</span>
          <span className="text-[10px] text-[rgb(var(--color-muted))]">Fotoğraf yükle · ücretsiz</span>
        </button>
      </div>

      {mode ? (
        <div className="flex flex-col gap-1.5 rounded-lg border border-[rgb(var(--color-border))] p-2">
          <div className="flex flex-wrap gap-1">
            {CHARACTER_ROLES.map((r) => (
              <button key={r} type="button" onClick={() => setRole(r)} className={cn('rounded-full border px-2 py-0.5 text-[10px] font-semibold', role === r ? 'border-cyan-400 bg-cyan-400 text-black' : 'border-[rgb(var(--color-border))]')}>
                {CHARACTER_ROLE_LABEL[r]}
              </button>
            ))}
          </div>
          <input value={name} onChange={(e) => setName(e.target.value.slice(0, 40))} placeholder="Ad (ör. Deniz)" className={inputCls} />
          {mode === 'foto' ? (
            <>
              <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={(e) => e.target.files?.[0] && void upload(e.target.files[0])} />
              <button type="button" onClick={() => fileRef.current?.click()} className="flex aspect-[3/4] w-24 items-center justify-center overflow-hidden rounded-md border border-dashed border-[rgb(var(--color-border))] text-[11px] text-[rgb(var(--color-muted))] hover:border-cyan-400">
                {busy === 'upload' ? <Loader2 className="h-4 w-4 animate-spin" /> : photo ? <img src={photo.preview} alt="Yüklenen fotoğraf" className="h-full w-full object-cover" /> : <span className="flex flex-col items-center gap-1"><Plus className="h-4 w-4" />Fotoğraf</span>}
              </button>
              <p className="text-[10px] text-[rgb(var(--color-muted))]">Yalnız hakkına sahip olduğunuz ya da izin alınmış bir fotoğraf yükleyin. Önden, iyi ışıklı, tek kişilik portre en iyi sonucu verir.</p>
            </>
          ) : null}
          <textarea value={desc} onChange={(e) => setDesc(e.target.value.slice(0, 800))} rows={3} placeholder={mode === 'foto' ? 'Kısa tanım (isteğe bağlı)' : 'Görünüş: yaş, saç, kıyafet, ortam… (ör. 30’larında, kısa kahverengi saçlı, lacivert ceketli haber sunucusu)'} className={inputCls} />
          <button type="button" disabled={busy !== null} onClick={() => void create()} className="flex items-center justify-center gap-1.5 rounded-md bg-cyan-500 py-1.5 text-[12px] font-bold text-black disabled:opacity-40">
            {busy === 'create' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />} {mode === 'foto' ? 'Avatarı oluştur' : 'Çiz (2 seçenek)'}
          </button>
        </div>
      ) : null}


      {presets === null ? (
        <p className="flex items-center gap-1.5 p-3 text-[12px] text-[rgb(var(--color-muted))]"><Loader2 className="h-3.5 w-3.5 animate-spin" /> Avatarlar yükleniyor…</p>
      ) : shown.length ? (
        <ul className="grid grid-cols-2 gap-1.5 2xl:grid-cols-3">
          {shown.map((i) => (
            <li key={i.key} className="group relative overflow-hidden rounded-lg border border-[rgb(var(--color-border))] bg-zinc-900">
              <img src={i.url} alt={i.name} loading="lazy" className="aspect-[3/4] w-full object-cover" />
              {i.status === 'taslak' ? <span className="absolute left-1 top-1 rounded bg-amber-500 px-1 text-[9px] font-bold text-black">TASLAK</span> : null}
              <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 to-transparent p-1.5 pt-5 text-white">
                <p className="truncate text-[11px] font-bold">{i.name}</p>
                <p className="truncate text-[9px] opacity-80">{i.sub}</p>
              </div>
              <a href={i.link} className="absolute inset-0 flex items-center justify-center bg-black/55 text-[11px] font-bold text-white opacity-0 transition group-hover:opacity-100 focus:opacity-100">
                {i.status === 'taslak' ? <><UserRound className="mr-1 h-3.5 w-3.5" /> Onayla</> : <><Mic className="mr-1 h-3.5 w-3.5" /> Konuştur</>}
              </a>
            </li>
          ))}
        </ul>
      ) : (
        <p className="p-3 text-center text-[12px] text-[rgb(var(--color-muted))]">Bu grupta avatar yok. Yukarıdan oluşturun.</p>
      )}
      <p className="text-[10px] text-[rgb(var(--color-muted))]">
        Avatar oluşturmak ücretsizdir. «Konuştur», AI Stüdyo’yu bu avatar seçili açar; konuşan video GPU sunucusunda üretilir ve <b>ücretlidir</b> — iş yalnız orada sizin düğmenizle başlar. Taslak avatarlar Karakter Stüdyosu’nda onaylanınca konuşturulabilir.
      </p>
    </div>
    </StudioSide>
  )
}
