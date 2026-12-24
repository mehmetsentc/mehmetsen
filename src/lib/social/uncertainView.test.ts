import { describe, expect, it } from 'vitest'
import { filterUncertain, uncertainCountLabel, uncertainNewsId, uncertainReason } from './uncertainView'
import { uncertainCheckResult, uncertainCheckSupport } from './uncertainView'

describe('uncertainView: belirsiz yayınların okuma görünümü', () => {
  it('neden metni bilinen kodda açık yazılır; bilinmeyen kod uydurulmaz', () => {
    expect(uncertainReason({ state: 'uncertain', errorCode: 'transport_error' })).toMatch(/yanıtı alınamadı/)
    expect(uncertainReason({ state: 'lease_expired', errorCode: null })).toMatch(/yarıda kaldı/)
    expect(uncertainReason({ state: 'uncertain', errorCode: 'yeni_kod' })).toBe('Kod: yeni_kod')
    expect(uncertainReason({ state: 'uncertain', errorCode: null })).toBe('Neden kaydedilmemiş')
  })

  it('kart paylaşımının sarmalı kimliğinden haber kimliği çıkar', () => {
    expect(uncertainNewsId('abc123')).toBe('abc123')
    expect(uncertainNewsId('card_abc123_9f8e7d6c5b4a')).toBe('abc123')
    expect(uncertainNewsId('card_abc_def_9f8e7d')).toBe('abc_def')
    expect(uncertainNewsId('a/b')).toBeNull()
    expect(uncertainNewsId('')).toBeNull()
  })

  it('süzgeç hesap ve platforma göre daraltır, en yeni üstte sıralar', () => {
    const rows = [
      { id: '1', platform: 'instagram', accountId: 'a', updatedAt: 10 },
      { id: '2', platform: 'facebook', accountId: 'b', updatedAt: 30 },
      { id: '3', platform: 'instagram', accountId: 'b', updatedAt: 20 },
    ]
    expect(filterUncertain(rows, {}).map((r) => r.id)).toEqual(['2', '3', '1'])
    expect(filterUncertain(rows, { platform: 'instagram' }).map((r) => r.id)).toEqual(['3', '1'])
    expect(filterUncertain(rows, { accountId: 'b', platform: 'instagram' }).map((r) => r.id)).toEqual(['3'])
  })

  it('sayaç: toplam biliniyorsa gösterilir, sınırdaysa «+», okunamadıysa sayı uydurulmaz', () => {
    expect(uncertainCountLabel(3, 3, false)).toBe('3 kayıt')
    expect(uncertainCountLabel(50, 59, false)).toBe('En yeni 50 kayıt gösteriliyor · toplam 59')
    expect(uncertainCountLabel(50, 500, true)).toBe('En yeni 50 kayıt gösteriliyor · toplam 500+')
    expect(uncertainCountLabel(50, null, undefined)).toBe('50 kayıt gösteriliyor (toplam okunamadı)')
  })
})

describe('uncertainCheckSupport — sunucu kuralının aynası', () => {
  const at = { attemptId: 'a1' }
  it('yalnız IG / FB / Threads video kayıtları platformdan doğrulanır', () => {
    expect(uncertainCheckSupport({ platform: 'instagram', format: 'reel', ...at })).toEqual({ ok: true })
    expect(uncertainCheckSupport({ platform: 'threads', format: 'video_story', ...at })).toEqual({ ok: true })
    expect(uncertainCheckSupport({ platform: 'facebook', format: 'post', ...at }).ok).toBe(false)
    expect(uncertainCheckSupport({ platform: 'tiktok', format: 'reel', ...at }).ok).toBe(false)
    expect(uncertainCheckSupport({ platform: 'youtube', format: 'reel', ...at }).ok).toBe(false)
  })
  it('deneme kimliği yoksa düğme çıkmaz', () => {
    expect(uncertainCheckSupport({ platform: 'instagram', format: 'reel', attemptId: null }).ok).toBe(false)
  })
})

describe('uncertainCheckResult — hiçbir sonuç yeniden göndermez', () => {
  it('platformda bulundu → netleşti, bağlantı taşınır', () => {
    const r = uncertainCheckResult({ ok: true, state: 'published', message: 'Gönderi platformda bulundu', permalink: 'https://x/y' })
    expect(r).toMatchObject({ tone: 'ok', settled: true, permalink: 'https://x/y' })
  })
  it('hâlâ belirsiz → kayıt açık kalır ve «gönderilmedi» yazar', () => {
    const r = uncertainCheckResult({ ok: true, state: 'unknown', message: 'Platform okunamadı' })
    expect(r.settled).toBe(false)
    expect(r.tone).toBe('warn')
    expect(r.text).toContain('hiçbir şey gönderilmedi')
  })
  it('yetkisiz ve hata durumları ayrı metin verir; hata da gönderim yapmaz', () => {
    expect(uncertainCheckResult({ ok: false, status: 403 }).text).toContain('yetkiniz yok')
    const stale = uncertainCheckResult({ ok: false, status: 409, error: 'Kayıt siz baktıktan sonra değişti — listeyi yenileyin' })
    expect(stale.settled).toBe(true) // liste yenilenir
    expect(stale.text).toContain('Hiçbir şey gönderilmedi')
  })
  it('sonuç metinlerinde yeniden gönderme eylemi yoktur', () => {
    for (const s of ['published', 'not_published', 'unknown']) expect(uncertainCheckResult({ ok: true, state: s }).text).not.toMatch(/yeniden gönder/i)
  })
})
