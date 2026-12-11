import 'server-only'

/** KENDİ ŞABLONUN deposu — Firestore `reelCustomTemplates/{c_…}`. */
import { randomBytes } from 'node:crypto'
import { getAdminFirestore } from '@/lib/firebase/admin'
import { CUSTOM_TEMPLATE_COLLECTION, isCustomTemplateId, sanitizeCustomTemplate, type CustomTemplate } from './customTemplate'

const col = () => getAdminFirestore().collection(CUSTOM_TEMPLATE_COLLECTION)
const MAX_TEMPLATES = 60

export async function listCustomTemplates(): Promise<CustomTemplate[]> {
  const snap = await col().limit(MAX_TEMPLATES).get()
  return snap.docs
    .map((d) => sanitizeCustomTemplate({ ...d.data(), id: d.id }, d.id))
    .filter((t): t is CustomTemplate => !!t)
    .sort((a, b) => (b.updatedAt ?? 0) - (a.updatedAt ?? 0))
}

export async function getCustomTemplate(id: string | null | undefined): Promise<CustomTemplate | null> {
  if (!isCustomTemplateId(id)) return null
  const d = await col().doc(id).get()
  return d.exists ? sanitizeCustomTemplate({ ...d.data(), id: d.id }, d.id) : null
}

export async function saveCustomTemplate(raw: Record<string, unknown>, uid: string): Promise<CustomTemplate> {
  const id = isCustomTemplateId(raw.id) ? raw.id : `c_${randomBytes(6).toString('hex')}`
  const t = sanitizeCustomTemplate({ ...raw, id, updatedAt: Date.now(), updatedBy: uid }, id)
  if (!t) throw new Error('Şablonda en az bir başlık ya da altyazı ögesi olmalı')
  if (!isCustomTemplateId(raw.id) && (await col().limit(MAX_TEMPLATES).get()).size >= MAX_TEMPLATES) throw new Error(`En çok ${MAX_TEMPLATES} özel şablon kaydedilebilir`)
  await col().doc(t.id).set(t)
  return t
}

export async function deleteCustomTemplate(id: string): Promise<void> {
  if (!isCustomTemplateId(id)) throw new Error('Geçersiz kimlik')
  await col().doc(id).delete()
}
