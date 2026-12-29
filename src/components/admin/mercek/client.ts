'use client'

import { useEffect } from 'react'
import { ApiError, makeApi, useApiWith } from '@/components/admin/apiMerkezi/client'
import { FIELD } from '@/components/admin/apiMerkezi/ui'
import { getClientAuthToken } from '@/lib/firebase/auth'
import type { ContentState, ContentTypeId, Depth, DepthLimits, ProfileId, ResearchState, SourceKind } from '@/lib/mercek/config'
import type { Checks, Finding, Meta } from '@/lib/mercek/checks'

const BASE = '/api/admin/mercek'
export const api = makeApi(BASE)
export const useMercek = <T,>(path: string | null) => useApiWith<T>(api, path)

/** İş sürerken ekran kendini yeniler; sekme arka plandayken istek atılmaz. */
export function usePoll(on: boolean, reload: () => void, ms = 3000) {
  useEffect(() => {
    if (!on) return
    const t = setInterval(() => { if (document.visibilityState === 'visible') reload() }, ms)
    return () => clearInterval(t)
  }, [on, reload, ms])
}

async function raw(path: string, init: RequestInit = {}): Promise<Response> {
  const token = await getClientAuthToken()
  const res = await fetch(`${BASE}/${path}`, { ...init, cache: 'no-store', headers: { ...(init.headers as Record<string, string>), ...(token ? { authorization: `Bearer ${token}` } : {}) } })
  if (res.ok) return res
  const d = (await res.json().catch(() => ({}))) as { error?: string; code?: string }
  throw new ApiError(d.error ?? 'İşlem yapılamadı', d.code ?? 'UNKNOWN', res.status)
}
export const ACCEPT = '.pdf,.txt,.csv,.png,.jpg,.jpeg,.webp,application/pdf,text/plain,text/csv,image/png,image/jpeg,image/webp'
export async function uploadDocument(researchId: string, file: File): Promise<void> {
  if (file.size > 15 * 1024 * 1024) throw new Error(`${file.name}: dosya 15 MB’tan büyük.`)
  await raw(`research/${researchId}/documents`, { method: 'POST', body: file, headers: { 'content-type': 'application/octet-stream', 'x-file-name': encodeURIComponent(file.name) } })
}
export const blobUrl = async (path: string) => URL.createObjectURL(await (await raw(path)).blob())
export function saveAs(url: string, name: string) {
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}
export const usd = (n: number | null | undefined) => (n == null ? '—' : `${n.toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: n > 0 && n < 0.01 ? 4 : 2 })} $`)
export const researchHref = (id: string, content?: string) => `/admin/mercek/arastirma/${id}${content ? `?icerik=${content}` : ''}`

export type Status = {
  flags: Record<string, boolean>; ready: boolean; block: string | null; blockText: string | null; activated: boolean; emergencyStop: boolean
  limits: { dailyUsd: number; monthlyUsd: number; perResearchUsd: number }; spent: { dayUsd: number; monthUsd: number }
  key: { label: string; hint: string; allowanceUsd: number; spentUsd: number; remainingUsd: number; periodStart: string; resetDay: number; syncedAt: string | null } | null
  names: { profiles: Record<string, string>; voices: Record<string, string> }
  can: { research: boolean; approve: boolean; configure: boolean }
}
export type Plan = { title?: string; purpose: string; scope: string; questions: string[]; sourceTargets: string[]; searchQueries: string[]; risks: string[]; missing: string[] }
export type Source = { id: string; kind: SourceKind; kindText: string; origin: string; name: string; url: string | null; documentId: string | null; publishedAt: string | null; accessedAt: string | null; finding: string; quote: string; location: string; excerpt: string; verification: string; note: string | null; suspicious: boolean }
export type Claim = { id: string; text: string; kind: string; main: boolean; status: string; source_ids: string[]; note: string; origin: string; reviewed_by: string | null }
export type Entity = { id: string; type: string; name: string; note: string; origin: string }
export type LinkT = { id: string; from_id: string; to_id: string; label: string; source_id: string | null; verified: boolean; origin: string }
export type EventT = { id: string; date_text: string; date_sort: string | null; title: string; detail: string; source_id: string | null; origin: string }
export type Note = { id: string; kind: string; body: string; source_ids: string[]; resolved: boolean; origin: string; created_at: string }
export type DocAnalysis = { documentType?: string; issuer?: string; dateText?: string; summary?: string; facts?: Array<{ text: string; location: string; quote: string; checked?: boolean | null }>; redFlags?: string[]; legibility?: string; error?: string }
export type Doc = { id: string; name: string; mime: string; size: number; flags: string[]; status: string; analysis: DocAnalysis | null }
export type Research = {
  id: string; title: string; question: string; purpose: string; startKind: string; own: boolean; input: Record<string, unknown>; depth: Depth; profile: ProfileId; webSearch: boolean; limits: DepthLimits; state: ResearchState; stateReason: string | null; plan: Plan | null; planApprovedAt: string | null
  summary: string; busy: boolean; job: { kind: string; at: number; done: boolean; error: string | null } | null; step: string | null; stepText: string | null; round: number; log: Array<{ at: number; step: string; note: string }>; stalled: boolean; createdAt: string; updatedAt: string
}
export type Detail = {
  research: Research; sources: Source[]; claims: Claim[]; entities: Entity[]; links: LinkT[]; events: EventT[]; notes: Note[]; documents: Doc[]
  contents: Array<{ id: string; type: ContentTypeId; label: string; state: ContentState; title: string; revision: number; news_id: string | null; project_id: string | null; updated_at?: string }>
  estimate: { totalUsd: number; steps: Array<{ name: string; usd: number }> }; cost: { usd: number; calls: number }; runs?: number; history: Array<{ action: string; actor: string; resource_id?: string; detail?: Record<string, unknown> | null; created_at: string }>
}
export type ContentItem = { id: string; researchId: string; research: string; type: ContentTypeId; typeName: string; group: string; label: 'ARASTIRMA' | 'ANALIZ' | 'YORUM'; state: ContentState; stateReason: string | null; title: string; revision: number; newsId: string | null; projectId: string | null; updatedAt: string; aspect?: string | null; ms?: number | null; /** bağlı kaynak sayısı */ sources?: number }
export type ContentDetail = {
  content: ContentItem & { spot: string; body: string; meta: Meta; manual: Checks; approvedAt: string | null; voice: { seconds: number; chars: number; stale: boolean; choice?: string | null; note: string | null; at: number } | null }
  checks: Finding[]; moves: ContentState[]; canBecomeNews: boolean; humanChecks: Record<string, string>; replyStates: Record<string, string>; duration?: { ms: number; measured: boolean; marks?: number[] }; projectCurrent?: boolean; /** ağır konu nedeni */ grave?: string | null; /** Media Studio'ya sığmıyorsa nedeni */ tooLong?: string | null; revisions: Array<{ revision: number; title: string; ai: boolean; at: string }>; busy: boolean; job: Research['job']
}

export const VERIFICATION: Record<string, [string, 'ok' | 'bad' | 'warn' | 'mute']> = {
  UNREAD: ['Okunmadı', 'mute'], UNREACHABLE: ['Okunamadı', 'bad'], READ: ['Okundu', 'warn'], QUOTE_OK: ['Alıntı bulundu', 'ok'], CONFIRMED: ['Editör onayladı', 'ok'], REJECTED: ['Reddedildi', 'bad'],
}
export const CLAIM_STATUS: Record<string, [string, 'ok' | 'bad' | 'warn' | 'mute']> = { VERIFIED: ['Doğrulandı', 'ok'], UNVERIFIED: ['Doğrulanmadı', 'warn'], DISPUTED: ['Tartışmalı', 'warn'], REFUTED: ['Çürütüldü', 'bad'] }
export const CLAIM_KIND: Record<string, string> = { FACT: 'Olgu', CLAIM: 'İddia', OPINION: 'Görüş' }
export const ENTITY: Record<string, string> = { PERSON: 'Kişi', INSTITUTION: 'Kurum', COMPANY: 'Şirket', TENDER: 'İhale', EVENT: 'Olay', DOCUMENT: 'Belge', STATEMENT: 'Açıklama', OFFICE: 'Makam' }
export const stateTone = (s: string): 'ok' | 'bad' | 'warn' | 'mute' => (['RESEARCH_COMPLETE', 'APPROVED', 'PUBLISHED'].includes(s) ? 'ok' : ['FAILED', 'REJECTED'].includes(s) ? 'bad' : ['DRAFT', 'ARCHIVED'].includes(s) ? 'mute' : 'warn')

/** Çok satırlı alan: ortak FIELD tek satır yüksekliğindedir (h-9), burada satır sayısı geçerlidir. */
export const AREA = `${FIELD.replace('h-9 ', '')} py-2 leading-relaxed`
