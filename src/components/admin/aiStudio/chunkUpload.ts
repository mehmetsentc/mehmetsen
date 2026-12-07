'use client'
/** Büyük dosyayı (≤ 50 MB) 3 MB'lık parçalar hâlinde AI Stüdyo'ya yükler. */
import { auth } from '@/lib/firebase/auth'
import { UPLOAD_LIMITS } from '@/lib/aiStudio/model'
import type { UploadPurpose } from '@/lib/aiStudio/upload'

export type Uploaded = { path: string; url: string; kind: 'audio' | 'video' | 'image'; bytes: number }

export async function chunkUpload(file: File, purpose: UploadPurpose, onProgress?: (p: number) => void): Promise<Uploaded> {
  if (file.size > UPLOAD_LIMITS.maxBytes) throw new Error('Dosya 50 MB’dan büyük olamaz')
  if (!file.size) throw new Error('Dosya boş')
  const u = Array.from(crypto.getRandomValues(new Uint8Array(8)), (x) => x.toString(16).padStart(2, '0')).join('')
  const parts = Math.ceil(file.size / UPLOAD_LIMITS.partBytes)
  const token = (await auth.currentUser?.getIdToken()) ?? ''
  const headers = { Authorization: `Bearer ${token}` }
  for (let i = 0; i < parts; i++) {
    const chunk = file.slice(i * UPLOAD_LIMITS.partBytes, (i + 1) * UPLOAD_LIMITS.partBytes)
    let ok = false
    for (let attempt = 0; attempt < 3 && !ok; attempt++) {
      const r = await fetch(`/api/admin/ai-studio/upload-part?u=${u}&i=${i}`, {
        method: 'PUT',
        credentials: 'same-origin',
        headers: { ...headers, 'Content-Type': 'application/octet-stream' },
        body: chunk,
      }).catch(() => null)
      ok = !!r?.ok
      if (!ok && r && r.status < 500) {
        const j = (await r.json().catch(() => null)) as { error?: string } | null
        throw new Error(j?.error ?? 'Parça yüklenemedi')
      }
    }
    if (!ok) throw new Error('Ağ hatası — yükleme yarıda kaldı')
    onProgress?.((i + 1) / (parts + 1))
  }
  const r = await fetch('/api/admin/ai-studio/upload-part', {
    method: 'POST',
    credentials: 'same-origin',
    headers: { ...headers, 'Content-Type': 'application/json' },
    body: JSON.stringify({ u, parts, purpose }),
  })
  const j = (await r.json().catch(() => null)) as (Uploaded & { error?: string }) | null
  if (!r.ok || !j?.path) throw new Error(j?.error ?? 'Dosya birleştirilemedi')
  onProgress?.(1)
  return j
}
