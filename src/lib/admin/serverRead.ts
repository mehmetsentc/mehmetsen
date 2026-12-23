/**
 * Firestore istemcisi bağlantı yokken hata vermez; önbellekten BOŞ sonuç döndürür.
 * O sonuç «kayıt yok» demek değildir: okunamadı sayılır ve hata olarak bildirilir.
 */
export function requireServerRead<T extends { empty: boolean; metadata?: { fromCache?: boolean } }>(snap: T): T {
  if (snap.empty && snap.metadata?.fromCache) throw new Error('Veritabanına ulaşılamadı')
  return snap
}
