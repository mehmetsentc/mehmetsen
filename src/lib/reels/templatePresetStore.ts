import 'server-only'

/**
 * ŞABLON AYARLARI deposu — Firestore `reelTemplatePresets/{id}`.
 * Hazır tasarımlar kodda durur; aynı kimlikle kaydedilen belge onun yerine geçer (düzenlenmiş hali).
 */
import { randomBytes } from 'node:crypto'
import { getAdminFirestore } from '@/lib/firebase/admin'
import { BUILTIN_PRESETS, isPresetId, mergePresets, sanitizePreset, templateDefaultId, TEMPLATE_PRESET_COLLECTION, type TemplatePreset } from './templatePresets'
import type { ReelTemplateId } from './reelTemplates'

const col = () => getAdminFirestore().collection(TEMPLATE_PRESET_COLLECTION)

let cache: { at: number; value: TemplatePreset[] } | null = null
const TTL_MS = 60_000

export async function listSavedPresets(): Promise<TemplatePreset[]> {
  const snap = await col().limit(300).get()
  return snap.docs.map((d) => sanitizePreset({ ...d.data(), id: d.id }, d.id)).filter((p): p is TemplatePreset => !!p)
}

/** Hazır + kayıtlı tüm ön ayarlar (1 dk önbellek). Okunamazsa yalnız hazır tasarımlar. */
export async function listTemplatePresets(fresh = false): Promise<TemplatePreset[]> {
  if (!fresh && cache && Date.now() - cache.at < TTL_MS) return cache.value
  try {
    const value = mergePresets(await listSavedPresets())
    cache = { at: Date.now(), value }
    return value
  } catch (err) {
    console.warn('[reels] şablon ayarları okunamadı:', err instanceof Error ? err.message : err)
    return BUILTIN_PRESETS
  }
}

export async function getTemplatePreset(id: string | null | undefined): Promise<TemplatePreset | null> {
  if (!isPresetId(id)) return null
  return (await listTemplatePresets()).find((p) => p.id === id) ?? null
}

/** Şablonun kendi kayıtlı ayarı (`tpl_<şablon>`), yoksa null. */
export async function getTemplateDefault(base: ReelTemplateId): Promise<TemplatePreset | null> {
  return getTemplatePreset(templateDefaultId(base))
}

export async function saveTemplatePreset(raw: Record<string, unknown>, uid: string): Promise<TemplatePreset> {
  const id = isPresetId(raw.id) ? raw.id : `p_${randomBytes(6).toString('hex')}`
  const p = sanitizePreset({ ...raw, id, updatedAt: Date.now(), updatedBy: uid }, id)
  if (!p) throw new Error('Geçersiz şablon ayarı')
  const { builtin: _b, edited: _e, ...data } = p
  await col().doc(p.id).set(data)
  cache = null
  return p
}

/** Özel ayarı siler; hazır tasarımda değişiklikleri geri alır (varsayılana döner). */
export async function deleteTemplatePreset(id: string): Promise<void> {
  if (!isPresetId(id)) throw new Error('Geçersiz kimlik')
  await col().doc(id).delete()
  cache = null
}
