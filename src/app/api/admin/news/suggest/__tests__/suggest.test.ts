import { it, expect } from 'vitest'
import { POST } from '../route'
import { vi } from 'vitest'
vi.mock('@/lib/cmsAuthServer', () => ({ verifyCmsToken: async () => ({ uid: 'x' }) }))
// Gölge editör öğrenilmiş konumları: testte boş belge (gerçek Firestore'a bağlanmaz)
vi.mock('@/lib/firebase/admin', () => ({ getAdminFirestore: () => ({ collection: () => ({ doc: () => ({ get: async () => ({ data: () => undefined }) }) }) }) }))
it('suggest', async () => {
  const req = new Request('http://x', { method: 'POST', body: JSON.stringify({ items: [
    { id: 'a', title: "Alanya'da balkon yangını: kanepe küle döndü", summary: "Antalya'nın Alanya ilçesinde Tosmur Mahallesi'nde yangın çıktı.", content: '', categoryId: 'yerel-haber', citySlug: '', districtSlug: '' },
    { id: 'b', title: 'Bakan açıklama yaptı', summary: '', content: '', categoryId: 'siyaset', citySlug: '' },
  ] }) })
  const r = await POST(req)
  const j = await r.json()
  
  expect(j.suggestions.a.citySlug).toBe('antalya')
})
it('ulusal futbol + il seçili → il önerisi yok', async () => {
  const req = new Request('http://x', { method: 'POST', body: JSON.stringify({ items: [
    { id: 'c', title: 'Kupada 4. turun ilk gününde 8 maçta 8 takım tur atladı', summary: "Ziraat Türkiye Kupası'nda Çarşamba'da Samsun ekibi kazandı.", content: '', categoryId: 'futbol', citySlug: 'bursa' },
  ] }) })
  const j = await (await POST(req)).json()
  expect(j.suggestions.c).toBeUndefined()
})
