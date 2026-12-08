import 'server-only'
/**
 * ŞABLON TERCİHLERİ (9 Ara 2026) — editörün paylaşımda seçtiği şablon, kategori ve il bazında.
 * Belge: reelTemplatePrefs/{uid}  { cat: { spor: { skor: { n, at } } }, place: { samsun: { … } } }
 * Aynı haber birden çok hesaba paylaşılsa da bir kez sayılır: reelTemplatePrefs/{uid}/news/{newsId}.
 * Haber sonradan başka şablonla paylaşılırsa yeni şablon da sayılır (eski sayım geri alınmaz).
 */
import { FieldValue } from 'firebase-admin/firestore'
import { getAdminFirestore } from '@/lib/firebase/admin'
import { Collections } from '@/lib/firebase/collections'
import { isRecordableTemplate, prefCategoryKey, prefPlaceKey, type TemplatePrefs } from './templatePrefs'

export const TEMPLATE_PREFS_COLLECTION = 'reelTemplatePrefs'

export async function readTemplatePrefs(uid: string): Promise<TemplatePrefs> {
  const snap = await getAdminFirestore().collection(TEMPLATE_PREFS_COLLECTION).doc(uid).get()
  const d = (snap.exists ? snap.data() : null) as TemplatePrefs | null
  return { cat: d?.cat ?? {}, place: d?.place ?? {} }
}

/** Paylaşım başladığında çağrılır; hata paylaşımı durdurmaz. */
export async function recordTemplateUse(uid: string, newsId: string, template: string | null | undefined, now = Date.now()): Promise<boolean> {
  if (!uid || uid.startsWith('system:') || !isRecordableTemplate(template)) return false
  const db = getAdminFirestore()
  const news = await db.collection(Collections.NEWS).doc(newsId).get()
  if (!news.exists) return false
  const d = news.data() ?? {}
  const catKey = prefCategoryKey(typeof d.categoryId === 'string' ? d.categoryId : null)
  const placeKey = prefPlaceKey(typeof d.city === 'string' ? d.city : null)
  const ref = db.collection(TEMPLATE_PREFS_COLLECTION).doc(uid)
  const mark = ref.collection('news').doc(newsId)
  return db.runTransaction(async (tx) => {
    const m = await tx.get(mark)
    const seen: string[] = m.exists && Array.isArray(m.data()?.templates) ? (m.data()!.templates as string[]) : []
    if (seen.includes(template)) return false
    const upd: Record<string, unknown> = {
      [`cat.${catKey}.${template}.n`]: FieldValue.increment(1),
      [`cat.${catKey}.${template}.at`]: now,
      updatedAt: now,
    }
    if (placeKey) {
      upd[`place.${placeKey}.${template}.n`] = FieldValue.increment(1)
      upd[`place.${placeKey}.${template}.at`] = now
    }
    tx.set(ref, {}, { merge: true })
    tx.update(ref, upd)
    tx.set(mark, { templates: [...seen, template].slice(-10), at: now }, { merge: true })
    return true
  })
}
