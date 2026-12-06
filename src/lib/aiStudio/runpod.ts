import 'server-only'
/**
 * RunPod v2 REST istemcisi (https://api.runpod.io/v2) — yalnız sunucu.
 * Anahtar: RUNPOD_API_KEY (Vercel ortam değişkeni; tarayıcıya ve loglara gitmez).
 * Model diski: adı AI_STUDIO_VOLUME_NAME (varsayılan "nahaber-ai") olan ağ diski; pod onu /workspace'e bağlar.
 */

const API = 'https://api.runpod.io/v2'
const GRAPHQL = 'https://api.runpod.io/graphql'

/**
 * Tercih sırası: 80 GB kartlarda model tamamen GPU'da kalır (hızlı). Model diski US-MD-1'de;
 * orada şu an yalnız A100 SXM var — diğerleri veri merkezine eklenirse kendiliğinden denenir.
 * Blackwell (RTX PRO 6000, B200) InfiniteTalk ortamıyla (torch 2.4) uyumsuz olduğu için listede yok.
 */
export const DEFAULT_GPU_TYPES = [
  'NVIDIA A100-SXM4-80GB',
  'NVIDIA A100 80GB PCIe',
  'NVIDIA H100 80GB HBM3',
  'NVIDIA H100 PCIe',
  'NVIDIA L40S',
]
const DEFAULT_IMAGE = 'runpod/pytorch:2.2.0-cu1281-torch280-ubuntu2404'

export function runpodConfigured(): boolean {
  return Boolean(process.env.RUNPOD_API_KEY?.trim())
}

function key(): string {
  const k = process.env.RUNPOD_API_KEY?.trim()
  if (!k) throw new Error('RUNPOD_API_KEY tanımlı değil')
  return k
}

export function gpuTypes(): string[] {
  const env = process.env.AI_STUDIO_GPU_TYPES?.split(',').map((s) => s.trim()).filter(Boolean)
  return env?.length ? env : DEFAULT_GPU_TYPES
}

async function call<T>(method: string, path: string, body?: unknown): Promise<{ status: number; data: T | null; text: string; location: string | null }> {
  const res = await fetch(`${API}${path}`, {
    method,
    headers: { Authorization: `Bearer ${key()}`, ...(body ? { 'Content-Type': 'application/json' } : {}) },
    ...(body ? { body: JSON.stringify(body) } : {}),
    signal: AbortSignal.timeout(25_000),
    cache: 'no-store',
  })
  const text = await res.text()
  let data: T | null = null
  try {
    data = text ? (JSON.parse(text) as T) : null
  } catch {
    data = null
  }
  return { status: res.status, data, text: text.slice(0, 400), location: res.headers.get('location') }
}

export interface RpPod {
  id: string
  name?: string
  status?: 'PROVISIONING' | 'STARTING' | 'RUNNING' | 'EXITED' | 'ERROR' | 'TERMINATED' | string
  cost?: number
  gpu?: { id?: string; count?: number }
  dataCenterId?: string
}

interface RpVolume {
  id: string
  name?: string
  size?: number
  dataCenter?: string
  dataCenterId?: string
}

export async function findVolume(): Promise<RpVolume | null> {
  const want = (process.env.AI_STUDIO_VOLUME_NAME || 'nahaber-ai').trim()
  const r = await call<{ networkVolumes?: RpVolume[] } | RpVolume[]>('GET', '/network-volumes')
  if (r.status !== 200 || !r.data) throw new Error(`RunPod disk listesi alınamadı (${r.status})`)
  const list = Array.isArray(r.data) ? r.data : (r.data.networkVolumes ?? [])
  return list.find((v) => v.name === want) ?? null
}

export async function getPod(id: string): Promise<RpPod | null> {
  const r = await call<RpPod>('GET', `/pods/${encodeURIComponent(id)}`)
  if (r.status === 404) return null
  if (r.status !== 200 || !r.data) throw new Error(`RunPod pod durumu alınamadı (${r.status})`)
  return r.data
}

export async function terminatePod(id: string): Promise<void> {
  const r = await call('DELETE', `/pods/${encodeURIComponent(id)}`)
  if (r.status >= 300 && r.status !== 404) {
    // yedek yol: eylem uç noktası
    const r2 = await call('POST', `/pods/${encodeURIComponent(id)}/action`, { action: 'terminate' })
    if (r2.status >= 300 && r2.status !== 404) throw new Error(`Pod kapatılamadı (${r.status}/${r2.status})`)
  }
}

/**
 * Ağ diskinin veri merkezinde, sırayla GPU türlerini dener. Kuyruğa düşen (202) istek iptal edilip sonrakine geçilir.
 * env: worker'a gidecek değişkenler (pod kimlik anahtarı, site adresi).
 */
export async function createPod(env: Record<string, string>): Promise<{ pod: RpPod; gpuType: string }> {
  const vol = await findVolume()
  if (!vol) throw new Error('Model diski (RunPod ağ diski) bulunamadı')
  const dc = vol.dataCenter || vol.dataCenterId
  const errors: string[] = []
  for (const gpuId of gpuTypes()) {
    const body = {
      name: 'nahaber-ai-studio',
      image: process.env.AI_STUDIO_IMAGE?.trim() || DEFAULT_IMAGE,
      cloud: 'SECURE',
      gpu: { id: gpuId, count: 1, minCudaVersion: '12.8' },
      disk: 40,
      mounts: { network: [{ volumeId: vol.id, path: '/workspace' }] },
      ...(dc ? { dataCenterIds: [dc] } : {}),
      env,
      ports: [],
      args: 'bash /workspace/ai/start.sh',
    }
    const r = await call<RpPod>('POST', '/pods', body)
    if (r.status === 201 && r.data?.id) return { pod: r.data, gpuType: gpuId }
    if (r.status === 202) {
      // kapasite yok → kuyruk; beklemek yerine iptal edip sıradaki türü dene
      const qid = r.location?.split('/').pop()
      if (qid) await call('DELETE', `/queued-pods/${encodeURIComponent(qid)}`).catch(() => undefined)
      errors.push(`${gpuId}: kapasite yok`)
      continue
    }
    errors.push(`${gpuId}: ${r.status}`)
    if (r.status === 401 || r.status === 403) break
    if (r.status === 402) {
      errors.push('bakiye yetersiz')
      break
    }
  }
  throw new Error(`GPU açılamadı — ${errors.join('; ').slice(0, 300)}`)
}

/** Hesap bakiyesi ve anlık harcama ($/sa). GraphQL — başarısızsa null. */
export async function getBalance(): Promise<{ balance: number; spendPerHr: number } | null> {
  try {
    const res = await fetch(GRAPHQL, {
      method: 'POST',
      headers: { Authorization: `Bearer ${key()}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ query: '{ myself { clientBalance currentSpendPerHr } }' }),
      signal: AbortSignal.timeout(10_000),
      cache: 'no-store',
    })
    const j = (await res.json()) as { data?: { myself?: { clientBalance?: number; currentSpendPerHr?: number } } }
    const m = j.data?.myself
    if (!m || typeof m.clientBalance !== 'number') return null
    return { balance: m.clientBalance, spendPerHr: m.currentSpendPerHr ?? 0 }
  } catch {
    return null
  }
}
