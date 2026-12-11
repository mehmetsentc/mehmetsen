'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { CMSHeader } from '@/components/admin/CMSHeader'
import { auth } from '@/lib/firebase/auth'
import { useCmsAuth } from '@/hooks/useCmsAuth'
import { Bot, Loader2, RefreshCw, Sparkles, Archive, Layers } from 'lucide-react'
import { cn } from '@/lib/utils'
import toast from 'react-hot-toast'
import type { AiEditorDocument } from '@/types/aiEditor'
import { EDITOR_REGISTRY } from '@/services/newsroom/config'
import {
  inferEditorLayer,
  inferEditorRegion,
  type AiEditorLayer,
} from '@/lib/ai/editorial/editorHierarchy'

const LAYER_LABEL: Record<AiEditorLayer, string> = {
  national: 'Ulusal',
  country: 'Ülke',
  province: 'İl',
  district: 'İlçe',
}

const PIPELINE_COMPONENTS = Object.values(EDITOR_REGISTRY).filter(
  (e) => e.schedule === 'pipeline'
)

async function authHeaders(): Promise<Record<string, string>> {
  const token = (await auth.currentUser?.getIdToken()) ?? ''
  return token ? { Authorization: `Bearer ${token}` } : {}
}

export default function AiEditorsAdminPage() {
  const { can } = useCmsAuth()
  const canManage = can('editors:manage') || can('ai:configure')
  const [editors, setEditors] = useState<AiEditorDocument[]>([])
  const [loading, setLoading] = useState(true)
  const [seeding, setSeeding] = useState(false)
  const [query, setQuery] = useState('')
  const [layerFilter, setLayerFilter] = useState<AiEditorLayer | 'all'>('all')
  const [regionFilter, setRegionFilter] = useState('all')
  const [categoryFilter, setCategoryFilter] = useState('all')
  // 2000+ editör tek seferde çizilince sayfa ağırlaşıp kayıyordu; satırlar sayfalı gösterilir.
  const PAGE = 80
  const [limit, setLimit] = useState(PAGE)
  useEffect(() => setLimit(PAGE), [query, layerFilter, regionFilter, categoryFilter, PAGE])

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const headers = await authHeaders()
      const res = await fetch('/api/admin/ai-editors', { headers })
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      const data = (await res.json()) as { editors?: AiEditorDocument[] }
      setEditors(data.editors ?? [])
    } catch {
      toast.error('AI editörler yüklenemedi')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  const seed = async () => {
    if (!canManage) {
      toast.error('Yetkiniz yok')
      return
    }
    setSeeding(true)
    try {
      const headers = await authHeaders()
      const res = await fetch('/api/admin/ai-editors', {
        method: 'POST',
        headers: { ...headers, 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'seed' }),
      })
      const data = (await res.json()) as {
        created?: string[]
        updated?: string[]
        skipped?: string[]
        error?: string
      }
      if (!res.ok) throw new Error(data.error || 'Seed başarısız')
      toast.success(
        `Seed: ${(data.created ?? []).length} yeni, ${(data.updated ?? []).length} güncellendi, ${(data.skipped ?? []).length} atlandı`
      )
      await load()
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Seed hatası')
    } finally {
      setSeeding(false)
    }
  }

  const refreshStyles = async () => {
    if (!canManage) {
      toast.error('Yetkiniz yok')
      return
    }
    setSeeding(true)
    try {
      const headers = await authHeaders()
      const res = await fetch('/api/admin/ai-editors', {
        method: 'POST',
        headers: { ...headers, 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'refreshStylePrompts' }),
      })
      const data = (await res.json()) as { updated?: string[]; missing?: string[]; error?: string }
      if (!res.ok) throw new Error(data.error || 'Yenileme başarısız')
      toast.success(`Tarz promptları güncellendi: ${(data.updated ?? []).length} editör`)
      await load()
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Yenileme hatası')
    } finally {
      setSeeding(false)
    }
  }

  const enableAutoPublish = async () => {
    if (!canManage) {
      toast.error('Yetkiniz yok')
      return
    }
    setSeeding(true)
    try {
      const headers = await authHeaders()
      const res = await fetch('/api/admin/ai-editors', {
        method: 'POST',
        headers: { ...headers, 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'enableAutoPublish' }),
      })
      const data = (await res.json()) as { updated?: string[]; skipped?: string[]; error?: string }
      if (!res.ok) throw new Error(data.error || 'Güncelleme başarısız')
      toast.success(
        `Otomatik yayın: ${(data.updated ?? []).length} editör güncellendi`
      )
      await load()
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Güncelleme hatası')
    } finally {
      setSeeding(false)
    }
  }

  const active = editors.filter((e) => e.status === 'active').length
  const columns = editors.filter((e) => e.capabilities?.columnEnabled).length
  const autoPublish = editors.filter((e) => e.publishPolicy === 'AUTO_PUBLISH').length
  const cityEditors = editors.filter((e) => e.personaType === 'local_editor' && e.citySlug).length

  const regions = useMemo(() => {
    const set = new Set<string>()
    for (const editor of editors) {
      const region = inferEditorRegion(editor)
      if (region) set.add(region)
    }
    return [...set].sort((a, b) => a.localeCompare(b, 'tr'))
  }, [editors])

  const categories = useMemo(() => {
    const set = new Set<string>()
    for (const editor of editors) {
      for (const id of editor.managedCategories ?? editor.categoryIds ?? []) {
        if (id) set.add(id)
      }
    }
    return [...set].sort((a, b) => a.localeCompare(b, 'tr'))
  }, [editors])

  const filtered = useMemo(() => {
    const q = query.trim().toLocaleLowerCase('tr-TR')
    return editors.filter((editor) => {
      const layer = inferEditorLayer(editor)
      if (layerFilter !== 'all' && layer !== layerFilter) return false
      const region = inferEditorRegion(editor)
      if (regionFilter !== 'all' && region !== regionFilter) return false
      const cats = editor.managedCategories ?? editor.categoryIds ?? []
      if (categoryFilter !== 'all' && !cats.includes(categoryFilter)) return false
      if (!q) return true
      const hay = [
        editor.name,
        editor.slug,
        editor.title,
        editor.desk,
        editor.citySlug,
        editor.countrySlug,
        editor.districtSlug,
      ]
        .filter(Boolean)
        .join(' ')
        .toLocaleLowerCase('tr-TR')
      return hay.includes(q)
    })
  }, [editors, query, layerFilter, regionFilter, categoryFilter])

  const grouped = useMemo(() => {
    const order: AiEditorLayer[] = ['national', 'country', 'province', 'district']
    const base = order
      .map((layer) => ({
        layer,
        items: filtered.filter((editor) => inferEditorLayer(editor) === layer),
      }))
      .filter((group) => group.items.length > 0)
    // Toplam «limit» satırı geçmeyecek şekilde kes; başlıktaki sayı gerçek toplamı göstermeye devam eder.
    let left = limit
    const out: Array<{ layer: AiEditorLayer; items: AiEditorDocument[]; total: number }> = []
    for (const g of base) {
      if (left <= 0) break
      const items = g.items.slice(0, left)
      left -= items.length
      out.push({ layer: g.layer, items, total: g.items.length })
    }
    return out
  }, [filtered, limit])

  return (
    <div className="flex flex-col">
      <CMSHeader
        title="AI Editörler"
        subtitle="Çok ajanlı dijital newsroom — masa editörleri, 81 il yerel ağ, köşe yazarları"
      />
      <div className="space-y-6 p-6">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
          <Kpi label="Toplam" value={editors.length} />
          <Kpi label="Aktif" value={active} />
          <Kpi label="İl editörü" value={cityEditors} />
          <Kpi label="Köşe açık" value={columns} />
          <Kpi label="Otomatik yayın" value={`${autoPublish}/${editors.length || 0}`} small />
        </div>

        <div className="flex flex-wrap items-end gap-2">
          <label className="flex min-w-[180px] flex-1 flex-col gap-1 text-[11px] font-semibold uppercase tracking-wide text-[rgb(var(--color-muted))]">
            Ara
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="ad, slug, masa, bölge"
              className="rounded-lg border border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))] px-3 py-2 text-xs font-medium text-[rgb(var(--color-text))]"
            />
          </label>
          <label className="flex flex-col gap-1 text-[11px] font-semibold uppercase tracking-wide text-[rgb(var(--color-muted))]">
            Katman
            <select
              value={layerFilter}
              onChange={(e) => setLayerFilter(e.target.value as AiEditorLayer | 'all')}
              className="rounded-lg border border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))] px-3 py-2 text-xs font-medium text-[rgb(var(--color-text))]"
            >
              <option value="all">Tümü</option>
              <option value="national">Ulusal</option>
              <option value="country">Ülke</option>
              <option value="province">İl</option>
              <option value="district">İlçe</option>
            </select>
          </label>
          <label className="flex flex-col gap-1 text-[11px] font-semibold uppercase tracking-wide text-[rgb(var(--color-muted))]">
            Bölge
            <select
              value={regionFilter}
              onChange={(e) => setRegionFilter(e.target.value)}
              className="rounded-lg border border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))] px-3 py-2 text-xs font-medium text-[rgb(var(--color-text))]"
            >
              <option value="all">Tümü</option>
              {regions.map((region) => (
                <option key={region} value={region}>
                  {region}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-[11px] font-semibold uppercase tracking-wide text-[rgb(var(--color-muted))]">
            Kategori
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="rounded-lg border border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))] px-3 py-2 text-xs font-medium text-[rgb(var(--color-text))]"
            >
              <option value="all">Tümü</option>
              {categories.map((id) => (
                <option key={id} value={id}>
                  {id}
                </option>
              ))}
            </select>
          </label>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void load()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[rgb(var(--color-border))] px-3 py-2 text-xs font-semibold text-[rgb(var(--color-text))]"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Yenile
          </button>
          {canManage && (
            <>
              <button
                type="button"
                onClick={() => void seed()}
                disabled={seeding}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[rgb(var(--color-primary))] px-3 py-2 text-xs font-semibold text-white disabled:opacity-60"
              >
                {seeding ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
                Seed / Sync Roster
              </button>
              <button
                type="button"
                onClick={() => void enableAutoPublish()}
                disabled={seeding}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[rgb(var(--color-border))] px-3 py-2 text-xs font-semibold text-[rgb(var(--color-text))] disabled:opacity-60"
              >
                {seeding ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
                Otomatik yayını aç
              </button>
              <button
                type="button"
                onClick={() => void refreshStyles()}
                disabled={seeding}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[rgb(var(--color-border))] px-3 py-2 text-xs font-semibold text-[rgb(var(--color-text))] disabled:opacity-60"
              >
                {seeding ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
                Tarz promptlarını yenile
              </button>
            </>
          )}
        </div>

        <div className="overflow-hidden rounded-2xl border border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))]">
          {loading ? (
            <div className="flex items-center justify-center gap-2 py-16 text-sm text-[rgb(var(--color-muted))]">
              <Loader2 className="h-4 w-4 animate-spin" />
              Yükleniyor…
            </div>
          ) : editors.length === 0 ? (
            <div className="px-5 py-16 text-center text-sm text-[rgb(var(--color-muted))]">
              Henüz AI editör yok. Seed ile varsayılan newsroom personasını oluşturun.
            </div>
          ) : filtered.length === 0 ? (
            <div className="px-5 py-16 text-center text-sm text-[rgb(var(--color-muted))]">
              Filtreyle eşleşen AI editör yok.
            </div>
          ) : (
            <div>
              {grouped.map((group) => (
                <div key={group.layer}>
                  <div className="border-b border-[rgb(var(--color-border))] bg-black/[0.02] px-4 py-2 text-[11px] font-semibold uppercase tracking-wide text-[rgb(var(--color-muted))]">
                    {LAYER_LABEL[group.layer]} · {group.total}
                  </div>
                  <table className="w-full text-left text-sm">
                    <thead className="border-b border-[rgb(var(--color-border))] bg-black/[0.02] text-xs uppercase tracking-wide text-[rgb(var(--color-muted))]">
                      <tr>
                        <th className="px-4 py-3 font-semibold">Editör</th>
                        <th className="px-4 py-3 font-semibold">Uzmanlık</th>
                        <th className="px-4 py-3 font-semibold">Masa / İl</th>
                        <th className="px-4 py-3 font-semibold">Politika</th>
                        <th className="px-4 py-3 font-semibold">Durum</th>
                        <th className="px-4 py-3 font-semibold" />
                      </tr>
                    </thead>
                    <tbody>
                      {group.items.map((editor) => (
                  <tr
                    key={editor.id}
                    className="border-b border-[rgb(var(--color-border))] last:border-0"
                  >
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        <div className="flex h-9 w-9 items-center justify-center rounded-full bg-[rgb(var(--color-primary))]/10 text-[rgb(var(--color-primary))]">
                          <Bot className="h-4 w-4" />
                        </div>
                        <div>
                          <p className="font-semibold text-[rgb(var(--color-text))]">{editor.name}</p>
                          <p className="text-xs text-[rgb(var(--color-muted))]">
                            {editor.title} · @{editor.slug}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-[rgb(var(--color-muted))]">
                      <div>{editor.desk || editor.primarySpecialization}</div>
                      <div className="text-[10px] opacity-70">
                        {editor.personaType || 'desk'} · AI
                      </div>
                    </td>
                    <td className="px-4 py-3 text-xs text-[rgb(var(--color-muted))]">
                      {editor.citySlug ? (
                        <span className="rounded-md bg-emerald-500/10 px-2 py-0.5 font-medium text-emerald-700">
                          {editor.citySlug}
                        </span>
                      ) : (
                        <span className="opacity-70">
                          {(editor.managedCategories ?? editor.categoryIds ?? [])
                            .slice(0, 3)
                            .join(', ') || '—'}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <span className="rounded-md bg-amber-500/10 px-2 py-0.5 text-[11px] font-medium text-amber-700">
                        {editor.publishPolicy}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge status={editor.status} />
                    </td>
                    <td className="px-4 py-3 text-right">
                      <Link
                        href={`/admin/ai-editors/${editor.id}`}
                        className="text-xs font-semibold text-[rgb(var(--color-primary))] hover:underline"
                      >
                        Karakter & tarz
                      </Link>
                    </td>
                  </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ))}
              {filtered.length > limit ? (
                <div className="flex items-center justify-center gap-3 border-t border-[rgb(var(--color-border))] px-4 py-3 text-sm">
                  <span className="text-[rgb(var(--color-muted))]">{limit} / {filtered.length} gösteriliyor</span>
                  <button type="button" onClick={() => setLimit((n) => n + PAGE)} className="h-8 rounded-lg border border-[rgb(var(--color-border))] px-3 font-semibold">
                    Daha fazla göster
                  </button>
                </div>
              ) : null}
            </div>
          )}
        </div>

        <div className="overflow-hidden rounded-2xl border border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))]">
          <div className="flex items-center gap-2 border-b border-[rgb(var(--color-border))] px-4 py-3">
            <Layers className="h-4 w-4 text-[rgb(var(--color-primary))]" />
            <div>
              <p className="text-sm font-semibold text-[rgb(var(--color-text))]">
                Pipeline bileşenleri
              </p>
              <p className="text-xs text-[rgb(var(--color-muted))]">
                Firestore persona değil — process-queue içinde çalışan registry bileşenleri
              </p>
            </div>
          </div>
          <table className="w-full text-left text-sm">
            <thead className="border-b border-[rgb(var(--color-border))] bg-black/[0.02] text-xs uppercase tracking-wide text-[rgb(var(--color-muted))]">
              <tr>
                <th className="px-4 py-3 font-semibold">Bileşen</th>
                <th className="px-4 py-3 font-semibold">Rol</th>
                <th className="px-4 py-3 font-semibold">Çalışma</th>
                <th className="px-4 py-3 font-semibold">Durum</th>
              </tr>
            </thead>
            <tbody>
              {PIPELINE_COMPONENTS.map((component) => (
                <tr
                  key={component.id}
                  className="border-b border-[rgb(var(--color-border))] last:border-0"
                >
                  <td className="px-4 py-3">
                    <p className="font-semibold text-[rgb(var(--color-text))]">{component.nameTr}</p>
                    <p className="text-xs text-[rgb(var(--color-muted))]">{component.id}</p>
                  </td>
                  <td className="max-w-md px-4 py-3 text-xs text-[rgb(var(--color-muted))]">
                    {component.description}
                  </td>
                  <td className="px-4 py-3">
                    <span className="rounded-md bg-sky-500/10 px-2 py-0.5 text-[11px] font-medium text-sky-700">
                      pipeline
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <span className="text-xs font-medium text-emerald-600">Aktif</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}

function Kpi({
  label,
  value,
  small,
}: {
  label: string
  value: string | number
  small?: boolean
}) {
  return (
    <div className="rounded-2xl border border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))] px-4 py-3">
      <p className="text-[11px] font-semibold uppercase tracking-wide text-[rgb(var(--color-muted))]">
        {label}
      </p>
      <p
        className={cn(
          'mt-1 font-bold text-[rgb(var(--color-text))]',
          small ? 'text-sm' : 'text-2xl'
        )}
      >
        {value}
      </p>
    </div>
  )
}

function StatusBadge({ status }: { status: AiEditorDocument['status'] }) {
  if (status === 'archived') {
    return (
      <span className="inline-flex items-center gap-1 text-xs text-[rgb(var(--color-muted))]">
        <Archive className="h-3 w-3" />
        Arşiv
      </span>
    )
  }
  if (status === 'disabled') {
    return <span className="text-xs font-medium text-red-600">Pasif</span>
  }
  return <span className="text-xs font-medium text-emerald-600">Aktif</span>
}
